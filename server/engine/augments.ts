import type {
  AramAugmentStatic,
  AramBalanceMod,
  AugmentRarity,
  AugmentRecommendationPayload,
  AugmentSlotPosition,
  AugmentTier,
  BuildStyleTag,
  ChampionStatic,
  EnemyThreatProfile,
  EvaluatedAugmentChoice,
  OpggMayhemAugmentStat,
} from "../../shared/types.js";

export interface OcrAugmentSlotsInput {
  left: string;
  center: string;
  right: string;
  slots3?: string[];
  slots4?: string[];
}

export interface SlotMatchResult {
  position: AugmentSlotPosition;
  positionLabelZh: string;
  augment: AramAugmentStatic;
  confidence: number;
}

interface CuratedAugmentRule {
  baseScore: number;
  styleBonus: Partial<Record<BuildStyleTag, number>>;
  meleeBonus?: number;
  rangedBonus?: number;
  reasonZh: string;
}

const POSITION_LABELS: Record<AugmentSlotPosition, string> = {
  left: "左",
  center: "中",
  right: "右",
  slot1: "左1",
  slot2: "左2",
  slot3: "右2",
  slot4: "右1",
};

// Keyed by stripped lowercase apiName (without "ARAM_")
const CURATED_AUGMENT_RULES: Record<string, CuratedAugmentRule> = {
  jeweledgauntlet: {
    baseScore: 84,
    styleBonus: { AP: 14, LETHALITY: 12, AD: 4, TANK: -12 },
    reasonZh: "技能可觸發暴擊，對法師與技能型輸出爆發提升極大",
  },
  apexinventor: {
    baseScore: 82,
    styleBonus: { TANK: 14, SUPPORT: 12, AP: 8, AD: 6 },
    reasonZh: "100 道具疾速大幅縮短心之鋼、盧登、熾天使與救贖等裝備冷卻",
  },
  mysticpunch: {
    baseScore: 80,
    styleBonus: { AD: 14, TANK: 10, AP: 6 },
    reasonZh: "普攻減基礎技能冷卻，攻速或近戰貼臉英雄收益極高",
  },
  twicethrice: {
    baseScore: 76,
    styleBonus: { AD: 18, AP: -6, TANK: -6 },
    reasonZh: "每三次普攻額外觸發命中效果，特效/攻速流神級強化",
  },
  symphonyofwar: {
    baseScore: 82,
    styleBonus: { AD: 15, TANK: 6, AP: -10 },
    reasonZh: "同時取得致命節奏與征服者，持續對拚與攻速拉滿",
  },
  tapdancer: {
    baseScore: 79,
    styleBonus: { AD: 16, LETHALITY: 6, AP: -6 },
    reasonZh: "普攻疊高跑速並轉化攻速，拉打風箏能力質變",
  },
  adapt: {
    baseScore: 68,
    styleBonus: { AP: 14, AD: -6, TANK: -8 },
    reasonZh: "將額外物理攻擊轉為 15% 加成魔攻，適合法師或混傷 AP 路線",
  },
  infernalconduit: {
    baseScore: 82,
    styleBonus: { AP: 14, TANK: 8, LETHALITY: 6, AD: 2 },
    reasonZh: "技能疊加燃燒並持續縮短技能冷卻，消耗戰與打坦極強",
  },
  magicmissile: {
    baseScore: 78,
    styleBonus: { AP: 14, SUPPORT: 10, LETHALITY: 8, AD: -6 },
    reasonZh: "遠距離技能命中附帶追蹤真實傷害，長手 Poke 陣必搶",
  },
  giantslayer: {
    baseScore: 75,
    styleBonus: { AD: 14, AP: 10, TANK: -18 },
    reasonZh: "對高血量前排增傷顯著並縮小體型閃招，純坦切忌選取",
  },
  goliath: {
    baseScore: 77,
    styleBonus: { TANK: 18, AD: 6, AP: 6 },
    reasonZh: "大幅增加 35% 最大生命與 15% 適性之力，前排坦克首選",
  },
  scopedweapons: {
    baseScore: 74,
    styleBonus: { AD: 15, TANK: 4, AP: 2 },
    meleeBonus: 8,
    reasonZh: "延長普攻距離改善輸出環境，射手與近戰戰士皆實用",
  },
  scopierweapons: {
    baseScore: 79,
    styleBonus: { AD: 16, TANK: 4, AP: 2 },
    meleeBonus: 8,
    reasonZh: "大幅增加攻擊距離，極大提升風箏與安全輸出空間",
  },
  scopiestweapons: {
    baseScore: 84,
    styleBonus: { AD: 14, TANK: 4, AP: 2 },
    meleeBonus: 8,
    reasonZh: "稜鏡級超遠射程強化，幾乎無風險點人或拉打",
  },
  executioner: {
    baseScore: 76,
    styleBonus: { LETHALITY: 12, AD: 10, AP: 10 },
    reasonZh: "低血量斬殺增傷且擊殺重置基礎冷卻，收割型英雄極強",
  },
  courageofthecolossus: {
    baseScore: 73,
    styleBonus: { TANK: 18, SUPPORT: 8, AD: -20, AP: -14 },
    reasonZh: "定身敵人立刻獲得最大生命護盾，強開坦克極高性價比",
  },
  allforyou: {
    baseScore: 72,
    styleBonus: { SUPPORT: 20, TANK: 4, AD: -22, AP: -6 },
    reasonZh: "提升 30% 對友軍治療與護盾量，軟輔與保護型英雄專屬神卡",
  },
  overflow: {
    baseScore: 74,
    styleBonus: { AP: 14, SUPPORT: 12, AD: -8 },
    reasonZh: "高額法力轉化為技能治療/傷害強化，藍耗法師收益穩定",
  },
  flashy: {
    baseScore: 78,
    styleBonus: { TANK: 10, AP: 8, AD: 8, LETHALITY: 10 },
    reasonZh: "閃現擁有多次充能，大亂鬥開團與保命容錯率倍增",
  },
  bladewaltz: {
    baseScore: 76,
    styleBonus: { AD: 12, LETHALITY: 12, TANK: 6 },
    meleeBonus: 8,
    reasonZh: "不可選中突進多段斬擊，貼臉突進刺客或戰士爆發極高",
  },
  orbitallaser: {
    baseScore: 76,
    styleBonus: { AP: 8, TANK: 10, SUPPORT: 10 },
    reasonZh: "呼叫高傷真實傷害軌道雷射分割戰場與清兵反開團",
  },
  criticaldefense: {
    baseScore: 75,
    styleBonus: { AD: 14, AP: -6, TANK: -6 },
    reasonZh: "暴擊率轉化減傷機會，暴擊流射手坦度大幅提升",
  },
  omnisoul: {
    baseScore: 77,
    styleBonus: { TANK: 8, AD: 8, AP: 8, SUPPORT: 8 },
    reasonZh: "隨機獲得三重龍魂增益，綜合屬性與戰力穩定且萬用",
  },
  tankitorleaveit: {
    baseScore: 74,
    styleBonus: { TANK: 16, SUPPORT: 6, AD: -20, AP: -18 },
    reasonZh: "把暴擊率轉化為防禦減傷機會，前排耐久度顯著上升",
  },
  heartsteelquest: {
    baseScore: 75,
    styleBonus: { TANK: 16, AD: -22, AP: -22 },
    reasonZh: "心之鋼任務加速疊層並給高額生命回饋，重坦大亂鬥神卡",
  },
  steelheart: {
    baseScore: 75,
    styleBonus: { TANK: 16, AD: -10, AP: -10 },
    reasonZh: "強化坦克生命疊層收益，拖入中後期極難被擊殺",
  },
};

