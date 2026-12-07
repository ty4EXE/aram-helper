import type {
  ActiveBuildQuest,
  AugmentRarity,
  AugmentRecommendationPayload,
} from "../../shared/types";
import { matchBuildQuestId } from "../api";

interface AugmentPanelProps {
  recommendation: AugmentRecommendationPayload;
  scanHotkey: string;
  activeQuests?: ActiveBuildQuest[];
  onToggleQuest?: (questId: string) => void;
  onRescan: () => void;
  onClear: () => void;
}

const RARITY_ZH: Record<AugmentRarity, string> = {
  Silver: "銀階",
  Gold: "金階",
  Prismatic: "稜鏡",
};

export function AugmentPanel({
  recommendation,
  scanHotkey,
  activeQuests = [],
  onToggleQuest,
  onRescan,
  onClear,
}: AugmentPanelProps) {
  const activeQuestIds = new Set(activeQuests.map((q) => q.id));
  return (
    <section
      className={`hx-card augment-panel ${recommendation.shouldReroll ? "reroll" : ""}`}
      aria-label="增幅裝置推薦"
    >
      <div className="hx-card-title">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span>大亂鬥增幅推薦</span>
          {recommendation.rarity && (
            <span className={`aug-rarity-pill ${recommendation.rarity.toLowerCase()}`}>
              {RARITY_ZH[recommendation.rarity]}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            type="button"
            className="aug-mini-btn"
            onClick={onRescan}
            title={`重新掃描畫面 (${scanHotkey})`}
          >
            重掃 {scanHotkey}
          </button>
          <button
            type="button"
            className="aug-mini-btn close"
            onClick={onClear}
            aria-label="關閉增幅推薦"
          >
            ✕
          </button>
        </div>
      </div>

      <div
        className={`aug-summary-bar ${recommendation.shouldReroll ? "warn" : ""}`}
      >
        <span>{recommendation.shouldReroll ? "🎲" : "✦"}</span>
        <span>{recommendation.summaryZh}</span>
      </div>

      <div className={`augment-grid ${recommendation.choices.length >= 4 ? "count-4" : ""}`}>
        {recommendation.choices.map((choice) => (
          <div
            key={`${choice.position}-${choice.augment.id}`}
            className={`augment-card ${choice.isBestPick ? "best" : ""}`}
            title={choice.augment.descZh || choice.reasonZh}
          >
            <div className="aug-card-top">
              <span className="aug-pos-pill">{choice.positionLabelZh}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {choice.opggPickRate !== null && choice.opggPickRate !== undefined && (
                  <span className="aug-opgg-pill tabular">
                    選 {choice.opggPickRate.toFixed(1)}%
                  </span>
                )}
                <span className={`aug-tier-pill tier-${choice.tier.toLowerCase()}`}>
                  {choice.isBestPick ? `★${choice.tier}` : choice.tier}
                </span>
              </div>
            </div>

            <div className="aug-icon-row">
              {choice.augment.iconUrl ? (
                <img
                  className="aug-icon"
                  src={choice.augment.iconUrl}
                  alt={choice.augment.nameZh}
                  loading="lazy"
                />
              ) : (
                <div className="aug-icon aug-icon-fallback">✦</div>
              )}
              <div className="aug-score tabular">{choice.score}分</div>
            </div>

            <div className="aug-name" title={choice.augment.nameZh}>
              {choice.augment.nameZh}
            </div>
            <div className="aug-reason" title={choice.reasonZh}>
              {choice.reasonZh}
            </div>
            {(() => {
              const qid = matchBuildQuestId(choice.augment.apiName, choice.augment.nameZh);
              if (!qid || !onToggleQuest) return null;
              const isSelected = activeQuestIds.has(qid);
              return (
                <button
                  type="button"
                  className={`aug-quest-btn ${isSelected ? "active" : ""}`}
                  onClick={() => onToggleQuest(qid)}
                  title="套用此任務的多件裝備合成優先順序"
                >
                  {isSelected ? "✓ 已套用任務出裝" : "選此任務 → 切換出裝"}
                </button>
              );
            })()}
          </div>
        ))}
      </div>
    </section>
  );
}
