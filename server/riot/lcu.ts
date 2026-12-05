import https from "node:https";
import type { OpggRunePage } from "../../shared/types.js";
import type { LockfileInfo } from "./lockfile.js";

export const ARAM_HELPER_ITEM_SET_UID = "aram-helper-auto";
export const ARAM_HELPER_RUNE_PREFIX = "[ARAM助手]";

export interface GameflowSessionSummary {
  queueId: number;
  mapId: number;
  gameMode: string;
}

export interface CurrentSummonerInfo {
  summonerId: number;
  puuid?: string;
}

export interface ChampSelectSessionInfo {
  localPlayerCellId: number;
  myChampionId: number;
  myTeamChampionIds: number[];
  benchChampionIds: number[];
  rerollsRemaining: number;
}

export interface RiotItemSetEntry {
  id: string;
  count: number;
}

export interface RiotItemSetBlock {
  type: string;
  hideIfSummonerSpell?: string;
  showIfSummonerSpell?: string;
  items: RiotItemSetEntry[];
}

export interface RiotItemSet {
  uid: string;
  title: string;
  type?: string;
  map?: string;
  mode?: string;
  sortrank?: number;
  startedFrom?: string;
  associatedMaps: number[];
  associatedChampions: number[];
  blocks: RiotItemSetBlock[];
}

export interface RiotItemSetsPayload {
  accountId?: number;
  itemSets: RiotItemSet[];
  timestamp?: number;
}

export interface LcuResponse<T = unknown> {
  status: number;
  data: T;
}

export type LcuRequestFn = <T = unknown>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  endpoint: string,
  body?: unknown
) => Promise<LcuResponse<T>>;

export interface LcuClientOptions {
  timeoutMs?: number;
  requestFn?: LcuRequestFn;
}

interface RawPerkPage {
  id: number;
  name?: string;
  isEditable?: boolean;
  isDeletable?: boolean;
}

interface RawPerksInventory {
  ownedPageCount?: number;
}

const ARAM_GAME_MODES = new Set(["ARAM", "KIWI", "KIWI_ARAM", "ARAM_MAYHEM"]);

/**
 * Determine whether a gameflow session corresponds to ARAM (Howling Abyss) or ARAM: Mayhem (KIWI).
 */
export function isAramGameflowSession(
  session: Partial<GameflowSessionSummary> | null | undefined
): boolean {
  if (!session) return false;
  const mode = session.gameMode?.toUpperCase() ?? "";
  return (
    session.queueId === 450 ||
    session.queueId === 2400 ||
    session.mapId === 12 ||
    ARAM_GAME_MODES.has(mode)
  );
}

/**
 * Parse LCU `/lol-gameflow/v1/session` response into a concise summary.
 */
export function parseGameflowSession(raw: unknown): GameflowSessionSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const gameData =
    obj.gameData && typeof obj.gameData === "object"
      ? (obj.gameData as Record<string, unknown>)
      : undefined;
  const gameQueue =
    gameData?.queue && typeof gameData.queue === "object"
      ? (gameData.queue as Record<string, unknown>)
      : undefined;
  const topQueue =
    obj.queue && typeof obj.queue === "object"
      ? (obj.queue as Record<string, unknown>)
      : undefined;
  const mapObj =
    obj.map && typeof obj.map === "object"
      ? (obj.map as Record<string, unknown>)
      : undefined;

  const queueId = Number(gameQueue?.id ?? topQueue?.id ?? 0) || 0;
  const mapId = Number(mapObj?.id ?? gameQueue?.mapId ?? 0) || 0;
  const gameMode = String(
    gameQueue?.gameMode ?? mapObj?.gameMode ?? obj.gameMode ?? ""
  );

  return { queueId, mapId, gameMode };
}

/**
 * Parse LCU `/lol-champ-select/v1/session` response.
 */
export function parseChampSelectSession(raw: unknown): ChampSelectSessionInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const localPlayerCellId =
    typeof obj.localPlayerCellId === "number" ? obj.localPlayerCellId : -1;
  if (localPlayerCellId < 0) return null;

  const myTeamRaw = Array.isArray(obj.myTeam) ? obj.myTeam : [];
  let myChampionId = 0;
  const myTeamChampionIds: number[] = [];

  for (const member of myTeamRaw) {
    if (!member || typeof member !== "object") continue;
    const m = member as Record<string, unknown>;
    const cellId = typeof m.cellId === "number" ? m.cellId : -1;
    const champId =
      typeof m.championId === "number" && m.championId > 0
        ? m.championId
        : typeof m.championPickIntent === "number" && m.championPickIntent > 0
          ? m.championPickIntent
          : 0;

    if (cellId === localPlayerCellId) {
      myChampionId = champId;
    }
    if (champId > 0) {
      myTeamChampionIds.push(champId);
    }
  }

  const benchRaw = Array.isArray(obj.benchChampions) ? obj.benchChampions : [];
  const benchChampionIds: number[] = [];
  for (const entry of benchRaw) {
    if (typeof entry === "number" && entry > 0) {
      benchChampionIds.push(entry);
    } else if (entry && typeof entry === "object") {
      const champId = (entry as Record<string, unknown>).championId;
      if (typeof champId === "number" && champId > 0) {
        benchChampionIds.push(champId);
      }
    }
  }

  const rerollsRemaining =
    typeof obj.rerollsRemaining === "number" ? obj.rerollsRemaining : 0;

  return {
    localPlayerCellId,
    myChampionId,
    myTeamChampionIds,
    benchChampionIds,
    rerollsRemaining,
  };
}

