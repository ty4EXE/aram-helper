import type {
  ChampionStatic,
  ItemStatic,
  ItemStats,
  RuneStatic,
  RuneStyleStatic,
  StaticDataStore,
  SummonerSpellStatic,
} from "../../shared/types.js";
import {
  listCachedPatches,
  readCacheJson,
  resolveBaseDir,
  writeCacheJson,
} from "./cache.js";

const DDRAGON_BASE = "https://ddragon.leagueoflegends.com";
const DDRAGON_TIMEOUT_MS = 10_000;

interface DDragonChampionEntry {
  id: string;
  key: string;
  name: string;
  title: string;
  tags?: string[];
  image?: { full?: string };
}

interface DDragonChampionFile {
  data?: Record<string, DDragonChampionEntry>;
}

interface DDragonItemEntry {
  name?: string;
  plaintext?: string;
  description?: string;
  gold?: { total?: number; purchasable?: boolean };
  maps?: Record<string, boolean>;
  tags?: string[];
  stats?: Record<string, number>;
  into?: string[];
  from?: string[];
  image?: { full?: string };
}

interface DDragonItemFile {
  data?: Record<string, DDragonItemEntry>;
}

interface DDragonRuneEntry {
  id: number;
  key: string;
  icon: string;
  name: string;
}

interface DDragonRuneStyleEntry {
  id: number;
  key: string;
  icon: string;
  name: string;
  slots?: Array<{ runes?: DDragonRuneEntry[] }>;
}

interface DDragonSummonerEntry {
  id: string;
  key: string;
  name: string;
  image?: { full?: string };
}

interface DDragonSummonerFile {
  data?: Record<string, DDragonSummonerEntry>;
}

