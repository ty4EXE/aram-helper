import type {
  ChampSelectRecommendation,
} from "../../shared/types";

interface RuneSkillPanelProps {
  runeDisplay: ChampSelectRecommendation["runeDisplay"];
  skillOrder: string[];
  summonerSpells: ChampSelectRecommendation["summonerSpells"];
  itemSetSynced: boolean;
  itemSetSyncMessage: string | null;
  applyingRunes: boolean;
  syncingItemSet: boolean;
  onApplyRunes: () => void;
  onSyncItemSet: () => void;
}

const STAT_SHARD_ZH: Record<number, string> = {
  5008: "適性之力",
  5005: "攻速",
  5007: "技能疾速",
  5010: "跑速",
  5001: "成長生命",
  5011: "固定生命",
  5013: "韌性",
  5002: "物防",
  5003: "魔防",
};

function summarizeSkillPriority(order: string[]): string[] {
  if (order.length <= 3) return order;
  const counts = new Map<string, { count: number; firstIdx: number }>();
  order.forEach((raw, idx) => {
    const key = raw.trim().toUpperCase();
    if (key !== "Q" && key !== "W" && key !== "E") return;
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(key, { count: 1, firstIdx: idx });
    }
  });
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].firstIdx - b[1].firstIdx)
    .map(([k]) => k);
  return ranked.length > 0 ? ranked : order.slice(0, 3);
}

export function RuneSkillPanel({
  runeDisplay,
  skillOrder,
  summonerSpells,
  itemSetSynced,
  itemSetSyncMessage,
  applyingRunes,
  syncingItemSet,
  onApplyRunes,
  onSyncItemSet,
}: RuneSkillPanelProps) {
  const hasRunes = runeDisplay.runes.length > 0 || runeDisplay.rawPage !== null;
  const prioritySkills = summarizeSkillPriority(skillOrder);

  return (
    <section className="hx-card">
      <div className="hx-card-title">
        <span>符文・技能・召喚師技能</span>
        <span className="hx-subtitle">
          {runeDisplay.primaryStyleNameZh} / {runeDisplay.subStyleNameZh}
        </span>
      </div>

      <div className="rune-icons-strip">
        <div className="rune-list">
          {runeDisplay.runes.map((rune, idx) => (
            <div
              key={`${rune.id}-${idx}`}
              className={`rune-icon-box ${idx === 0 ? "keystone" : ""}`}
              title={rune.nameZh}
            >
              <img src={rune.iconUrl} alt={rune.nameZh} loading="lazy" />
            </div>
          ))}
        </div>

        {runeDisplay.statModIds.length > 0 && (
          <div className="shard-row" title="屬性碎片">
            {runeDisplay.statModIds.map((id, idx) => (
              <span key={`${id}-${idx}`} className="shard-pill">
                {STAT_SHARD_ZH[id] ?? `#${id}`}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="skill-spell-row">
        <div className="skill-order" aria-label="技能點法">
          <span className="starter-label">主點</span>
          {prioritySkills.map((key, idx) => (
            <span key={`${key}-${idx}`} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span className="skill-key">{key}</span>
              {idx < prioritySkills.length - 1 && (
                <span className="skill-arrow">›</span>
              )}
            </span>
          ))}
        </div>

        <div className="spell-pair" aria-label="召喚師技能">
          {summonerSpells.map((spell) => (
            <img
              key={spell.id}
              className="spell-icon"
              src={spell.iconUrl}
              alt={spell.nameZh}
              title={spell.nameZh}
              loading="lazy"
            />
          ))}
        </div>
      </div>

      <div className="rune-actions-row">
        <button
          type="button"
          className={`sync-status-btn ${itemSetSynced ? "synced" : ""}`}
          onClick={onSyncItemSet}
          disabled={syncingItemSet}
          title={
            itemSetSyncMessage ??
            "點擊手動重新同步 [ARAM助手] 裝備頁至英雄聯盟客戶端"
          }
        >
          <span>{itemSetSynced ? "●" : "○"}</span>
          <span>
            {syncingItemSet
              ? "同步裝備頁中..."
              : itemSetSynced
                ? "[ARAM助手] 裝備頁已同步"
                : "[ARAM助手] 裝備頁同步"}
          </span>
        </button>

        <button
          type="button"
          className="btn-hextech-primary"
          onClick={onApplyRunes}
          disabled={applyingRunes || !hasRunes}
        >
          {applyingRunes ? "套用中..." : "一鍵套用符文"}
        </button>
      </div>
    </section>
  );
}
