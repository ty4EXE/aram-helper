export type AppPhase =
  | "Idle"
  | "Lobby"
  | "ChampSelect"
  | "InProgress"
  | "SimulatedChampSelect"
  | "SimulatedInGame";

export type SimulationMode = "live" | "sim_champ_select" | "sim_in_game";

export interface ItemStats {
  ap: number;
  ad: number;
  hp: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  crit: number;
  lethality: number;
  abilityHaste: number;
  lifeSteal: number;
  moveSpeed: number;
}

export interface ChampionStatic {
  id: number;
  key: string;
  nameZh: string;
  titleZh: string;
  tags: string[];
  iconUrl: string;
}

export interface ItemStatic {
  id: number;
  nameZh: string;
  plainDesc: string;
  goldTotal: number;
  isAramLegal: boolean;
  tags: string[];
  stats: ItemStats;
  into: number[];
  from: number[];
  iconUrl: string;
}

export interface RuneStatic {
  id: number;
  key: string;
  nameZh: string;
  iconUrl: string;
  styleId: number;
}

export interface SummonerSpellStatic {
  id: number;
  key: string;
  nameZh: string;
  iconUrl: string;
}

export interface AramBalanceMod {
  championId: number;
  dmgDealt: number;
  dmgTaken: number;
  healing: number;
  shielding: number;
  abilityHaste: number;
  tenacity: number;
  energyRegen: number;
  attackSpeed: number;
  heroTypes: string[];
  adaptiveType: string;
  rangeType: string;
}

export interface OpggRunePage {
  primaryStyleId: number;
  subStyleId: number;
  primaryPerkIds: number[];
  secondaryPerkIds: number[];
  statModIds: number[];
  pickRate: number;
  winRate: number;
}

export interface OpggBuildEntry {
  ids: number[];
  play: number;
  win: number;
  pickRate: number;
}

export interface OpggSkillOrderEntry {
  order: string[];
  pickRate: number;
  winRate: number;
}

export interface OpggMayhemAugmentStat {
  id: number;
  apiName: string;
  nameZh: string;
  tier: number;
  performance: number;
  popular: number;
}

export interface OpggAramData {
  championId: number;
  patch: string;
  winRate: number;
  pickRate: number;
  tier: number | null;
  starterItems: OpggBuildEntry[];
  boots: OpggBuildEntry[];
  coreItems: OpggBuildEntry[];
  lastItems: OpggBuildEntry[];
  runes: OpggRunePage[];
  skillOrders: OpggSkillOrderEntry[];
  summonerSpells: OpggBuildEntry[];
  isFallback: boolean;
}

export type BuildStyleTag =
  | "AD"
  | "AP"
  | "TANK"
  | "LETHALITY"
  | "SUPPORT"
  | "HYBRID";

export interface BuildVariant {
  id: string;
  labelZh: string;
  styleTag: BuildStyleTag;
  isRecommendedPivot: boolean;
  pivotReasonZh: string | null;
  starterIds: number[];
  bootsId: number;
  coreIds: number[];
  situationalIds: number[];
  runePage: OpggRunePage | null;
  skillOrder: string[];
  summonerSpellIds: number[];
}

export interface RecommendedItem {
  itemId: number;
  nameZh: string;
  iconUrl: string;
  goldTotal: number;
  slotLabel: string;
  reasonZh: string;
  isCounter: boolean;
  isOwned: boolean;
  isNextBuy: boolean;
  threatTag: string | null;
}

export interface BenchChampionInfo {
  championId: number;
  nameZh: string;
  iconUrl: string;
  balance: AramBalanceMod | null;
  compFitBadge: string | null;
  isSelf?: boolean;
}

export interface TeamCompSummary {
  physicalCount: number;
  magicCount: number;
  tankCount: number;
  supportCount: number;
  warningsZh: string[];
}

export interface EnemyPlayerAnalysis {
  championId: number;
  nameZh: string;
  iconUrl: string;
  detectedStyleZh: string;
  isOffmetaDetected: boolean;
  offmetaAlertZh: string | null;
  purchasedItemIds: number[];
  purchasedItemIcons: string[];
  threatTags: string[];
}

export interface EnemyThreatProfile {
  apThreat: number;
  adThreat: number;
  tankHpThreat: number;
  healingThreat: number;
  shieldingThreat: number;
  ccThreat: number;
  pokeThreat: number;
  alertsZh: string[];
}

