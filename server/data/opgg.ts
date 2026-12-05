import type {
  OpggAramData,
  OpggBuildEntry,
  OpggMayhemAugmentStat,
  OpggRunePage,
  OpggSkillOrderEntry,
} from "../../shared/types.js";
import { readCacheJson, resolveBaseDir, writeCacheJson } from "./cache.js";

const OPGG_TIMEOUT_MS = 8_000;
const OPGG_USER_AGENT = "Mozilla/5.0";
export const OPGG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map(Number).filter(Number.isFinite);
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function parseBuildEntries(rawList: unknown): OpggBuildEntry[] {
  if (!Array.isArray(rawList)) return [];
  const entries: OpggBuildEntry[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const ids = asNumberArray(obj.ids);
    if (ids.length === 0) continue;
    entries.push({
      ids,
      play: asNumber(obj.play),
      win: asNumber(obj.win),
      pickRate: asNumber(obj.pick_rate),
    });
  }
  return entries;
}

function parseRunePages(rawList: unknown): OpggRunePage[] {
  if (!Array.isArray(rawList)) return [];
  const pages: OpggRunePage[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const primaryStyleId = asNumber(obj.primary_page_id);
    const subStyleId = asNumber(obj.secondary_page_id);
    if (!primaryStyleId || !subStyleId) continue;

    const play = asNumber(obj.play);
    const win = asNumber(obj.win);
    const winRate =
      play > 0 ? win / play : asNumber(obj.win_rate, 0);

    pages.push({
      primaryStyleId,
      subStyleId,
      primaryPerkIds: asNumberArray(obj.primary_rune_ids),
      secondaryPerkIds: asNumberArray(obj.secondary_rune_ids),
      statModIds: asNumberArray(obj.stat_mod_ids),
      pickRate: asNumber(obj.pick_rate),
      winRate,
    });
  }
  return pages;
}

function parseSkillOrders(rawList: unknown): OpggSkillOrderEntry[] {
  if (!Array.isArray(rawList)) return [];
  const orders: OpggSkillOrderEntry[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const order = asStringArray(obj.order);
    if (order.length === 0) continue;

    const play = asNumber(obj.play);
    const win = asNumber(obj.win);
    const winRate =
      play > 0 ? win / play : asNumber(obj.win_rate, 0);

    orders.push({
      order,
      pickRate: asNumber(obj.pick_rate),
      winRate,
    });
  }
  return orders;
}

/**
 * Builds a safe fallback `OpggAramData` payload when the OP.GG API is unreachable or empty.
 */
export function buildFallbackOpggData(championId: number): OpggAramData {
  return {
    championId,
    patch: "",
    winRate: 0.5,
    pickRate: 0,
    tier: null,
    starterItems: [],
    boots: [],
    coreItems: [],
    lastItems: [],
    runes: [],
    skillOrders: [],
    summonerSpells: [],
    isFallback: true,
  };
}

/**
 * Pure parser mapping OP.GG's ARAM champion endpoint response into `OpggAramData`.
 * Returns `buildFallbackOpggData(championId)` when payload is missing or empty.
 */
export function parseOpggAramResponse(
  championId: number,
  raw: unknown,
): OpggAramData {
  if (!raw || typeof raw !== "object") {
    return buildFallbackOpggData(championId);
  }

  const root = raw as Record<string, unknown>;
  const data = root.data;
  if (!data || typeof data !== "object") {
    return buildFallbackOpggData(championId);
  }

  const d = data as Record<string, unknown>;
  const meta =
    root.meta && typeof root.meta === "object"
      ? (root.meta as Record<string, unknown>)
      : {};

  const summary =
    d.summary && typeof d.summary === "object"
      ? (d.summary as Record<string, unknown>)
      : null;
  const avgStats =
    summary?.average_stats && typeof summary.average_stats === "object"
      ? (summary.average_stats as Record<string, unknown>)
      : null;
  const tierData =
    avgStats?.tier_data && typeof avgStats.tier_data === "object"
      ? (avgStats.tier_data as Record<string, unknown>)
      : null;

  const starterItems = parseBuildEntries(d.starter_items);
  const boots = parseBuildEntries(d.boots);
  const coreItems = parseBuildEntries(d.core_items);
  const lastItems = parseBuildEntries(d.last_items);
  const runes = parseRunePages(d.runes);
  const skillOrders = parseSkillOrders(d.skills);
  const summonerSpells = parseBuildEntries(d.summoner_spells);

  const hasAnyData =
    avgStats !== null ||
    starterItems.length > 0 ||
    boots.length > 0 ||
    coreItems.length > 0 ||
    lastItems.length > 0 ||
    runes.length > 0 ||
    skillOrders.length > 0 ||
    summonerSpells.length > 0;

  if (!hasAnyData) {
    return buildFallbackOpggData(championId);
  }

  const tier =
    typeof avgStats?.tier === "number"
      ? avgStats.tier
      : typeof tierData?.tier === "number"
        ? tierData.tier
        : null;

  return {
    championId,
    patch: typeof meta.version === "string" ? meta.version : "",
    winRate: asNumber(avgStats?.win_rate, 0.5),
    pickRate: asNumber(avgStats?.pick_rate, 0),
    tier,
    starterItems,
    boots,
    coreItems,
    lastItems,
    runes,
    skillOrders,
    summonerSpells,
    isFallback: false,
  };
}

/**
 * Fetches or reads from 24h cache OP.GG ARAM build data for a champion.
 * Falls back gracefully to stale cache or `buildFallbackOpggData` on failure.
 */
