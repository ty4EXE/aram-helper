import type { MouseEvent } from "react";
import type { AppStatePayload, RecommendedItem } from "../../shared/types";
import { postNativeWindowMessage } from "../api";
import { ItemSlot } from "./ItemSlot";

interface MiniBarProps {
  state: AppStatePayload;
  onExpand: () => void;
}

interface MiniBadge {
  text: string;
  tone: "danger" | "teal" | "muted";
}

function getTopThreatBadges(state: AppStatePayload): MiniBadge[] {
  if (state.inGame) {
    const t = state.inGame.threats;
    const entries: { label: string; score: number }[] = [
      { label: `AP ${Math.round(t.apThreat)}`, score: t.apThreat },
      { label: `AD ${Math.round(t.adThreat)}`, score: t.adThreat },
      { label: `坦 ${Math.round(t.tankHpThreat)}`, score: t.tankHpThreat },
      { label: `回血 ${Math.round(t.healingThreat)}`, score: t.healingThreat },
      { label: `護盾 ${Math.round(t.shieldingThreat)}`, score: t.shieldingThreat },
      { label: `控場 ${Math.round(t.ccThreat)}`, score: t.ccThreat },
      { label: `Poke ${Math.round(t.pokeThreat)}`, score: t.pokeThreat },
    ].sort((a, b) => b.score - a.score);

    return entries.slice(0, 2).map((e) => ({
      text: e.label,
      tone: e.score >= 60 ? "danger" : "teal",
    }));
  }

  if (state.champSelect) {
    const c = state.champSelect.teamComp;
    return [
      {
        text: `法${c.magicCount} 物${c.physicalCount}`,
        tone: c.warningsZh.length > 0 ? "danger" : "teal",
      },
      {
        text: c.tankCount === 0 ? "無前排" : `坦 ${c.tankCount}`,
        tone: c.tankCount === 0 ? "danger" : "teal",
      },
    ];
  }

  return [
    { text: "ARAM", tone: "teal" },
    { text: "待機中", tone: "muted" },
  ];
}

export function MiniBar({ state, onExpand }: MiniBarProps) {
  const champ = state.inGame?.champion ?? state.champSelect?.champion ?? null;
  const items: RecommendedItem[] =
    state.inGame?.items.slice(0, 6) ??
    state.champSelect?.items.slice(0, 6) ??
    [];
  const badges = getTopThreatBadges(state);

  const handleDragMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, .minibar-items")) return;
    postNativeWindowMessage("window-drag");
  };

  return (
    <div
      className="minibar-shell"
      aria-label="ARAM 助手迷你列"
      onMouseDown={handleDragMouseDown}
    >
      <div className="minibar-left">
        {champ ? (
          <img
            className="minibar-champ-img"
            src={champ.iconUrl}
            alt={champ.nameZh}
            style={{ width: 34, height: 34 }}
          />
        ) : (
          <div
            className="minibar-champ-img"
            style={{
              width: 34,
              height: 34,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--gold)",
              fontWeight: 800,
              fontSize: 11,
            }}
          >
            AR
          </div>
        )}

        <div className="minibar-threats" style={{ width: 48 }}>
          {badges.map((b) => (
            <span key={b.text} className={`minibar-threat-pill ${b.tone}`}>
              {b.text}
            </span>
          ))}
        </div>
      </div>

      <div className="minibar-items" style={{ gap: 2 }}>
        {items.length > 0 ? (
          items.map((item, idx) => (
            <ItemSlot
              key={`${item.itemId}-${idx}`}
              item={item}
              size="mini"
              showStatusTag={false}
              showGold={false}
            />
          ))
        ) : (
          <span
            className="hx-subtitle"
            style={{ fontSize: 10.5, padding: "0 12px" }}
          >
            等待選角或對局資料...
          </span>
        )}
      </div>

      <div className="minibar-actions">
        <button
          type="button"
          className="minibar-btn"
          title="展開完整主視窗"
          aria-label="展開完整主視窗"
          onClick={onExpand}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <path
              d="M15 3H21V9M9 21H3V15M21 3L14 10M3 21L10 14"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