export interface ChampSelectRecommendation {
  champion: ChampionStatic;
  balance: AramBalanceMod | null;
  winRate: number | null;
  tier: number | null;
  teamComp: TeamCompSummary;
  teammates: BenchChampionInfo[];
  bench: BenchChampionInfo[];
  variants: BuildVariant[];
  activeVariantId: string;
  items: RecommendedItem[];
  starterItems: RecommendedItem[];
  runeDisplay: {
    primaryStyleNameZh: string;
    subStyleNameZh: string;
    runes: RuneStatic[];
    statModIds: number[];
    rawPage: OpggRunePage | null;
  };
  summonerSpells: SummonerSpellStatic[];
  skillOrder: string[];
  itemSetSynced: boolean;
  itemSetSyncMessage: string | null;
}

export interface ActiveBuildQuest {
  id: string;
  labelZh: string;
  mergedItemId: number | null;
  ingredientIds: number[];
  completed: boolean;
  autoDetected: boolean;
}

export interface InGameRecommendation {
  champion: ChampionStatic;
  balance: AramBalanceMod | null;
  currentGold: number;
  variants: BuildVariant[];
  activeVariantId: string;
  activeQuests: ActiveBuildQuest[];
  boots: RecommendedItem;
  items: RecommendedItem[];
  enemies: EnemyPlayerAnalysis[];
  threats: EnemyThreatProfile;
  gameTimeSec: number;
}

export type AugmentRarity = "Silver" | "Gold" | "Prismatic";
export type AugmentTier = "S" | "A" | "B" | "C";
export type AugmentSlotPosition =
  | "left"
  | "center"
  | "right"
  | "slot1"
  | "slot2"
  | "slot3"
  | "slot4";

export interface AramAugmentStatic {
  id: number;
  apiName: string;
  nameZh: string;
  descZh: string;
  rarity: AugmentRarity;
  tags: string[];
  iconUrl: string;
  isAramNative: boolean;
}

export interface EvaluatedAugmentChoice {
  position: AugmentSlotPosition;
  positionLabelZh: string;
  augment: AramAugmentStatic;
  rank: number;
  score: number;
  tier: AugmentTier;
  isBestPick: boolean;
  confidence: number;
  reasonZh: string;
  opggTier?: number | null;
  opggPerformance?: number | null;
  opggPickRate?: number | null;
}

export interface AugmentRecommendationPayload {
  detectedAtIso: string;
  source: "auto" | "manual" | "simulated";
  rarity: AugmentRarity | null;
  choices: EvaluatedAugmentChoice[];
  shouldReroll: boolean;
  summaryZh: string;
}

export interface AppSettings {
  hotkey: string;
  gameModeHotkey: string;
  hudInteractiveHotkey: string;
  augmentScanHotkey: string;
  detailPanelHotkey: string;
  switchBuildHotkey: string;
  autoDetectAugments: boolean;
  autostart: boolean;
  alwaysOnTop: boolean;
  miniMode: boolean;
  autoSyncItemSets: boolean;
  autoWakeOnLol: boolean;
  gameMode: boolean;
  hudInteractive: boolean;
  hudOpacity: number;
  autoGameModeInMatch: boolean;
}

export type UpdateCheckState =
  | "idle"
  | "checking"
  | "up_to_date"
  | "available"
  | "applying"
  | "error";

export interface AppUpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  tagName: string | null;
  hasUpdate: boolean;
  state: UpdateCheckState;
  releaseUrl: string | null;
  downloadUrl: string | null;
  assetName: string | null;
  assetSizeBytes: number | null;
  releaseNotes: string | null;
  checkedAtIso: string | null;
  messageZh: string;
}

export interface AppStatePayload {
  phase: AppPhase;
  simulationMode: SimulationMode;
  lcuConnected: boolean;
  liveClientConnected: boolean;
  patchVersion: string;
  appVersion: string;
  dataReady: boolean;
  lastUpdatedIso: string;
  statusMessageZh: string;
  settings: AppSettings;
  updateStatus: AppUpdateStatus;
  champSelect: ChampSelectRecommendation | null;
  inGame: InGameRecommendation | null;
  augmentRecommendation: AugmentRecommendationPayload | null;
}

export interface RuneStyleStatic {
  id: number;
  key: string;
  nameZh: string;
  iconUrl: string;
}

export interface StaticDataStore {
  patchVersion: string;
  championsById: Map<number, ChampionStatic>;
  championsByKey: Map<string, ChampionStatic>;
  championsByNameZh: Map<string, ChampionStatic>;
  itemsById: Map<number, ItemStatic>;
  runesById: Map<number, RuneStatic>;
  runeStylesById: Map<number, RuneStyleStatic>;
  spellsById: Map<number, SummonerSpellStatic>;
}
