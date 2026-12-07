import type {
  ActiveBuildQuest,
  AramBalanceMod,
  BuildStyleTag,
  EnemyPlayerAnalysis,
  EnemyThreatProfile,
  InGameRecommendation,
  ItemStats,
  OpggAramData,
  RecommendedItem,
  StaticDataStore,
} from "../../shared/types.js";
import { hydrateRecommendedItem } from "./champSelect.js";
import {
  buildFlexVariantsForComp,
  classifyChampionRole,
  resolveChampionStatic,
} from "./flexBuilds.js";
import { resolveActiveBuildQuests } from "./quests.js";

// Baseline champion trait sets for threat analysis
const HEALER_CHAMPS = new Set<number>([
  16,  // Soraka
  37,  // Sona
  266, // Aatrox
  8,   // Vladimir
  50,  // Swain
  36,  // DrMundo
  19,  // Warwick
  233, // Briar
  267, // Nami
  350, // Yuumi
  154, // Zac
  517, // Sylas
  9,   // Fiddlesticks
  141, // Kayn
  902, // Milio
  44,  // Taric
  888, // Renata
  147, // Seraphine
  57,  // Maokai
  420, // Illaoi
  122, // Darius
  2,   // Olaf
  48,  // Trundle
]);

const SHIELD_CHAMPS = new Set<number>([
  117, // Lulu
  40,  // Janna
  43,  // Karma
  147, // Seraphine
  427, // Ivern
  37,  // Sona
  99,  // Lux
  92,  // Riven
  82,  // Mordekaiser
  875, // Sett
  223, // TahmKench
  98,  // Shen
  111, // Nautilus
  61,  // Orianna
  412, // Thresh
  25,  // Morgana
  902, // Milio
  64,  // LeeSin
  72,  // Skarner
  799, // Ambessa
]);

const HEAVY_CC_CHAMPS = new Set<number>([
  111, // Nautilus
  89,  // Leona
  25,  // Morgana
  32,  // Amumu
  53,  // Blitzcrank
  412, // Thresh
  12,  // Alistar
  57,  // Maokai
  113, // Sejuani
  127, // Lissandra
  90,  // Malzahar
  1,   // Annie
  99,  // Lux
  45,  // Veigar
  22,  // Ashe
  518, // Neeko
  147, // Seraphine
  143, // Zyra
  526, // Rell
  201, // Braum
  154, // Zac
  85,  // Kennen
  54,  // Malphite
  98,  // Shen
  3,   // Galio
  516, // Ornn
  31,  // Cho'Gath
  9,   // Fiddlesticks
]);

const POKE_CHAMPS = new Set<number>([
  101, // Xerath
  115, // Ziggs
  99,  // Lux
  161, // VelKoz
  126, // Jayce
  110, // Varus
  76,  // Nidalee
  142, // Zoe
  81,  // Ezreal
  51,  // Caitlyn
  202, // Jhin
  42,  // Corki
  96,  // KogMaw
  910, // Hwei
  63,  // Brand
  143, // Zyra
  17,  // Teemo
  25,  // Morgana
  43,  // Karma
  21,  // MissFortune
  22,  // Ashe
  147, // Seraphine
  112, // Viktor
  268, // Azir
  4,   // TwistedFate
]);

const TANK_BRUISER_BASELINE_CHAMPS = new Set<number>([
  54,  // Malphite
  32,  // Amumu
  57,  // Maokai
  20,  // Nunu
  53,  // Blitzcrank
  75,  // Nasus
  31,  // Cho'Gath
  102, // Shyvana
  12,  // Alistar
  111, // Nautilus
  89,  // Leona
  516, // Ornn
  14,  // Sion
  113, // Sejuani
  154, // Zac
  98,  // Shen
  201, // Braum
  223, // TahmKench
  36,  // DrMundo
  3,   // Galio
  33,  // Rammus
  78,  // Poppy
  526, // Rell
  72,  // Skarner
  106, // Volibear
  79,  // Gragas
  44,  // Taric
]);

