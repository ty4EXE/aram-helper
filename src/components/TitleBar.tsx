import type { MouseEvent } from "react";
import type { AppPhase, AppUpdateStatus, SimulationMode } from "../../shared/types";
import { isNativeWebView, postNativeWindowMessage } from "../api";

interface TitleBarProps {
  phase: AppPhase;
  simulationMode: SimulationMode;
  alwaysOnTop: boolean;
  gameMode: boolean;
  isMaximized?: boolean;
  appVersion: string;
  updateStatus: AppUpdateStatus;
  hotkey?: string;
  gameModeHotkey?: string;
  onTogglePin: () => void;
  onToggleGameMode: () => void;
  onToggleMini: () => void;
  onCycleSimulation: () => void;
  onCheckUpdate: () => void;
  onOpenSettings: () => void;
  onHide: () => void;
}

const PHASE_META: Record<
  AppPhase,
  { label: string; tone: "idle" | "lobby" | "champ" | "ingame" | "sim" }
> = {
  Idle: { label: "待機中", tone: "idle" },
  Lobby: { label: "大廳", tone: "lobby" },
  ChampSelect: { label: "ARAM 選角", tone: "champ" },
  InProgress: { label: "對局追蹤", tone: "ingame" },
  SimulatedChampSelect: { label: "模擬選角", tone: "sim" },
  SimulatedInGame: { label: "模擬對局", tone: "sim" },
};

const SIM_TITLES: Record<SimulationMode, string> = {
  live: "模擬測試：目前為真實偵測（點擊切換模擬）",
  sim_champ_select: "模擬測試：選角 4AP 凱莎（點擊切換下一模擬）",
  sim_in_game: "模擬測試：對局 AP墨菲特+高回血（點擊切回真實）",
};

export function TitleBar({
  phase,
  simulationMode,
  alwaysOnTop,
  gameMode,
  isMaximized = false,
  appVersion,
  updateStatus,
  hotkey = "Alt+E",
  gameModeHotkey = "Alt+H",
  onTogglePin,
  onToggleGameMode,
  onToggleMini,
  onCycleSimulation,
  onCheckUpdate,
  onOpenSettings,
  onHide,
}: TitleBarProps) {
  const badge = PHASE_META[phase] ?? PHASE_META.Idle;
  const isSim = simulationMode !== "live";
  const nativeHosted = isNativeWebView();

  const handleHeaderMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || e.detail >= 2) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, [data-no-drag='true']")) return;
    postNativeWindowMessage("window-drag");
  };

  const handleHeaderDoubleClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, [data-no-drag='true']")) return;
    postNativeWindowMessage("window-maximize");
  };

  return (
    <header
      className="titlebar"
      onMouseDown={handleHeaderMouseDown}
      onDoubleClick={handleHeaderDoubleClick}
    >
      <div className="titlebar-left">
        <div className="brand-crest" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L20 7V17L12 22L4 17V7L12 2Z"
              stroke="currentColor"
              strokeWidth="2.1"
            />
            <circle cx="12" cy="12" r="3" fill="currentColor" />
          </svg>
        </div>
        <span className="brand-title">ARAM 助手</span>
        <span className="version-pill tabular">v{appVersion}</span>
        <span className={`phase-badge ${badge.tone}`}>{badge.label}</span>
      </div>

      <div className="titlebar-actions" data-no-drag="true">
        <button
          type="button"
          className={`icon-btn titlebar-tool-btn ${updateStatus.hasUpdate ? "active" : ""}`}
          title={
            updateStatus.hasUpdate
              ? `發現新版 v${updateStatus.latestVersion ?? ""}，點擊前往更新`
              : "檢查 GitHub 最新版本更新"
          }
          aria-label="檢查版本更新"
          disabled={updateStatus.state === "checking" || updateStatus.state === "applying"}
          onClick={updateStatus.hasUpdate ? onOpenSettings : onCheckUpdate}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3 21v-5h5M21 3v5h-5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="titlebar-tool-label">
            {updateStatus.state === "checking"
              ? "檢查中..."
              : updateStatus.state === "applying"
                ? "更新中..."
                : updateStatus.hasUpdate
                  ? `新版 v${updateStatus.latestVersion}`
                  : "檢查更新"}
          </span>
        </button>

        <button
          type="button"
          className={`icon-btn titlebar-tool-btn ${gameMode ? "teal-active" : ""}`}
          title={`切換遊戲模式穿透 HUD (${gameModeHotkey})`}
          aria-label="切換遊戲模式 HUD"
          onClick={onToggleGameMode}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <rect
              x="2.5"
              y="6"
              width="19"
              height="12"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M7.5 10V14M5.5 12H9.5M15.5 11H15.51M17.5 13H17.51"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span className="titlebar-tool-label">遊戲模式</span>
        </button>

        <button
          type="button"
          className={`icon-btn ${alwaysOnTop ? "active" : ""}`}
          title={alwaysOnTop ? "取消視窗置頂" : "視窗永遠置頂"}
          aria-label="視窗置頂切換"
          onClick={onTogglePin}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M15 4.5L19.5 9L16 12.5L17 17L12.5 14L8 18.5L5.5 16L10 11.5L7 7L11.5 8L15 4.5Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              fill={alwaysOnTop ? "currentColor" : "none"}
            />
          </svg>
        </button>

        <button
          type="button"
          className="icon-btn"
          title="切換精簡迷你條 (350×76)"
          aria-label="切換精簡迷你條"
          onClick={onToggleMini}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <rect
              x="3"
              y="13"
              width="18"
              height="6"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M8 7L12 10L16 7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <button
          type="button"
          className={`icon-btn titlebar-tool-btn ${isSim ? "teal-active" : ""}`}
          title={SIM_TITLES[simulationMode]}
          aria-label="切換模擬測試模式"
          onClick={onCycleSimulation}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M9 3H15M10 3V8.5L5.4 16.5C4.7 17.7 5.6 19.2 7 19.2H17C18.4 19.2 19.3 17.7 18.6 16.5L14 8.5V3"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="titlebar-tool-label">模擬</span>
        </button>

        <button
          type="button"
          className="icon-btn titlebar-tool-btn"
          title="設定與快取管理"
          aria-label="開啟設定"
          onClick={onOpenSettings}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              stroke="currentColor"
              strokeWidth="1.6"
            />
          </svg>
          <span className="titlebar-tool-label">設定</span>
        </button>

        <span className="titlebar-divider" aria-hidden="true" />

        {nativeHosted && (
          <>
            <button
              type="button"
              className="icon-btn caption-btn"
              title="最小化至工作列"
              aria-label="最小化視窗"
              onClick={() => postNativeWindowMessage("window-minimize")}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <path d="M3 8.5H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>

            <button
              type="button"
              className="icon-btn caption-btn"
              title={isMaximized ? "還原視窗大小" : "最大化視窗"}
              aria-label={isMaximized ? "還原視窗" : "最大化視窗"}
              onClick={() => postNativeWindowMessage("window-maximize")}
            >
              {isMaximized ? (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <rect x="3" y="5" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M5.5 5V3.5C5.5 3.22 5.72 3 6 3H12.5C12.78 3 13 3.22 13 3.5V10C13 10.28 12.78 10.5 12.5 10.5H11" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <rect x="3" y="3" width="10" height="10" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              )}
            </button>
          </>
        )}

        <button
          type="button"
          className="icon-btn caption-btn danger"
          title={`隱藏至系統匣 (${hotkey} 喚醒)`}
          aria-label="隱藏至系統匣"
          onClick={onHide}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
            <path
              d="M4 4L12 12M12 4L4 12"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}
