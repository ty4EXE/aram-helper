export {
  buildArchetypeFallbackVariant,
  buildFlexVariantsForComp,
  classifyChampionRole,
  computeTeamCompSummary,
  FALLBACK_CHAMPION_PROFILES,
  FALLBACK_ITEM_META,
  FALLBACK_RUNE_NAMES_ZH,
  FALLBACK_SPELL_META,
  FALLBACK_STYLE_NAMES_ZH,
  FLEX_BUILD_REGISTRY,
  resolveArchetypeKey,
  resolveChampionStatic,
} from "./flexBuilds.js";

export {
  buildChampSelectRecommendation,
  hydrateRecommendedItem,
  hydrateRunesAndSpells,
  type ChampSelectInput,
} from "./champSelect.js";

export {
  buildInGameRecommendation,
  type InGameInput,
} from "./matchup.js";

export {
  BUILD_QUEST_SPECS,
  findBuildQuestSpecByAugment,
  getQuestIngredientsForStyle,
  resolveActiveBuildQuests,
  type BuildQuestSpec,
} from "./quests.js";

export {
  buildRiotItemSet,
  type RiotItemSet,
  type RiotItemSetBlock,
  type RiotItemSetItem,
} from "./itemSetBuilder.js";

export {
  getSimulatedChampSelect,
  getSimulatedInGame,
  type MaybeAsyncOpggGetter,
} from "./simulator.js";

export {
  buildSimulatedAugmentRecommendation,
  computeNameMatchConfidence,
  evaluateAugmentChoices,
  matchAugmentSlot,
  matchAugmentsFromOcr,
  normalizeOcrText,
  type OcrAugmentSlotsInput,
  type SlotMatchResult,
} from "./augments.js";
