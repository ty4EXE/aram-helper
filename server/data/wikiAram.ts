import type { AramBalanceMod } from "../../shared/types.js";
import { readCacheJson, resolveBaseDir, writeCacheJson } from "./cache.js";

const WIKI_API_URL =
  "https://wiki.leagueoflegends.com/en-us/api.php?action=query&titles=Module:ChampionData/data&prop=revisions&rvprop=content&format=json";
const WIKI_USER_AGENT = "AramHelper/0.1";
const WIKI_TIMEOUT_MS = 15_000;
export const WIKI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const WIKI_CACHE_FILE = "wiki_aram_balance.json";

interface WikiRevision {
  "*"?: string;
  slots?: { main?: { "*"?: string } };
}

interface WikiPage {
  revisions?: WikiRevision[];
}

interface WikiApiResponse {
  query?: {
    pages?: Record<string, WikiPage>;
  };
}

/**
 * Finds the matching closing `}` for the `{` at `openBraceIdx`,
 * skipping Lua string literals (`"..."`, `'...'`) and comments (`-- ...`).
 */
function findMatchingBrace(text: string, openBraceIdx: number): number {
  let depth = 0;
  let i = openBraceIdx;
  const len = text.length;

  while (i < len) {
    const ch = text[i];

    // Lua line or block comment
    if (ch === "-" && text[i + 1] === "-") {
      if (text[i + 2] === "[" && text[i + 3] === "[") {
        const endBlock = text.indexOf("]]", i + 4);
        i = endBlock === -1 ? len : endBlock + 2;
      } else {
        const endLine = text.indexOf("\n", i + 2);
        i = endLine === -1 ? len : endLine + 1;
      }
      continue;
    }

    // Quoted string
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < len) {
        if (text[i] === "\\") {
          i += 2;
          continue;
        }
        if (text[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return i;
      }
    }
    i++;
  }

  return -1;
}

/**
 * Iterates top-level `["ChampionName"] = { ... }` blocks inside the root `return { ... }` Lua table.
 */
