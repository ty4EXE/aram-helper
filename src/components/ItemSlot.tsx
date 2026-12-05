import { useRef, useState } from "react";
import type { RecommendedItem } from "../../shared/types";

interface ItemSlotProps {
  item: RecommendedItem;
  size?: "normal" | "compact" | "mini";
  showStatusTag?: boolean;
  showGold?: boolean;
}

interface TooltipCoords {
  left: number;
  top: number;
}

export function ItemSlot({
  item,
  size = "normal",
  showStatusTag = true,
  showGold = true,
}: ItemSlotProps) {
  const tileRef = useRef<HTMLDivElement | null>(null);
  const [tooltipPos, setTooltipPos] = useState<TooltipCoords | null>(null);

  const openTooltip = () => {
    const el = tileRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 220;
    const margin = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left + rect.width / 2 - tooltipWidth / 2;
    if (left < margin) left = margin;
    if (left + tooltipWidth > vw - margin) {
      left = Math.max(margin, vw - margin - tooltipWidth);
    }

    const preferBelow = rect.top < 110;
    const top = preferBelow
      ? Math.min(vh - 82, rect.bottom + 6)
      : Math.max(margin, rect.top - 74);

    setTooltipPos({ left, top });
  };

  const closeTooltip = () => setTooltipPos(null);

  const sizeClass =
    size === "compact" ? "compact" : size === "mini" ? "mini" : "";
  const stateClasses = [
    item.isOwned ? "owned" : "",
    item.isNextBuy && !item.isOwned ? "next-buy" : "",
    item.isCounter ? "counter" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="item-slot-wrap">
      <div
        ref={tileRef}
        className={`item-tile ${sizeClass} ${stateClasses}`}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        tabIndex={0}
        aria-label={`${item.nameZh} (${item.goldTotal} 金幣)`}
      >
        <img
          className="item-img"
          src={item.iconUrl}
          alt={item.nameZh}
          loading="lazy"
          onError={(e) => {
            const img = e.currentTarget;
            img.style.display = "none";
          }}
        />

        {item.isCounter && (
          <span className="item-counter-badge" title="針對性裝備">
            針對
          </span>
        )}

        {item.isOwned && (
          <span className="item-owned-check" title="已擁有">
            ✓
          </span>
        )}

        {showGold && item.goldTotal > 0 && (
          <span className="item-gold-badge tabular">{item.goldTotal}</span>
        )}
      </div>

      {showStatusTag && (
        <>
          {item.isOwned ? (
            <span className="item-owned-tag">已擁有</span>
          ) : item.isNextBuy ? (
            <span className="item-next-tag">下一件</span>
          ) : (
            <span className="item-slot-caption" title={item.nameZh}>
              {item.slotLabel}
            </span>
          )}
        </>
      )}

      {tooltipPos && (
        <div
          className="item-tooltip"
          style={{ left: `${tooltipPos.left}px`, top: `${tooltipPos.top}px` }}
          role="tooltip"
        >
          <div className="item-tooltip-head">
            <span className="item-tooltip-name">{item.nameZh}</span>
            {item.goldTotal > 0 && (
              <span className="item-tooltip-gold tabular">
                {item.goldTotal} G
              </span>
            )}
          </div>
          <div className="item-tooltip-reason">
            {item.reasonZh || item.slotLabel}
          </div>
        </div>
      )}
    </div>
  );
}
