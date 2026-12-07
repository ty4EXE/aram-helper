import type { InGameRecommendation, RecommendedItem } from "../../shared/types";
import { BUILD_QUEST_OPTIONS } from "../api";
import { formatAramBalancePills, VariantTabs } from "./ChampSelectView";
import { ItemSlot } from "./ItemSlot";

interface InGameViewProps {
  data: InGameRecommendation;
  augmentScanHotkey: string;
  switchBuildHotkey: string;
  onSelectVariant: (variantId: string) => void;
  onToggleQuest: (questId: string) => void;
  onScanAugments: () => void;
  onSimulateAugments: () => void;
}

function formatGameTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function threatColor(val: number): string {
  if (val >= 70) return "var(--red)";
  if (val >= 45) return "var(--amber)";
  return "var(--teal)";
}

function DetailedItemRow({ item }: { item: RecommendedItem }) {
  const rowClass = [
    "ingame-item-row",
    item.isNextBuy && !item.isOwned ? "next-buy" : "",
    item.isCounter ? "counter" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={rowClass}>
      <ItemSlot item={item} size="compact" showStatusTag={false} />
      <div className="ingame-item-info">
        <div className="ingame-item-top">
          <span className="ingame-item-name">{item.nameZh}</span>
          <div className="ingame-item-badges">
            {item.isOwned ? (
              <span className="item-owned-tag">已擁有</span>
            ) : item.isNextBuy ? (
              <span className="item-next-tag">下一件</span>
            ) : (
              <span className="hx-subtitle">{item.slotLabel}</span>
            )}
          </div>
        </div>
        <div className="ingame-item-reason" title={item.reasonZh}>
          {item.reasonZh}
        </div>
      </div>
    </div>
  );
}