/**
 * Merge our auto-generated ARAM item set into existing LCU item sets payload.
 * Preserves ALL existing user item sets and replaces/appends ONLY `uid === "aram-helper-auto"`.
 */
export function mergeAramItemSets(
  existingPayload: unknown,
  aramSet: RiotItemSet
): RiotItemSetsPayload {
  const rawObj =
    existingPayload && typeof existingPayload === "object"
      ? (existingPayload as Record<string, unknown>)
      : {};

  const existingSets = Array.isArray(rawObj.itemSets)
    ? (rawObj.itemSets as RiotItemSet[])
    : [];

  const targetSet: RiotItemSet = {
    ...aramSet,
    uid: ARAM_HELPER_ITEM_SET_UID,
  };

  let replaced = false;
  const mergedSets: RiotItemSet[] = [];

  for (const set of existingSets) {
    if (set && typeof set === "object" && set.uid === ARAM_HELPER_ITEM_SET_UID) {
      if (!replaced) {
        mergedSets.push(targetSet);
        replaced = true;
      }
      continue;
    }
    mergedSets.push(set);
  }

  if (!replaced) {
    mergedSets.push(targetSet);
  }

  const result: RiotItemSetsPayload = {
    itemSets: mergedSets,
    timestamp: Date.now(),
  };

  if (typeof rawObj.accountId === "number") {
    result.accountId = rawObj.accountId;
  }

  return result;
}

/**
 * Localhost-only HTTPS LCU API client (127.0.0.1).
 * Vanguard-safe: uses official local client REST API over localhost TLS only.
 */
export class LcuClient {
  private readonly lockfile: LockfileInfo;
  private readonly timeoutMs: number;
  private readonly requestFn: LcuRequestFn;

  constructor(lockfile: LockfileInfo, options: LcuClientOptions = {}) {
    this.lockfile = lockfile;
    this.timeoutMs = options.timeoutMs ?? 4000;
    this.requestFn = options.requestFn ?? this.defaultHttpsRequest.bind(this);
  }

