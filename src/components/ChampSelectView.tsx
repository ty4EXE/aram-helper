import type {
  AramBalanceMod,
  BuildVariant,
  ChampSelectRecommendation,
} from "../../shared/types";
import { ItemSlot } from "./ItemSlot";
import { RuneSkillPanel } from "./RuneSkillPanel";

export interface BalancePill {
  text: string;
  tone: "buff" | "nerf" | "neutral";
}

export function formatAramBalancePills(
  balance: AramBalanceMod | null
): BalancePill[] {
  if (!balance) return [];
  const pills: BalancePill[] = [];

  if (Math.abs(balance.dmgDealt - 1) >= 0.005) {
    const pct = Math.round((balance.dmgDealt - 1) * 100);
    pills.push({
      text: `輸出 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.dmgTaken - 1) >= 0.005) {
    const pct = Math.round((balance.dmgTaken - 1) * 100);
    pills.push({
      text: `承傷 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct < 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.healing - 1) >= 0.005) {
    const pct = Math.round((balance.healing - 1) * 100);
    pills.push({
      text: `治療 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.shielding - 1) >= 0.005) {
    const pct = Math.round((balance.shielding - 1) * 100);
    pills.push({
      text: `護盾 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.tenacity) >= 1) {
    const pct = Math.round(balance.tenacity);
    pills.push({
      text: `韌性 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.abilityHaste) >= 1) {
    const ah = Math.round(balance.abilityHaste);
    pills.push({
      text: `技能疾速 ${ah > 0 ? `+${ah}` : `${ah}`}`,
      tone: ah > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.attackSpeed - 1) >= 0.005) {
    const pct = Math.round((balance.attackSpeed - 1) * 100);
    pills.push({
      text: `攻速 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }
  if (Math.abs(balance.energyRegen - 1) >= 0.005) {
    const pct = Math.round((balance.energyRegen - 1) * 100);
    pills.push({
      text: `能量回復 ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      tone: pct > 0 ? "buff" : "nerf",
    });
  }

  return pills;
}

export function getPrimaryBenchBalanceBadge(
  balance: AramBalanceMod | null
): BalancePill | null {
  const pills = formatAramBalancePills(balance);
  return pills.length > 0 ? pills[0] : null;
}

export function VariantTabs({
  variants,
  activeVariantId,
  onSelectVariant,
}: {
  variants: BuildVariant[];
  activeVariantId: string;
  onSelectVariant: (variantId: string) => void;
}) {
  if (variants.length <= 1) return null;

  return (
    <div className="variant-tabs" role="tablist" aria-label="出裝流派切換">
      {variants.map((v) => {
        const isActive = v.id === activeVariantId;
        return (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`variant-tab ${isActive ? "active" : ""}`}
            onClick={() => onSelectVariant(v.id)}
            title={v.pivotReasonZh ?? v.labelZh}
          >
            {v.isRecommendedPivot && (
              <span className="variant-pivot-dot" title="系統推薦轉型" />
            )}
            <span>{v.labelZh}</span>
          </button>
        );
      })}
    </div>
  );
}

interface ChampSelectViewProps {
  data: ChampSelectRecommendation;
  applyingRunes: boolean;
  syncingItemSet: boolean;
  onSelectVariant: (variantId: string) => void;
  onApplyRunes: () => void;
  onSyncItemSet: () => void;
}

export function ChampSelectView({
  data,
  applyingRunes,
  syncingItemSet,
  onSelectVariant,
  onApplyRunes,
  onSyncItemSet,
}: ChampSelectViewProps) {
  const balancePills = formatAramBalancePills(data.balance);
  const pivotVariant = data.variants.find((v) => v.isRecommendedPivot) ?? null;
  const activeVariant =
    data.variants.find((v) => v.id === data.activeVariantId) ?? null;
  const pivotToShow = activeVariant?.isRecommendedPivot
    ? activeVariant
    : pivotVariant;

  return (
    <div className="view-grid champ-grid">
      <div className="view-span-full view-top-stack">
        <section className="champ-header">
          <div className="champ-portrait-wrap">
            <img
              className="champ-portrait"
              src={data.champion.iconUrl}
              alt={data.champion.nameZh}
            />
            {data.tier !== null && (
              <span className="champ-tier-badge">T{data.tier}</span>
            )}
          </div>

          <div className="champ-meta">
            <div className="champ-name-row">
              <span className="champ-name">{data.champion.nameZh}</span>
              {data.winRate !== null && (
                <span className="champ-winrate tabular">
                  勝率 {(data.winRate * (data.winRate <= 1 ? 100 : 1)).toFixed(1)}%
                </span>
              )}
            </div>

            <div className="balance-pills">
              {balancePills.length > 0 ? (
                balancePills.map((pill) => (
                  <span key={pill.text} className={`bal-pill ${pill.tone}`}>
                    {pill.text}
                  </span>
                ))
              ) : (
                <span className="bal-pill neutral">無 ARAM 額外係數調整</span>
              )}
            </div>
          </div>
        </section>

        {pivotToShow && pivotToShow.pivotReasonZh && (
          <div className="pivot-banner" role="alert">
            <span className="pivot-icon" aria-hidden="true">
              ◆
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>陣容轉型建議：</strong>
              {pivotToShow.pivotReasonZh}
            </div>
            {pivotToShow.id !== data.activeVariantId && (
              <button
                type="button"
                className="btn-hextech-secondary"
                style={{ padding: "3px 7px", fontSize: 10 }}
                onClick={() => onSelectVariant(pivotToShow.id)}
              >
                切換
              </button>
            )}
          </div>
        )}

        <VariantTabs
          variants={data.variants}
          activeVariantId={data.activeVariantId}
          onSelectVariant={onSelectVariant}
        />
      </div>

      <div className="view-col">
        <section className="hx-card">
          <div className="hx-card-title">
            <span>起手與推薦六神裝</span>
            <span className="hx-subtitle">懸停圖示查看原因</span>
          </div>

          {data.starterItems.length > 0 && (
            <div className="starter-row">
              <span className="starter-label">起手</span>
              {data.starterItems.map((item, idx) => (
                <ItemSlot
                  key={`${item.itemId}-${idx}`}
                  item={item}
                  size="compact"
                  showStatusTag={false}
                />
              ))}
            </div>
          )}

          <div className="items-grid-6">
            {data.items.slice(0, 6).map((item, idx) => (
              <ItemSlot key={`${item.itemId}-${idx}`} item={item} />
            ))}
          </div>
        </section>

        <RuneSkillPanel
          runeDisplay={data.runeDisplay}
          skillOrder={data.skillOrder}
          summonerSpells={data.summonerSpells}
          itemSetSynced={data.itemSetSynced}
          itemSetSyncMessage={data.itemSetSyncMessage}
          applyingRunes={applyingRunes}
          syncingItemSet={syncingItemSet}
          onApplyRunes={onApplyRunes}
          onSyncItemSet={onSyncItemSet}
        />
      </div>

      <div className="view-col">
        <section className="hx-card">
          <div className="hx-card-title">
            <span>我方陣容分析</span>
            <span className="hx-subtitle">即時偵測隊友類型</span>
          </div>

          <div className="comp-counts">
            <div className="comp-stat">
              <span className="comp-stat-label">物理</span>
              <span className="comp-stat-val tabular">
                {data.teamComp.physicalCount}
              </span>
            </div>
            <div className="comp-stat">
              <span className="comp-stat-label">魔法</span>
              <span className="comp-stat-val tabular">
                {data.teamComp.magicCount}
              </span>
            </div>
            <div className="comp-stat">
              <span className="comp-stat-label">坦克</span>
              <span className="comp-stat-val tabular">
                {data.teamComp.tankCount}
              </span>
            </div>
            <div className="comp-stat">
              <span className="comp-stat-label">輔助</span>
              <span className="comp-stat-val tabular">
                {data.teamComp.supportCount}
              </span>
            </div>
          </div>

          {data.teamComp.warningsZh.length > 0 && (
            <div className="warning-pills">
              {data.teamComp.warningsZh.map((warn) => (
                <span key={warn} className="warning-pill">
                  ⚠ {warn}
                </span>
              ))}
            </div>
          )}

          {data.teammates.length > 0 && (
            <div className="teammates-strip">
              {data.teammates.map((mate) => (
                <div
                  key={mate.championId}
                  className={`teammate-chip ${mate.isSelf ? "self" : ""}`}
                >
                  <img src={mate.iconUrl} alt={mate.nameZh} loading="lazy" />
                  <span>{mate.nameZh}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="hx-card">
          <div className="hx-card-title">
            <span>備選池（Bench）推薦</span>
            <span className="hx-subtitle tabular">{data.bench.length} 位可選</span>
          </div>

          {data.bench.length === 0 ? (
            <div className="hx-subtitle">目前備選池尚無英雄</div>
          ) : (
            <div className="bench-grid">
              {data.bench.map((b) => {
                const bal = getPrimaryBenchBalanceBadge(b.balance);
                return (
                  <div key={b.championId} className="bench-card">
                    <img
                      className="bench-portrait"
                      src={b.iconUrl}
                      alt={b.nameZh}
                      loading="lazy"
                    />
                    <div className="bench-info">
                      <span className="bench-name">{b.nameZh}</span>
                      <div className="bench-tags">
                        {b.compFitBadge && (
                          <span className="fit-badge">{b.compFitBadge}</span>
                        )}
                        {bal && (
                          <span className={`mini-bal ${bal.tone}`}>
                            {bal.text}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