function extractChampionBlocks(luaText: string): string[] {
  const returnMatch = /\breturn\s*\{/.exec(luaText);
  const rootStart = returnMatch
    ? returnMatch.index + returnMatch[0].length - 1
    : luaText.indexOf("{");
  if (rootStart === -1) return [];

  const rootEnd = findMatchingBrace(luaText, rootStart);
  if (rootEnd === -1) return [];

  const blocks: string[] = [];
  let i = rootStart + 1;

  while (i < rootEnd) {
    const ch = luaText[i];

    if (ch === "-" && luaText[i + 1] === "-") {
      if (luaText[i + 2] === "[" && luaText[i + 3] === "[") {
        const endBlock = luaText.indexOf("]]", i + 4);
        i = endBlock === -1 ? rootEnd : endBlock + 2;
      } else {
        const endLine = luaText.indexOf("\n", i + 2);
        i = endLine === -1 ? rootEnd : endLine + 1;
      }
      continue;
    }

    if (ch === "[") {
      const slice = luaText.slice(i, rootEnd);
      const headerMatch = /^\[\s*["'][^"']+["']\s*\]\s*=\s*\{/.exec(slice);
      if (headerMatch) {
        const openBraceIdx = i + headerMatch[0].length - 1;
        const closeBraceIdx = findMatchingBrace(luaText, openBraceIdx);
        if (closeBraceIdx !== -1 && closeBraceIdx < rootEnd) {
          blocks.push(luaText.slice(openBraceIdx + 1, closeBraceIdx));
          i = closeBraceIdx + 1;
          continue;
        }
      }
    }

    i++;
  }

  return blocks;
}

function extractNumberField(block: string, key: string): number | undefined {
  const regex = new RegExp(
    `\\["${key}"\\]\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`,
  );
  const match = regex.exec(block);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : undefined;
}

function extractStringField(block: string, key: string): string {
  const regex = new RegExp(`\\["${key}"\\]\\s*=\\s*["']([^"']*)["']`);
  const match = regex.exec(block);
  return match ? match[1] : "";
}

function extractHeroTypes(block: string): string[] {
  const arrayMatch = /\["herotype"\]\s*=\s*\{([^}]*)\}/.exec(block);
  if (arrayMatch) {
    const items: string[] = [];
    for (const m of arrayMatch[1].matchAll(/["']([^"']+)["']/g)) {
      items.push(m[1]);
    }
    return items;
  }

  const single = extractStringField(block, "herotype");
  return single ? [single] : [];
}

function extractNestedBlock(block: string, key: string): string | null {
  const regex = new RegExp(`\\["${key}"\\]\\s*=\\s*\\{`);
  const match = regex.exec(block);
  if (!match) return null;
  const openIdx = match.index + match[0].length - 1;
  const closeIdx = findMatchingBrace(block, openIdx);
  if (closeIdx === -1) return null;
  return block.slice(openIdx + 1, closeIdx);
}

/**
 * Pure parser that extracts ARAM balance modifiers per champion ID from
 * the League of Legends Wiki `Module:ChampionData/data` Lua source.
 */
export function parseWikiChampionDataLua(
  luaText: string,
): Map<number, AramBalanceMod> {
  const result = new Map<number, AramBalanceMod>();
  if (!luaText || typeof luaText !== "string") {
    return result;
  }

  const championBlocks = extractChampionBlocks(luaText);
  for (const block of championBlocks) {
    const championId = extractNumberField(block, "id");
    if (championId === undefined) continue;

    const adaptiveType = extractStringField(block, "adaptivetype");
    const rangeType = extractStringField(block, "rangetype");
    const heroTypes = extractHeroTypes(block);
    const aramBlock = extractNestedBlock(block, "aram") ?? "";

    const dmgDealt = extractNumberField(aramBlock, "dmg_dealt") ?? 1.0;
    const dmgTaken = extractNumberField(aramBlock, "dmg_taken") ?? 1.0;
    const healing = extractNumberField(aramBlock, "healing") ?? 1.0;
    const shielding = extractNumberField(aramBlock, "shielding") ?? 1.0;
    const abilityHaste = extractNumberField(aramBlock, "ability_haste") ?? 0;
    const tenacity = extractNumberField(aramBlock, "tenacity") ?? 1.0;
    const energyRegen = extractNumberField(aramBlock, "energyregen_mod") ?? 1.0;
    const attackSpeed =
      extractNumberField(aramBlock, "as_mod") ??
      extractNumberField(aramBlock, "total_as") ??
      1.0;

    result.set(championId, {
      championId,
      dmgDealt,
      dmgTaken,
      healing,
      shielding,
      abilityHaste,
      tenacity,
      energyRegen,
      attackSpeed,
      heroTypes,
      adaptiveType,
      rangeType,
    });
  }

  return result;
}

/**
 * Extracts the Lua text from a MediaWiki `action=query&prop=revisions` JSON payload.
 */
export function extractWikiLuaFromApiJson(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const pages = (raw as WikiApiResponse).query?.pages;
  if (!pages || typeof pages !== "object") return null;

  for (const page of Object.values(pages)) {
    const rev = page?.revisions?.[0];
    if (!rev) continue;
    const content = rev["*"] ?? rev.slots?.main?.["*"];
    if (typeof content === "string" && content.length > 0) {
      return content;
    }
  }
  return null;
}

function listToBalanceMap(entries: AramBalanceMod[]): Map<number, AramBalanceMod> {
  const map = new Map<number, AramBalanceMod>();
  for (const entry of entries) {
    if (typeof entry?.championId === "number") {
      map.set(entry.championId, entry);
    }
  }
  return map;
}

/**
 * Loads ARAM balance modifiers from patch cache (24h TTL) or fetches from the LoL Wiki API.
 * Gracefully falls back to stale cache or an empty map on network failure.
 */
export async function loadWikiAramBalance(options: {
  patch: string;
  forceRefresh?: boolean;
  baseDir?: string;
}): Promise<Map<number, AramBalanceMod>> {
  const baseDir = options.baseDir ?? resolveBaseDir();
  const forceRefresh = options.forceRefresh ?? false;

  if (!forceRefresh) {
    const cached = await readCacheJson<AramBalanceMod[]>(
      options.patch,
      WIKI_CACHE_FILE,
      WIKI_CACHE_TTL_MS,
      baseDir,
    );
    if (Array.isArray(cached) && cached.length > 0) {
      return listToBalanceMap(cached);
    }
  }

  try {
    const response = await fetch(WIKI_API_URL, {
      headers: { "User-Agent": WIKI_USER_AGENT },
      signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Wiki API failed (${response.status})`);
    }
    const json: unknown = await response.json();
    const luaText = extractWikiLuaFromApiJson(json);
    if (!luaText) {
      throw new Error("Wiki API response missing Module:ChampionData/data Lua content");
    }

    const parsed = parseWikiChampionDataLua(luaText);
    if (parsed.size > 0) {
      await writeCacheJson(
        options.patch,
        WIKI_CACHE_FILE,
        Array.from(parsed.values()),
        baseDir,
      );
    }
    return parsed;
  } catch {
    const stale = await readCacheJson<AramBalanceMod[]>(
      options.patch,
      WIKI_CACHE_FILE,
      undefined,
      baseDir,
    );
    if (Array.isArray(stale)) {
      return listToBalanceMap(stale);
    }
    return new Map();
  }
}