export function normalizeOcrText(raw: string): string {
  return raw
    .replace(/[\s\u3000]+/g, "")
    .replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, "")
    .trim();
}

function lcsLength(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0 || n === 0) return 0;
  let prev = new Array<number>(n + 1).fill(0);
  let curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        curr[j] = prev[j - 1] + 1;
      } else {
        curr[j] = Math.max(prev[j], curr[j - 1]);
      }
    }
    [prev, curr] = [curr, prev];
    curr.fill(0);
  }
  return prev[n];
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function scorePairSimilarity(nameNorm: string, textWindow: string): number {
  if (!nameNorm || !textWindow) return 0;
  if (textWindow === nameNorm) return 1;
  const maxLen = Math.max(nameNorm.length, textWindow.length);
  const lcs = lcsLength(nameNorm, textWindow);
  const lev = levenshteinDistance(nameNorm, textWindow);
  const lcsRatio = lcs / maxLen;
  const levRatio = Math.max(0, 1 - lev / maxLen);
  return 0.55 * lcsRatio + 0.45 * levRatio;
}

export function computeNameMatchConfidence(
  rawText: string,
  augmentNameZh: string
): number {
  const textNorm = normalizeOcrText(rawText);
  const nameNorm = normalizeOcrText(augmentNameZh);
  if (!textNorm || !nameNorm || textNorm.length < 2) return 0;

  if (textNorm === nameNorm) {
    return 1.0;
  }

  if (textNorm.includes(nameNorm)) {
    return Math.min(0.99, 0.92 + 0.07 * (nameNorm.length / textNorm.length));
  }

  // If OCR captured just the title or minor truncation
  if (textNorm.length <= nameNorm.length + 3) {
    return scorePairSimilarity(nameNorm, textNorm);
  }

  // Slide window across multi-line OCR text to locate the title inside card text
  let best = 0;
  const minWin = Math.max(2, nameNorm.length - 1);
  const maxWin = Math.min(textNorm.length, nameNorm.length + 2);
  for (let winLen = minWin; winLen <= maxWin; winLen++) {
    for (let i = 0; i <= textNorm.length - winLen; i++) {
      const slice = textNorm.slice(i, i + winLen);
      const sim = scorePairSimilarity(nameNorm, slice);
      if (sim > best) {
        best = sim;
        if (best >= 0.99) return best;
      }
    }
  }
  return best;
}

