import type { AramAugmentStatic, AugmentRarity } from "../../shared/types.js";
import { readCacheJson, resolveBaseDir, writeCacheJson } from "./cache.js";

export const CHERRY_AUGMENTS_URL =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/zh_tw/v1/cherry-augments.json";
export const ARENA_ZH_TW_URL =
  "https://raw.communitydragon.org/latest/cdragon/arena/zh_tw.json";
const CDRAGON_ASSET_BASE =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/";

export const AUGMENTS_CACHE_FILE = "aram_augments.json";
export const AUGMENTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface RawCherryAugment {
  id?: unknown;
  augmentNameId?: unknown;
  nameTRA?: unknown;
  simpleNameTRA?: unknown;
  summaryDescription?: unknown;
  augmentSmallIconPath?: unknown;
  augmentLargeIconPath?: unknown;
  rarity?: unknown;
  augmentDisplayTags?: unknown;
}

interface RawArenaAugment {
  id?: unknown;
  apiName?: unknown;
  name?: unknown;
  desc?: unknown;
}

interface RawArenaFile {
  augments?: unknown;
}

export function normalizeCdragonAssetUrl(rawPath: unknown): string {
  if (typeof rawPath !== "string" || !rawPath.trim()) return "";
  const trimmed = rawPath.trim();
  const stripped = trimmed.replace(/^\/?lol-game-data\/assets\/(?:assets\/)?/i, "");
  return `${CDRAGON_ASSET_BASE}${stripped.toLowerCase()}`;
}

export function cleanAugmentDescription(rawDesc: unknown): string {
  if (typeof rawDesc !== "string") return "";
  return rawDesc
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/@[^@]+@/g, "?")
    .replace(/\s+/g, " ")
    .trim();
}

function mapRarity(raw: unknown): AugmentRarity {
  const s = typeof raw === "string" ? raw.toLowerCase() : "";
  if (s.includes("prismatic")) return "Prismatic";
  if (s.includes("gold")) return "Gold";
  return "Silver";
}

function stripAramPrefix(apiName: string): string {
  return apiName.replace(/^ARAM_/i, "").toLowerCase();
}

export function parseCherryAndArenaAugments(
  cherryRaw: unknown,
  arenaRaw?: unknown
): AramAugmentStatic[] {
  const cherryList = Array.isArray(cherryRaw)
    ? (cherryRaw as RawCherryAugment[])
    : [];

  const arenaFile =
    arenaRaw && typeof arenaRaw === "object"
      ? (arenaRaw as RawArenaFile)
      : {};
  const arenaList = Array.isArray(arenaFile.augments)
    ? (arenaFile.augments as RawArenaAugment[])
    : [];

  const arenaByApi = new Map<string, RawArenaAugment>();
  const arenaByName = new Map<string, RawArenaAugment>();
  for (const a of arenaList) {
    if (!a || typeof a !== "object") continue;
    if (typeof a.apiName === "string" && a.apiName.trim()) {
      arenaByApi.set(a.apiName.trim().toLowerCase(), a);
    }
    if (typeof a.name === "string" && a.name.trim()) {
      arenaByName.set(a.name.trim(), a);
    }
  }

  const parsed: AramAugmentStatic[] = [];
  const seenIds = new Set<number>();

  for (const entry of cherryList) {
    if (!entry || typeof entry !== "object") continue;
    const id = typeof entry.id === "number" ? entry.id : 0;
    if (!id || seenIds.has(id)) continue;

    const apiName =
      typeof entry.augmentNameId === "string" ? entry.augmentNameId.trim() : "";
    const nameZh =
      typeof entry.nameTRA === "string" && entry.nameTRA.trim()
        ? entry.nameTRA.trim()
        : typeof entry.simpleNameTRA === "string"
          ? entry.simpleNameTRA.trim()
          : "";
    if (!nameZh) continue;

    seenIds.add(id);
    const isAramNative = apiName.toUpperCase().startsWith("ARAM_");
    const strippedApi = stripAramPrefix(apiName);
    const arenaMatch =
      arenaByApi.get(strippedApi) ?? arenaByName.get(nameZh) ?? null;

    const summary = cleanAugmentDescription(entry.summaryDescription);
    const arenaDesc = arenaMatch ? cleanAugmentDescription(arenaMatch.desc) : "";
    const descZh = summary || arenaDesc;

    const tags = Array.isArray(entry.augmentDisplayTags)
      ? entry.augmentDisplayTags.filter((t): t is string => typeof t === "string")
      : [];

    parsed.push({
      id,
      apiName: apiName || `Augment_${id}`,
      nameZh,
      descZh,
      rarity: mapRarity(entry.rarity),
      tags,
      iconUrl: normalizeCdragonAssetUrl(
        entry.augmentSmallIconPath ?? entry.augmentLargeIconPath
      ),
      isAramNative,
    });
  }

  // Sort native ARAM augments first, then by id
  parsed.sort((a, b) => {
    if (a.isAramNative !== b.isAramNative) return a.isAramNative ? -1 : 1;
    return a.id - b.id;
  });

  return parsed;
}

