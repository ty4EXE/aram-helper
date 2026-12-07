import type {
  AramBalanceMod,
  ChampSelectRecommendation,
  InGameRecommendation,
  OpggAramData,
  StaticDataStore,
} from "../../shared/types.js";
import { buildChampSelectRecommendation } from "./champSelect.js";
import { buildInGameRecommendation } from "./matchup.js";

export type MaybeAsyncOpggGetter = (
  championId: number
) => OpggAramData | Promise<OpggAramData>;

const SIMULATOR_FALLBACK_BALANCES: Record<number, AramBalanceMod> = {
  145: {
    championId: 145,
    dmgDealt: 1.0,
    dmgTaken: 1.0,
    healing: 1.0,
    shielding: 1.0,
    abilityHaste: 0,
    tenacity: 0,
    energyRegen: 1.0,
    attackSpeed: 1.0,
    heroTypes: ["Marksman"],
    adaptiveType: "Physical",
    rangeType: "Ranged",
  },
  84: {
    championId: 84,
    dmgDealt: 1.05,
    dmgTaken: 0.9,
    healing: 1.0,
    shielding: 1.0,
    abilityHaste: 0,
    tenacity: 1.2,
    energyRegen: 1.2,
    attackSpeed: 1.0,
    heroTypes: ["Assassin"],
    adaptiveType: "Magic",
    rangeType: "Melee",
  },
  37: {
    championId: 37,
    dmgDealt: 1.0,
    dmgTaken: 1.05,
    healing: 0.85,
    shielding: 0.85,
    abilityHaste: -10,
    tenacity: 0,
    energyRegen: 1.0,
    attackSpeed: 1.0,
    heroTypes: ["Support", "Mage"],
    adaptiveType: "Magic",
    rangeType: "Ranged",
  },
};

function makeDefaultSimulatedOpgg(championId: number): OpggAramData {
  return {
    championId,
    patch: "16.23.1",
    winRate: 0.518,
    pickRate: 0.142,
    tier: 1,
    starterItems: [{ ids: [3112, 3070], play: 1000, win: 520, pickRate: 0.45 }],
    boots: [{ ids: [3020], play: 1000, win: 518, pickRate: 0.55 }],
    coreItems: [{ ids: [3118, 3042, 4645], play: 1000, win: 525, pickRate: 0.42 }],
    lastItems: [
      { ids: [3089], play: 800, win: 430, pickRate: 0.35 },
      { ids: [3135], play: 600, win: 330, pickRate: 0.25 },
      { ids: [3102], play: 400, win: 215, pickRate: 0.15 },
    ],
    runes: [
      {
        primaryStyleId: 8100,
        subStyleId: 8000,
        primaryPerkIds: [8128, 8143, 8140, 8106],
        secondaryPerkIds: [8009, 8014],
        statModIds: [5008, 5008, 5001],
        pickRate: 0.62,
        winRate: 0.522,
      },
    ],
    skillOrders: [{ order: ["Q", "W", "E"], pickRate: 0.65, winRate: 0.52 }],
    summonerSpells: [{ ids: [4, 21], play: 1000, win: 520, pickRate: 0.72 }],
    isFallback: false,
  };
}

async function resolveOpggSafely(
  championId: number,
  getOpgg?: MaybeAsyncOpggGetter
): Promise<OpggAramData> {
  if (!getOpgg) {
    return makeDefaultSimulatedOpgg(championId);
  }
  try {
    const data = await Promise.resolve(getOpgg(championId));
    if (data && !data.isFallback && data.coreItems.length > 0) {
      return data;
    }
    return makeDefaultSimulatedOpgg(championId);
  } catch {
    return makeDefaultSimulatedOpgg(championId);
  }
}

function wrapBalanceGetter(
  getBalance: (id: number) => AramBalanceMod | null
): (id: number) => AramBalanceMod | null {
  return (id: number) => getBalance(id) ?? SIMULATOR_FALLBACK_BALANCES[id] ?? null;
}

/**
 * Simulated Champ Select scenario:
 * 4-AP team (Ahri 103, Lux 99, Syndra 134, Seraphine 147) + player Kai'Sa 145
 * Bench: Nautilus 111, Akali 84, Sona 37
 */
export async function getSimulatedChampSelect(
  staticData: StaticDataStore,
  getBalance: (id: number) => AramBalanceMod | null,
  getOpgg?: MaybeAsyncOpggGetter,
  preferredVariantId?: string | null
): Promise<ChampSelectRecommendation> {
  const opggData = await resolveOpggSafely(145, getOpgg);
  return buildChampSelectRecommendation({
    championId: 145,
    teammateIds: [103, 99, 134, 147],
    benchIds: [111, 84, 37],
    staticData,
    getBalance: wrapBalanceGetter(getBalance),
    opggData,
    preferredVariantId: preferredVariantId ?? null,
    itemSetSynced: true,
    itemSetSyncMessage: "模擬模式：已自動生成 [ARAM助手] 凱莎 裝備頁",
  });
}

/**
 * Simulated In-Game scenario:
 * Player Kai'Sa 145 with Kraken Slayer (6672) & Berserker's Greaves (3006) + 1450g
 * vs AP Malphite (54), Soraka (16), Aatrox (266), Jinx (222), Lux (99)
 */
export async function getSimulatedInGame(
  staticData: StaticDataStore,
  getBalance: (id: number) => AramBalanceMod | null,
  getOpgg?: MaybeAsyncOpggGetter,
  preferredVariantId?: string | null,
  activeQuestIds?: string[]
): Promise<InGameRecommendation> {
  const opggData = await resolveOpggSafely(145, getOpgg);
  return buildInGameRecommendation({
    championId: 145,
    currentGold: 1450,
    ownedItemIds: [6672, 3006],
    allyIds: [103, 99, 134, 147],
    enemies: [
      { championId: 54, purchasedItemIds: [3118, 4645] },
      { championId: 16, purchasedItemIds: [6617] },
      { championId: 266, purchasedItemIds: [6610] },
      { championId: 222, purchasedItemIds: [6672] },
      { championId: 99, purchasedItemIds: [6655] },
    ],
    gameTimeSec: 720,
    staticData,
    getBalance: wrapBalanceGetter(getBalance),
    opggData,
    preferredVariantId: preferredVariantId ?? null,
    activeQuestIds: activeQuestIds ?? [],
  });
}