export function matchAugmentSlot(
  rawText: string,
  augments: AramAugmentStatic[],
  minConfidence = 0.54
): { augment: AramAugmentStatic; confidence: number } | null {
  const norm = normalizeOcrText(rawText);
  if (norm.length < 2) return null;

  let bestAug: AramAugmentStatic | null = null;
  let bestScore = 0;
  let bestEffective = 0;

  for (const aug of augments) {
    const sim = computeNameMatchConfidence(norm, aug.nameZh);
    if (sim < minConfidence) continue;
    const effective = sim + (aug.isAramNative ? 0.03 : 0);
    if (effective > bestEffective) {
      bestEffective = effective;
      bestScore = sim;
      bestAug = aug;
    }
  }

  if (!bestAug) return null;
  return {
    augment: bestAug,
    confidence: Math.min(1, Number(bestScore.toFixed(3))),
  };
}

function matchLayoutSlots(
  slotTexts: string[],
  positions: AugmentSlotPosition[],
  augments: AramAugmentStatic[],
  source: "auto" | "manual"
): SlotMatchResult[] {
  const strictMin = source === "auto" ? 0.62 : 0.54;
  const fallbackMin = 0.45;

  const perSlotCandidates = positions.map((pos, idx) => {
    const text = normalizeOcrText(slotTexts[idx] ?? "");
    if (text.length < 2) {
      return {
        pos,
        candidates: [] as { aug: AramAugmentStatic; conf: number; effective: number }[],
      };
    }

    const candidates: { aug: AramAugmentStatic; conf: number; effective: number }[] = [];
    for (const aug of augments) {
      const conf = computeNameMatchConfidence(text, aug.nameZh);
      if (conf >= fallbackMin) {
        candidates.push({
          aug,
          conf,
          effective: conf + (aug.isAramNative ? 0.03 : 0),
        });
      }
    }
    candidates.sort((a, b) => b.effective - a.effective);
    return { pos, candidates: candidates.slice(0, 6) };
  });

  // Pass 1: Assign strong matches greedily across slots
  const strongPairs: {
    pos: AugmentSlotPosition;
    aug: AramAugmentStatic;
    conf: number;
    effective: number;
  }[] = [];
  for (const item of perSlotCandidates) {
    for (const c of item.candidates) {
      if (c.conf >= strictMin) {
        strongPairs.push({ pos: item.pos, aug: c.aug, conf: c.conf, effective: c.effective });
      }
    }
  }
  strongPairs.sort((a, b) => b.effective - a.effective);

  const usedPos = new Set<AugmentSlotPosition>();
  const usedIds = new Set<number>();
  const matched: SlotMatchResult[] = [];

  for (const p of strongPairs) {
    if (usedPos.has(p.pos) || usedIds.has(p.aug.id)) continue;
    usedPos.add(p.pos);
    usedIds.add(p.aug.id);
    matched.push({
      position: p.pos,
      positionLabelZh: POSITION_LABELS[p.pos],
      augment: p.aug,
      confidence: Math.min(1, Number(p.conf.toFixed(3))),
    });
  }

  // Anti-false-positive gate for background auto-detection
  if (source === "auto" && matched.length < 2) {
    return [];
  }

  // Pass 2: Once screen presence is confirmed (manual or >=2 strong auto matches),
  // rescue any remaining slot that was partially obscured or mid-reroll down to fallbackMin.
  if (usedPos.size < positions.length) {
    const rescuePairs: {
      pos: AugmentSlotPosition;
      aug: AramAugmentStatic;
      conf: number;
      effective: number;
    }[] = [];
    for (const item of perSlotCandidates) {
      if (usedPos.has(item.pos)) continue;
      for (const c of item.candidates) {
        if (!usedIds.has(c.aug.id)) {
          rescuePairs.push({ pos: item.pos, aug: c.aug, conf: c.conf, effective: c.effective });
        }
      }
    }
    rescuePairs.sort((a, b) => b.effective - a.effective);

    for (const p of rescuePairs) {
      if (usedPos.has(p.pos) || usedIds.has(p.aug.id)) continue;
      usedPos.add(p.pos);
      usedIds.add(p.aug.id);
      matched.push({
        position: p.pos,
        positionLabelZh: POSITION_LABELS[p.pos],
        augment: p.aug,
        confidence: Math.min(1, Number(p.conf.toFixed(3))),
      });
    }
  }

  matched.sort((a, b) => positions.indexOf(a.position) - positions.indexOf(b.position));
  return matched;
}

