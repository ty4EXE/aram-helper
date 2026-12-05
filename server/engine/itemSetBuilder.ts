import type { ChampSelectRecommendation } from "../../shared/types.js";

export interface RiotItemSetItem {
  id: string;
  count: number;
}

export interface RiotItemSetBlock {
  type: string;
  hideIfSummonerSpell?: string;
  showIfSummonerSpell?: string;
  items: RiotItemSetItem[];
}

export interface RiotItemSet {
  uid: string;
  title: string;
  type: "custom";
  map: "HA";
  mode: "ARAM";
  priority: boolean;
  sortrank: number;
  associatedMaps: number[];
  associatedChampions: number[];
  blocks: RiotItemSetBlock[];
}

function toSetItems(ids: number[]): RiotItemSetItem[] {
  const seen = new Set<number>();
  const result: RiotItemSetItem[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({ id: String(id), count: 1 });
  }
  return result;
}

/**
 * Converts a ChampSelectRecommendation into a Riot LCU Item Set for Howling Abyss (Map 12).
 */
export function buildRiotItemSet(rec: ChampSelectRecommendation): RiotItemSet {
  const activeVariant =
    rec.variants.find((v) => v.id === rec.activeVariantId) ?? rec.variants[0];

  const starterAndBootsIds = [
    ...rec.starterItems.map((i) => i.itemId),
    ...(activeVariant ? [activeVariant.bootsId, 2003] : [2003]),
  ];

  const coreIds = rec.items.map((i) => i.itemId);

  const isAdStyle =
    activeVariant?.styleTag === "AD" || activeVariant?.styleTag === "LETHALITY";
  const isTankStyle = activeVariant?.styleTag === "TANK";

  const antiHealAndShieldIds = isAdStyle
    ? [3033, 6609, 6695]
    : isTankStyle
      ? [3075, 6609, 3165]
      : [3165, 3033, 6695];

  const penAndTankBusterIds = isAdStyle
    ? [3036, 6694, 3153, 3071]
    : isTankStyle
      ? [3068, 6664, 3075, 6653]
      : [3135, 3137, 6653, 4645];

  const defenseAndSurvivalIds = isAdStyle
    ? [3156, 3091, 6333, 6673, 3143]
    : isTankStyle
      ? [2504, 4401, 3083, 6665, 3143]
      : [3157, 3102, 2504, 3040];

  return {
    uid: "aram-helper-auto",
    title: `[ARAM助手] ${rec.champion.nameZh}`,
    type: "custom",
    map: "HA",
    mode: "ARAM",
    priority: true,
    sortrank: 0,
    associatedMaps: [12],
    associatedChampions: [rec.champion.id],
    blocks: [
      {
        type: "起手裝 & 鞋子",
        items: toSetItems(starterAndBootsIds),
      },
      {
        type: "核心出裝",
        items: toSetItems(coreIds),
      },
      {
        type: "重創 & 破盾針對",
        items: toSetItems(antiHealAndShieldIds),
      },
      {
        type: "穿透 & 打坦針對",
        items: toSetItems(penAndTankBusterIds),
      },
      {
        type: "保命 & 防裝",
        items: toSetItems(defenseAndSurvivalIds),
      },
    ],
  };
}
