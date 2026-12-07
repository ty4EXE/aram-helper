import type {
  AramBalanceMod,
  BuildStyleTag,
  BuildVariant,
  ChampionStatic,
  OpggAramData,
  OpggRunePage,
  StaticDataStore,
  TeamCompSummary,
} from "../../shared/types.js";

export interface ChampionRoleProfile {
  key: string;
  nameZh: string;
  tags: string[];
  damage: "AD" | "AP" | "TANK" | "MIXED";
  isTank: boolean;
  isSupport: boolean;
  isSquishy: boolean;
}

/**
 * Fallback metadata for key ARAM champions (flex registry, simulator, and trait baselines)
 * so the engine degrades gracefully even when Data Dragon hasn't populated StaticDataStore.
 */
export const FALLBACK_CHAMPION_PROFILES: Record<number, ChampionRoleProfile> = {
  145: { key: "Kaisa", nameZh: "凱莎", tags: ["Marksman", "Mage"], damage: "MIXED", isTank: false, isSupport: false, isSquishy: true },
  54: { key: "Malphite", nameZh: "墨菲特", tags: ["Tank", "Mage"], damage: "TANK", isTank: true, isSupport: false, isSquishy: false },
  75: { key: "Nasus", nameZh: "納瑟斯", tags: ["Fighter", "Tank"], damage: "AD", isTank: true, isSupport: false, isSquishy: false },
  110: { key: "Varus", nameZh: "法洛士", tags: ["Marksman", "Mage"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  236: { key: "Lucian", nameZh: "路西恩", tags: ["Marksman", "Assassin"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  21: { key: "MissFortune", nameZh: "好運姐", tags: ["Marksman", "Mage"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  57: { key: "Maokai", nameZh: "茂凱", tags: ["Tank", "Support"], damage: "TANK", isTank: true, isSupport: true, isSquishy: false },
  96: { key: "KogMaw", nameZh: "寇格魔", tags: ["Marksman", "Mage"], damage: "MIXED", isTank: false, isSupport: false, isSquishy: true },
  102: { key: "Shyvana", nameZh: "希瓦娜", tags: ["Fighter", "Mage"], damage: "AP", isTank: false, isSupport: false, isSquishy: false },
  53: { key: "Blitzcrank", nameZh: "布里茨", tags: ["Tank", "Support"], damage: "TANK", isTank: true, isSupport: true, isSquishy: false },
  20: { key: "Nunu", nameZh: "努努和威朗普", tags: ["Tank", "Mage"], damage: "TANK", isTank: true, isSupport: false, isSquishy: false },
  17: { key: "Teemo", nameZh: "提摩", tags: ["Marksman", "Mage"], damage: "AP", isTank: false, isSupport: false, isSquishy: true },
  29: { key: "Twitch", nameZh: "圖奇", tags: ["Marksman", "Assassin"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  22: { key: "Ashe", nameZh: "艾希", tags: ["Marksman", "Support"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  35: { key: "Shaco", nameZh: "薩科", tags: ["Assassin"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  43: { key: "Karma", nameZh: "卡瑪", tags: ["Mage", "Support"], damage: "AP", isTank: false, isSupport: true, isSquishy: true },
  31: { key: "Chogath", nameZh: "科加斯", tags: ["Tank", "Mage"], damage: "TANK", isTank: true, isSupport: false, isSquishy: false },
  32: { key: "Amumu", nameZh: "阿姆姆", tags: ["Tank", "Support"], damage: "TANK", isTank: true, isSupport: false, isSquishy: false },
  111: { key: "Nautilus", nameZh: "納帝魯斯", tags: ["Tank", "Support"], damage: "TANK", isTank: true, isSupport: true, isSquishy: false },
  81: { key: "Ezreal", nameZh: "伊澤瑞爾", tags: ["Marksman", "Mage"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  98: { key: "Shen", nameZh: "慎", tags: ["Tank"], damage: "TANK", isTank: true, isSupport: true, isSquishy: false },
  103: { key: "Ahri", nameZh: "阿璃", tags: ["Mage", "Assassin"], damage: "AP", isTank: false, isSupport: false, isSquishy: true },
  99: { key: "Lux", nameZh: "拉克絲", tags: ["Mage", "Support"], damage: "AP", isTank: false, isSupport: true, isSquishy: true },
  134: { key: "Syndra", nameZh: "星朵拉", tags: ["Mage"], damage: "AP", isTank: false, isSupport: false, isSquishy: true },
  147: { key: "Seraphine", nameZh: "瑟菈紛", tags: ["Support", "Mage"], damage: "AP", isTank: false, isSupport: true, isSquishy: true },
  84: { key: "Akali", nameZh: "阿卡莉", tags: ["Assassin"], damage: "AP", isTank: false, isSupport: false, isSquishy: true },
  37: { key: "Sona", nameZh: "索娜", tags: ["Support", "Mage"], damage: "AP", isTank: false, isSupport: true, isSquishy: true },
  16: { key: "Soraka", nameZh: "索拉卡", tags: ["Support", "Mage"], damage: "AP", isTank: false, isSupport: true, isSquishy: true },
  266: { key: "Aatrox", nameZh: "厄薩斯", tags: ["Fighter"], damage: "AD", isTank: false, isSupport: false, isSquishy: false },
  222: { key: "Jinx", nameZh: "吉茵珂絲", tags: ["Marksman"], damage: "AD", isTank: false, isSupport: false, isSquishy: true },
  5: { key: "XinZhao", nameZh: "趙信", tags: ["Fighter", "Tank"], damage: "AD", isTank: false, isSupport: false, isSquishy: false },
  24: { key: "Jax", nameZh: "賈克斯", tags: ["Fighter"], damage: "AD", isTank: false, isSupport: false, isSquishy: false },
  4: { key: "TwistedFate", nameZh: "逆命", tags: ["Mage", "Marksman"], damage: "AP", isTank: false, isSupport: false, isSquishy: true },
  106: { key: "Volibear", nameZh: "弗力貝爾", tags: ["Fighter", "Tank"], damage: "MIXED", isTank: true, isSupport: false, isSquishy: false },
  79: { key: "Gragas", nameZh: "古拉格斯", tags: ["Fighter", "Mage"], damage: "AP", isTank: false, isSupport: false, isSquishy: false },
  77: { key: "Udyr", nameZh: "烏迪爾", tags: ["Fighter", "Tank"], damage: "MIXED", isTank: true, isSupport: false, isSquishy: false },
};

export const FALLBACK_ITEM_META: Record<number, { nameZh: string; goldTotal: number }> = {
  1054: { nameZh: "多蘭之盾", goldTotal: 450 },
  1055: { nameZh: "多蘭之劍", goldTotal: 450 },
  1056: { nameZh: "多蘭之戒", goldTotal: 400 },
  2051: { nameZh: "保衛者號角", goldTotal: 950 },
  3070: { nameZh: "女神之淚", goldTotal: 400 },
  3112: { nameZh: "保衛者冰玉", goldTotal: 950 },
  3177: { nameZh: "保衛者之刃", goldTotal: 950 },
  3184: { nameZh: "保衛者戰鎚", goldTotal: 950 },
  3006: { nameZh: "狂戰士護脛", goldTotal: 1100 },
  3009: { nameZh: "輕靈之靴", goldTotal: 1000 },
  3020: { nameZh: "法師之靴", goldTotal: 1100 },
  3047: { nameZh: "鍍板鋼蓋", goldTotal: 1200 },
  3111: { nameZh: "水星之靴", goldTotal: 1250 },
  3158: { nameZh: "愛歐尼亞之靴", goldTotal: 900 },
  2501: { nameZh: "狂霸血甲", goldTotal: 3300 },
  2502: { nameZh: "無盡絕望", goldTotal: 2800 },
  2503: { nameZh: "黑焰火炬", goldTotal: 2800 },
  2504: { nameZh: "凱尼克欺瞞者", goldTotal: 2900 },
  3003: { nameZh: "大天使之杖", goldTotal: 2900 },
  3004: { nameZh: "魔劍正宗", goldTotal: 2900 },
  3031: { nameZh: "無盡之刃", goldTotal: 3500 },
  3033: { nameZh: "致死宣告", goldTotal: 3000 },
  3036: { nameZh: "多明尼克的問候", goldTotal: 3300 },
  3040: { nameZh: "熾天使的擁抱", goldTotal: 2900 },
  3042: { nameZh: "終極魔劍", goldTotal: 2900 },
  3046: { nameZh: "幻影之舞", goldTotal: 2650 },
  3053: { nameZh: "史特拉克手套", goldTotal: 3200 },
  3065: { nameZh: "振奮盔甲", goldTotal: 2700 },
  3068: { nameZh: "日炎聖盾", goldTotal: 2800 },
  3071: { nameZh: "黑色切割者", goldTotal: 3000 },
  3072: { nameZh: "嗜血者", goldTotal: 3400 },
  3074: { nameZh: "狂怒九頭蛇", goldTotal: 3300 },
  3075: { nameZh: "荊棘之甲", goldTotal: 2450 },
  3078: { nameZh: "三相之力", goldTotal: 3333 },
  3083: { nameZh: "好戰者鎧甲", goldTotal: 3100 },
  3084: { nameZh: "雄心之鋼", goldTotal: 3000 },
  3085: { nameZh: "芮蘭颶風箭", goldTotal: 2650 },
  3089: { nameZh: "死亡之帽", goldTotal: 3500 },
  3091: { nameZh: "智慧末刃", goldTotal: 2800 },
  3094: { nameZh: "衝擊火炮", goldTotal: 2650 },
  3100: { nameZh: "巫妖之禍", goldTotal: 2900 },
  3102: { nameZh: "女妖面紗", goldTotal: 3000 },
  3107: { nameZh: "贖罪神石", goldTotal: 2300 },
  3110: { nameZh: "冰霜之心", goldTotal: 2500 },
  3115: { nameZh: "納什之牙", goldTotal: 2900 },
  3116: { nameZh: "瑞萊的冰晶節杖", goldTotal: 2600 },
  3118: { nameZh: "惡意", goldTotal: 2700 },
  3124: { nameZh: "鬼索的狂暴之刃", goldTotal: 3000 },
  3135: { nameZh: "虛空之杖", goldTotal: 3000 },
  3137: { nameZh: "死墓之花", goldTotal: 3000 },
  3142: { nameZh: "妖夢鬼刀", goldTotal: 2800 },
  3143: { nameZh: "蘭頓之兆", goldTotal: 2700 },
  3153: { nameZh: "殞落王者之劍", goldTotal: 3200 },
  3156: { nameZh: "魔提斯深淵", goldTotal: 3100 },
  3157: { nameZh: "中婭沙漏", goldTotal: 3250 },
  3161: { nameZh: "精進之矛", goldTotal: 3100 },
  3165: { nameZh: "黑魔禁書", goldTotal: 2850 },
  3190: { nameZh: "日輪的加冕", goldTotal: 2200 },
  3222: { nameZh: "米凱的祝福", goldTotal: 2300 },
  3504: { nameZh: "熾灼魔器", goldTotal: 2200 },
  3508: { nameZh: "奪魄之鐮", goldTotal: 3050 },
  3742: { nameZh: "死者肩甲", goldTotal: 2900 },
  3748: { nameZh: "泰坦九頭蛇", goldTotal: 3300 },
  3814: { nameZh: "夜色緣界", goldTotal: 3000 },
  4401: { nameZh: "自然之力", goldTotal: 2800 },
  4628: { nameZh: "視界專注", goldTotal: 2700 },
  4629: { nameZh: "星河馳騁", goldTotal: 3000 },
  4633: { nameZh: "峽谷製造者", goldTotal: 3100 },
  4645: { nameZh: "黯影之炎", goldTotal: 3200 },
  6333: { nameZh: "死亡之舞", goldTotal: 3300 },
  6609: { nameZh: "生化龐克鏈鋸之劍", goldTotal: 3000 },
  6610: { nameZh: "突破天際", goldTotal: 3100 },
  6617: { nameZh: "月之石再生裝置", goldTotal: 2200 },
  6620: { nameZh: "希利亞的迴響", goldTotal: 2200 },
  6621: { nameZh: "破曉之核", goldTotal: 2500 },
  6653: { nameZh: "黎安卓的折磨", goldTotal: 3000 },
  6655: { nameZh: "盧登回音", goldTotal: 2750 },
  6657: { nameZh: "時光之杖", goldTotal: 2600 },
  6662: { nameZh: "寒冰霸拳", goldTotal: 2900 },
  6664: { nameZh: "虛偽光彩", goldTotal: 2800 },
  6665: { nameZh: "千變萬化之賈克修", goldTotal: 3200 },
  6672: { nameZh: "海妖殺手", goldTotal: 3000 },
  6673: { nameZh: "不朽盾弓", goldTotal: 3000 },
  6676: { nameZh: "蒐集者", goldTotal: 3000 },
  6692: { nameZh: "星蝕", goldTotal: 2900 },
  6694: { nameZh: "席利妲咒怨", goldTotal: 3000 },
  6695: { nameZh: "巨蛇鋒牙", goldTotal: 2500 },
  6698: { nameZh: "瀆神九頭蛇", goldTotal: 2850 },
  6699: { nameZh: "電流旋風劍", goldTotal: 3000 },
  6701: { nameZh: "機會", goldTotal: 2700 },
  223069: { nameZh: "虛空獻祭", goldTotal: 6000 },
  226668: { nameZh: "究極九頭蛇", goldTotal: 6000 },
  228002: { nameZh: "烏莉特的法帽", goldTotal: 6000 },
  994403: { nameZh: "黃金鍋鏟", goldTotal: 2500 },
};

export const FALLBACK_STYLE_NAMES_ZH: Record<number, string> = {
  8000: "精準",
  8100: "征服",
  8200: "巫術",
  8300: "啟示",
  8400: "意志",
};

export const FALLBACK_RUNE_NAMES_ZH: Record<number, { key: string; nameZh: string; styleId: number }> = {
  8005: { key: "PressTheAttack", nameZh: "強攻", styleId: 8000 },
  8008: { key: "LethalTempo", nameZh: "致命節奏", styleId: 8000 },
  8010: { key: "Conqueror", nameZh: "征服者", styleId: 8000 },
  8009: { key: "PresenceOfMind", nameZh: "氣定神閒", styleId: 8000 },
  8014: { key: "CoupDeGrace", nameZh: "致命一擊", styleId: 8000 },
  8017: { key: "CutDown", nameZh: "斬殺", styleId: 8000 },
  8299: { key: "LastStand", nameZh: "背水一戰", styleId: 8000 },
  9101: { key: "AbsorbLife", nameZh: "吸取生命", styleId: 8000 },
  9103: { key: "LegendBloodline", nameZh: "傳奇：血脈", styleId: 8000 },
  9104: { key: "LegendAlacrity", nameZh: "傳奇：敏捷", styleId: 8000 },
  9105: { key: "LegendHaste", nameZh: "傳奇：疾速", styleId: 8000 },
  9111: { key: "Triumph", nameZh: "凱旋", styleId: 8000 },
  8106: { key: "UltimateHunter", nameZh: "終焉獵人", styleId: 8100 },
  8112: { key: "Electrocute", nameZh: "死亡電刑", styleId: 8100 },
  8126: { key: "CheapShot", nameZh: "凌虐", styleId: 8100 },
  8128: { key: "DarkHarvest", nameZh: "靈魂收割", styleId: 8100 },
  8135: { key: "TreasureHunter", nameZh: "寶藏獵人", styleId: 8100 },
  8139: { key: "TasteOfBlood", nameZh: "血噬", styleId: 8100 },
  8140: { key: "GrislyMementos", nameZh: "恐懼紀念物", styleId: 8100 },
  8143: { key: "SuddenImpact", nameZh: "即刻衝擊", styleId: 8100 },
  9923: { key: "HailOfBlades", nameZh: "刀鋒之雹", styleId: 8100 },
  8210: { key: "Transcendence", nameZh: "卓越", styleId: 8200 },
  8214: { key: "SummonAery", nameZh: "召喚艾莉", styleId: 8200 },
  8224: { key: "AxiomArcanist", nameZh: "公理奧術大師", styleId: 8200 },
  8226: { key: "ManaflowBand", nameZh: "附魔之帶", styleId: 8200 },
  8229: { key: "ArcaneComet", nameZh: "奧術彗星", styleId: 8200 },
  8236: { key: "GatheringStorm", nameZh: "暴風凝聚", styleId: 8200 },
  8237: { key: "Scorch", nameZh: "焦灼", styleId: 8200 },
  8304: { key: "MagicalFootwear", nameZh: "魔法靈靴", styleId: 8300 },
  8345: { key: "BiscuitDelivery", nameZh: "乾糧快遞", styleId: 8300 },
  8347: { key: "CosmicInsight", nameZh: "銀河視界", styleId: 8300 },
  8369: { key: "FirstStrike", nameZh: "先發制人", styleId: 8300 },
  8401: { key: "ShieldBash", nameZh: "盾擊", styleId: 8400 },
  8429: { key: "Conditioning", nameZh: "調節", styleId: 8400 },
  8437: { key: "GraspOfTheUndying", nameZh: "不死之握", styleId: 8400 },
  8439: { key: "Aftershock", nameZh: "裂地衝擊", styleId: 8400 },
  8444: { key: "SecondWind", nameZh: "回春", styleId: 8400 },
  8446: { key: "Demolish", nameZh: "爆破", styleId: 8400 },
  8451: { key: "Overgrowth", nameZh: "過度生長", styleId: 8400 },
  8453: { key: "Revitalize", nameZh: "甦醒", styleId: 8400 },
  8463: { key: "FontOfLife", nameZh: "生命之泉", styleId: 8400 },
  8465: { key: "Guardian", nameZh: "神聖守護", styleId: 8400 },
  8473: { key: "BonePlating", nameZh: "骨甲", styleId: 8400 },
};

export const FALLBACK_SPELL_META: Record<number, { key: string; nameZh: string }> = {
  1: { key: "SummonerBoost", nameZh: "淨化" },
  3: { key: "SummonerExhaust", nameZh: "虛弱" },
  4: { key: "SummonerFlash", nameZh: "閃現" },
  6: { key: "SummonerHaste", nameZh: "鬼步" },
  7: { key: "SummonerHeal", nameZh: "治療" },
  13: { key: "SummonerMana", nameZh: "清晰" },
  14: { key: "SummonerDot", nameZh: "點燃" },
  21: { key: "SummonerBarrier", nameZh: "光盾" },
  32: { key: "SummonerSnowball", nameZh: "標記" },
};

const DEFAULT_PATCH = "16.23.1";

function makeRunePage(
  primaryStyleId: number,
  subStyleId: number,
  primaryPerkIds: number[],
  secondaryPerkIds: number[],
  statModIds: number[] = [5008, 5008, 5001]
): OpggRunePage {
  return {
    primaryStyleId,
    subStyleId,
    primaryPerkIds,
    secondaryPerkIds,
    statModIds,
    pickRate: 0.5,
    winRate: 0.52,
  };
}

interface FlexVariantTemplate {
  id: string;
  labelZh: string;
  styleTag: BuildStyleTag;
  starterIds: number[];
  bootsId: number;
  coreIds: number[];
  situationalIds: number[];
  runePage: OpggRunePage;
  skillOrder: string[];
  summonerSpellIds: number[];
}

function toBuildVariant(t: FlexVariantTemplate): BuildVariant {
  return {
    id: t.id,
    labelZh: t.labelZh,
    styleTag: t.styleTag,
    isRecommendedPivot: false,
    pivotReasonZh: null,
    starterIds: [...t.starterIds],
    bootsId: t.bootsId,
    coreIds: [...t.coreIds],
    situationalIds: [...t.situationalIds],
    runePage: {
      ...t.runePage,
      primaryPerkIds: [...t.runePage.primaryPerkIds],
      secondaryPerkIds: [...t.runePage.secondaryPerkIds],
      statModIds: [...t.runePage.statModIds],
    },
    skillOrder: [...t.skillOrder],
    summonerSpellIds: [...t.summonerSpellIds],
  };
}

const RUNE_PRESETS = {
  LETHAL_TEMPO_AD: makeRunePage(8000, 8100, [8008, 9101, 9104, 8014], [8139, 8135], [5005, 5008, 5001]),
  PTA_AD: makeRunePage(8000, 8100, [8005, 8009, 9103, 8014], [8139, 8135], [5005, 5008, 5001]),
  CONQUEROR_BRUISER: makeRunePage(8000, 8400, [8010, 9111, 9105, 8299], [8444, 8451], [5008, 5008, 5001]),
  DARK_HARVEST_AP: makeRunePage(8100, 8000, [8128, 8143, 8140, 8106], [8009, 8014], [5008, 5008, 5001]),
  DARK_HARVEST_CHEAP: makeRunePage(8100, 8200, [8128, 8126, 8140, 8106], [8226, 8210], [5008, 5008, 5001]),
  ELECTROCUTE_ASSASSIN: makeRunePage(8100, 8000, [8112, 8143, 8140, 8135], [9111, 8014], [5008, 5008, 5001]),
  HOB_BURST: makeRunePage(8100, 8000, [9923, 8143, 8140, 8106], [9111, 8014], [5005, 5008, 5001]),
  COMET_POKE: makeRunePage(8200, 8000, [8229, 8226, 8210, 8237], [8009, 8014], [5008, 5008, 5001]),
  AERY_SUPPORT: makeRunePage(8200, 8400, [8214, 8226, 8210, 8237], [8463, 8453], [5007, 5008, 5001]),
  FIRST_STRIKE_POKE: makeRunePage(8300, 8200, [8369, 8304, 8345, 8347], [8226, 8210], [5008, 5008, 5001]),
  AFTERSHOCK_TANK: makeRunePage(8400, 8000, [8439, 8463, 8429, 8451], [9111, 9105], [5007, 5001, 5011]),
  GRASP_TANK: makeRunePage(8400, 8000, [8437, 8446, 8429, 8451], [8009, 9105], [5007, 5001, 5011]),
  GUARDIAN_SUPPORT: makeRunePage(8400, 8200, [8465, 8401, 8444, 8453], [8226, 8210], [5007, 5001, 5011]),
};

/**
 * Curated ARAM dual-build / flex champion registry (21+ champions).
 * All item, rune, and summoner spell IDs are legal on Howling Abyss (Map 12).
 */
export const FLEX_BUILD_REGISTRY: Record<number, FlexVariantTemplate[]> = {
  // 145 Kai'Sa
  145: [
    {
      id: "ad-onhit",
      labelZh: "AD 攻速/特效流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6672, 3124, 3091, 3085, 3036, 3072],
      situationalIds: [3153, 3033, 3156, 3031],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ap-poke",
      labelZh: "AP W-Poke 流",
      styleTag: "AP",
      starterIds: [3112, 3070],
      bootsId: 3020,
      coreIds: [3118, 3042, 4645, 3089, 3135, 3102],
      situationalIds: [3157, 4628, 3165, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_AP,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 54 Malphite
  54: [
    {
      id: "tank",
      labelZh: "純坦開戰流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3068, 3075, 2504, 3110, 3083, 6665],
      situationalIds: [3143, 4401, 2502, 3190],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["E", "W", "Q"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP 核彈爆發流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 3089, 3135, 3157, 4628],
      situationalIds: [6655, 3165, 3102, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_AP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 75 Nasus
  75: [
    {
      id: "tank",
      labelZh: "半坦 Q 疊層流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3078, 3084, 3065, 3075, 3110, 6665],
      situationalIds: [3083, 2504, 3143, 3053],
      runePage: RUNE_PRESETS.GRASP_TANK,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 6],
    },
    {
      id: "ap-poke",
      labelZh: "AP E-Poke 燒烤流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [2503, 6653, 3116, 3089, 3135, 3165],
      situationalIds: [3118, 3157, 4628, 3137],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 110 Varus
  110: [
    {
      id: "lethality",
      labelZh: "物穿 Poke 流",
      styleTag: "LETHALITY",
      starterIds: [3184, 3070],
      bootsId: 3158,
      coreIds: [3042, 6694, 6701, 3142, 3814, 6692],
      situationalIds: [6695, 6609, 3156],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ad-onhit",
      labelZh: "AD 攻速特效流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [3153, 3124, 3085, 3091, 3036, 6673],
      situationalIds: [3033, 6672, 3156],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ap-burst",
      labelZh: "AP 爆破流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3115, 4645, 3089, 3135, 3157, 4628],
      situationalIds: [3118, 3165, 3102],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["W", "Q", "E"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 236 Lucian
  236: [
    {
      id: "ad-crit",
      labelZh: "AD 暴擊流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3158,
      coreIds: [3508, 3031, 3094, 3036, 3072, 6673],
      situationalIds: [3033, 6676, 3156],
      runePage: RUNE_PRESETS.PTA_AD,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ap-poke",
      labelZh: "AP W-大招流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [6655, 4645, 3089, 3135, 3100, 3118],
      situationalIds: [3157, 3165, 3102],
      runePage: RUNE_PRESETS.FIRST_STRIKE_POKE,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 21 Miss Fortune
  21: [
    {
      id: "ad-crit",
      labelZh: "AD 暴擊/物穿流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6676, 3031, 3036, 3094, 3072, 3814],
      situationalIds: [3033, 6694, 6695, 6673],
      runePage: RUNE_PRESETS.PTA_AD,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ap-poke",
      labelZh: "AP E-緩速折磨流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [2503, 6653, 3116, 4628, 3135, 3165],
      situationalIds: [3118, 3089, 3157],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 13],
    },
  ],
  // 57 Maokai
  57: [
    {
      id: "tank",
      labelZh: "純坦開戰流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [2502, 3065, 3075, 2504, 6665, 3083],
      situationalIds: [3110, 4401, 3190],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-poke",
      labelZh: "AP 樹精消耗流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [2503, 6653, 3116, 3165, 3135, 4628],
      situationalIds: [3118, 3157, 3089],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 96 Kog'Maw
  96: [
    {
      id: "ad-onhit",
      labelZh: "AD 攻速特效流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [3124, 3153, 3085, 3091, 3036, 6673],
      situationalIds: [3033, 3143, 3156],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["W", "Q", "E"],
      summonerSpellIds: [4, 7],
    },
    {
      id: "ap-poke",
      labelZh: "AP 砲台法師流",
      styleTag: "AP",
      starterIds: [3112, 3070],
      bootsId: 3020,
      coreIds: [6655, 3040, 6653, 4645, 3089, 3135],
      situationalIds: [3116, 3165, 3102],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 13],
    },
  ],
  // 102 Shyvana
  102: [
    {
      id: "ap-poke",
      labelZh: "AP 龍女噴火流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3115, 4645, 3089, 3135, 4628, 3157],
      situationalIds: [6653, 3165, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_AP,
      skillOrder: ["E", "W", "Q"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "tank",
      labelZh: "純坦/半坦鬥士流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3161, 3084, 3748, 3053, 2504, 6665],
      situationalIds: [3075, 3143, 6610],
      runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
      skillOrder: ["E", "W", "Q"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 53 Blitzcrank
  53: [
    {
      id: "tank",
      labelZh: "純坦抓人流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3190, 3110, 2504, 3075, 3083, 6665],
      situationalIds: [3143, 4401, 3065],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP 秒殺勾流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 3100, 3089, 3135, 3157],
      situationalIds: [6655, 3165, 3102],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 20 Nunu
  20: [
    {
      id: "ap-burst",
      labelZh: "AP 雪球核彈流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [6655, 4645, 3089, 3135, 3157, 3102],
      situationalIds: [6653, 3165, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "tank",
      labelZh: "純坦控場流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3068, 3065, 3075, 2504, 6665, 3083],
      situationalIds: [2502, 3143, 4401],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 17 Teemo
  17: [
    {
      id: "ap-poke",
      labelZh: "AP 蘑菇折磨流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 6653, 2503, 4645, 3089, 3135],
      situationalIds: [3165, 3157, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 14],
    },
    {
      id: "ad-onhit",
      labelZh: "AD 攻速特效流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [3115, 6672, 3124, 3153, 3091, 3036],
      situationalIds: [3033, 3085, 3157],
      runePage: RUNE_PRESETS.PTA_AD,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 7],
    },
  ],
  // 29 Twitch
  29: [
    {
      id: "ad-crit",
      labelZh: "AD 隱身爆射流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6676, 3085, 3031, 3036, 3072, 6673],
      situationalIds: [3153, 3033, 3156],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 7],
    },
    {
      id: "ap-poke",
      labelZh: "AP 毒爆流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3158,
      coreIds: [3115, 3089, 4645, 3157, 3102, 3135],
      situationalIds: [3165, 6653, 3137],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["E", "W", "Q"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 22 Ashe
  22: [
    {
      id: "ad-crit",
      labelZh: "AD 傳統風箏流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6672, 3085, 3031, 3036, 3153, 3072],
      situationalIds: [3033, 3091, 6673],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["W", "Q", "E"],
      summonerSpellIds: [4, 7],
    },
    {
      id: "ap-poke",
      labelZh: "AP 大招 CD 流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3158,
      coreIds: [3118, 6653, 4628, 3165, 3135, 3089],
      situationalIds: [3157, 2503, 3137],
      runePage: RUNE_PRESETS.COMET_POKE,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 35 Shaco
  35: [
    {
      id: "ap-poke",
      labelZh: "AP 驚嚇魔盒流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3158,
      coreIds: [2503, 6653, 3118, 4628, 3089, 3135],
      situationalIds: [3157, 3165, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 14],
    },
    {
      id: "ad-crit",
      labelZh: "AD 暴擊背刺流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6676, 3031, 6692, 3036, 3142, 3814],
      situationalIds: [6695, 3033, 6701],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 14],
    },
  ],
  // 43 Karma
  43: [
    {
      id: "ap-poke",
      labelZh: "AP RQ 轟炸流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 6655, 4645, 3089, 3135, 4628],
      situationalIds: [3165, 3157, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "support",
      labelZh: "輔助護盾流",
      styleTag: "SUPPORT",
      starterIds: [3112],
      bootsId: 3158,
      coreIds: [6617, 6620, 3504, 3107, 6621, 3222],
      situationalIds: [3190, 3165, 3157],
      runePage: RUNE_PRESETS.AERY_SUPPORT,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 3],
    },
  ],
  // 31 Cho'Gath
  31: [
    {
      id: "tank",
      labelZh: "純坦巨獸流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3084, 3068, 2504, 3075, 3083, 6665],
      situationalIds: [2502, 3143, 4401],
      runePage: RUNE_PRESETS.GRASP_TANK,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP 法刺控制流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 3089, 3135, 3157, 3102],
      situationalIds: [6655, 3165, 4628],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 32 Amumu
  32: [
    {
      id: "tank",
      labelZh: "純坦團控流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3068, 6664, 3075, 2504, 6665, 3083],
      situationalIds: [3110, 3143, 4401],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP 核彈大招流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 6653, 3089, 3135, 3157],
      situationalIds: [3165, 3102, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 111 Nautilus
  111: [
    {
      id: "tank",
      labelZh: "純坦開戰流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3083, 2502, 3075, 2504, 3190, 6665],
      situationalIds: [3110, 3143, 4401],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP 重擊爆發流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 3089, 3135, 3157, 3102],
      situationalIds: [6655, 3165, 4628],
      runePage: RUNE_PRESETS.DARK_HARVEST_CHEAP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 81 Ezreal
  81: [
    {
      id: "ad-caster",
      labelZh: "AD 魔劍三項流",
      styleTag: "AD",
      starterIds: [3184, 3070],
      bootsId: 3158,
      coreIds: [3078, 3042, 6694, 3161, 3072, 3156],
      situationalIds: [3036, 3033, 3110],
      runePage: RUNE_PRESETS.PTA_AD,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 21],
    },
    {
      id: "ap-burst",
      labelZh: "AP 狙擊爆發流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [6655, 3100, 4645, 3089, 3135, 3157],
      situationalIds: [3118, 3165, 3137],
      runePage: RUNE_PRESETS.DARK_HARVEST_AP,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 21],
    },
  ],
  // 98 Shen
  98: [
    {
      id: "tank",
      labelZh: "純坦護盾流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3084, 6664, 3748, 3065, 3075, 2504],
      situationalIds: [3083, 3143, 6665],
      runePage: RUNE_PRESETS.GRASP_TANK,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "support",
      labelZh: "守護半坦流",
      styleTag: "SUPPORT",
      starterIds: [2051],
      bootsId: 3158,
      coreIds: [3190, 3107, 3222, 3065, 3075, 2504],
      situationalIds: [3083, 3143, 6665],
      runePage: RUNE_PRESETS.GUARDIAN_SUPPORT,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 5 Xin Zhao
  5: [
    {
      id: "ad-bruiser",
      labelZh: "AD 鬥士吸血半坦流",
      styleTag: "AD",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [6610, 3078, 3053, 6333, 3065, 3074],
      situationalIds: [3748, 3071, 6698, 2504],
      runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-onhit",
      labelZh: "AP 攻速回血刺擊流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3115, 4633, 3100, 3089, 3157, 3065],
      situationalIds: [4645, 3135, 3165, 2504],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 24 Jax
  24: [
    {
      id: "ad-bruiser",
      labelZh: "AD 三項半坦戰神流",
      styleTag: "AD",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [3078, 6610, 3053, 6333, 3153, 3065],
      situationalIds: [3074, 3748, 2504, 3143],
      runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-burst",
      labelZh: "AP W-巫妖爆發流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3115, 3100, 4645, 3089, 3157, 3135],
      situationalIds: [4633, 3165, 3102],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 4 Twisted Fate
  4: [
    {
      id: "ap-burst",
      labelZh: "AP 巫妖抽牌控制流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3158,
      coreIds: [6655, 3100, 3094, 3089, 3157, 3135],
      situationalIds: [4629, 3165, 3102],
      runePage: RUNE_PRESETS.FIRST_STRIKE_POKE,
      skillOrder: ["Q", "W", "E"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ad-onhit",
      labelZh: "AD 攻速火炮風箏流",
      styleTag: "AD",
      starterIds: [3184],
      bootsId: 3006,
      coreIds: [6672, 3094, 3124, 3085, 3036, 3072],
      situationalIds: [3091, 3153, 3033],
      runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
      skillOrder: ["E", "W", "Q"],
      summonerSpellIds: [4, 6],
    },
  ],
  // 106 Volibear
  106: [
    {
      id: "tank",
      labelZh: "純坦/半坦開戰流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [6664, 3084, 3065, 3075, 2504, 6665],
      situationalIds: [3083, 2502, 3143],
      runePage: RUNE_PRESETS.GRASP_TANK,
      skillOrder: ["W", "Q", "E"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "ap-bruiser",
      labelZh: "AP 峽谷納什雙修流",
      styleTag: "AP",
      starterIds: [2051],
      bootsId: 3158,
      coreIds: [4633, 3115, 3065, 3089, 3157, 2504],
      situationalIds: [4629, 3135, 3165],
      runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
      skillOrder: ["W", "E", "Q"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 79 Gragas
  79: [
    {
      id: "ap-burst",
      labelZh: "AP 核彈大招秒殺流",
      styleTag: "AP",
      starterIds: [3112],
      bootsId: 3020,
      coreIds: [3118, 4645, 3100, 3089, 3157, 3135],
      situationalIds: [6655, 4629, 3165],
      runePage: RUNE_PRESETS.DARK_HARVEST_AP,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
    {
      id: "tank",
      labelZh: "純坦 CD 控制擾亂流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3158,
      coreIds: [6662, 3068, 3065, 2504, 3110, 6665],
      situationalIds: [3083, 3143, 4401],
      runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
      skillOrder: ["E", "Q", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
  // 77 Udyr
  77: [
    {
      id: "tank",
      labelZh: "AP 鳳凰坦流",
      styleTag: "TANK",
      starterIds: [2051],
      bootsId: 3111,
      coreIds: [6653, 2502, 3065, 2504, 6665, 3075],
      situationalIds: [4633, 3083, 3143],
      runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
      skillOrder: ["R", "W", "E"],
      summonerSpellIds: [4, 6],
    },
    {
      id: "lethality",
      labelZh: "AD 一拳物穿爆發流",
      styleTag: "LETHALITY",
      starterIds: [3184],
      bootsId: 3009,
      coreIds: [6698, 6610, 3078, 3053, 6333, 6694],
      situationalIds: [3748, 3074, 3814],
      runePage: RUNE_PRESETS.HOB_BURST,
      skillOrder: ["Q", "E", "W"],
      summonerSpellIds: [4, 32],
    },
  ],
};

export type ArchetypeKey = "MAGE" | "MARKSMAN" | "FIGHTER" | "TANK" | "ASSASSIN" | "SUPPORT";

const ARCHETYPE_TEMPLATES: Record<ArchetypeKey, FlexVariantTemplate> = {
  MARKSMAN: {
    id: "archetype-marksman",
    labelZh: "通用 AD 射手流",
    styleTag: "AD",
    starterIds: [3184],
    bootsId: 3006,
    coreIds: [6672, 3085, 3031, 3036, 3072, 6673],
    situationalIds: [3033, 3153, 3156],
    runePage: RUNE_PRESETS.LETHAL_TEMPO_AD,
    skillOrder: ["Q", "W", "E"],
    summonerSpellIds: [4, 7],
  },
  MAGE: {
    id: "archetype-mage",
    labelZh: "通用 AP 法師流",
    styleTag: "AP",
    starterIds: [3112],
    bootsId: 3020,
    coreIds: [6655, 4645, 3089, 3135, 3157, 6653],
    situationalIds: [3165, 3102, 3137],
    runePage: RUNE_PRESETS.COMET_POKE,
    skillOrder: ["Q", "E", "W"],
    summonerSpellIds: [4, 21],
  },
  FIGHTER: {
    id: "archetype-fighter",
    labelZh: "通用鬥士半坦流",
    styleTag: "AD",
    starterIds: [2051],
    bootsId: 3111,
    coreIds: [6610, 3071, 3053, 6333, 3065, 6665],
    situationalIds: [3075, 3143, 6609],
    runePage: RUNE_PRESETS.CONQUEROR_BRUISER,
    skillOrder: ["Q", "E", "W"],
    summonerSpellIds: [4, 32],
  },
  TANK: {
    id: "archetype-tank",
    labelZh: "通用純坦開戰流",
    styleTag: "TANK",
    starterIds: [2051],
    bootsId: 3111,
    coreIds: [3084, 3068, 3075, 2504, 6665, 3083],
    situationalIds: [2502, 3143, 4401],
    runePage: RUNE_PRESETS.AFTERSHOCK_TANK,
    skillOrder: ["Q", "W", "E"],
    summonerSpellIds: [4, 32],
  },
  ASSASSIN: {
    id: "archetype-assassin",
    labelZh: "通用物穿刺客流",
    styleTag: "LETHALITY",
    starterIds: [3184],
    bootsId: 3158,
    coreIds: [6692, 3142, 6701, 6694, 3814, 6695],
    situationalIds: [6609, 3156, 6676],
    runePage: RUNE_PRESETS.ELECTROCUTE_ASSASSIN,
    skillOrder: ["Q", "E", "W"],
    summonerSpellIds: [4, 32],
  },
  SUPPORT: {
    id: "archetype-support",
    labelZh: "通用輔助增益流",
    styleTag: "SUPPORT",
    starterIds: [3112],
    bootsId: 3158,
    coreIds: [6617, 6620, 3504, 3107, 3222, 6621],
    situationalIds: [3190, 3165, 3157],
    runePage: RUNE_PRESETS.AERY_SUPPORT,
    skillOrder: ["E", "Q", "W"],
    summonerSpellIds: [4, 3],
  },
};

const AD_FLEX_PIVOT_CHAMPS = new Set<number>([145, 29, 96, 110, 21, 22, 81]);
const TANK_FLEX_PIVOT_CHAMPS = new Set<number>([54, 57, 32, 31, 53, 20, 102, 98, 111]);

/**
 * Resolves a ChampionStatic record from StaticDataStore or returns a clean fallback.
 */
export function resolveChampionStatic(
  championId: number,
  staticData: StaticDataStore
): ChampionStatic {
  const existing = staticData.championsById.get(championId);
  if (existing) {
    return existing;
  }
  const fb = FALLBACK_CHAMPION_PROFILES[championId];
  const patch = staticData.patchVersion || DEFAULT_PATCH;
  if (fb) {
    return {
      id: championId,
      key: fb.key,
      nameZh: fb.nameZh,
      titleZh: "",
      tags: [...fb.tags],
      iconUrl: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/champion/${fb.key}.png`,
    };
  }
  return {
    id: championId,
    key: `Champion${championId}`,
    nameZh: `英雄 #${championId}`,
    titleZh: "",
    tags: ["Mage"],
    iconUrl: "",
  };
}

/**
 * Classifies a champion's baseline damage & role profile using static tags,
 * Wiki ARAM metadata, and curated fallback definitions.
 */
export function classifyChampionRole(
  championId: number,
  staticData: StaticDataStore,
  balance: AramBalanceMod | null
): {
  isPhysical: boolean;
  isMagic: boolean;
  isTank: boolean;
  isSupport: boolean;
  isSquishy: boolean;
} {
  const fb = FALLBACK_CHAMPION_PROFILES[championId];
  const champ = staticData.championsById.get(championId);
  const tags = champ?.tags?.length ? champ.tags : fb?.tags ?? [];
  const primaryTag = tags[0] ?? "";
  const heroTypes = balance?.heroTypes ?? [];
  const adaptive = balance?.adaptiveType?.toLowerCase() ?? "";

  const isTank =
    fb?.isTank ??
    (primaryTag === "Tank" ||
      heroTypes.some((t) => t.toLowerCase().includes("tank") || t.toLowerCase().includes("warden") || t.toLowerCase().includes("vanguard")));

  const isSupport =
    fb?.isSupport ??
    (primaryTag === "Support" ||
      tags.includes("Support") && (primaryTag === "Mage" || primaryTag === "Support"));

  let isPhysical = false;
  let isMagic = false;

  if (fb) {
    isPhysical = fb.damage === "AD" || fb.damage === "MIXED";
    isMagic = fb.damage === "AP" || fb.damage === "MIXED";
  } else if (adaptive.includes("magic")) {
    isMagic = true;
  } else if (adaptive.includes("physical")) {
    isPhysical = true;
  } else if (primaryTag === "Marksman" || primaryTag === "Fighter" || primaryTag === "Assassin") {
    isPhysical = true;
  } else if (primaryTag === "Mage" || primaryTag === "Support") {
    isMagic = true;
  }

  const isSquishy =
    fb?.isSquishy ??
    (!isTank && (tags.includes("Marksman") || tags.includes("Mage") || tags.includes("Assassin") || tags.includes("Support")));

  return { isPhysical, isMagic, isTank, isSupport, isSquishy };
}

/**
 * Computes team-wide damage & role counts plus Traditional Chinese composition warnings.
 */
export function computeTeamCompSummary(
  championIds: number[],
  staticData: StaticDataStore,
  getBalance: (id: number) => AramBalanceMod | null
): TeamCompSummary {
  let physicalCount = 0;
  let magicCount = 0;
  let tankCount = 0;
  let supportCount = 0;

  for (const id of championIds) {
    if (!id) continue;
    const role = classifyChampionRole(id, staticData, getBalance(id));
    if (role.isPhysical) physicalCount += 1;
    if (role.isMagic) magicCount += 1;
    if (role.isTank) tankCount += 1;
    if (role.isSupport) supportCount += 1;
  }

  const warningsZh: string[] = [];
  if (tankCount === 0 && championIds.length >= 3) {
    warningsZh.push("缺乏前排坦克");
  }
  if (magicCount >= 4 || (physicalCount === 0 && championIds.length >= 3)) {
    warningsZh.push("魔法傷害過高，易被敵方堆魔防針對");
  } else if (physicalCount >= 4 && magicCount === 0) {
    warningsZh.push("全物理陣容，易被敵方堆護甲針對");
  }

  return {
    physicalCount,
    magicCount,
    tankCount,
    supportCount,
    warningsZh,
  };
}

/**
 * Resolves the archetype fallback template from ChampionStatic.tags.
 */
export function resolveArchetypeKey(champion: ChampionStatic): ArchetypeKey {
  const primary = champion.tags[0];
  switch (primary) {
    case "Marksman":
      return "MARKSMAN";
    case "Tank":
      return "TANK";
    case "Fighter":
      return "FIGHTER";
    case "Assassin":
      return "ASSASSIN";
    case "Support":
      return "SUPPORT";
    case "Mage":
    default:
      return "MAGE";
  }
}

export function buildArchetypeFallbackVariant(champion: ChampionStatic): BuildVariant {
  const key = resolveArchetypeKey(champion);
  return toBuildVariant(ARCHETYPE_TEMPLATES[key]);
}

function inferStyleTagFromItems(
  itemIds: number[],
  bootsId: number,
  champion: ChampionStatic,
  staticData: StaticDataStore,
  balance: AramBalanceMod | null
): BuildStyleTag {
  let apScore = 0;
  let adScore = 0;
  let lethalityScore = 0;
  let tankScore = 0;
  let supportScore = 0;

  if (bootsId === 3020) apScore += 1;
  if (bootsId === 3006) adScore += 1;
  if (bootsId === 3047 || bootsId === 3111) tankScore += 0.5;

  const supportItems = new Set([6617, 6620, 3504, 3107, 3222, 6621, 3190, 3011]);
  const tankItems = new Set([3084, 3083, 3068, 2502, 2504, 3075, 3143, 3110, 3065, 4401, 6665, 6662, 6664]);
  const lethalityItems = new Set([6692, 6694, 6695, 3142, 6698, 6699, 6701, 3814]);

  for (const id of itemIds) {
    if (supportItems.has(id)) supportScore += 2;
    if (tankItems.has(id)) tankScore += 2;
    if (lethalityItems.has(id)) lethalityScore += 2;

    const item = staticData.itemsById.get(id);
    if (item) {
      if (item.stats.ap >= 40) apScore += 2;
      if (item.stats.ad >= 30) adScore += 2;
      if (item.stats.lethality > 0) lethalityScore += 2;
      if (item.stats.armor >= 30 || item.stats.mr >= 30 || (item.stats.hp >= 350 && item.stats.ad === 0 && item.stats.ap === 0)) {
        tankScore += 1.5;
      }
    } else {
      const fbMeta = FALLBACK_ITEM_META[id];
      if (fbMeta) {
        if ([3118, 6655, 6653, 4645, 3089, 3135, 3137, 2503, 3115, 3100, 4628, 3040].includes(id)) apScore += 2;
        if ([6672, 3124, 3153, 3031, 3036, 3085, 3042, 3508, 6676, 3078, 6610].includes(id)) adScore += 2;
      }
    }
  }

  if (supportScore >= 4) return "SUPPORT";
  if (lethalityScore >= 4 && lethalityScore >= adScore) return "LETHALITY";
  if (tankScore >= 4 && tankScore >= apScore && tankScore >= adScore) return "TANK";
  if (apScore >= adScore && apScore > 0) return "AP";
  if (adScore > apScore) return "AD";

  const role = classifyChampionRole(champion.id, staticData, balance);
  if (role.isTank) return "TANK";
  if (role.isSupport) return "SUPPORT";
  if (role.isPhysical && !role.isMagic) return "AD";
  return "AP";
}

function buildOpggPrimaryVariant(
  champion: ChampionStatic,
  opggData: OpggAramData,
  staticData: StaticDataStore,
  balance: AramBalanceMod | null
): BuildVariant | null {
  if (opggData.isFallback || opggData.coreItems.length === 0) {
    return null;
  }

  const starterIds = opggData.starterItems[0]?.ids?.slice() ?? [];
  const bootsId = opggData.boots[0]?.ids?.[0] ?? 3020;

  const coreSet: number[] = [];
  const pushUnique = (id: number) => {
    if (id && id !== bootsId && !coreSet.includes(id)) {
      coreSet.push(id);
    }
  };

  const coreFirst = (opggData.coreItems[0]?.ids ?? []).filter((id) => id && id !== bootsId);
  const preliminaryStyle = inferStyleTagFromItems(coreFirst, bootsId, champion, staticData, balance);

  const isOffStyleItem = (id: number, tag: BuildStyleTag): boolean => {
    const item = staticData.itemsById.get(id);
    if (!item) return false;
    if (tag === "AD" || tag === "LETHALITY") {
      // Allow hybrid items like Guinsoo's (3124) or Nashor's? Keep Guinsoo's (has AS), reject pure AP (no AD, no AS)
      return item.stats.ap >= 55 && item.stats.ad === 0 && item.stats.attackSpeed === 0;
    }
    if (tag === "AP") {
      return (item.stats.ad >= 30 || item.stats.lethality > 0 || item.stats.crit > 0) && item.stats.ap === 0;
    }
    return false;
  };

  for (const id of coreFirst) {
    pushUnique(id);
  }
  for (const entry of opggData.lastItems) {
    for (const id of entry.ids) {
      if (coreSet.length >= 6) break;
      if (isOffStyleItem(id, preliminaryStyle)) continue;
      pushUnique(id);
    }
    if (coreSet.length >= 6) break;
  }

  const styleTag = inferStyleTagFromItems(coreSet, bootsId, champion, staticData, balance);

  // Top up to 6 items from matching flex/archetype template if OP.GG only provided 3-4 items.
  const matchingFlex =
    FLEX_BUILD_REGISTRY[champion.id]?.find((t) => t.styleTag === styleTag) ??
    ARCHETYPE_TEMPLATES[resolveArchetypeKey(champion)];
  for (const fallbackId of matchingFlex.coreIds) {
    if (coreSet.length >= 6) break;
    pushUnique(fallbackId);
  }

  const styleNames: Record<BuildStyleTag, string> = {
    AD: "AD",
    AP: "AP",
    TANK: "純坦",
    LETHALITY: "物穿",
    SUPPORT: "輔助",
    HYBRID: "混傷",
  };

  const situationalIds = matchingFlex.situationalIds.filter((id) => !coreSet.includes(id));

  return {
    id: "opgg-primary",
    labelZh: `OP.GG 主流 (${styleNames[styleTag]})`,
    styleTag,
    isRecommendedPivot: false,
    pivotReasonZh: null,
    starterIds: starterIds.length > 0 ? starterIds : [...matchingFlex.starterIds],
    bootsId,
    coreIds: coreSet.slice(0, 6),
    situationalIds,
    runePage: opggData.runes[0] ?? matchingFlex.runePage,
    skillOrder: opggData.skillOrders[0]?.order?.length ? opggData.skillOrders[0].order : [...matchingFlex.skillOrder],
    summonerSpellIds: opggData.summonerSpells[0]?.ids?.length
      ? opggData.summonerSpells[0].ids
      : [...matchingFlex.summonerSpellIds],
  };
}

/**
 * Builds all available BuildVariants for the champion and flags any team-comp pivot recommendation.
 */
export function buildFlexVariantsForComp(input: {
  championId: number;
  teammateIds: number[];
  staticData: StaticDataStore;
  getBalance: (id: number) => AramBalanceMod | null;
  opggData: OpggAramData;
}): { variants: BuildVariant[]; teamComp: TeamCompSummary } {
  const { championId, teammateIds, staticData, getBalance, opggData } = input;
  const champion = resolveChampionStatic(championId, staticData);
  const fullTeamIds = [championId, ...teammateIds.filter((id) => id !== championId)];
  const teamComp = computeTeamCompSummary(fullTeamIds, staticData, getBalance);

  // Also count team composition excluding player's default flexible classification when evaluating pivot needs,
  // while keeping total team counts clear.
  const allyRoles = fullTeamIds.map((id) => classifyChampionRole(id, staticData, getBalance(id)));
  const squishyCount = allyRoles.filter((r) => r.isSquishy).length;
  const nonSelfRoles = teammateIds
    .filter((id) => id !== championId)
    .map((id) => classifyChampionRole(id, staticData, getBalance(id)));
  const nonSelfPhysicalCount = nonSelfRoles.filter((r) => r.isPhysical).length;
  const nonSelfMagicCount = nonSelfRoles.filter((r) => r.isMagic).length;
  const nonSelfTankCount = nonSelfRoles.filter((r) => r.isTank).length;

  const variants: BuildVariant[] = [];
  const opggPrimary = buildOpggPrimaryVariant(champion, opggData, staticData, getBalance(championId));
  const registryTemplates = FLEX_BUILD_REGISTRY[championId] ?? [];

  if (opggPrimary) {
    variants.push(opggPrimary);
    for (const tpl of registryTemplates) {
      if (tpl.styleTag !== opggPrimary.styleTag) {
        variants.push(toBuildVariant(tpl));
      }
    }
  } else if (registryTemplates.length > 0) {
    for (const tpl of registryTemplates) {
      variants.push(toBuildVariant(tpl));
    }
  } else {
    variants.push(buildArchetypeFallbackVariant(champion));
  }

  // Team-composition pivot detection
  const needsPhysicalPivot =
    AD_FLEX_PIVOT_CHAMPS.has(championId) &&
    teammateIds.length > 0 &&
    (teamComp.magicCount >= 4 || nonSelfPhysicalCount === 0);

  const needsTankPivot =
    TANK_FLEX_PIVOT_CHAMPS.has(championId) &&
    nonSelfTankCount === 0 &&
    squishyCount >= 3;

  const needsMagicPivot =
    teamComp.physicalCount >= 4 &&
    nonSelfMagicCount === 0 &&
    variants.some((v) => v.styleTag === "AP");

  if (needsPhysicalPivot) {
    const adVariant = variants.find((v) => v.styleTag === "AD");
    if (adVariant) {
      adVariant.isRecommendedPivot = true;
      adVariant.pivotReasonZh = "我方缺乏物理輸出（魔法傷害過高），建議切換 AD / 攻速流";
    }
  } else if (needsTankPivot) {
    const tankVariant = variants.find((v) => v.styleTag === "TANK");
    if (tankVariant) {
      tankVariant.isRecommendedPivot = true;
      tankVariant.pivotReasonZh = "我方缺乏前排開戰坦克，建議改走純坦流";
    }
  } else if (needsMagicPivot) {
    const apVariant = variants.find((v) => v.styleTag === "AP");
    if (apVariant) {
      apVariant.isRecommendedPivot = true;
      apVariant.pivotReasonZh = "我方缺乏魔法輸出（全物理陣容），建議切換 AP 混傷流";
    }
  }

  return { variants, teamComp };
}
