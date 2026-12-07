import { describe, expect, it } from "vitest";
import type {
  AramBalanceMod,
  ChampionStatic,
  ItemStatic,
  ItemStats,
  OpggAramData,
  StaticDataStore,
} from "../../shared/types.js";
import {
  FLEX_BUILD_REGISTRY,
  buildChampSelectRecommendation,
  buildInGameRecommendation,
  buildRiotItemSet,
  buildSimulatedAugmentRecommendation,
  evaluateAugmentChoices,
  getSimulatedChampSelect,
  getSimulatedInGame,
  matchAugmentsFromOcr,
} from "./index.js";
import { FALLBACK_ARAM_AUGMENTS } from "../data/augments.js";

function makeStats(partial: Partial<ItemStats> = {}): ItemStats {
  return {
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
    ...partial,
  };
}

function makeItem(
  id: number,
  nameZh: string,
  goldTotal: number,
  stats: Partial<ItemStats> = {},
  isAramLegal = true
): ItemStatic {
  return {
    id,
    nameZh,
    plainDesc: "",
    goldTotal,
    isAramLegal,
    tags: [],
    stats: makeStats(stats),
    into: [],
    from: [],
    iconUrl: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/${id}.png`,
  };
}

function makeChamp(
  id: number,
  key: string,
  nameZh: string,
  tags: string[]
): ChampionStatic {
  return {
    id,
    key,
    nameZh,
    titleZh: "",
    tags,
    iconUrl: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${key}.png`,
  };
}