export const FALLBACK_ARAM_AUGMENTS: AramAugmentStatic[] = [
  {
    id: 1205,
    apiName: "ARAM_ADAPt",
    nameZh: "靈活轉換",
    descZh: "將所有額外物理攻擊轉換為魔法攻擊，並獲得15%額外魔法攻擊。",
    rarity: "Silver",
    tags: ["kGeneral"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/adapt_small.png`,
    isAramNative: true,
  },
  {
    id: 1141,
    apiName: "ARAM_AllForYou",
    nameZh: "全部都給你",
    descZh: "對友軍施加的治療與護盾效果提升30%。",
    rarity: "Gold",
    tags: ["kResilience", "kAlly"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/allforyou_small.png`,
    isAramNative: true,
  },
  {
    id: 1002,
    apiName: "ARAM_ApexInventor",
    nameZh: "頂尖發明家",
    descZh: "獲得100道具技能疾速，大幅縮短裝備主動與被動冷卻時間。",
    rarity: "Gold",
    tags: ["kSpeed", "kUtility"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/apexinventor_small.png`,
    isAramNative: true,
  },
  {
    id: 1048,
    apiName: "ARAM_JeweledGauntlet",
    nameZh: "寶石手套",
    descZh: "你的技能可以造成暴擊，造成額外魔法與技能暴擊傷害。",
    rarity: "Prismatic",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/jeweledgauntlet_small.png`,
    isAramNative: true,
  },
  {
    id: 1058,
    apiName: "ARAM_MysticPunch",
    nameZh: "祕術拳擊",
    descZh: "你的普攻在命中時減少基礎技能剩餘冷卻時間。",
    rarity: "Prismatic",
    tags: ["kDamage", "kSpeed"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/mysticpunch_small.png`,
    isAramNative: true,
  },
  {
    id: 1041,
    apiName: "ARAM_Goliath",
    nameZh: "巨人",
    descZh: "體型變大並獲得35%額外最大生命與15%適性之力。",
    rarity: "Prismatic",
    tags: ["kResilience", "kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/goliath_small.png`,
    isAramNative: true,
  },
  {
    id: 1094,
    apiName: "ARAM_SymphonyOfWar",
    nameZh: "戰爭交響曲",
    descZh: "同時獲得致命節奏與征服者基石符文效果。",
    rarity: "Prismatic",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/symphonyofwar_small.png`,
    isAramNative: true,
  },
  {
    id: 1097,
    apiName: "ARAM_TapDancer",
    nameZh: "踢踏舞者",
    descZh: "普攻疊加額外跑速，並將部分額外跑速轉換為攻速。",
    rarity: "Prismatic",
    tags: ["kSpeed", "kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/tapdancer_small.png`,
    isAramNative: true,
  },
  {
    id: 1045,
    apiName: "ARAM_InfernalConduit",
    nameZh: "煉獄使者",
    descZh: "技能造成無限疊加的燃燒傷害，每次燃燒降低基礎技能冷卻。",
    rarity: "Prismatic",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/infernalconduit_small.png`,
    isAramNative: true,
  },
  {
    id: 1133,
    apiName: "ARAM_MagicMissile",
    nameZh: "魔法導彈",
    descZh: "技能遠距離命中敵方英雄時發射追蹤飛彈造成額外真實傷害。",
    rarity: "Gold",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/magicmissile_small.png`,
    isAramNative: true,
  },
  {
    id: 1043,
    apiName: "ARAM_GiantSlayer",
    nameZh: "巨人殺手",
    descZh: "體型縮小並對最大生命值高於你的敵人造成額外傷害。",
    rarity: "Prismatic",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/giantslayer_small.png`,
    isAramNative: true,
  },
  {
    id: 1020,
    apiName: "ARAM_CourageOfTheColossus",
    nameZh: "巨像的勇氣",
    descZh: "定身敵方英雄時獲得基於最大生命的護盾。",
    rarity: "Silver",
    tags: ["kResilience"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/courageofthecolossus_small.png`,
    isAramNative: true,
  },
  {
    id: 1034,
    apiName: "ARAM_Executioner",
    nameZh: "劊子手",
    descZh: "對生命低於一定比例的敵人造成額外傷害，擊殺重置基礎技能冷卻。",
    rarity: "Silver",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/executioner_small.png`,
    isAramNative: true,
  },
  {
    id: 1107,
    apiName: "ARAM_TwiceThrice",
    nameZh: "二次三次",
    descZh: "每第三次普攻會額外觸發一次命中效果。",
    rarity: "Gold",
    tags: ["kDamage"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/twicethrice_small.png`,
    isAramNative: true,
  },
  {
    id: 1085,
    apiName: "ARAM_ScopedWeapons",
    nameZh: "瞄準鏡武器",
    descZh: "獲得額外普攻距離（近戰加成更高）。",
    rarity: "Silver",
    tags: ["kDamage", "kUtility"],
    iconUrl: `${CDRAGON_ASSET_BASE}ux/cherry/augments/icons/scopedweapons_small.png`,
    isAramNative: true,
  },
];

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "AramHelper/0.1" },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} for ${url}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadAramAugments(options: {
  patch: string;
  forceRefresh?: boolean;
  baseDir?: string;
}): Promise<AramAugmentStatic[]> {
  const { patch, forceRefresh = false, baseDir = resolveBaseDir() } = options;

  if (!forceRefresh) {
    const cached = await readCacheJson<AramAugmentStatic[]>(
      patch,
      AUGMENTS_CACHE_FILE,
      AUGMENTS_CACHE_TTL_MS,
      baseDir
    );
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }
  }

  try {
    const [cherryRes, arenaRes] = await Promise.allSettled([
      fetchJsonWithTimeout(CHERRY_AUGMENTS_URL, 10000),
      fetchJsonWithTimeout(ARENA_ZH_TW_URL, 10000),
    ]);

    if (cherryRes.status === "fulfilled") {
      const arenaRaw = arenaRes.status === "fulfilled" ? arenaRes.value : undefined;
      const parsed = parseCherryAndArenaAugments(cherryRes.value, arenaRaw);
      if (parsed.length > 0) {
        await writeCacheJson(patch, AUGMENTS_CACHE_FILE, parsed, baseDir).catch(
          () => undefined
        );
        return parsed;
      }
    }
  } catch {
    // Fall through to stale cache or fallback
  }

  const stale = await readCacheJson<AramAugmentStatic[]>(
    patch,
    AUGMENTS_CACHE_FILE,
    undefined,
    baseDir
  );
  if (Array.isArray(stale) && stale.length > 0) {
    return stale;
  }

  return [...FALLBACK_ARAM_AUGMENTS];
}