export interface DDragonRawBundle {
  championJson: unknown;
  itemJson: unknown;
  runesReforgedJson: unknown;
  summonerJson: unknown;
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function extractStatsText(description: string): string {
  const statsMatch = description.match(/<stats>([\s\S]*?)<\/stats>/i);
  const raw = statsMatch ? statsMatch[1] : description;
  return raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
}

function parseStatFromDescription(
  statsText: string,
  patterns: RegExp[],
): number {
  for (const pattern of patterns) {
    const match = statsText.match(pattern);
    if (match) {
      const numStr = match[1] ?? match[2];
      const parsed = Number(numStr);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

/**
 * Parses `ItemStats` from a DDragon item entry's `stats` map and HTML `description`.
 */
export function parseDdragonItemStats(
  stats: Record<string, number> | undefined,
  description: string | undefined,
): ItemStats {
  const s = stats ?? {};
  const statsText = description ? extractStatsText(description) : "";

  const lethality = parseStatFromDescription(statsText, [
    /(\d+(?:\.\d+)?)\s*(?:點\s*)?(?:物理致命|穿甲|Lethality)/i,
    /(?:物理致命|穿甲|Lethality)\s*\+?\s*(\d+(?:\.\d+)?)/i,
  ]);

  const abilityHaste = parseStatFromDescription(statsText, [
    /(\d+(?:\.\d+)?)\s*(?:點\s*)?(?:技能加速|Ability\s*Haste)/i,
    /(?:技能加速|Ability\s*Haste)\s*\+?\s*(\d+(?:\.\d+)?)/i,
  ]);

  return {
    ap: asFiniteNumber(s.FlatMagicDamageMod),
    ad: asFiniteNumber(s.FlatPhysicalDamageMod),
    hp: asFiniteNumber(s.FlatHPPoolMod),
    armor: asFiniteNumber(s.FlatArmorMod),
    mr: asFiniteNumber(s.FlatSpellBlockMod),
    attackSpeed: asFiniteNumber(s.PercentAttackSpeedMod),
    crit: asFiniteNumber(s.FlatCritChanceMod),
    lethality,
    abilityHaste,
    lifeSteal: asFiniteNumber(s.PercentLifeStealMod),
    moveSpeed: asFiniteNumber(s.FlatMovementSpeedMod),
  };
}

/**
 * Builds an empty `StaticDataStore` for initialization before data is loaded.
 */
export function createEmptyStaticDataStore(
  patchVersion = "0.0.0",
): StaticDataStore {
  return {
    patchVersion,
    championsById: new Map(),
    championsByKey: new Map(),
    championsByNameZh: new Map(),
    itemsById: new Map(),
    runesById: new Map(),
    runeStylesById: new Map(),
    spellsById: new Map(),
  };
}

/**
 * Pure parser converting raw DDragon JSON payloads into a `StaticDataStore`.
 */
export function parseDdragonStaticData(
  patch: string,
  raw: DDragonRawBundle,
): StaticDataStore {
  const store = createEmptyStaticDataStore(patch);

  const champFile = (raw.championJson ?? {}) as DDragonChampionFile;
  if (champFile.data && typeof champFile.data === "object") {
    for (const entry of Object.values(champFile.data)) {
      const numericId = Number(entry.key);
      if (!Number.isFinite(numericId) || !entry.id) continue;
      const lowerKey = entry.id.toLowerCase();
      const iconFile = entry.image?.full || `${entry.id}.png`;
      const champ: ChampionStatic = {
        id: numericId,
        key: lowerKey,
        nameZh: entry.name ?? entry.id,
        titleZh: entry.title ?? "",
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        iconUrl: `${DDRAGON_BASE}/cdn/${patch}/img/champion/${iconFile}`,
      };
      store.championsById.set(numericId, champ);
      store.championsByKey.set(lowerKey, champ);
      if (champ.nameZh) {
        store.championsByNameZh.set(champ.nameZh, champ);
      }
    }
  }

  const itemFile = (raw.itemJson ?? {}) as DDragonItemFile;
  if (itemFile.data && typeof itemFile.data === "object") {
    for (const [idStr, entry] of Object.entries(itemFile.data)) {
      const numericId = Number(idStr);
      if (!Number.isFinite(numericId) || !entry) continue;
      const item: ItemStatic = {
        id: numericId,
        nameZh: entry.name ?? idStr,
        plainDesc: entry.plaintext ?? "",
        goldTotal: asFiniteNumber(entry.gold?.total),
        isAramLegal: entry.maps?.["12"] === true,
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        stats: parseDdragonItemStats(entry.stats, entry.description),
        into: Array.isArray(entry.into)
          ? entry.into.map(Number).filter(Number.isFinite)
          : [],
        from: Array.isArray(entry.from)
          ? entry.from.map(Number).filter(Number.isFinite)
          : [],
        iconUrl: `${DDRAGON_BASE}/cdn/${patch}/img/item/${idStr}.png`,
      };
      store.itemsById.set(numericId, item);
    }
  }

  const runesRaw = Array.isArray(raw.runesReforgedJson)
    ? (raw.runesReforgedJson as DDragonRuneStyleEntry[])
    : [];
  for (const style of runesRaw) {
    if (typeof style.id !== "number") continue;
    const styleStatic: RuneStyleStatic = {
      id: style.id,
      key: style.key ?? String(style.id),
      nameZh: style.name ?? style.key ?? String(style.id),
      iconUrl: `${DDRAGON_BASE}/cdn/img/${style.icon}`,
    };
    store.runeStylesById.set(style.id, styleStatic);

    if (Array.isArray(style.slots)) {
      for (const slot of style.slots) {
        if (!Array.isArray(slot.runes)) continue;
        for (const rune of slot.runes) {
          if (typeof rune.id !== "number") continue;
          const runeStatic: RuneStatic = {
            id: rune.id,
            key: rune.key ?? String(rune.id),
            nameZh: rune.name ?? rune.key ?? String(rune.id),
            iconUrl: `${DDRAGON_BASE}/cdn/img/${rune.icon}`,
            styleId: style.id,
          };
          store.runesById.set(rune.id, runeStatic);
        }
      }
    }
  }

  const summonerFile = (raw.summonerJson ?? {}) as DDragonSummonerFile;
  if (summonerFile.data && typeof summonerFile.data === "object") {
    for (const entry of Object.values(summonerFile.data)) {
      const numericId = Number(entry.key);
      if (!Number.isFinite(numericId) || !entry.id) continue;
      const iconFile = entry.image?.full || `${entry.id}.png`;
      const spell: SummonerSpellStatic = {
        id: numericId,
        key: entry.id,
        nameZh: entry.name ?? entry.id,
        iconUrl: `${DDRAGON_BASE}/cdn/${patch}/img/spell/${iconFile}`,
      };
      store.spellsById.set(numericId, spell);
    }
  }

  return store;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = DDRAGON_TIMEOUT_MS): Promise<T> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`DDragon request failed (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

/**
 * Fetches the latest League of Legends patch version from DDragon.
 * Falls back to the newest locally cached patch if offline.
 */
export async function fetchLatestPatchVersion(
  baseDir = resolveBaseDir(),
): Promise<string> {
  try {
    const versions = await fetchJsonWithTimeout<string[]>(
      `${DDRAGON_BASE}/api/versions.json`,
      DDRAGON_TIMEOUT_MS,
    );
    if (Array.isArray(versions) && typeof versions[0] === "string" && versions[0]) {
      return versions[0];
    }
    throw new Error("DDragon versions.json returned empty array");
  } catch (err) {
    const cachedPatches = await listCachedPatches(baseDir);
    for (const patch of cachedPatches) {
      const champ = await readCacheJson(patch, "champion.json", undefined, baseDir);
      const item = await readCacheJson(patch, "item.json", undefined, baseDir);
      if (champ && item) {
        return patch;
      }
    }
    throw err;
  }
}

async function loadOrFetchDdragonFile<T>(
  patch: string,
  fileName: string,
  url: string,
  forceRefresh: boolean,
  baseDir: string,
): Promise<T> {
  if (!forceRefresh) {
    const cached = await readCacheJson<T>(patch, fileName, undefined, baseDir);
    if (cached !== null) {
      return cached;
    }
  }

  try {
    const data = await fetchJsonWithTimeout<T>(url, DDRAGON_TIMEOUT_MS);
    await writeCacheJson(patch, fileName, data, baseDir);
    return data;
  } catch (err) {
    const fallback = await readCacheJson<T>(patch, fileName, undefined, baseDir);
    if (fallback !== null) {
      return fallback;
    }
    throw err;
  }
}

/**
 * Loads `zh_TW` DDragon static data for the latest (or specified) patch,
 * caching `champion.json`, `item.json`, `runesReforged.json`, and `summoner.json`.
 */
export async function loadDdragonStaticData(options?: {
  forceRefresh?: boolean;
  patch?: string;
  baseDir?: string;
}): Promise<StaticDataStore> {
  const baseDir = options?.baseDir ?? resolveBaseDir();
  const forceRefresh = options?.forceRefresh ?? false;
  const patch = options?.patch ?? (await fetchLatestPatchVersion(baseDir));
  const dataBase = `${DDRAGON_BASE}/cdn/${patch}/data/zh_TW`;

  const [championJson, itemJson, runesReforgedJson, summonerJson] =
    await Promise.all([
      loadOrFetchDdragonFile(
        patch,
        "champion.json",
        `${dataBase}/champion.json`,
        forceRefresh,
        baseDir,
      ),
      loadOrFetchDdragonFile(
        patch,
        "item.json",
        `${dataBase}/item.json`,
        forceRefresh,
        baseDir,
      ),
      loadOrFetchDdragonFile(
        patch,
        "runesReforged.json",
        `${dataBase}/runesReforged.json`,
        forceRefresh,
        baseDir,
      ),
      loadOrFetchDdragonFile(
        patch,
        "summoner.json",
        `${dataBase}/summoner.json`,
        forceRefresh,
        baseDir,
      ),
    ]);

  return parseDdragonStaticData(patch, {
    championJson,
    itemJson,
    runesReforgedJson,
    summonerJson,
  });
}
