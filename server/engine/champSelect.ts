import type {
  AramBalanceMod,
  BenchChampionInfo,
  BuildVariant,
  ChampSelectRecommendation,
  OpggAramData,
  RecommendedItem,
  RuneStatic,
  StaticDataStore,
  SummonerSpellStatic,
} from "../../shared/types.js";
import {
  FALLBACK_ITEM_META,
  FALLBACK_RUNE_NAMES_ZH,
  FALLBACK_SPELL_META,
  FALLBACK_STYLE_NAMES_ZH,
  buildFlexVariantsForComp,
  classifyChampionRole,
  resolveChampionStatic,
} from "./flexBuilds.js";

const DEFAULT_PATCH = "16.23.1";

/**
 * Hydrates a single item ID from StaticDataStore.
 * Returns null if the item exists in StaticDataStore and is NOT Map 12 (ARAM) legal.
 * Falls back to safe Chinese metadata if the item ID is absent from StaticDataStore.
 */
export function hydrateRecommendedItem(
  itemId: number,
  staticData: StaticDataStore,
  opts: {
    slotLabel: string;
    reasonZh: string;
    isCounter?: boolean;
    isOwned?: boolean;
    isNextBuy?: boolean;
    threatTag?: string | null;
  }
): RecommendedItem | null {
  const staticItem = staticData.itemsById.get(itemId);
  if (staticItem) {
    if (!staticItem.isAramLegal) {
      return null;
    }
    return {
      itemId,
      nameZh: staticItem.nameZh,
      iconUrl: staticItem.iconUrl,
      goldTotal: staticItem.goldTotal,
      slotLabel: opts.slotLabel,
      reasonZh: opts.reasonZh,
      isCounter: opts.isCounter ?? false,
      isOwned: opts.isOwned ?? false,
      isNextBuy: opts.isNextBuy ?? false,
      threatTag: opts.threatTag ?? null,
    };
  }

  const fb = FALLBACK_ITEM_META[itemId];
  const patch = staticData.patchVersion || DEFAULT_PATCH;
  return {
    itemId,
    nameZh: fb?.nameZh ?? `道具 #${itemId}`,
    iconUrl: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/item/${itemId}.png`,
    goldTotal: fb?.goldTotal ?? 0,
    slotLabel: opts.slotLabel,
    reasonZh: opts.reasonZh,
    isCounter: opts.isCounter ?? false,
    isOwned: opts.isOwned ?? false,
    isNextBuy: opts.isNextBuy ?? false,
    threatTag: opts.threatTag ?? null,
  };
}

export function hydrateRunesAndSpells(
  variant: BuildVariant,
  staticData: StaticDataStore
): {
  runeDisplay: ChampSelectRecommendation["runeDisplay"];
  summonerSpells: SummonerSpellStatic[];
} {
  const page = variant.runePage;
  const primaryStyleNameZh = page
    ? staticData.runeStylesById.get(page.primaryStyleId)?.nameZh ??
      FALLBACK_STYLE_NAMES_ZH[page.primaryStyleId] ??
      "主系符文"
    : "主系符文";
  const subStyleNameZh = page
    ? staticData.runeStylesById.get(page.subStyleId)?.nameZh ??
      FALLBACK_STYLE_NAMES_ZH[page.subStyleId] ??
      "副系符文"
    : "副系符文";

  const perkIds = page ? [...page.primaryPerkIds, ...page.secondaryPerkIds] : [];
  const runes: RuneStatic[] = perkIds.map((id) => {
    const existing = staticData.runesById.get(id);
    if (existing) return existing;
    const fb = FALLBACK_RUNE_NAMES_ZH[id];
    return {
      id,
      key: fb?.key ?? `Rune${id}`,
      nameZh: fb?.nameZh ?? `符文 #${id}`,
      iconUrl: "",
      styleId: fb?.styleId ?? page?.primaryStyleId ?? 8000,
    };
  });

  const patch = staticData.patchVersion || DEFAULT_PATCH;
  const summonerSpells: SummonerSpellStatic[] = variant.summonerSpellIds.map((id) => {
    const existing = staticData.spellsById.get(id);
    if (existing) return existing;
    const fb = FALLBACK_SPELL_META[id];
    const key = fb?.key ?? `Summoner${id}`;
    return {
      id,
      key,
      nameZh: fb?.nameZh ?? `召喚師技能 #${id}`,
      iconUrl: fb ? `https://ddragon.leagueoflegends.com/cdn/${patch}/img/spell/${key}.png` : "",
    };
  });

  return {
    runeDisplay: {
      primaryStyleNameZh,
      subStyleNameZh,
      runes,
      statModIds: page ? [...page.statModIds] : [5008, 5008, 5001],
      rawPage: page,
    },
    summonerSpells,
  };
}

