import https from "node:https";
import type { StaticDataStore } from "../../shared/types.js";

export type LiveTeamSide = "ORDER" | "CHAOS";

export interface LiveGamePlayerSnapshot {
  championId: number;
  purchasedItemIds: number[];
  summonerName: string;
  team: LiveTeamSide;
}

export interface LiveGameSnapshot {
  gameMode: string;
  mapNumber: number;
  gameTimeSec: number;
  activePlayer: {
    championId: number;
    team: LiveTeamSide;
    ownedItemIds: number[];
    currentGold: number;
  };
  /** Allied teammates (excluding the active local player). */
  allies: LiveGamePlayerSnapshot[];
  enemies: LiveGamePlayerSnapshot[];
}

interface RawLiveItem {
  itemID?: unknown;
  itemId?: unknown;
}

interface RawLivePlayer {
  riotId?: unknown;
  riotIdGameName?: unknown;
  riotIdTagLine?: unknown;
  summonerName?: unknown;
  team?: unknown;
  championName?: unknown;
  rawChampionName?: unknown;
  items?: unknown;
}

function resolveChampionId(
  rawChampionName: unknown,
  championName: unknown,
  staticData: StaticDataStore
): number {
  if (typeof rawChampionName === "string" && rawChampionName.trim()) {
    const stripped = rawChampionName
      .trim()
      .replace(/^game_character_displayname_/i, "");
    const byLower = staticData.championsByKey.get(stripped.toLowerCase());
    if (byLower) return byLower.id;
    const byExact = staticData.championsByKey.get(stripped);
    if (byExact) return byExact.id;
  }

  if (typeof championName === "string" && championName.trim()) {
    const trimmedName = championName.trim();
    const byZh = staticData.championsByNameZh.get(trimmedName);
    if (byZh) return byZh.id;
    const byKey = staticData.championsByKey.get(trimmedName.toLowerCase());
    if (byKey) return byKey.id;
  }

  return 0;
}

function extractItemIds(itemsRaw: unknown): number[] {
  if (!Array.isArray(itemsRaw)) return [];
  const ids: number[] = [];
  for (const item of itemsRaw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as RawLiveItem;
    const id =
      typeof entry.itemID === "number"
        ? entry.itemID
        : typeof entry.itemId === "number"
          ? entry.itemId
          : 0;
    if (id > 0) {
      ids.push(id);
    }
  }
  return ids;
}

function normStr(val: unknown): string {
  return typeof val === "string" ? val.trim().toLowerCase() : "";
}

function isMatchingActivePlayer(
  player: RawLivePlayer,
  activePlayer: Record<string, unknown>
): boolean {
  const activeRiotId = normStr(activePlayer.riotId);
  const activeSummoner = normStr(activePlayer.summonerName);
  const activeGameName = normStr(activePlayer.riotIdGameName);
  const activeTagLine = normStr(activePlayer.riotIdTagLine);
  const activeFullRiotId =
    activeGameName && activeTagLine ? `${activeGameName}#${activeTagLine}` : "";

  const playerRiotId = normStr(player.riotId);
  const playerSummoner = normStr(player.summonerName);
  const playerGameName = normStr(player.riotIdGameName);
  const playerTagLine = normStr(player.riotIdTagLine);
  const playerFullRiotId =
    playerGameName && playerTagLine ? `${playerGameName}#${playerTagLine}` : "";

  if (activeRiotId && playerRiotId && activeRiotId === playerRiotId) {
    return true;
  }
  if (activeFullRiotId && playerRiotId && activeFullRiotId === playerRiotId) {
    return true;
  }
  if (activeRiotId && playerFullRiotId && activeRiotId === playerFullRiotId) {
    return true;
  }
  if (activeFullRiotId && playerFullRiotId && activeFullRiotId === playerFullRiotId) {
    return true;
  }
  if (activeSummoner && playerSummoner && activeSummoner === playerSummoner) {
    return true;
  }
  if (activeRiotId && playerSummoner && activeRiotId === playerSummoner) {
    return true;
  }
  if (activeSummoner && playerRiotId && activeSummoner === playerRiotId) {
    return true;
  }
  if (activeGameName && playerGameName && activeGameName === playerGameName) {
    return true;
  }
  if (
    activeGameName &&
    playerSummoner &&
    playerSummoner.split("#")[0] === activeGameName
  ) {
    return true;
  }

  return false;
}

const ARAM_LIVE_GAME_MODES = new Set(["ARAM", "KIWI", "KIWI_ARAM", "ARAM_MAYHEM"]);

/**
 * Pure parser for Live Client Data `/liveclientdata/allgamedata`.
 * Returns null if the game is not ARAM / ARAM: Mayhem (`gameMode` ARAM/KIWI or `mapNumber === 12`)
 * or if the active player cannot be identified.
 */
