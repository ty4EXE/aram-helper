import type { ActiveBuildQuest, BuildStyleTag, StaticDataStore } from "../../shared/types.js";

export interface BuildQuestSpec {
  id: string;
  labelZh: string;
  augmentApiNames: string[];
  mergedItemId: number | null;
  ingredientIdsByStyle: {
    default: number[];
    AD?: number[];
    AP?: number[];
    TANK?: number[];
    LETHALITY?: number[];
    SUPPORT?: number[];
    HYBRID?: number[];
  };
  /** Minimum owned ingredient count to auto-activate the quest before merge completion. */
  autoTriggerMinIngredients: number;
}

export const BUILD_QUEST_SPECS: readonly BuildQuestSpec[] = [
  {
    id: "ultra-hydra",
    labelZh: "究極九頭蛇",
    augmentApiNames: ["Quest_UltraHydra", "ARAM_Quest_UltraHydra"],
    mergedItemId: 226668,
    ingredientIdsByStyle: {
      default: [3074, 3748, 6698], // 狂怒九頭蛇, 泰坦九頭蛇, 瀆神九頭蛇
      AD: [3074, 3748, 6698],
      TANK: [3748, 3074, 6698],
      LETHALITY: [6698, 3074, 3748],
    },
    autoTriggerMinIngredients: 2,
  },
  {
    id: "wooglet",
    labelZh: "烏莉特的法帽",
    augmentApiNames: ["ARAM_Quest_WoogletsWitchcap", "Quest_WoogletsWitchcap"],
    mergedItemId: 228002,
    ingredientIdsByStyle: {
      default: [3089, 3157], // 死亡之帽, 中婭沙漏
    },
    autoTriggerMinIngredients: 99,
  },
  {
    id: "void-immolation",
    labelZh: "伊卡西亞殞落",
    augmentApiNames: ["ARAM_Quest_VoidImmolation", "Quest_VoidImmolation"],
    mergedItemId: 223069, // 虛空獻祭
    ingredientIdsByStyle: {
      default: [3068, 6664], // 日炎聖盾, 虛偽光彩
    },
    autoTriggerMinIngredients: 2,
  },
  {
    id: "steel-your-heart",
    labelZh: "心鋼起來",
    augmentApiNames: ["ARAM_Quest_SteelYourHeart", "Quest_SteelYourHeart"],
    mergedItemId: null,
    ingredientIdsByStyle: {
      default: [3084], // 雄心之鋼
    },
    autoTriggerMinIngredients: 99,
  },
];

export function getQuestIngredientsForStyle(
  spec: BuildQuestSpec,
  styleTag: BuildStyleTag
): number[] {
  return [...(spec.ingredientIdsByStyle[styleTag] ?? spec.ingredientIdsByStyle.default)];
}

export function findBuildQuestSpecByAugment(
  apiName: string | undefined,
  nameZh: string | undefined
): BuildQuestSpec | null {
  const api = (apiName ?? "").trim().toLowerCase();
  const name = (nameZh ?? "").trim();

  for (const spec of BUILD_QUEST_SPECS) {
    if (api && spec.augmentApiNames.some((k) => k.toLowerCase() === api)) {
      return spec;
    }
    if (name && (name === spec.labelZh || name.includes(spec.labelZh))) {
      return spec;
    }
  }
  return null;
}

export function ownsItemIdOrName(
  itemId: number,
  ownedSet: Set<number>,
  ownedNames: Set<string>,
  staticData: StaticDataStore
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
  const targetName = staticData.itemsById.get(itemId)?.nameZh.trim();
  return Boolean(targetName && ownedNames.has(targetName));
}

export function resolveActiveBuildQuests(input: {
  manualQuestIds: string[];
  styleTag: BuildStyleTag;
  ownedSet: Set<number>;
  ownedNames: Set<string>;
  staticData: StaticDataStore;
}): {
  activeQuests: ActiveBuildQuest[];
  consumedIngredientIds: Set<number>;
  prioritizedEntries: Array<{
    itemId: number;
    questLabelZh: string;
    isMergedResult: boolean;
    isOwned: boolean;
  }>;
  questAlertsZh: string[];
} {
  const { manualQuestIds, styleTag, ownedSet, ownedNames, staticData } = input;
  const manualSet = new Set(manualQuestIds);

  const activeQuests: ActiveBuildQuest[] = [];
  const consumedIngredientIds = new Set<number>();
  const prioritizedEntries: Array<{
    itemId: number;
    questLabelZh: string;
    isMergedResult: boolean;
    isOwned: boolean;
  }> = [];
  const questAlertsZh: string[] = [];

  for (const spec of BUILD_QUEST_SPECS) {
    const ingredients = getQuestIngredientsForStyle(spec, styleTag);
    const ownedIngredientCount = ingredients.filter((id) =>
      ownsItemIdOrName(id, ownedSet, ownedNames, staticData)
    ).length;

    const mergedOwned =
      spec.mergedItemId !== null &&
      ownsItemIdOrName(spec.mergedItemId, ownedSet, ownedNames, staticData);

    const autoDetected =
      mergedOwned || ownedIngredientCount >= spec.autoTriggerMinIngredients;

    if (!autoDetected && !manualSet.has(spec.id)) {
      continue;
    }

    activeQuests.push({
      id: spec.id,
      labelZh: spec.labelZh,
      mergedItemId: spec.mergedItemId,
      ingredientIds: ingredients,
      completed: mergedOwned,
      autoDetected,
    });

    if (mergedOwned && spec.mergedItemId !== null) {
      for (const ingId of ingredients) {
        consumedIngredientIds.add(ingId);
      }
      prioritizedEntries.push({
        itemId: spec.mergedItemId,
        questLabelZh: spec.labelZh,
        isMergedResult: true,
        isOwned: true,
      });
      questAlertsZh.push(
        `✦ 「${spec.labelZh}」已融合完成，已保留合成欄並自動補上後續裝備`
      );
    } else {
      const ownedIngs = ingredients.filter((id) =>
        ownsItemIdOrName(id, ownedSet, ownedNames, staticData)
      );
      const missingIngs = ingredients.filter(
        (id) => !ownsItemIdOrName(id, ownedSet, ownedNames, staticData)
      );

      for (const id of ownedIngs) {
        prioritizedEntries.push({
          itemId: id,
          questLabelZh: spec.labelZh,
          isMergedResult: false,
          isOwned: true,
        });
      }
      for (const id of missingIngs) {
        prioritizedEntries.push({
          itemId: id,
          questLabelZh: spec.labelZh,
          isMergedResult: false,
          isOwned: false,
        });
      }

      if (missingIngs.length > 0) {
        const nextName =
          staticData.itemsById.get(missingIngs[0])?.nameZh ?? spec.labelZh;
        questAlertsZh.push(
          `任務「${spec.labelZh}」啟動中：優先合成 ${nextName}（剩 ${missingIngs.length} 件）`
        );
      }
    }
  }

  return {
    activeQuests,
    consumedIngredientIds,
    prioritizedEntries,
    questAlertsZh,
  };
}