export function matchAugmentsFromOcr(
  slots: OcrAugmentSlotsInput,
  augments: AramAugmentStatic[],
  source: "auto" | "manual"
): SlotMatchResult[] {
  const texts3 =
    Array.isArray(slots.slots3) && slots.slots3.length >= 3
      ? slots.slots3.slice(0, 3)
      : [slots.left ?? "", slots.center ?? "", slots.right ?? ""];
  const matches3 = matchLayoutSlots(
    texts3,
    ["left", "center", "right"],
    augments,
    source
  );

  if (Array.isArray(slots.slots4) && slots.slots4.length >= 4) {
    const matches4 = matchLayoutSlots(
      slots.slots4.slice(0, 4),
      ["slot1", "slot2", "slot3", "slot4"],
      augments,
      source
    );

    const hasOuterCard = matches4.some(
      (m) => (m.position === "slot1" || m.position === "slot4") && m.confidence >= 0.6
    );
    const score3 = matches3.reduce((acc, m) => acc + m.confidence, 0);
    const score4 = matches4.reduce((acc, m) => acc + m.confidence, 0);

    if (
      matches4.length >= 4 ||
      (matches4.length > matches3.length && hasOuterCard) ||
      (matches4.length >= 3 && matches3.length <= 2 && score4 > score3 + 0.4)
    ) {
      return matches4;
    }
  }

  return matches3;
}

function findOpggAugmentStat(
  aug: AramAugmentStatic,
  opggById: Map<number, OpggMayhemAugmentStat>,
  opggByApi: Map<string, OpggMayhemAugmentStat>,
  opggByName: Map<string, OpggMayhemAugmentStat>
): OpggMayhemAugmentStat | null {
  const byId = opggById.get(aug.id);
  if (byId) return byId;
  const stripped = aug.apiName.replace(/^ARAM_/i, "").toLowerCase();
  const byApi = opggByApi.get(stripped);
  if (byApi) return byApi;
  return opggByName.get(normalizeOcrText(aug.nameZh)) ?? null;
}