  private defaultHttpsRequest<T = unknown>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    endpoint: string,
    body?: unknown
  ): Promise<LcuResponse<T>> {
    return new Promise((resolve, reject) => {
      const authHeader =
        "Basic " +
        Buffer.from(`riot:${this.lockfile.password}`, "utf8").toString("base64");

      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const headers: Record<string, string | number> = {
        Authorization: authHeader,
        Accept: "application/json",
      };
      if (payload !== undefined) {
        headers["Content-Type"] = "application/json";
        headers["Content-Length"] = Buffer.byteLength(payload, "utf8");
      }

      const req = https.request(
        {
          host: "127.0.0.1",
          port: this.lockfile.port,
          path: endpoint,
          method,
          headers,
          // Strictly for LeagueClient's localhost self-signed certificate on 127.0.0.1
          rejectUnauthorized: false,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            const rawText = Buffer.concat(chunks).toString("utf8");
            let parsed: unknown = null;
            if (rawText) {
              try {
                parsed = JSON.parse(rawText);
              } catch {
                parsed = rawText;
              }
            }
            resolve({
              status: res.statusCode ?? 0,
              data: parsed as T,
            });
          });
        }
      );

      req.setTimeout(this.timeoutMs, () => {
        req.destroy(new Error(`LCU request timeout after ${this.timeoutMs}ms: ${endpoint}`));
      });

      req.on("error", (err) => {
        reject(err);
      });

      if (payload !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  }

  async getGameflowPhase(): Promise<string> {
    const res = await this.requestFn<unknown>("GET", "/lol-gameflow/v1/gameflow-phase");
    if (res.status === 404) return "None";
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`LCU getGameflowPhase failed with status ${res.status}`);
    }
    return typeof res.data === "string" ? res.data : "None";
  }

  async getGameflowSession(): Promise<GameflowSessionSummary | null> {
    const res = await this.requestFn<unknown>("GET", "/lol-gameflow/v1/session");
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`LCU getGameflowSession failed with status ${res.status}`);
    }
    return parseGameflowSession(res.data);
  }

  async getCurrentSummoner(): Promise<CurrentSummonerInfo | null> {
    const res = await this.requestFn<unknown>("GET", "/lol-summoner/v1/current-summoner");
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`LCU getCurrentSummoner failed with status ${res.status}`);
    }
    if (!res.data || typeof res.data !== "object") return null;
    const obj = res.data as Record<string, unknown>;
    const summonerId = typeof obj.summonerId === "number" ? obj.summonerId : 0;
    if (summonerId <= 0) return null;

    return {
      summonerId,
      puuid: typeof obj.puuid === "string" ? obj.puuid : undefined,
    };
  }

  async getChampSelectSession(): Promise<ChampSelectSessionInfo | null> {
    const res = await this.requestFn<unknown>("GET", "/lol-champ-select/v1/session");
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`LCU getChampSelectSession failed with status ${res.status}`);
    }
    return parseChampSelectSession(res.data);
  }

  async syncAramItemSet(
    summonerId: number,
    aramSet: RiotItemSet
  ): Promise<{ ok: boolean; messageZh: string }> {
    try {
      const endpoint = `/lol-item-sets/v1/item-sets/${summonerId}/sets`;
      const existingRes = await this.requestFn<unknown>("GET", endpoint);
      if (existingRes.status >= 400 && existingRes.status !== 404) {
        return {
          ok: false,
          messageZh: `讀取現有裝備頁失敗 (HTTP ${existingRes.status})`,
        };
      }

      const merged = mergeAramItemSets(
        existingRes.status === 404 ? { itemSets: [] } : existingRes.data,
        aramSet
      );

      const putRes = await this.requestFn<unknown>("PUT", endpoint, merged);
      if (putRes.status < 200 || putRes.status >= 300) {
        return {
          ok: false,
          messageZh: `寫入裝備頁失敗 (HTTP ${putRes.status})`,
        };
      }

      return {
        ok: true,
        messageZh: "已同步 [ARAM助手] 裝備頁至遊戲商店",
      };
    } catch {
      return {
        ok: false,
        messageZh: "無法連線至 LoL 用戶端，裝備頁同步失敗",
      };
    }
  }

  async applyAramRunePage(
    name: string,
    page: OpggRunePage
  ): Promise<{ ok: boolean; messageZh: string }> {
    try {
      const [pagesRes, invRes] = await Promise.all([
        this.requestFn<RawPerkPage[]>("GET", "/lol-perks/v1/pages"),
        this.requestFn<RawPerksInventory>("GET", "/lol-perks/v1/inventory"),
      ]);

      if (pagesRes.status < 200 || pagesRes.status >= 300) {
        return {
          ok: false,
          messageZh: `無法取得符文頁清單 (HTTP ${pagesRes.status})`,
        };
      }
      if (invRes.status < 200 || invRes.status >= 300) {
        return {
          ok: false,
          messageZh: `無法取得符文頁容量資訊 (HTTP ${invRes.status})`,
        };
      }

      const pages = Array.isArray(pagesRes.data) ? pagesRes.data : [];
      const editablePages = pages.filter((p) => p && p.isEditable !== false);
      const ownedPageCount =
        typeof invRes.data?.ownedPageCount === "number"
          ? invRes.data.ownedPageCount
          : 0;

      const existingHelperPage = editablePages.find(
        (p) =>
          typeof p.name === "string" &&
          (p.name === ARAM_HELPER_RUNE_PREFIX ||
            p.name.startsWith(ARAM_HELPER_RUNE_PREFIX))
      );

      if (existingHelperPage) {
        const delRes = await this.requestFn<unknown>(
          "DELETE",
          `/lol-perks/v1/pages/${existingHelperPage.id}`
        );
        if (delRes.status < 200 || delRes.status >= 300) {
          return {
            ok: false,
            messageZh: `刪除舊的助手符文頁失敗 (HTTP ${delRes.status})`,
          };
        }
      } else if (editablePages.length >= ownedPageCount) {
        return {
          ok: false,
          messageZh: "符文頁已滿，請先騰出 1 個可編輯欄位後再套用",
        };
      }

      const pageName = name.trim() || ARAM_HELPER_RUNE_PREFIX;
      const selectedPerkIds = [
        ...page.primaryPerkIds,
        ...page.secondaryPerkIds,
        ...page.statModIds,
      ];

      const postRes = await this.requestFn<unknown>("POST", "/lol-perks/v1/pages", {
        name: pageName,
        primaryStyleId: page.primaryStyleId,
        subStyleId: page.subStyleId,
        selectedPerkIds,
        current: true,
        isActive: true,
      });

      if (postRes.status < 200 || postRes.status >= 300) {
        return {
          ok: false,
          messageZh: `建立符文頁失敗 (HTTP ${postRes.status})`,
        };
      }

      return {
        ok: true,
        messageZh: `已套用符文頁：${pageName}`,
      };
    } catch {
      return {
        ok: false,
        messageZh: "無法連線至 LoL 用戶端，符文套用失敗",
      };
    }
  }
}