export function InGameView({
  data,
  augmentScanHotkey,
  switchBuildHotkey,
  onSelectVariant,
  onToggleQuest,
  onScanAugments,
  onSimulateAugments,
}: InGameViewProps) {
  const activeQuestMap = new Map(data.activeQuests.map((q) => [q.id, q]));
  const balancePills = formatAramBalancePills(data.balance);
  const threatMeters = [
    { key: "AP", label: "AP 威脅", value: data.threats.apThreat },
    { key: "AD", label: "AD 威脅", value: data.threats.adThreat },
    { key: "TANK", label: "前排坦度", value: data.threats.tankHpThreat },
    { key: "HEAL", label: "回血續戰", value: data.threats.healingThreat },
    { key: "SHIELD", label: "護盾厚度", value: data.threats.shieldingThreat },
    { key: "CC", label: "控場強度", value: data.threats.ccThreat },
    { key: "POKE", label: "遠距消耗", value: data.threats.pokeThreat },
  ];

  return (
    <div className="view-grid ingame-grid">
      <div className="view-span-full view-top-stack">
        <section className="champ-header">
          <div className="champ-portrait-wrap">
            <img
              className="champ-portrait"
              src={data.champion.iconUrl}
              alt={data.champion.nameZh}
            />
          </div>

          <div className="champ-meta">
            <div className="champ-name-row">
              <span className="champ-name">{data.champion.nameZh}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="hx-subtitle tabular">
                  {formatGameTime(data.gameTimeSec)}
                </span>
                <span className="gold-pill tabular">
                  {Math.floor(data.currentGold).toLocaleString()} G
                </span>
              </div>
            </div>

            <div className="balance-pills">
              {balancePills.length > 0 ? (
                balancePills.map((pill) => (
                  <span key={pill.text} className={`bal-pill ${pill.tone}`}>
                    {pill.text}
                  </span>
                ))
              ) : (
                <span className="bal-pill neutral">即時追蹤敵方出裝中</span>
              )}
            </div>
          </div>
        </section>

        <div className="ingame-controls-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: "1 1 auto" }}>
            <VariantTabs
              variants={data.variants}
              activeVariantId={data.activeVariantId}
              onSelectVariant={onSelectVariant}
            />
            {data.variants.length > 1 && (
              <span className="hotkey-kbd" title="快捷鍵切換不同出裝流派">
                {switchBuildHotkey} 換流派
              </span>
            )}
          </div>

          <div className="aug-quick-strip">
            <button
              type="button"
              className="aug-quick-btn primary"
              onClick={onScanAugments}
              title="立刻辨識目前畫面上的增幅裝置三選一"
            >
              ✦ 掃描增幅 ({augmentScanHotkey})
            </button>
            <button
              type="button"
              className="aug-quick-btn"
              onClick={onSimulateAugments}
              title="預覽增幅裝置三選一推薦效果"
            >
              模擬抽卡推薦
            </button>
          </div>
        </div>
      </div>

      <div className="view-col">
        <section className="hx-card">
          <div className="hx-card-title">
            <span>敵方 5 人即時流派偵測</span>
            <span className="hx-subtitle">Live Client 即時解析</span>
          </div>

          <div className="enemy-list">
            {data.enemies.map((enemy) => (
              <div
                key={enemy.championId}
                className={`enemy-row ${enemy.isOffmetaDetected ? "offmeta" : ""}`}
              >
                <img
                  className="enemy-portrait"
                  src={enemy.iconUrl}
                  alt={enemy.nameZh}
                  loading="lazy"
                />

                <div className="enemy-meta">
                  <div className="enemy-name-line">
                    <span className="enemy-name">{enemy.nameZh}</span>
                    {enemy.isOffmetaDetected && (
                      <span
                        className="offmeta-badge"
                        title={enemy.offmetaAlertZh ?? enemy.detectedStyleZh}
                      >
                        ⚡{" "}
                        {enemy.detectedStyleZh.includes("AP")
                          ? "AP流"
                          : enemy.detectedStyleZh}
                      </span>
                    )}
                  </div>
                  <span className="enemy-style">{enemy.detectedStyleZh}</span>
                </div>

                <div className="enemy-items">
                  {enemy.purchasedItemIcons.slice(0, 6).map((iconUrl, idx) => (
                    <img
                      key={`${enemy.championId}-item-${idx}`}
                      className="enemy-item-icon"
                      src={iconUrl}
                      alt="敵方裝備"
                      loading="lazy"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="hx-card">
          <div className="hx-card-title">
            <span>敵方威脅分析</span>
            <span className="hx-subtitle">0–100 強度評級</span>
          </div>

          <div className="threat-grid">
            {threatMeters.map((m) => (
              <div key={m.key} className="threat-bar-item">
                <div className="threat-bar-head">
                  <span className="threat-label">{m.label}</span>
                  <span className="threat-val tabular">{Math.round(m.value)}</span>
                </div>
                <div className="threat-track">
                  <div
                    className="threat-fill"
                    style={{
                      width: `${Math.min(100, Math.max(0, m.value))}%`,
                      background: threatColor(m.value),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {data.threats.alertsZh.length > 0 && (
            <div className="threat-alerts">
              {data.threats.alertsZh.map((alert) => (
                <span key={alert} className="threat-alert-pill">
                  {alert}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="view-col">
        <section className="hx-card">
          <div className="hx-card-title">
            <span>動態針對出裝（含鞋子）</span>
            <span className="hx-subtitle">依敵方裝備與任務即時調整</span>
          </div>

          <div className="quest-pill-strip" aria-label="任務合成切換">
            <span className="quest-strip-label">任務融合：</span>
            {BUILD_QUEST_OPTIONS.map((q) => {
              const active = activeQuestMap.get(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`quest-pill-btn ${active ? (active.completed ? "completed" : "active") : ""}`}
                  onClick={() => onToggleQuest(q.id)}
                  title={
                    active?.completed
                      ? `${q.labelZh}已融合完成（自動偵測）`
                      : `點擊切換「${q.labelZh}」多件合成優先出裝順序`
                  }
                >
                  {active?.completed ? `✓ ${q.labelZh}` : active ? `✦ ${q.labelZh}` : q.labelZh}
                </button>
              );
            })}
          </div>

          <div className="items-list-detailed">
            <DetailedItemRow item={data.boots} />
            {data.items.slice(0, 6).map((item, idx) => (
              <DetailedItemRow key={`${item.itemId}-${idx}`} item={item} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