function createMockStaticData(): StaticDataStore {
  const champions: ChampionStatic[] = [
    makeChamp(145, "Kaisa", "凱莎", ["Marksman", "Mage"]),
    makeChamp(103, "Ahri", "阿璃", ["Mage", "Assassin"]),
    makeChamp(99, "Lux", "拉克絲", ["Mage", "Support"]),
    makeChamp(134, "Syndra", "星朵拉", ["Mage"]),
    makeChamp(147, "Seraphine", "瑟菈紛", ["Support", "Mage"]),
    makeChamp(111, "Nautilus", "納帝魯斯", ["Tank", "Support"]),
    makeChamp(84, "Akali", "阿卡莉", ["Assassin"]),
    makeChamp(37, "Sona", "索娜", ["Support", "Mage"]),
    makeChamp(54, "Malphite", "墨菲特", ["Tank", "Mage"]),
    makeChamp(16, "Soraka", "索拉卡", ["Support", "Mage"]),
    makeChamp(266, "Aatrox", "厄薩斯", ["Fighter"]),
    makeChamp(222, "Jinx", "吉茵珂絲", ["Marksman"]),
    makeChamp(8, "Vladimir", "弗拉迪米爾", ["Mage"]),
    makeChamp(117, "Lulu", "露璐", ["Support", "Mage"]),
    makeChamp(40, "Janna", "珍娜", ["Support", "Mage"]),
    makeChamp(43, "Karma", "卡瑪", ["Mage", "Support"]),
    makeChamp(31, "Chogath", "科加斯", ["Tank", "Mage"]),
    makeChamp(1, "Annie", "安妮", ["Mage"]),
  ];

  const items: ItemStatic[] = [
    makeItem(3184, "保衛者戰鎚", 950, { ad: 25, hp: 150 }),
    makeItem(3112, "保衛者冰玉", 950, { ap: 40, hp: 150 }),
    makeItem(2051, "保衛者號角", 950, { hp: 150 }),
    makeItem(3070, "女神之淚", 400),
    makeItem(3006, "狂戰士護脛", 1100, { attackSpeed: 0.3, moveSpeed: 45 }),
    makeItem(3020, "法師之靴", 1100, { moveSpeed: 45 }),
    makeItem(3047, "鍍板鋼蓋", 1200, { armor: 25, moveSpeed: 45 }),
    makeItem(3111, "水星之靴", 1250, { mr: 20, moveSpeed: 45 }),
    makeItem(3158, "愛歐尼亞之靴", 900, { moveSpeed: 45 }),
    makeItem(6672, "海妖殺手", 3000, { ad: 45, attackSpeed: 0.4 }),
    makeItem(3124, "鬼索的狂暴之刃", 3000, { ad: 30, ap: 30, attackSpeed: 0.25 }),
    makeItem(3091, "智慧末刃", 2800, { mr: 45, attackSpeed: 0.5 }),
    makeItem(3085, "芮蘭颶風箭", 2650, { attackSpeed: 0.4, crit: 0.25 }),
    makeItem(3031, "無盡之刃", 3500, { ad: 65, crit: 0.25 }),
    makeItem(3036, "多明尼克的問候", 3300, { ad: 35, crit: 0.25 }),
    makeItem(3033, "致死宣告", 3000, { ad: 35, crit: 0.25 }),
    makeItem(3072, "嗜血者", 3400, { ad: 80 }),
    makeItem(3153, "殞落王者之劍", 3200, { ad: 40, attackSpeed: 0.25 }),
    makeItem(3156, "魔提斯深淵", 3100, { ad: 60, mr: 40 }),
    makeItem(6673, "不朽盾弓", 3000, { ad: 55, crit: 0.25 }),
    makeItem(6694, "席利妲咒怨", 3000, { ad: 45, lethality: 15 }),
    makeItem(6695, "巨蛇鋒牙", 2500, { ad: 55, lethality: 15 }),
    makeItem(6692, "星蝕", 2900, { ad: 60 }),
    makeItem(3142, "妖夢鬼刀", 2800, { ad: 55, lethality: 18 }),
    makeItem(6701, "機會", 2700, { ad: 50, lethality: 15 }),
    makeItem(3814, "夜色緣界", 3000, { ad: 50, hp: 250, lethality: 15 }),
    makeItem(6609, "生化龐克鏈鋸之劍", 3000, { ad: 45, hp: 450 }),
    makeItem(6333, "死亡之舞", 3300, { ad: 60, armor: 50 }),
    makeItem(3026, "守護天使", 3200, { ad: 55, armor: 45 }, false), // NOT ARAM legal
    makeItem(3118, "惡意", 2700, { ap: 90 }),
    makeItem(6655, "盧登回音", 2750, { ap: 100 }),
    makeItem(6653, "黎安卓的折磨", 3000, { ap: 70, hp: 300 }),
    makeItem(4645, "黯影之炎", 3200, { ap: 110 }),
    makeItem(3089, "死亡之帽", 3500, { ap: 130 }),
    makeItem(3135, "虛空之杖", 3000, { ap: 95 }),
    makeItem(3137, "死墓之花", 3000, { ap: 75 }),
    makeItem(3157, "中婭沙漏", 3250, { ap: 105, armor: 50 }),
    makeItem(3102, "女妖面紗", 3000, { ap: 105, mr: 40 }),
    makeItem(3165, "黑魔禁書", 2850, { ap: 75, hp: 350 }),
    makeItem(3042, "終極魔劍", 2900, { ad: 35 }),
    makeItem(6617, "月之石再生裝置", 2200, { ap: 25, hp: 200 }),
    makeItem(6610, "突破天際", 3100, { ad: 40, hp: 400 }),
    makeItem(3084, "雄心之鋼", 3000, { hp: 900 }),
    makeItem(3083, "好戰者鎧甲", 3100, { hp: 1000 }),
    makeItem(3068, "日炎聖盾", 2800, { hp: 350, armor: 50 }),
    makeItem(3075, "荊棘之甲", 2450, { hp: 150, armor: 75 }),
    makeItem(3143, "蘭頓之兆", 2700, { hp: 350, armor: 75 }),
    makeItem(2504, "凱尼克欺瞞者", 2900, { hp: 400, mr: 80 }),
    makeItem(4401, "自然之力", 2800, { hp: 400, mr: 55 }),
    makeItem(6665, "千變萬化之賈克修", 3200, { hp: 350, armor: 45, mr: 45 }),
  ];

  const championsById = new Map<number, ChampionStatic>();
  const championsByKey = new Map<string, ChampionStatic>();
  const championsByNameZh = new Map<string, ChampionStatic>();
  for (const c of champions) {
    championsById.set(c.id, c);
    championsByKey.set(c.key.toLowerCase(), c);
    championsByNameZh.set(c.nameZh, c);
  }

  const itemsById = new Map<number, ItemStatic>();
  for (const it of items) {
    itemsById.set(it.id, it);
  }

  return {
    patchVersion: "16.23.1",
    championsById,
    championsByKey,
    championsByNameZh,
    itemsById,
    runesById: new Map(),
    runeStylesById: new Map(),
    spellsById: new Map(),
  };
}