const MARKSMAN_BASELINE_CHAMPS = new Set<number>([
  145, // Kai'Sa
  110, // Varus
  21,  // MissFortune
  236, // Lucian
  96,  // KogMaw
  22,  // Ashe
  81,  // Ezreal
  29,  // Twitch
  222, // Jinx
  51,  // Caitlyn
  202, // Jhin
  67,  // Vayne
  18,  // Tristana
  15,  // Sivir
  498, // Xayah
  119, // Draven
  360, // Samira
  523, // Aphelios
  221, // Zeri
  429, // Kalista
  901, // Smolder
]);

// Fallback item stat snippets when staticData.itemsById is empty (e.g. offline simulator)
const FALLBACK_ITEM_STATS: Record<number, Partial<ItemStats>> = {
  3118: { ap: 90 },
  6657: { ap: 45, hp: 350 },
  4645: { ap: 110 },
  6655: { ap: 100 },
  6653: { ap: 70, hp: 300 },
  3089: { ap: 130 },
  3135: { ap: 95 },
  6617: { ap: 25, hp: 200 },
  6610: { ad: 40, hp: 400 },
  6672: { ad: 45, attackSpeed: 0.4 },
  3084: { hp: 900 },
  3083: { hp: 1000 },
};

const HEALING_ITEMS = new Set<number>([6617, 6620, 6610, 3153, 3072, 3065, 3107]);
const SHIELDING_ITEMS = new Set<number>([6617, 3190, 3504, 3040, 3156, 3053, 6673]);
const COMPONENT_OR_CONSUMABLE_IDS = new Set<number>([
  1001, 1004, 1006, 1011, 1018, 1026, 1027, 1028, 1029, 1031, 1033, 1036, 1037,
  1038, 1042, 1043, 1052, 1053, 1054, 1055, 1056, 1057, 1058, 2003, 2015, 2031,
  2051, 2055, 2420, 3070, 3112, 3177, 3184,
]);