function scoreOpggAugmentBase(stat: OpggMayhemAugmentStat): number {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  switch (stat.tier) {
    case 0:
      return 94 + clamp((stat.performance - 75) * 0.2, 0, 5);
    case 1:
      return 80 + clamp((stat.performance - 72) * 0.25, 0, 7);
    case 2:
      return 68 + clamp((stat.performance - 65) * 0.25, 0, 7);
    case 3:
      return 58 + clamp((stat.performance - 55) * 0.25, 0, 6);
    case 4:
      return 46 + clamp((stat.performance - 45) * 0.25, 0, 7);
    default:
      return 34 + clamp(stat.popular * 2, 0, 10);
  }
}

function scoreAugmentSynergy(
  aug: AramAugmentStatic,
  ctx: {
    champion: ChampionStatic | null;
    balance: AramBalanceMod | null;
    activeStyle: BuildStyleTag | null;
    threats: EnemyThreatProfile | null;
    opggStat: OpggMayhemAugmentStat | null;
  }
): { score: number; reasonZh: string; forcedTier?: AugmentTier } {
  const style: BuildStyleTag =
    ctx.activeStyle ??
    (ctx.champion?.tags.includes("Tank")
      ? "TANK"
      : ctx.champion?.tags.includes("Support")
        ? "SUPPORT"
        : ctx.champion?.tags.includes("Marksman")
          ? "AD"
          : "AP");

  const strippedApi = aug.apiName.replace(/^ARAM_/i, "").toLowerCase();
  const curated = CURATED_AUGMENT_RULES[strippedApi];
  const desc = aug.descZh;
  const tags = new Set(aug.tags);

  const hasReliableOpgg =
    ctx.opggStat !== null && (ctx.opggStat.popular > 0 || ctx.opggStat.tier <= 3);

  let score = hasReliableOpgg
    ? scoreOpggAugmentBase(ctx.opggStat!)
    : curated
      ? curated.baseScore
      : 62;
  const reasons: string[] = [];

  if (hasReliableOpgg && ctx.opggStat) {
    const stat = ctx.opggStat;
    const perfStr = stat.performance > 0 ? `表現 ${stat.performance.toFixed(1)}` : `T${stat.tier}`;
    const pickStr = `選用 ${stat.popular.toFixed(1)}%`;
    const statHeader = `OP.GG T${stat.tier} (${perfStr} · ${pickStr})`;
    if (curated) {
      reasons.push(`${statHeader}｜${curated.reasonZh}`);
    } else if (aug.descZh) {
      const snippet = aug.descZh.slice(0, 24) + (aug.descZh.length > 24 ? "…" : "");
      reasons.push(`${statHeader}｜${snippet}`);
    } else {
      reasons.push(statHeader);
    }

    if (ctx.threats) {
      if (ctx.threats.tankHpThreat >= 55 && /最大生命|真實傷害|燃燒|百分比|巨人/.test(desc)) {
        score += 4;
      }
      if ((ctx.threats.apThreat >= 60 || ctx.threats.adThreat >= 60) && /護盾|減傷|魔防|護甲|無敵/.test(desc)) {
        score += 3;
      }
      if (ctx.threats.pokeThreat >= 55 && /治療|吸血|跑速|閃現|回復/.test(desc)) {
        score += 2;
      }
    }

    const clamped = Math.max(25, Math.min(99, Math.round(score)));
    const forcedTier: AugmentTier =
      stat.tier === 0 ? "S" : stat.tier === 1 ? "A" : stat.tier <= 3 ? "B" : "C";
    return {
      score: clamped,
      reasonZh: reasons[0],
      forcedTier,
    };
  }

  if (curated) {
    score += curated.styleBonus[style] ?? 0;
    if (ctx.balance?.rangeType === "Melee" && curated.meleeBonus) {
      score += curated.meleeBonus;
    }
    if (ctx.balance?.rangeType === "Ranged" && curated.rangedBonus) {
      score += curated.rangedBonus;
    }
    reasons.push(curated.reasonZh);
  } else {
    // General tag + description keyword heuristic
    const isAdDesc = /物理攻擊|暴擊|攻速|普攻|命中效果|物理穿透/.test(desc);
    const isApDesc = /魔法攻擊|技能疾速|法力|魔法穿透|燃燒/.test(desc);
    const isTankDesc = /最大生命|生命值|護甲|魔防|防禦|定身|體型變大|減傷/.test(desc);
    const isSupportDesc = /友軍|治療|護盾/.test(desc);

    if (style === "AD" || style === "LETHALITY") {
      if (isAdDesc || tags.has("kDamage")) {
        score += 12;
        reasons.push("契合目前物理輸出流派，傷害提升直接");
      } else if (isApDesc && !isAdDesc) {
        score -= 10;
        reasons.push("偏重法術加成，與目前 AD 出裝協同度較低");
      } else if (isTankDesc) {
        score -= 4;
      }
    } else if (style === "AP") {
      if (isApDesc || tags.has("kDamage")) {
        score += 12;
        reasons.push("強化技能法傷與冷卻循環，契合法師輸出節奏");
      } else if (isAdDesc && !isApDesc) {
        score -= 10;
        reasons.push("偏重普攻/暴擊加成，對 AP 英雄收益有限");
      }
    } else if (style === "TANK") {
      if (isTankDesc || tags.has("kResilience")) {
        score += 14;
        reasons.push("提升坦度、控制與前排續戰能力");
      } else if (tags.has("kUtility") || tags.has("kSpeed")) {
        score += 6;
        reasons.push("提供機動性與開戰拉扯工具");
      } else {
        score -= 4;
      }
    } else if (style === "SUPPORT") {
      if (isSupportDesc || tags.has("kAlly") || tags.has("kResilience")) {
        score += 14;
        reasons.push("強化保護隊友、治療護盾或團隊功能性");
      } else if (tags.has("kUtility")) {
        score += 6;
      }
    }

    if (tags.has("kSpeed")) {
      score += 4;
    }
  }

  // Enemy matchup situational bonus
  if (ctx.threats) {
    if (ctx.threats.tankHpThreat >= 55 && /最大生命|真實傷害|燃燒|百分比|巨人/.test(desc)) {
      score += 8;
      reasons.push("敵方前排坦度高，對坦壓制力加分");
    }
    if ((ctx.threats.apThreat >= 60 || ctx.threats.adThreat >= 60) && /護盾|減傷|魔防|護甲|無敵/.test(desc)) {
      score += 6;
      reasons.push("敵方爆發高，可補強保命容錯");
    }
    if (ctx.threats.pokeThreat >= 55 && /治療|吸血|跑速|閃現|回復/.test(desc)) {
      score += 5;
    }
  }

  // Range mismatch penalty for pure melee-only cues
  if (ctx.balance?.rangeType === "Ranged" && /近戰英雄/.test(desc) && !curated) {
    score -= 4;
  }

  const clamped = Math.max(25, Math.min(99, Math.round(score)));
  const finalReason =
    reasons[0] ??
    (aug.descZh
      ? aug.descZh.slice(0, 34) + (aug.descZh.length > 34 ? "…" : "")
      : "綜合體質與泛用性不錯");

  return { score: clamped, reasonZh: finalReason };
}