export async function loadOpggAramData(options: {
  championId: number;
  patch: string;
  forceRefresh?: boolean;
  baseDir?: string;
}): Promise<OpggAramData> {
  const { championId, patch } = options;
  const baseDir = options.baseDir ?? resolveBaseDir();
  const forceRefresh = options.forceRefresh ?? false;
  const cacheName = `opgg_aram_${championId}.json`;

  if (!forceRefresh) {
    const cached = await readCacheJson<OpggAramData>(
      patch,
      cacheName,
      OPGG_CACHE_TTL_MS,
      baseDir,
    );
    if (cached && !cached.isFallback) {
      return cached;
    }
  }

  const url = `https://lol-api-champion.op.gg/api/global/champions/aram/${championId}/none`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": OPGG_USER_AGENT },
      signal: AbortSignal.timeout(OPGG_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`OP.GG API failed (${response.status})`);
    }
    const raw: unknown = await response.json();
    const parsed = parseOpggAramResponse(championId, raw);
    if (!parsed.isFallback) {
      await writeCacheJson(patch, cacheName, parsed, baseDir);
      return parsed;
    }
    const stale = await readCacheJson<OpggAramData>(
      patch,
      cacheName,
      undefined,
      baseDir,
    );
    return stale && !stale.isFallback ? stale : parsed;
  } catch {
    const stale = await readCacheJson<OpggAramData>(
      patch,
      cacheName,
      undefined,
      baseDir,
    );
    if (stale && !stale.isFallback) {
      return stale;
    }
    return buildFallbackOpggData(championId);
  }
}

function extractBalancedJsonArray(text: string, openBracketIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = openBracketIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }

    if (ch === "\"") {
      inString = true;
    } else if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        return text.slice(openBracketIndex, i + 1);
      }
    }
  }
  return null;
}

/**
 * Extracts per-champion ARAM: Mayhem augment stats (`tier`, `performance`, `popular`)
 * from OP.GG's Next.js SSR payload on `/zh-tw/lol/modes/aram-mayhem/<slug>/augments`.
 */
export function parseOpggMayhemAugmentsHtml(html: string): OpggMayhemAugmentStat[] {
  if (!html || typeof html !== "string") return [];

  const pushRegex = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match: RegExpExecArray | null;
  while ((match = pushRegex.exec(html)) !== null) {
    const encoded = match[1];
    if (!encoded.includes("performance") || !encoded.includes("popular")) {
      continue;
    }

    let decoded = "";
    try {
      decoded = JSON.parse(`"${encoded}"`) as string;
    } catch {
      continue;
    }

    const markerIdx = decoded.indexOf("\"data\":[");
    if (markerIdx < 0) continue;
    const arrayStart = markerIdx + "\"data\":".length;
    const arrayText = extractBalancedJsonArray(decoded, arrayStart);
    if (!arrayText) continue;

    try {
      const rows = JSON.parse(arrayText) as unknown;
      if (!Array.isArray(rows)) continue;

      const parsed: OpggMayhemAugmentStat[] = [];
      for (const item of rows) {
        if (!item || typeof item !== "object") continue;
        const obj = item as Record<string, unknown>;
        const id = asNumber(obj.id, 0);
        if (!id) continue;
        const tier = asNumber(obj.tier, 5);
        const performance = asNumber(obj.performance, 0);
        const popular = asNumber(obj.popular, 0);
        const apiName = typeof obj.key === "string" ? obj.key.trim() : "";
        const nameZh = typeof obj.name === "string" ? obj.name.trim() : "";
        if (!apiName && !nameZh) continue;

        parsed.push({
          id,
          apiName: apiName || `Augment_${id}`,
          nameZh: nameZh || apiName,
          tier,
          performance,
          popular,
        });
      }

      if (parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Try next chunk if any
    }
  }

  return [];
}

/**
 * Fetches or reads from 24h cache OP.GG ARAM: Mayhem augment win/tier/pick stats
 * for a given champion key (e.g., `"Kaisa"`, `"Yasuo"`, `"MonkeyKing"`).
 */
export async function loadOpggMayhemAugments(options: {
  championId: number;
  championKey: string;
  patch: string;
  forceRefresh?: boolean;
  baseDir?: string;
}): Promise<OpggMayhemAugmentStat[]> {
  const { championId, championKey, patch } = options;
  const slug = championKey.trim().toLowerCase();
  if (!slug) return [];

  const baseDir = options.baseDir ?? resolveBaseDir();
  const forceRefresh = options.forceRefresh ?? false;
  const cacheName = `opgg_mayhem_augments_${championId}.json`;

  if (!forceRefresh) {
    const cached = await readCacheJson<OpggMayhemAugmentStat[]>(
      patch,
      cacheName,
      OPGG_CACHE_TTL_MS,
      baseDir,
    );
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }
  }

  const url = `https://op.gg/zh-tw/lol/modes/aram-mayhem/${encodeURIComponent(slug)}/augments`;
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": OPGG_USER_AGENT,
        "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(OPGG_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`OP.GG Mayhem augments HTTP ${response.status}`);
    }
    const html = await response.text();
    const parsed = parseOpggMayhemAugmentsHtml(html);
    if (parsed.length > 0) {
      await writeCacheJson(patch, cacheName, parsed, baseDir);
      return parsed;
    }
  } catch {
    // Fall through to stale cache
  }

  const stale = await readCacheJson<OpggMayhemAugmentStat[]>(
    patch,
    cacheName,
    undefined,
    baseDir,
  );
  return Array.isArray(stale) ? stale : [];
}