// Uniqueness groups: at most ONE item per group in any 6-item build
const UNIQUENESS_GROUPS: readonly (readonly number[])[] = [
  [3036, 3033, 6694],             // %ArmorPen
  [3135, 3137],                   // %MagicPen
  [3156, 3053, 6673, 3003, 3040], // Lifeline
  [3033, 3165, 3075, 6609],       // AntiHeal
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function sumEnemyItemStats(
  itemIds: number[],
  staticData: StaticDataStore
): ItemStats {
  const total: ItemStats = {
    ap: 0,
    ad: 0,
    hp: 0,
    armor: 0,
    mr: 0,
    attackSpeed: 0,
    crit: 0,
    lethality: 0,
    abilityHaste: 0,
    lifeSteal: 0,
    moveSpeed: 0,
  };

  for (const id of itemIds) {
    const staticItem = staticData.itemsById.get(id);
    if (staticItem) {
      total.ap += staticItem.stats.ap;
      total.ad += staticItem.stats.ad;
      total.hp += staticItem.stats.hp;
      total.armor += staticItem.stats.armor;
      total.mr += staticItem.stats.mr;
      total.attackSpeed += staticItem.stats.attackSpeed;
      total.crit += staticItem.stats.crit;
      total.lethality += staticItem.stats.lethality;
      total.abilityHaste += staticItem.stats.abilityHaste;
      total.lifeSteal += staticItem.stats.lifeSteal;
      total.moveSpeed += staticItem.stats.moveSpeed;
    } else {
      const fb = FALLBACK_ITEM_STATS[id];
      if (fb) {
        total.ap += fb.ap ?? 0;
        total.ad += fb.ad ?? 0;
        total.hp += fb.hp ?? 0;
        total.armor += fb.armor ?? 0;
        total.mr += fb.mr ?? 0;
        total.attackSpeed += fb.attackSpeed ?? 0;
        total.crit += fb.crit ?? 0;
        total.lethality += fb.lethality ?? 0;
      }
    }
  }

  return total;
}

function sharesUniquenessGroup(a: number, b: number): boolean {
  for (const group of UNIQUENESS_GROUPS) {
    if (group.includes(a) && group.includes(b)) {
      return true;
    }
  }
  return false;
}

function hasItemOrVariant(
  ownedSet: Set<number>,
  itemId: number,
  ownedNames?: Set<string>,
  staticData?: StaticDataStore
): boolean {
  if (
    ownedSet.has(itemId) ||
    ownedSet.has(120000 + itemId) ||
    ownedSet.has(220000 + itemId) ||
    ownedSet.has(320000 + itemId) ||
    ownedSet.has(440000 + itemId) ||
    ownedSet.has(770000 + itemId)
  ) {
    return true;
  }
  if (ownedNames && staticData) {
    const targetName = staticData.itemsById.get(itemId)?.nameZh.trim();
    if (targetName && ownedNames.has(targetName)) {
      return true;
    }
  }
  return false;
}

function isCompletedItemOwned(
  itemId: number,
  ownedSet: Set<number>,
  staticData: StaticDataStore,
  ownedNames?: Set<string>
): boolean {
  if (!hasItemOrVariant(ownedSet, itemId, ownedNames, staticData)) return false;
  if (COMPONENT_OR_CONSUMABLE_IDS.has(itemId)) return false;
  const staticItem = staticData.itemsById.get(itemId);
  if (staticItem && staticItem.goldTotal < 1800 && staticItem.into.length > 0) {
    return false;
  }
  return true;
}

function pickFirstLegalItem(
  candidates: number[],
  staticData: StaticDataStore,
  excludedIds?: Set<number>
): number | null {
  for (const id of candidates) {
    if (excludedIds?.has(id)) continue;
    const staticItem = staticData.itemsById.get(id);
    if (staticItem && !staticItem.isAramLegal) {
      continue;
    }
    return id;
  }
  return null;
}

interface BuildSlotEntry {
  itemId: number;
  slotLabel: string;
  reasonZh: string;
  isCounter: boolean;
  threatTag: string | null;
  isQuestPinned?: boolean;
}

interface CounterSpec {
  itemId: number;
  reasonZh: string;
  threatTag: string;
}

function injectCounterItem(
  slots: BuildSlotEntry[],
  spec: CounterSpec,
  ownedSet: Set<number>,
  staticData: StaticDataStore
): void {
  // Already in build: upgrade its reason/tag to counter
  const existingIdx = slots.findIndex((s) => s.itemId === spec.itemId);
  if (existingIdx !== -1) {
    slots[existingIdx].isCounter = true;
    slots[existingIdx].reasonZh = spec.reasonZh;
    slots[existingIdx].threatTag = spec.threatTag;
    return;
  }

  // Check if an unowned slot in slots 3-6 shares a uniqueness group (e.g. 3036 vs 3033)
  const conflictIdx = slots.findIndex((s) => sharesUniquenessGroup(s.itemId, spec.itemId));
  if (conflictIdx !== -1) {
    if (isCompletedItemOwned(slots[conflictIdx].itemId, ownedSet, staticData)) {
      // Player already owns a conflicting unique item; skip injecting to obey uniqueness
      return;
    }
    if (conflictIdx >= 2) {
      slots[conflictIdx] = {
        itemId: spec.itemId,
        slotLabel: `針對 ${conflictIdx + 1}`,
        reasonZh: spec.reasonZh,
        isCounter: true,
        threatTag: spec.threatTag,
      };
      return;
    }
    return;
  }

  // Otherwise replace the last non-counter, non-quest, unowned item in slots 3-6 (indices 5 down to 2)
  for (let i = slots.length - 1; i >= 2; i--) {
    if (
      !slots[i].isCounter &&
      !slots[i].isQuestPinned &&
      !isCompletedItemOwned(slots[i].itemId, ownedSet, staticData)
    ) {
      slots[i] = {
        itemId: spec.itemId,
        slotLabel: `針對 ${i + 1}`,
        reasonZh: spec.reasonZh,
        isCounter: true,
        threatTag: spec.threatTag,
      };
      return;
    }
  }
}

function selectAdaptedBoots(
  defaultBootsId: number,
  threats: EnemyThreatProfile,
  staticData: StaticDataStore
): { bootsId: number; reasonZh: string; isCounter: boolean } {
  if (threats.ccThreat >= 55 || threats.apThreat >= 60) {
    const mercs = pickFirstLegalItem([3111], staticData);
    if (mercs) {
      return {
        bootsId: mercs,
        reasonZh:
          threats.ccThreat >= 55
            ? "敵方控場威脅高，推薦水星之靴提升韌性與魔防"
            : "敵方 AP 威脅高，推薦水星之靴減免法傷",
        isCounter: mercs !== defaultBootsId,
      };
    }
  }

  if (threats.adThreat >= 60) {
    const steelcaps = pickFirstLegalItem([3047], staticData);
    if (steelcaps) {
      return {
        bootsId: steelcaps,
        reasonZh: "敵方物理/普攻威脅高，推薦鍍板鋼蓋減傷",
        isCounter: steelcaps !== defaultBootsId,
      };
    }
  }

  return {
    bootsId: defaultBootsId,
    reasonZh: "配合流派之預設鞋履",
    isCounter: false,
  };
}

function adaptItemsForMatchup(
  coreIds: number[],
  situationalIds: number[],
  styleTag: BuildStyleTag,
  threats: EnemyThreatProfile,
  ownedSet: Set<number>,
  staticData: StaticDataStore,
  questCtx?: {
    consumedIds: Set<number>;
    prioritizedEntries: Array<{
      itemId: number;
      questLabelZh: string;
      isMergedResult: boolean;
      isOwned: boolean;
    }>;
  }
): BuildSlotEntry[] {
  const slots: BuildSlotEntry[] = [];
  const consumedIds = questCtx?.consumedIds ?? new Set<number>();

  for (const q of questCtx?.prioritizedEntries ?? []) {
    if (slots.length >= 6) break;
    if (slots.some((s) => s.itemId === q.itemId)) continue;
    slots.push({
      itemId: q.itemId,
      slotLabel: q.isMergedResult ? "融合完成" : "任務合成",
      reasonZh: q.isMergedResult
        ? `${q.questLabelZh} 已融合完成，騰出格子自動補後續神裝`
        : `${q.questLabelZh} 融合材料，優先合齊加速任務完成`,
      isCounter: false,
      threatTag: q.questLabelZh,
      isQuestPinned: true,
    });
  }

  const candidatePool = [...coreIds, ...situationalIds];

  for (const id of candidatePool) {
    if (slots.length >= 6) break;
    if (consumedIds.has(id)) continue;
    const staticItem = staticData.itemsById.get(id);
    if (staticItem && !staticItem.isAramLegal) continue;
    if (slots.some((s) => s.itemId === id || sharesUniquenessGroup(s.itemId, id))) {
      continue;
    }
    slots.push({
      itemId: id,
      slotLabel: `核心 ${slots.length + 1}`,
      reasonZh: "流派核心裝備",
      isCounter: false,
      threatTag: null,
    });
  }

  const isAdOrLethality = styleTag === "AD" || styleTag === "LETHALITY";
  const isTank = styleTag === "TANK";

  // 1. High Healing -> Anti-Heal
  if (threats.healingThreat >= 50) {
    const antiHealId = isAdOrLethality
      ? pickFirstLegalItem([3033, 6609], staticData)
      : isTank
        ? pickFirstLegalItem([3075, 6609], staticData)
        : pickFirstLegalItem([3165], staticData);

    if (antiHealId) {
      injectCounterItem(
        slots,
        {
          itemId: antiHealId,
          reasonZh: "敵方回血能力強，補重創減治療針對",
          threatTag: "重創",
        },
        ownedSet,
        staticData
      );
    }
  }

  // 2. High Shielding -> Serpent's Fang (AD/Lethality)
  if (threats.shieldingThreat >= 50 && isAdOrLethality) {
    const serpentId = pickFirstLegalItem([6695], staticData);
    if (serpentId) {
      injectCounterItem(
        slots,
        {
          itemId: serpentId,
          reasonZh: "敵方護盾厚實，補破盾針對",
          threatTag: "破盾",
        },
        ownedSet,
        staticData
      );
    }
  }

  // 3. High Tank / HP -> %Pen / %MaxHP
  if (threats.tankHpThreat >= 55) {
    if (styleTag === "AD") {
      const hasArmorPen = slots.some((s) => [3036, 3033, 6694].includes(s.itemId));
      const penOrBusterId = hasArmorPen
        ? pickFirstLegalItem([3153], staticData)
        : pickFirstLegalItem([3036, 3033], staticData);
      if (penOrBusterId) {
        injectCounterItem(
          slots,
          {
            itemId: penOrBusterId,
            reasonZh:
              penOrBusterId === 3153
                ? "敵方高血量前排多，補百分比生命傷害"
                : "敵方前排坦度高，補百分比物穿打坦",
            threatTag: "打坦",
          },
          ownedSet,
          staticData
        );
      }
    } else if (styleTag === "LETHALITY") {
      const seryldaId = pickFirstLegalItem([6694, 3036], staticData);
      if (seryldaId) {
        injectCounterItem(
          slots,
          {
            itemId: seryldaId,
            reasonZh: "敵方坦度高，補百分比物穿針對",
            threatTag: "打坦",
          },
          ownedSet,
          staticData
        );
      }
    } else if (styleTag === "AP") {
      const hasMagicPen = slots.some((s) => [3135, 3137].includes(s.itemId));
      const apTankBuster = hasMagicPen
        ? pickFirstLegalItem([6653], staticData)
        : pickFirstLegalItem([3135, 3137], staticData);
      if (apTankBuster) {
        injectCounterItem(
          slots,
          {
            itemId: apTankBuster,
            reasonZh:
              apTankBuster === 6653
                ? "敵方高血量坦克多，補折磨百分比燒血"
                : "敵方魔防/坦度高，補百分比魔穿針對",
            threatTag: "打坦",
          },
          ownedSet,
          staticData
        );
      }
    }
  }

  // 4. High AP Burst -> MR / Lifeline
  if (threats.apThreat >= 60) {
    const mrCandidates = isAdOrLethality
      ? [3156, 3091]
      : isTank
        ? [2504, 4401]
        : [3102, 2504];

    let mrId = pickFirstLegalItem(mrCandidates, staticData);
    // Respect Lifeline uniqueness if player already has another Lifeline item
    if (mrId === 3156 && slots.some((s) => sharesUniquenessGroup(s.itemId, 3156) && isCompletedItemOwned(s.itemId, ownedSet, staticData))) {
      mrId = pickFirstLegalItem([3091, 2504], staticData);
    }

    if (mrId) {
      injectCounterItem(
        slots,
        {
          itemId: mrId,
          reasonZh: "敵方 AP 爆發威脅高，補魔防/防秒殺裝備",
          threatTag: "抗AP",
        },
        ownedSet,
        staticData
      );
    }
  }

  // 5. High AD Burst -> Armor / Zhonya (strictly Map 12 legal, never 3026 in ARAM)
  if (threats.adThreat >= 60) {
    const armorCandidates =
      styleTag === "AP" || styleTag === "SUPPORT"
        ? [3157, 3143]
        : isAdOrLethality
          ? [6333, 3143, 3026]
          : [3143, 3075];

    const armorId = pickFirstLegalItem(armorCandidates, staticData, consumedIds);
    if (armorId) {
      injectCounterItem(
        slots,
        {
          itemId: armorId,
          reasonZh:
            armorId === 3157
              ? "敵方物理爆發威脅高，補中婭沙漏保命"
              : "敵方物理爆發威脅高，補護甲減傷裝備",
          threatTag: "抗AD",
        },
        ownedSet,
        staticData
      );
    }
  }

  // Final uniqueness-group & deduplication pass
  const sanitized: BuildSlotEntry[] = [];
  for (const entry of slots) {
    if (sanitized.some((s) => s.itemId === entry.itemId || sharesUniquenessGroup(s.itemId, entry.itemId))) {
      continue;
    }
    sanitized.push(entry);
  }

  // Top up back to 6 if any duplicate was stripped
  for (const id of [...coreIds, ...situationalIds]) {
    if (sanitized.length >= 6) break;
    if (consumedIds.has(id)) continue;
    const staticItem = staticData.itemsById.get(id);
    if (staticItem && !staticItem.isAramLegal) continue;
    if (sanitized.some((s) => s.itemId === id || sharesUniquenessGroup(s.itemId, id))) {
      continue;
    }
    sanitized.push({
      itemId: id,
      slotLabel: `核心 ${sanitized.length + 1}`,
      reasonZh: "流派核心裝備",
      isCounter: false,
      threatTag: null,
    });
  }

  return sanitized.slice(0, 6);
}

export interface InGameInput {
  championId: number;
  currentGold: number;
  ownedItemIds: number[];
  allyIds: number[];
  enemies: { championId: number; purchasedItemIds: number[] }[];
  gameTimeSec: number;
  staticData: StaticDataStore;
  getBalance: (id: number) => AramBalanceMod | null;
  opggData: OpggAramData;
  preferredVariantId?: string | null;
  activeQuestIds?: string[];
}

export function buildInGameRecommendation(
  input: InGameInput
): InGameRecommendation {
  const {
    championId,
    currentGold,
    ownedItemIds,
    allyIds,
    enemies: rawEnemies,
    gameTimeSec,
    staticData,
    getBalance,
    opggData,
    preferredVariantId = null,
    activeQuestIds = [],
  } = input;

  const champion = resolveChampionStatic(championId, staticData);
  const balance = getBalance(championId);

  const { variants } = buildFlexVariantsForComp({
    championId,
    teammateIds: allyIds,
    staticData,
    getBalance,
    opggData,
  });

  const activeVariant =
    (preferredVariantId ? variants.find((v) => v.id === preferredVariantId) : undefined) ??
    variants.find((v) => v.isRecommendedPivot) ??
    variants[0];

  // Analyze enemies & aggregate 0-100 threats
  let apScore = 0;
  let adScore = 0;
  let tankHpScore = 0;
  let healingScore = 0;
  let shieldingScore = 0;
  let ccScore = 0;
  let pokeScore = 0;
  const alertsZh: string[] = [];

  const patch = staticData.patchVersion || "16.23.1";
  const enemies: EnemyPlayerAnalysis[] = rawEnemies.map((enemy) => {
    const enemyChamp = resolveChampionStatic(enemy.championId, staticData);
    const enemyRole = classifyChampionRole(enemy.championId, staticData, getBalance(enemy.championId));
    const stats = sumEnemyItemStats(enemy.purchasedItemIds, staticData);
    const threatTags: string[] = [];

    const hasHeartsteelOrWarmog =
      enemy.purchasedItemIds.includes(3084) || enemy.purchasedItemIds.includes(3083);
    const isTankBaseline =
      TANK_BRUISER_BASELINE_CHAMPS.has(enemy.championId) || enemyRole.isTank;
    const isMarksmanBaseline =
      MARKSMAN_BASELINE_CHAMPS.has(enemy.championId) ||
      (enemyChamp.tags.includes("Marksman") && !enemyRole.isMagic && enemy.championId !== 17);

    let detectedStyleZh = enemyRole.isTank
      ? "坦裝開戰流"
      : enemyRole.isSupport
        ? "輔助增益流"
        : enemyRole.isPhysical && !enemyRole.isMagic
          ? "AD 輸出流"
          : "AP 法師流";
    let isOffmetaDetected = false;
    let offmetaAlertZh: string | null = null;

    if (isTankBaseline && stats.ap >= 60) {
      detectedStyleZh = "AP 爆發流";
      isOffmetaDetected = true;
      offmetaAlertZh = `⚡ 偵測到敵方 ${enemyChamp.nameZh} 走 AP 流`;
      alertsZh.push(offmetaAlertZh);
      threatTags.push("AP爆發");
      apScore += 28 + Math.min(18, stats.ap * 0.08);
    } else if (isMarksmanBaseline && stats.ap >= 60) {
      detectedStyleZh = "AP Poke / 混傷流";
      isOffmetaDetected = true;
      offmetaAlertZh = `⚡ 偵測到敵方 ${enemyChamp.nameZh} 走 AP Poke 流`;
      alertsZh.push(offmetaAlertZh);
      threatTags.push("AP混傷");
      apScore += 24 + Math.min(15, stats.ap * 0.08);
    } else if (hasHeartsteelOrWarmog || stats.hp >= 700) {
      detectedStyleZh = "高血量坦克";
      threatTags.push("高血量");
      tankHpScore += 32 + Math.min(15, stats.hp * 0.012);
    } else {
      if (stats.lethality > 0 || (enemyChamp.tags.includes("Assassin") && enemyRole.isPhysical)) {
        detectedStyleZh = "物穿刺客流";
      } else if (enemyChamp.tags.includes("Fighter") && enemyRole.isPhysical) {
        detectedStyleZh = "鬥士半坦流";
      }

      if (enemyRole.isMagic || stats.ap >= 50) {
        apScore += 18 + Math.min(16, stats.ap * 0.08);
        if (stats.ap >= 80) threatTags.push("AP爆發");
      }
      if (enemyRole.isPhysical || stats.ad >= 40) {
        adScore += 18 + Math.min(16, stats.ad * 0.1 + stats.crit * 20 + stats.lethality * 0.4);
        if (stats.ad >= 60 || stats.crit >= 0.25) threatTags.push("AD輸出");
      }
      if (isTankBaseline || stats.armor >= 50 || stats.mr >= 40) {
        tankHpScore += 20 + Math.min(14, (stats.armor + stats.mr) * 0.12);
        threatTags.push("前排");
      }
    }

    const hasHealItem = enemy.purchasedItemIds.some((id) => HEALING_ITEMS.has(id));
    if (HEALER_CHAMPS.has(enemy.championId) || hasHealItem) {
      healingScore += HEALER_CHAMPS.has(enemy.championId) ? 26 : 14;
      if (hasHealItem) healingScore += 10;
      threatTags.push("回血");
    }

    const hasShieldItem = enemy.purchasedItemIds.some((id) => SHIELDING_ITEMS.has(id));
    if (SHIELD_CHAMPS.has(enemy.championId) || hasShieldItem) {
      shieldingScore += SHIELD_CHAMPS.has(enemy.championId) ? 24 : 12;
      if (hasShieldItem) shieldingScore += 8;
      threatTags.push("護盾");
    }

    if (HEAVY_CC_CHAMPS.has(enemy.championId)) {
      ccScore += 22;
      threatTags.push("強控");
    }

    if (POKE_CHAMPS.has(enemy.championId)) {
      pokeScore += 22;
      threatTags.push("Poke");
    }

    const purchasedItemIcons = enemy.purchasedItemIds.map(
      (id) =>
        staticData.itemsById.get(id)?.iconUrl ??
        `https://ddragon.leagueoflegends.com/cdn/${patch}/img/item/${id}.png`
    );

    return {
      championId: enemy.championId,
      nameZh: enemyChamp.nameZh,
      iconUrl: enemyChamp.iconUrl,
      detectedStyleZh,
      isOffmetaDetected,
      offmetaAlertZh,
      purchasedItemIds: [...enemy.purchasedItemIds],
      purchasedItemIcons,
      threatTags,
    };
  });

  const threats: EnemyThreatProfile = {
    apThreat: clampScore(apScore),
    adThreat: clampScore(adScore),
    tankHpThreat: clampScore(tankHpScore),
    healingThreat: clampScore(healingScore),
    shieldingThreat: clampScore(shieldingScore),
    ccThreat: clampScore(ccScore),
    pokeThreat: clampScore(pokeScore),
    alertsZh,
  };

  if (threats.healingThreat >= 50) {
    threats.alertsZh.push("敵方回血極高，建議補重創減治療裝備");
  }
  if (threats.shieldingThreat >= 50) {
    threats.alertsZh.push("敵方護盾厚實，可考慮破盾針對裝");
  }
  if (threats.tankHpThreat >= 55) {
    threats.alertsZh.push("敵方前排坦度高，建議補百分比穿透或打坦裝");
  }
  if (threats.apThreat >= 60) {
    threats.alertsZh.push("敵方 AP 傷害集中，建議補魔防或保命裝");
  }
  if (threats.adThreat >= 60) {
    threats.alertsZh.push("敵方物理輸出高，建議補護甲減傷裝");
  }

  const ownedSet = new Set<number>(ownedItemIds);
  const ownedNames = new Set<string>();
  for (const id of ownedItemIds) {
    const itemName = staticData.itemsById.get(id)?.nameZh.trim();
    if (itemName) ownedNames.add(itemName);
  }

  const questResolution = resolveActiveBuildQuests({
    manualQuestIds: activeQuestIds,
    styleTag: activeVariant.styleTag,
    ownedSet,
    ownedNames,
    staticData,
  });
  const activeQuests: ActiveBuildQuest[] = questResolution.activeQuests;
  if (questResolution.questAlertsZh.length > 0) {
    threats.alertsZh.unshift(...questResolution.questAlertsZh);
  }

  const bootsChoice = selectAdaptedBoots(activeVariant.bootsId, threats, staticData);
  const bootsOwned = hasItemOrVariant(ownedSet, bootsChoice.bootsId, ownedNames, staticData);
  const boots: RecommendedItem =
    hydrateRecommendedItem(bootsChoice.bootsId, staticData, {
      slotLabel: "鞋子",
      reasonZh: bootsChoice.reasonZh,
      isCounter: bootsChoice.isCounter,
      isOwned: bootsOwned,
      isNextBuy: false,
      threatTag: bootsChoice.isCounter ? "針對鞋" : null,
    }) ?? {
      itemId: bootsChoice.bootsId,
      nameZh: "水星之靴",
      iconUrl: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/item/${bootsChoice.bootsId}.png`,
      goldTotal: 1250,
      slotLabel: "鞋子",
      reasonZh: bootsChoice.reasonZh,
      isCounter: bootsChoice.isCounter,
      isOwned: bootsOwned,
      isNextBuy: false,
      threatTag: null,
    };

  const adaptedSlots = adaptItemsForMatchup(
    activeVariant.coreIds,
    activeVariant.situationalIds,
    activeVariant.styleTag,
    threats,
    ownedSet,
    staticData,
    {
      consumedIds: questResolution.consumedIngredientIds,
      prioritizedEntries: questResolution.prioritizedEntries,
    }
  );

  let nextBuyAssigned = false;
  const items: RecommendedItem[] = adaptedSlots.map((slot) => {
    const isOwned = isCompletedItemOwned(slot.itemId, ownedSet, staticData, ownedNames);
    const isNextBuy = !isOwned && !nextBuyAssigned;
    if (isNextBuy) nextBuyAssigned = true;

    return (
      hydrateRecommendedItem(slot.itemId, staticData, {
        slotLabel: slot.slotLabel,
        reasonZh: slot.reasonZh,
        isCounter: slot.isCounter,
        isOwned,
        isNextBuy,
        threatTag: slot.threatTag,
      }) ?? {
        itemId: slot.itemId,
        nameZh: `道具 #${slot.itemId}`,
        iconUrl: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/item/${slot.itemId}.png`,
        goldTotal: 3000,
        slotLabel: slot.slotLabel,
        reasonZh: slot.reasonZh,
        isCounter: slot.isCounter,
        isOwned,
        isNextBuy,
        threatTag: slot.threatTag,
      }
    );
  });

  return {
    champion,
    balance,
    currentGold,
    variants,
    activeVariantId: activeVariant.id,
    activeQuests,
    boots,
    items,
    enemies,
    threats,
    gameTimeSec,
  };
}