function buildBenchEntry(
  championId: number,
  staticData: StaticDataStore,
  balance: AramBalanceMod | null,
  compFitBadge: string | null,
  isSelf?: boolean
): BenchChampionInfo {
  const champ = resolveChampionStatic(championId, staticData);
  return {
    championId,
    nameZh: champ.nameZh,
    iconUrl: champ.iconUrl,
    balance,
    compFitBadge,
    ...(isSelf !== undefined ? { isSelf } : {}),
  };
}

function scoreBenchCompFit(
  benchId: number,
  teamComp: { physicalCount: number; magicCount: number; tankCount: number },
  staticData: StaticDataStore,
  balance: AramBalanceMod | null
): string | null {
  const champ = resolveChampionStatic(benchId, staticData);
  const role = classifyChampionRole(benchId, staticData, balance);

  if (
    teamComp.tankCount === 0 &&
    (role.isTank || champ.tags.includes("Tank") || champ.tags.includes("Fighter"))
  ) {
    return "補前排";
  }

  if ((teamComp.physicalCount === 0 || teamComp.magicCount >= 4) && role.isPhysical) {
    return "補物理";
  }

  if ((teamComp.magicCount === 0 || teamComp.physicalCount >= 4) && role.isMagic) {
    return "補法傷";
  }

  if (balance && (balance.dmgDealt >= 1.05 || balance.dmgTaken <= 0.92)) {
    return "版本強勢";
  }

  return null;
}

export interface ChampSelectInput {
  championId: number;
  teammateIds: number[];
  benchIds: number[];
  staticData: StaticDataStore;
  getBalance: (id: number) => AramBalanceMod | null;
  opggData: OpggAramData;
  preferredVariantId?: string | null;
  itemSetSynced?: boolean;
  itemSetSyncMessage?: string | null;
}

export function buildChampSelectRecommendation(
  input: ChampSelectInput
): ChampSelectRecommendation {
  const {
    championId,
    teammateIds,
    benchIds,
    staticData,
    getBalance,
    opggData,
    preferredVariantId = null,
    itemSetSynced = false,
    itemSetSyncMessage = null,
  } = input;

  const champion = resolveChampionStatic(championId, staticData);
  const balance = getBalance(championId);

  const { variants, teamComp } = buildFlexVariantsForComp({
    championId,
    teammateIds,
    staticData,
    getBalance,
    opggData,
  });

  const activeVariant =
    (preferredVariantId ? variants.find((v) => v.id === preferredVariantId) : undefined) ??
    variants.find((v) => v.isRecommendedPivot) ??
    variants[0];

  const starterItems: RecommendedItem[] = [];
  const seenStarterIds = new Set<number>();
  for (const id of activeVariant.starterIds) {
    if (seenStarterIds.has(id)) continue;
    const hydrated = hydrateRecommendedItem(id, staticData, {
      slotLabel: "起手",
      reasonZh: "咆哮深淵起手裝備",
    });
    if (hydrated) {
      seenStarterIds.add(id);
      starterItems.push(hydrated);
    }
  }
  if (!seenStarterIds.has(activeVariant.bootsId)) {
    const bootsItem = hydrateRecommendedItem(activeVariant.bootsId, staticData, {
      slotLabel: "鞋子",
      reasonZh: "推薦鞋履",
    });
    if (bootsItem) {
      starterItems.push(bootsItem);
    }
  }

  const items: RecommendedItem[] = [];
  const seenItemIds = new Set<number>();
  const candidateIds = [...activeVariant.coreIds, ...activeVariant.situationalIds];
  for (const id of candidateIds) {
    if (items.length >= 6) break;
    if (seenItemIds.has(id)) continue;
    const isCore = activeVariant.coreIds.includes(id);
    const hydrated = hydrateRecommendedItem(id, staticData, {
      slotLabel: isCore ? `核心 ${items.length + 1}` : `備選 ${items.length + 1}`,
      reasonZh: activeVariant.isRecommendedPivot
        ? `${activeVariant.labelZh}核心出裝`
        : "主流核心出裝",
    });
    if (hydrated) {
      seenItemIds.add(id);
      items.push(hydrated);
    }
  }

  const { runeDisplay, summonerSpells } = hydrateRunesAndSpells(activeVariant, staticData);

  const teammates: BenchChampionInfo[] = teammateIds.map((id) =>
    buildBenchEntry(id, staticData, getBalance(id), null, id === championId)
  );

  const bench: BenchChampionInfo[] = benchIds.map((id) => {
    const benchBalance = getBalance(id);
    const badge = scoreBenchCompFit(id, teamComp, staticData, benchBalance);
    return buildBenchEntry(id, staticData, benchBalance, badge, false);
  });

  return {
    champion,
    balance,
    winRate: opggData.isFallback ? null : opggData.winRate,
    tier: opggData.isFallback ? null : opggData.tier,
    teamComp,
    teammates,
    bench,
    variants,
    activeVariantId: activeVariant.id,
    items,
    starterItems,
    runeDisplay,
    summonerSpells,
    skillOrder: [...activeVariant.skillOrder],
    itemSetSynced,
    itemSetSyncMessage,
  };
}