function makeApKaisaOpgg(): OpggAramData {
  return {
    championId: 145,
    patch: "16.23.1",
    winRate: 0.52,
    pickRate: 0.15,
    tier: 1,
    starterItems: [{ ids: [3112, 3070], play: 100, win: 52, pickRate: 0.5 }],
    boots: [{ ids: [3020], play: 100, win: 52, pickRate: 0.6 }],
    coreItems: [{ ids: [3118, 3042, 4645], play: 100, win: 53, pickRate: 0.5 }],
    lastItems: [
      { ids: [3089], play: 80, win: 44, pickRate: 0.4 },
      { ids: [3135], play: 70, win: 38, pickRate: 0.3 },
      { ids: [3102], play: 60, win: 32, pickRate: 0.2 },
    ],
    runes: [
      {
        primaryStyleId: 8100,
        subStyleId: 8000,
        primaryPerkIds: [8128, 8143, 8140, 8106],
        secondaryPerkIds: [8009, 8014],
        statModIds: [5008, 5008, 5001],
        pickRate: 0.6,
        winRate: 0.52,
      },
    ],
    skillOrders: [{ order: ["Q", "W", "E"], pickRate: 0.6, winRate: 0.52 }],
    summonerSpells: [{ ids: [4, 21], play: 100, win: 52, pickRate: 0.7 }],
    isFallback: false,
  };
}