function toTier(score: number): AugmentTier {
  if (score >= 84) return "S";
  if (score >= 70) return "A";
  if (score >= 56) return "B";
  return "C";
}

function inferDominantRarity(matches: SlotMatchResult[]): AugmentRarity | null {
  if (matches.length === 0) return null;
  const counts = new Map<AugmentRarity, number>();
  for (const m of matches) {
    counts.set(m.augment.rarity, (counts.get(m.augment.rarity) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function evaluateAugmentChoices(input: {
  matches: SlotMatchResult[];
  champion: ChampionStatic | null;
  balance: AramBalanceMod | null;
  activeStyle: BuildStyleTag | null;
  threats: EnemyThreatProfile | null;
  opggAugments?: OpggMayhemAugmentStat[];
  source: "auto" | "manual" | "simulated";
}): AugmentRecommendationPayload {
  const { matches, champion, balance, activeStyle, threats, opggAugments = [], source } = input;

  const opggById = new Map<number, OpggMayhemAugmentStat>();
  const opggByApi = new Map<string, OpggMayhemAugmentStat>();
  const opggByName = new Map<string, OpggMayhemAugmentStat>();
  for (const s of opggAugments) {
    opggById.set(s.id, s);
    const stripped = s.apiName.replace(/^ARAM_/i, "").toLowerCase();
    if (stripped) opggByApi.set(stripped, s);
    const norm = normalizeOcrText(s.nameZh);
    if (norm) opggByName.set(norm, s);
  }

  const scored = matches.map((m) => {
    const opggStat = findOpggAugmentStat(m.augment, opggById, opggByApi, opggByName);
    const { score, reasonZh, forcedTier } = scoreAugmentSynergy(m.augment, {
      champion,
      balance,
      activeStyle,
      threats,
      opggStat,
    });
    const finalScore =
      !forcedTier && opggAugments.length > 0 ? Math.min(89, score) : score;
    return {
      match: m,
      score: finalScore,
      tier: forcedTier ?? toTier(finalScore),
      reasonZh,
      opggStat,
    };
  });

  const sortedByScore = [...scored].sort((a, b) => b.score - a.score);
  const rankMap = new Map<AugmentSlotPosition, number>();
  sortedByScore.forEach((entry, idx) => {
    rankMap.set(entry.match.position, idx + 1);
  });

  const choices: EvaluatedAugmentChoice[] = scored.map((entry) => {
    const rank = rankMap.get(entry.match.position) ?? 3;
    return {
      position: entry.match.position,
      positionLabelZh: entry.match.positionLabelZh,
      augment: entry.match.augment,
      rank,
      score: entry.score,
      tier: entry.tier,
      isBestPick: rank === 1,
      confidence: entry.match.confidence,
      reasonZh: entry.reasonZh,
      opggTier: entry.opggStat?.tier ?? null,
      opggPerformance: entry.opggStat?.performance ?? null,
      opggPickRate: entry.opggStat?.popular ?? null,
    };
  });

  const best = sortedByScore[0];
  const shouldReroll = !best || best.score < 56;
  const champPrefix = champion ? `${champion.nameZh}` : "目前英雄";
  const summaryZh = !best
    ? "未能辨識增幅裝置，請確認選卡畫面顯示後按熱鍵重掃"
    : shouldReroll
      ? `三張增幅對 ${champPrefix} 契合度皆偏低，建議先重骰（Reroll）`
      : `推薦選【${best.match.positionLabelZh}】${best.match.augment.nameZh}（${best.tier} 級 · ${best.score} 分）`;

  return {
    detectedAtIso: new Date().toISOString(),
    source,
    rarity: inferDominantRarity(matches),
    choices,
    shouldReroll,
    summaryZh,
  };
}

export function buildSimulatedAugmentRecommendation(input: {
  augments: AramAugmentStatic[];
  champion: ChampionStatic | null;
  balance: AramBalanceMod | null;
  activeStyle: BuildStyleTag | null;
  threats: EnemyThreatProfile | null;
  opggAugments?: OpggMayhemAugmentStat[];
}): AugmentRecommendationPayload {
  const { augments, champion, balance, activeStyle, threats, opggAugments } = input;
  const findByApi = (suffix: string) =>
    augments.find((a) => a.apiName.toLowerCase().endsWith(suffix.toLowerCase())) ?? null;

  const picked = [
    findByApi("TwiceThrice") ?? findByApi("ADAPt") ?? augments[0],
    findByApi("JeweledGauntlet") ?? augments[1],
    findByApi("AllForYou") ?? augments[2],
  ].filter((x): x is AramAugmentStatic => Boolean(x));

  const positions: AugmentSlotPosition[] = ["left", "center", "right"];
  const matches: SlotMatchResult[] = picked.slice(0, 3).map((aug, idx) => ({
    position: positions[idx],
    positionLabelZh: POSITION_LABELS[positions[idx]],
    augment: aug,
    confidence: 0.99,
  }));

  return evaluateAugmentChoices({
    matches,
    champion,
    balance,
    activeStyle,
    threats,
    opggAugments,
    source: "simulated",
  });
}