export function parseLiveClientAllGameData(
  raw: unknown,
  staticData: StaticDataStore
): LiveGameSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const gameData =
    obj.gameData && typeof obj.gameData === "object"
      ? (obj.gameData as Record<string, unknown>)
      : null;
  if (!gameData) return null;

  const gameMode = typeof gameData.gameMode === "string" ? gameData.gameMode : "";
  const mapNumber = typeof gameData.mapNumber === "number" ? gameData.mapNumber : 0;
  if (!ARAM_LIVE_GAME_MODES.has(gameMode.toUpperCase()) && mapNumber !== 12) {
    return null;
  }

  const activePlayerRaw =
    obj.activePlayer && typeof obj.activePlayer === "object"
      ? (obj.activePlayer as Record<string, unknown>)
      : null;
  if (!activePlayerRaw) return null;

  const allPlayersRaw = Array.isArray(obj.allPlayers) ? obj.allPlayers : [];
  if (allPlayersRaw.length === 0) return null;

  let localIndex = -1;
  for (let i = 0; i < allPlayersRaw.length; i++) {
    const p = allPlayersRaw[i];
    if (!p || typeof p !== "object") continue;
    if (isMatchingActivePlayer(p as RawLivePlayer, activePlayerRaw)) {
      localIndex = i;
      break;
    }
  }
  if (localIndex === -1) return null;

  const localRaw = allPlayersRaw[localIndex] as RawLivePlayer;
  const localTeam: LiveTeamSide = localRaw.team === "CHAOS" ? "CHAOS" : "ORDER";
  const localChampionId = resolveChampionId(
    localRaw.rawChampionName,
    localRaw.championName,
    staticData
  );
  const ownedItemIds = extractItemIds(localRaw.items);
  const currentGold =
    typeof activePlayerRaw.currentGold === "number"
      ? activePlayerRaw.currentGold
      : 0;
  const gameTimeSec =
    typeof gameData.gameTime === "number" ? gameData.gameTime : 0;

  const allies: LiveGamePlayerSnapshot[] = [];
  const enemies: LiveGamePlayerSnapshot[] = [];

  for (let i = 0; i < allPlayersRaw.length; i++) {
    const entry = allPlayersRaw[i];
    if (!entry || typeof entry !== "object") continue;
    if (i === localIndex) continue;

    const player = entry as RawLivePlayer;
    const team: LiveTeamSide = player.team === "CHAOS" ? "CHAOS" : "ORDER";
    const championId = resolveChampionId(
      player.rawChampionName,
      player.championName,
      staticData
    );
    const purchasedItemIds = extractItemIds(player.items);
    const summonerName =
      typeof player.riotId === "string" && player.riotId
        ? player.riotId
        : typeof player.summonerName === "string"
          ? player.summonerName
          : "";

    const snapshot: LiveGamePlayerSnapshot = {
      championId,
      purchasedItemIds,
      summonerName,
      team,
    };

    if (team === localTeam) {
      allies.push(snapshot);
    } else {
      enemies.push(snapshot);
    }
  }

  return {
    gameMode,
    mapNumber,
    gameTimeSec,
    activePlayer: {
      championId: localChampionId,
      team: localTeam,
      ownedItemIds,
      currentGold,
    },
    allies,
    enemies,
  };
}

/**
 * Fetch raw JSON from local Live Client Data API (`https://127.0.0.1:2999/liveclientdata/allgamedata`).
 * Vanguard-safe: strictly targets localhost port 2999 with 3s timeout.
 */
export function fetchRawLiveClientAllGameData(
  timeoutMs = 3000
): Promise<unknown | null> {
  return new Promise((resolve) => {
    const req = https.request(
      {
        host: "127.0.0.1",
        port: 2999,
        path: "/liveclientdata/allgamedata",
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        // Strictly for League Live Client Data localhost self-signed cert on 127.0.0.1:2999
        rejectUnauthorized: false,
      },
      (res) => {
        if ((res.statusCode ?? 0) < 200 || (res.statusCode ?? 0) >= 300) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          try {
            const text = Buffer.concat(chunks).toString("utf8");
            resolve(JSON.parse(text));
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(null);
    });

    req.on("error", () => {
      resolve(null);
    });

    req.end();
  });
}

/**
 * Fetch and parse Live Client Data for an active ARAM match.
 */
export async function fetchLiveClientAllGameData(
  staticData: StaticDataStore,
  timeoutMs = 3000
): Promise<LiveGameSnapshot | null> {
  const raw = await fetchRawLiveClientAllGameData(timeoutMs);
  if (!raw) return null;
  return parseLiveClientAllGameData(raw, staticData);
}