function makeFallbackOpgg(championId: number): OpggAramData {
  return {
    championId,
    patch: "16.23.1",
    winRate: 0.5,
    pickRate: 0.05,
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

describe("ARAM Helper Tactics Engine", () => {
  it("contains all 21+ curated flex champions in FLEX_BUILD_REGISTRY", () => {
    const requiredIds = [
      145, 54, 75, 110, 236, 21, 57, 96, 102, 53, 20, 17, 29, 22, 35, 43, 31,
      32, 111, 81, 98,
    ];
    for (const id of requiredIds) {
      expect(FLEX_BUILD_REGISTRY[id]).toBeDefined();
      expect(FLEX_BUILD_REGISTRY[id].length).toBeGreaterThanOrEqual(2);
    }
  });

  it("triggers AD flex pivot on 4-AP Kai'Sa team and badges bench Nautilus as 補前排", () => {
    const staticData = createMockStaticData();
    const rec = buildChampSelectRecommendation({
      championId: 145,
      teammateIds: [103, 99, 134, 147],
      benchIds: [111, 84, 37],
      staticData,
      getBalance: (id): AramBalanceMod | null =>
        id === 84
          ? {
              championId: 84,
              dmgDealt: 1.05,
              dmgTaken: 0.9,
              healing: 1,
              shielding: 1,
              abilityHaste: 0,
              tenacity: 1.2,
              energyRegen: 1.2,
              attackSpeed: 1,
              heroTypes: ["Assassin"],
              adaptiveType: "Magic",
              rangeType: "Melee",
            }
          : null,
      opggData: makeApKaisaOpgg(),
    });

    const adVariant = rec.variants.find((v) => v.styleTag === "AD");
    expect(adVariant).toBeDefined();
    expect(adVariant?.isRecommendedPivot).toBe(true);
    expect(adVariant?.pivotReasonZh).toContain("物理輸出");
    expect(rec.activeVariantId).toBe(adVariant?.id);
    expect(rec.teamComp.tankCount).toBe(0);
    expect(rec.teamComp.warningsZh).toContain("缺乏前排坦克");
    expect(rec.teamComp.warningsZh).toContain("魔法傷害過高，易被敵方堆魔防針對");

    const nautilus = rec.bench.find((b) => b.championId === 111);
    expect(nautilus?.compFitBadge).toBe("補前排");

    const akali = rec.bench.find((b) => b.championId === 84);
    expect(akali?.compFitBadge).toBe("版本強勢");
  });

  it("triggers TANK flex pivot when team has 0 tanks and >= 3 squishies", () => {
    const staticData = createMockStaticData();
    const rec = buildChampSelectRecommendation({
      championId: 54,
      teammateIds: [103, 99, 134, 222],
      benchIds: [],
      staticData,
      getBalance: () => null,
      opggData: makeFallbackOpgg(54),
    });

    const tankVariant = rec.variants.find((v) => v.styleTag === "TANK");
    expect(tankVariant?.isRecommendedPivot).toBe(true);
    expect(tankVariant?.pivotReasonZh).toContain("純坦流");
    expect(rec.activeVariantId).toBe(tankVariant?.id);
  });

  it("detects off-meta AP Malphite with ⚡ alert and recommends MR counter + Mercury's Treads", () => {
    const staticData = createMockStaticData();
    const rec = buildInGameRecommendation({
      championId: 145,
      currentGold: 1450,
      ownedItemIds: [6672, 3006],
      allyIds: [103, 99, 134, 147],
      enemies: [
        { championId: 54, purchasedItemIds: [3118, 4645] },
        { championId: 99, purchasedItemIds: [6655] },
        { championId: 103, purchasedItemIds: [6655] },
        { championId: 134, purchasedItemIds: [4645] },
        { championId: 222, purchasedItemIds: [6672] },
      ],
      gameTimeSec: 720,
      staticData,
      getBalance: () => null,
      opggData: makeApKaisaOpgg(),
    });

    const malphite = rec.enemies.find((e) => e.championId === 54);
    expect(malphite?.isOffmetaDetected).toBe(true);
    expect(malphite?.detectedStyleZh).toBe("AP 爆發流");
    expect(malphite?.offmetaAlertZh).toContain("⚡");
    expect(rec.threats.alertsZh.some((a) => a.includes("⚡") && a.includes("墨菲特"))).toBe(true);
    expect(rec.threats.apThreat).toBeGreaterThanOrEqual(60);
    expect(rec.boots.itemId).toBe(3111); // Mercury's Treads
    expect(rec.items.some((i) => i.itemId === 3156 || i.itemId === 3091)).toBe(true);
    expect(rec.items.some((i) => i.isCounter && i.threatTag === "抗AP")).toBe(true);
  });

  it("injects Anti-Heal counter item with Chinese reason against high-healing enemies", () => {
    const staticData = createMockStaticData();
    const rec = buildInGameRecommendation({
      championId: 145,
      currentGold: 2000,
      ownedItemIds: [6672],
      allyIds: [103, 99, 134, 147],
      enemies: [
        { championId: 16, purchasedItemIds: [6617] }, // Soraka + Moonstone
        { championId: 266, purchasedItemIds: [6610] }, // Aatrox + Sundered Sky
        { championId: 8, purchasedItemIds: [6653] }, // Vladimir
        { championId: 222, purchasedItemIds: [6672] },
        { championId: 99, purchasedItemIds: [6655] },
      ],
      gameTimeSec: 600,
      staticData,
      getBalance: () => null,
      opggData: makeApKaisaOpgg(),
    });

    expect(rec.threats.healingThreat).toBeGreaterThanOrEqual(50);
    const antiHeal = rec.items.find((i) => i.itemId === 3033);
    expect(antiHeal).toBeDefined();
    expect(antiHeal?.isCounter).toBe(true);
    expect(antiHeal?.reasonZh).toContain("重創");
    // Uniqueness: must NOT emit both 3036 and 3033
    expect(rec.items.some((i) => i.itemId === 3036)).toBe(false);
  });

  it("enforces uniqueness groups (never both 3036 & 3033, or 3135 & 3137) and filters non-ARAM items", () => {
    const staticData = createMockStaticData();

    // AP build with both 3135 & 3137 in OP.GG / fallback and high tank threat
    const apOpgg: OpggAramData = {
      ...makeApKaisaOpgg(),
      coreItems: [{ ids: [3118, 4645, 3135], play: 100, win: 55, pickRate: 0.5 }],
      lastItems: [{ ids: [3137], play: 80, win: 45, pickRate: 0.4 }],
    };

    const apRec = buildInGameRecommendation({
      championId: 145,
      currentGold: 1200,
      ownedItemIds: [],
      allyIds: [222, 236, 21, 110], // 4 AD -> keeps AP variant
      enemies: [
        { championId: 31, purchasedItemIds: [3084] },
        { championId: 54, purchasedItemIds: [3083] },
        { championId: 111, purchasedItemIds: [3068] },
        { championId: 222, purchasedItemIds: [6672] },
        { championId: 99, purchasedItemIds: [6655] },
      ],
      gameTimeSec: 900,
      staticData,
      getBalance: () => null,
      opggData: apOpgg,
      preferredVariantId: "opgg-primary",
    });

    const itemIds = apRec.items.map((i) => i.itemId);
    expect(itemIds.includes(3135) && itemIds.includes(3137)).toBe(false);
    expect(itemIds.includes(3026)).toBe(false); // GA is not Map 12 legal

    // Also ensure AD build never contains both 3036 and 3033 or both 3156 and 6673
    const adRec = buildInGameRecommendation({
      championId: 145,
      currentGold: 1200,
      ownedItemIds: [],
      allyIds: [103, 99, 134, 147],
      enemies: [
        { championId: 16, purchasedItemIds: [6617] },
        { championId: 266, purchasedItemIds: [6610] },
        { championId: 54, purchasedItemIds: [3118, 4645] },
        { championId: 31, purchasedItemIds: [3084] },
        { championId: 99, purchasedItemIds: [6655] },
      ],
      gameTimeSec: 900,
      staticData,
      getBalance: () => null,
      opggData: makeApKaisaOpgg(),
    });
    const adIds = adRec.items.map((i) => i.itemId);
    expect(adIds.includes(3036) && adIds.includes(3033)).toBe(false);
    expect(adIds.includes(3156) && adIds.includes(6673)).toBe(false);
  });

  it("injects Serpent's Fang (6695) for AD against heavy shielding enemies", () => {
    const staticData = createMockStaticData();
    const rec = buildInGameRecommendation({
      championId: 145,
      currentGold: 1500,
      ownedItemIds: [6672],
      allyIds: [103, 99, 134, 147],
      enemies: [
        { championId: 117, purchasedItemIds: [6617] }, // Lulu
        { championId: 40, purchasedItemIds: [6617] },  // Janna
        { championId: 43, purchasedItemIds: [6655] },  // Karma
        { championId: 222, purchasedItemIds: [6672] },
        { championId: 111, purchasedItemIds: [3068] },
      ],
      gameTimeSec: 650,
      staticData,
      getBalance: () => null,
      opggData: makeApKaisaOpgg(),
    });

    expect(rec.threats.shieldingThreat).toBeGreaterThanOrEqual(50);
    const serpent = rec.items.find((i) => i.itemId === 6695);
    expect(serpent).toBeDefined();
    expect(serpent?.isCounter).toBe(true);
    expect(serpent?.reasonZh).toContain("破盾");
  });

  it("buildRiotItemSet produces valid uid, Map 12, champion association, and 5 blocks", () => {
    const staticData = createMockStaticData();
    const rec = buildChampSelectRecommendation({
      championId: 145,
      teammateIds: [103, 99, 134, 147],
      benchIds: [111, 84, 37],
      staticData,
      getBalance: () => null,
      opggData: makeApKaisaOpgg(),
    });

    const itemSet = buildRiotItemSet(rec);
    expect(itemSet.uid).toBe("aram-helper-auto");
    expect(itemSet.title).toBe("[ARAM助手] 凱莎");
    expect(itemSet.associatedMaps).toEqual([12]);
    expect(itemSet.associatedChampions).toEqual([145]);
    expect(itemSet.blocks.map((b) => b.type)).toEqual([
      "起手裝 & 鞋子",
      "核心出裝",
      "重創 & 破盾針對",
      "穿透 & 打坦針對",
      "保命 & 防裝",
    ]);
    for (const block of itemSet.blocks) {
      expect(block.items.length).toBeGreaterThan(0);
    }
  });

  it("handles archetype fallback and empty StaticDataStore in simulator gracefully", async () => {
    const emptyStaticData: StaticDataStore = {
      patchVersion: "16.23.1",
      championsById: new Map(),
      championsByKey: new Map(),
      championsByNameZh: new Map(),
      itemsById: new Map(),
      runesById: new Map(),
      runeStylesById: new Map(),
      spellsById: new Map(),
    };

    const simChampSelect = await getSimulatedChampSelect(
      emptyStaticData,
      () => null
    );
    expect(simChampSelect.champion.nameZh).toBe("凱莎");
    expect(simChampSelect.bench.find((b) => b.championId === 111)?.compFitBadge).toBe("補前排");

    const simInGame = await getSimulatedInGame(emptyStaticData, () => null);
    expect(simInGame.champion.nameZh).toBe("凱莎");
    expect(simInGame.items.some((i) => i.itemId === 6672 && i.isOwned)).toBe(true);
    expect(simInGame.items.filter((i) => i.isNextBuy)).toHaveLength(1);
    expect(simInGame.enemies.find((e) => e.championId === 54)?.isOffmetaDetected).toBe(true);

    // Non-flex champion with fallback OP.GG uses archetype template
    const annieRec = buildChampSelectRecommendation({
      championId: 1,
      teammateIds: [145, 54, 111, 222],
      benchIds: [],
      staticData: createMockStaticData(),
      getBalance: () => null,
      opggData: makeFallbackOpgg(1),
    });
    expect(annieRec.variants[0]?.id).toBe("archetype-mage");
    expect(annieRec.items).toHaveLength(6);
  });

  it("matches noisy spaced Windows zh-Hant-TW OCR text to official ARAM augments and rejects chat noise in auto mode", () => {
    const matched = matchAugmentsFromOcr(
      {
        left: "靈 活 換",
        center: "寶 石 手 套 技能暴擊",
        right: "全 部 都 給 你",
      },
      FALLBACK_ARAM_AUGMENTS,
      "auto"
    );

    expect(matched).toHaveLength(3);
    expect(matched[0].augment.nameZh).toBe("靈活轉換");
    expect(matched[1].augment.nameZh).toBe("寶石手套");
    expect(matched[2].augment.nameZh).toBe("全部都給你");

    // Single noisy match or random gameplay text must be ignored in auto mode
    const falsePositive = matchAugmentsFromOcr(
      {
        left: "對面打野來了快撤退",
        center: "123456 買裝備中",
        right: "閃現冷卻好了",
      },
      FALLBACK_ARAM_AUGMENTS,
      "auto"
    );
    expect(falsePositive).toHaveLength(0);
  });

  it("ranks ARAM augments by champion build style and flags shouldReroll on weak off-role cards", () => {
    const staticData = createMockStaticData();
    const kaisa = staticData.championsById.get(145) ?? null;

    const sim = buildSimulatedAugmentRecommendation({
      augments: FALLBACK_ARAM_AUGMENTS,
      champion: kaisa,
      balance: null,
      activeStyle: "AD",
      threats: null,
    });

    expect(sim.choices).toHaveLength(3);
    const best = sim.choices.find((c) => c.isBestPick);
    expect(best?.augment.apiName).toBe("ARAM_TwiceThrice");
    expect(sim.shouldReroll).toBe(false);

    // Weak off-role selection for AD Kai'Sa -> triggers shouldReroll
    const weakMatches = matchAugmentsFromOcr(
      { left: "巨像的勇氣", center: "全部都給你", right: "心之鋼任務" },
      FALLBACK_ARAM_AUGMENTS,
      "manual"
    );
    const rerollEval = evaluateAugmentChoices({
      matches: weakMatches,
      champion: kaisa,
      balance: null,
      activeStyle: "AD",
      threats: null,
      source: "manual",
    });
    expect(rerollEval.shouldReroll).toBe(true);
    expect(rerollEval.summaryZh).toContain("重骰");
  });

  it("supports 4-card augment layout, rescues 1 noisy reroll slot, and prioritizes OP.GG stats", () => {
    const staticData = createMockStaticData();
    const kaisa = staticData.championsById.get(145) ?? null;

    // 4-card layout should pick all 4 slots when 4 cards are visible
    const matched4 = matchAugmentsFromOcr(
      {
        left: "寶石手套",
        center: "二次三次",
        right: "巨人殺手",
        slots3: ["寶石手套", "二次三次", "巨人殺手"],
        slots4: ["靈活轉換", "寶石手套", "二次三次", "巨人殺手"],
      },
      FALLBACK_ARAM_AUGMENTS,
      "auto"
    );
    expect(matched4).toHaveLength(4);
    expect(matched4.map((m) => m.position)).toEqual(["slot1", "slot2", "slot3", "slot4"]);

    // 1 slot slightly corrupted after reroll should still be rescued once >=2 cards are strongly confirmed
    const rescued3 = matchAugmentsFromOcr(
      {
        left: "寶石手套",
        center: "二 次 刺", // noisy partial read (~0.50 < 0.62 strict gate, rescued by >= 0.45 pass)
        right: "巨人殺手",
      },
      FALLBACK_ARAM_AUGMENTS,
      "auto"
    );
    expect(rescued3).toHaveLength(3);
    expect(rescued3[1].augment.nameZh).toBe("二次三次");

    // OP.GG champion stats override static curated base scores
    const evaluated = evaluateAugmentChoices({
      matches: rescued3,
      champion: kaisa,
      balance: null,
      activeStyle: "AD",
      threats: null,
      opggAugments: [
        {
          id: 1048,
          apiName: "ARAM_JeweledGauntlet",
          nameZh: "寶石手套",
          tier: 4,
          performance: 48.2,
          popular: 0.4,
        },
        {
          id: 1107,
          apiName: "ARAM_TwiceThrice",
          nameZh: "二次三次",
          tier: 0,
          performance: 95.4,
          popular: 4.9,
        },
        {
          id: 1043,
          apiName: "ARAM_GiantSlayer",
          nameZh: "巨人殺手",
          tier: 1,
          performance: 82.1,
          popular: 3.1,
        },
      ],
      source: "auto",
    });

    const twice = evaluated.choices.find((c) => c.augment.id === 1107);
    const jeweled = evaluated.choices.find((c) => c.augment.id === 1048);
    expect(twice?.isBestPick).toBe(true);
    expect(twice?.tier).toBe("S");
    expect(twice?.opggPickRate).toBe(4.9);
    expect(twice?.reasonZh).toContain("OP.GG T0");
    expect(jeweled?.tier).toBe("C");
  });

  it("pivots build order immediately for Quest merge augments (UltraHydra / Wooglet) and expands Xin Zhao flex styles", () => {
    const staticData = createMockStaticData();

    // Xin Zhao has both AD Bruiser and AP On-Hit variants
    const xinVariants = buildChampSelectRecommendation({
      championId: 5,
      teammateIds: [222, 110, 145, 54],
      benchIds: [],
      staticData,
      getBalance: () => null,
      opggData: makeFallbackOpgg(5),
    });
    expect(xinVariants.variants.some((v) => v.styleTag === "AD")).toBe(true);
    expect(xinVariants.variants.some((v) => v.styleTag === "AP")).toBe(true);

    // Pre-merge UltraHydra: manual toggle prioritizes 狂怒/泰坦/瀆神九頭蛇 right away
    const hydraCollecting = buildInGameRecommendation({
      championId: 5,
      currentGold: 2200,
      ownedItemIds: [3074],
      allyIds: [222, 110, 145, 54],
      enemies: [{ championId: 54, purchasedItemIds: [3068] }],
      gameTimeSec: 500,
      staticData,
      getBalance: () => null,
      opggData: makeFallbackOpgg(5),
      activeQuestIds: ["ultra-hydra"],
    });
    expect(hydraCollecting.activeQuests[0]?.id).toBe("ultra-hydra");
    expect(hydraCollecting.activeQuests[0]?.completed).toBe(false);
    expect(hydraCollecting.items.slice(0, 3).map((i) => i.itemId)).toEqual([3074, 3748, 6698]);
    expect(hydraCollecting.items[0]?.isOwned).toBe(true);
    expect(hydraCollecting.items[1]?.itemId).toBe(3748);
    expect(hydraCollecting.items[1]?.isNextBuy).toBe(true);

    // Post-merge UltraHydra (owns 226668): keeps 226668 owned in Slot 1, removes 3074/3748/6698, and tops up Slots 2-6
    const hydraMerged = buildInGameRecommendation({
      championId: 5,
      currentGold: 1800,
      ownedItemIds: [226668, 3111],
      allyIds: [222, 110, 145, 54],
      enemies: [{ championId: 54, purchasedItemIds: [3068] }],
      gameTimeSec: 900,
      staticData,
      getBalance: () => null,
      opggData: makeFallbackOpgg(5),
    });
    expect(hydraMerged.activeQuests[0]?.id).toBe("ultra-hydra");
    expect(hydraMerged.activeQuests[0]?.completed).toBe(true);
    expect(hydraMerged.activeQuests[0]?.autoDetected).toBe(true);
    expect(hydraMerged.items[0]?.itemId).toBe(226668);
    expect(hydraMerged.items[0]?.isOwned).toBe(true);
    expect(hydraMerged.items[1]?.isNextBuy).toBe(true);
    const mergedIds = hydraMerged.items.map((i) => i.itemId);
    expect(mergedIds).not.toContain(3074);
    expect(mergedIds).not.toContain(3748);
    expect(mergedIds).not.toContain(6698);
    expect(hydraMerged.items).toHaveLength(6);

    // Post-merge Wooglet's Witchcap (228002) excludes Deathcap (3089) & Zhonya (3157) even vs heavy AD
    const woogletMerged = buildInGameRecommendation({
      championId: 54,
      currentGold: 1500,
      ownedItemIds: [228002, 3020],
      allyIds: [222, 110, 145, 5],
      enemies: [{ championId: 222, purchasedItemIds: [6672, 3031] }],
      gameTimeSec: 960,
      staticData,
      getBalance: () => null,
      opggData: makeFallbackOpgg(54),
      preferredVariantId: "ap-burst",
    });
    expect(woogletMerged.activeQuests[0]?.id).toBe("wooglet");
    expect(woogletMerged.activeQuests[0]?.completed).toBe(true);
    expect(woogletMerged.items[0]?.itemId).toBe(228002);
    expect(woogletMerged.items.map((i) => i.itemId)).not.toContain(3089);
    expect(woogletMerged.items.map((i) => i.itemId)).not.toContain(3157);
  });
});
