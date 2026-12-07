import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppSettings,
  AppStatePayload,
  SimulationMode,
} from "../shared/types";
import {
  applyAppUpdate,
  applyRunes,
  checkAppUpdates,
  clearAugments,
  createOfflineFallbackState,
  fetchState,
  hideWindow,
  refreshCache,
  scanAugments,
  selectVariant,
  setGameMode,
  setSimulationMode,
  setWindowMini,
  setWindowPin,
  simulateAugments,
  subscribeNativeWindowState,
  subscribeStateEvents,
  syncItemSet,
  toggleBuildQuest,
  updateSettings,
} from "./api";
import { AugmentPanel } from "./components/AugmentPanel";
import { ChampSelectView } from "./components/ChampSelectView";
import { InGameView } from "./components/InGameView";
import { MiniBar } from "./components/MiniBar";
import { SettingsDrawer } from "./components/SettingsDrawer";
import { TitleBar } from "./components/TitleBar";

interface ToastMessage {
  id: number;
  tone: "success" | "error" | "info";
  text: string;
}

const SIM_CYCLE: SimulationMode[] = [
  "live",
  "sim_champ_select",
  "sim_in_game",
];

function IdleStatusView({
  state,
  backendConnected,
  onStartSim,
  onSimulateAugments,
}: {
  state: AppStatePayload;
  backendConnected: boolean;
  onStartSim: (mode: SimulationMode) => void;
  onSimulateAugments: () => void;
}) {
  return (
    <div className="view-grid idle-grid">
      <section className="idle-hero view-span-full">
        <div className="idle-crest" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L20 7V17L12 22L4 17V7L12 2Z"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <path
              d="M12 7V17M7.5 9.5L16.5 14.5M16.5 9.5L7.5 14.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="idle-title">
          {state.phase === "Lobby"
            ? "已進入大廳，準備偵測 ARAM 選角"
            : "ARAM 即時戰術助手待機中"}
        </div>
        <div className="idle-desc">{state.statusMessageZh}</div>
      </section>

      <section className="status-grid view-span-full">
        <div className="status-cell">
          <span className="status-cell-label">LCU 選角連線</span>
          <span className="status-cell-val">
            <span className={`dot ${state.lcuConnected ? "ok" : "off"}`} />
            {state.lcuConnected ? "已連線" : "未開啟 / 等待中"}
          </span>
        </div>

        <div className="status-cell">
          <span className="status-cell-label">Live Client 對局</span>
          <span className="status-cell-val">
            <span
              className={`dot ${state.liveClientConnected ? "ok" : "off"}`}
            />
            {state.liveClientConnected ? "對局偵測中" : "未在對局中"}
          </span>
        </div>

        <div className="status-cell">
          <span className="status-cell-label">目前版本</span>
          <span className="status-cell-val tabular">
            {state.patchVersion || "--"}
          </span>
        </div>

        <div className="status-cell">
          <span className="status-cell-label">版本資料狀態</span>
          <span className="status-cell-val">
            <span className={`dot ${state.dataReady ? "ok" : "off"}`} />
            {state.dataReady ? "已就緒" : backendConnected ? "載入中" : "離線"}
          </span>
        </div>
      </section>

      <section className="hx-card sim-quick-card">
        <div className="hx-card-title">
          <span>免開遊戲・立即體驗模擬模式</span>
          <span className="hx-subtitle">測試陣容與針對出裝</span>
        </div>

        <div className="sim-btn-col">
          <button
            type="button"
            className="sim-action-btn"
            onClick={() => onStartSim("sim_champ_select")}
          >
            <div>
              <div className="sim-action-title">模擬：選角 4AP 凱莎</div>
              <div className="sim-action-sub">
                偵測 4 法傷陣容 → 建議 AD/攻速轉型 + 備選池補前排
              </div>
            </div>
            <span style={{ color: "var(--gold)", fontWeight: 800 }}>›</span>
          </button>

          <button
            type="button"
            className="sim-action-btn"
            onClick={() => onStartSim("sim_in_game")}
          >
            <div>
              <div className="sim-action-title">模擬：對局 AP墨菲特+高回血</div>
              <div className="sim-action-sub">
                偵測 ⚡ 敵方墨菲特 AP流 + 索拉卡/厄薩斯高回血反制
              </div>
            </div>
            <span style={{ color: "var(--teal)", fontWeight: 800 }}>›</span>
          </button>

          <button
            type="button"
            className="sim-action-btn"
            onClick={onSimulateAugments}
          >
            <div>
              <div className="sim-action-title">模擬：大亂鬥增幅裝置三選一</div>
              <div className="sim-action-sub">
                預覽 ARAM 增幅卡辨識、評級排序與重骰建議
              </div>
            </div>
            <span style={{ color: "var(--gold)", fontWeight: 800 }}>✦</span>
          </button>
        </div>
      </section>

      <section className="hx-card safety-card">
        <div className="hx-card-title">
          <span>Vanguard 合規與快捷鍵說明</span>
          <span className="hx-subtitle">純本機唯讀介面</span>
        </div>
        <div className="safety-note">
          <strong>Vanguard 安全架構：</strong>
          僅讀取本機 LCU <code>lockfile</code>、官方本機{" "}
          <code>127.0.0.1</code> API 與 Windows 螢幕區域 OCR，絕不注入遊戲程序或讀取遊戲記憶體。
        </div>
        <div className="safety-hotkeys-grid">
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.hotkey || "Alt+E"}</span>
            <span>顯隱主視窗 / 系統匣</span>
          </div>
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.gameModeHotkey || "Alt+H"}</span>
            <span>切換遊戲穿透 HUD</span>
          </div>
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.hudInteractiveHotkey || "F2"}</span>
            <span>鎖定穿透 / 解鎖滾動</span>
          </div>
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.augmentScanHotkey || "F3"}</span>
            <span>立即掃描畫面增幅</span>
          </div>
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.detailPanelHotkey || "F4"}</span>
            <span>召喚 / 切換完整詳細面板</span>
          </div>
          <div className="safety-hotkey-item">
            <span className="hotkey-kbd">{state.settings.switchBuildHotkey || "F5"}</span>
            <span>切換出裝流派 (AD/AP/坦)</span>
          </div>
        </div>
      </section>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<AppStatePayload>(() =>
    createOfflineFallbackState()
  );
  const [backendConnected, setBackendConnected] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [applyingRunes, setApplyingRunes] = useState(false);
  const [syncingItemSet, setSyncingItemSet] = useState(false);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "info") => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now();
      setToast({ id, text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    let active = true;

    fetchState()
      .then((initial) => {
        if (!active) return;
        setState(initial);
        setBackendConnected(true);
      })
      .catch(() => {
        if (!active) return;
        setBackendConnected(false);
      });

    const unsubscribe = subscribeStateEvents({
      onState: (next) => {
        if (!active) return;
        setState(next);
        setBackendConnected(true);
      },
      onConnectionChange: (connected) => {
        if (!active) return;
        setBackendConnected(connected);
      },
    });

    const unsubscribeWindow = subscribeNativeWindowState((maximized) => {
      if (!active) return;
      setIsMaximized(maximized);
    });

    return () => {
      active = false;
      unsubscribe();
      unsubscribeWindow();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const applyServerResultState = useCallback(
    (nextState?: AppStatePayload) => {
      if (nextState) {
        setState(nextState);
        setBackendConnected(true);
      }
    },
    []
  );

  const handleTogglePin = async () => {
    const nextPin = !state.settings.alwaysOnTop;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, alwaysOnTop: nextPin },
    }));
    try {
      const res = await setWindowPin(nextPin);
      applyServerResultState(res.state);
      showToast(nextPin ? "已鎖定視窗置頂" : "已取消視窗置頂", "info");
    } catch (err) {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, alwaysOnTop: !nextPin },
      }));
      showToast(
        err instanceof Error ? err.message : "無法切換置頂狀態",
        "error"
      );
    }
  };

  const handleToggleMini = async () => {
    const nextMini = !state.settings.miniMode;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, miniMode: nextMini },
    }));
    if (nextMini) setSettingsOpen(false);
    try {
      const res = await setWindowMini(nextMini);
      applyServerResultState(res.state);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, miniMode: !nextMini },
      }));
      showToast(
        err instanceof Error ? err.message : "切換迷你模式失敗",
        "error"
      );
    }
  };

  const handleToggleGameMode = async () => {
    const nextGameMode = !state.settings.gameMode;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, gameMode: nextGameMode },
    }));
    try {
      const res = await setGameMode({ gameMode: nextGameMode });
      applyServerResultState(res.state);
      showToast(
        nextGameMode
          ? `已開啟遊戲模式穿透 HUD（${state.settings.hudInteractiveHotkey || "F2"} 可切換觸碰/滾動）`
          : "已退出遊戲模式，返回完整視窗",
        "info"
      );
    } catch (err) {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, gameMode: !nextGameMode },
      }));
      showToast(
        err instanceof Error ? err.message : "切換遊戲模式失敗",
        "error"
      );
    }
  };

  const handleScanAugments = async () => {
    try {
      const res = await scanAugments();
      showToast(res.messageZh ?? "正在掃描畫面上的增幅裝置...", "info");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "掃描增幅裝置失敗",
        "error"
      );
    }
  };

  const handleSimulateAugments = async () => {
    try {
      const res = await simulateAugments();
      applyServerResultState(res.state);
      showToast(res.messageZh ?? "已載入增幅裝置三選一模擬", "info");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "載入增幅模擬失敗",
        "error"
      );
    }
  };

  const handleClearAugments = async () => {
    try {
      const res = await clearAugments();
      applyServerResultState(res.state);
    } catch {
      setState((prev) => ({ ...prev, augmentRecommendation: null }));
    }
  };

  const handleHideWindow = async () => {
    try {
      await hideWindow();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "縮小至系統匣失敗",
        "error"
      );
    }
  };

  const handleSelectSimulation = async (mode: SimulationMode) => {
    try {
      const res = await setSimulationMode(mode);
      applyServerResultState(res.state);
      const label =
        mode === "live"
          ? "已切換為真實偵測模式"
          : mode === "sim_champ_select"
            ? "已啟動模擬：選角 4AP 凱莎"
            : "已啟動模擬：對局 AP墨菲特+高回血";
      showToast(res.messageZh ?? label, "info");
    } catch (err) {
      showToast(
        backendConnected
          ? err instanceof Error
            ? err.message
            : "切換模擬模式失敗"
          : "尚未連線至本地服務，無法切換模擬模式",
        "error"
      );
    }
  };

  const handleCycleSimulation = () => {
    const idx = SIM_CYCLE.indexOf(state.simulationMode);
    const nextMode = SIM_CYCLE[(idx + 1) % SIM_CYCLE.length];
    void handleSelectSimulation(nextMode);
  };

  const handleSelectVariant = async (variantId: string) => {
    setState((prev) => ({
      ...prev,
      champSelect: prev.champSelect
        ? { ...prev.champSelect, activeVariantId: variantId }
        : null,
      inGame: prev.inGame
        ? { ...prev.inGame, activeVariantId: variantId }
        : null,
    }));
    try {
      const res = await selectVariant(variantId);
      applyServerResultState(res.state);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "切換出裝流派失敗",
        "error"
      );
    }
  };

  const handleToggleQuest = async (questId: string) => {
    try {
      const res = await toggleBuildQuest(questId);
      applyServerResultState(res.state);
      if (res.messageZh) {
        showToast(res.messageZh, res.ok ? "info" : "error");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "切換任務出裝失敗",
        "error"
      );
    }
  };

  const handleApplyRunes = async () => {
    if (!state.champSelect) return;
    setApplyingRunes(true);
    try {
      const res = await applyRunes({
        variantId: state.champSelect.activeVariantId,
        name: `[ARAM助手] ${state.champSelect.champion.nameZh}`,
        page: state.champSelect.runeDisplay.rawPage,
      });
      applyServerResultState(res.state);
      showToast(
        res.messageZh ??
          (res.ok ? "已套用 ARAM 符文頁至客戶端" : "套用符文失敗"),
        res.ok ? "success" : "error"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "套用符文失敗",
        "error"
      );
    } finally {
      setApplyingRunes(false);
    }
  };

  const handleSyncItemSet = async () => {
    if (!state.champSelect) return;
    setSyncingItemSet(true);
    try {
      const res = await syncItemSet({
        variantId: state.champSelect.activeVariantId,
      });
      applyServerResultState(res.state);
      showToast(
        res.messageZh ??
          (res.ok ? "已同步 [ARAM助手] 裝備頁" : "裝備頁同步失敗"),
        res.ok ? "success" : "error"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "裝備頁同步失敗",
        "error"
      );
    } finally {
      setSyncingItemSet(false);
    }
  };

  const handleUpdateSetting = async (patch: Partial<AppSettings>) => {
    const prevSettings = state.settings;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    try {
      const res = await updateSettings(patch);
      applyServerResultState(res.state);
    } catch (err) {
      setState((prev) => ({ ...prev, settings: prevSettings }));
      showToast(
        err instanceof Error ? err.message : "儲存設定失敗",
        "error"
      );
    }
  };

  const handleRefreshCache = async () => {
    setRefreshingCache(true);
    try {
      const res = await refreshCache();
      applyServerResultState(res.state);
      showToast(
        res.messageZh ?? "已更新最新版本與 OP.GG ARAM 快取",
        res.ok ? "success" : "error"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "更新快取失敗",
        "error"
      );
    } finally {
      setRefreshingCache(false);
    }
  };

  const handleCheckUpdate = async () => {
    try {
      const res = await checkAppUpdates();
      applyServerResultState(res.state);
      const hasUpd = Boolean(res.state?.updateStatus.hasUpdate);
      showToast(
        res.messageZh ?? "已完成更新檢查",
        res.ok ? (hasUpd ? "info" : "success") : "error"
      );
      if (hasUpd) {
        setSettingsOpen(true);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "檢查更新失敗",
        "error"
      );
    }
  };

  const handleApplyUpdate = async () => {
    try {
      const res = await applyAppUpdate();
      applyServerResultState(res.state);
      showToast(
        res.messageZh ?? "正在下載並安裝新版本...",
        res.ok ? "info" : "error"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "下載更新失敗",
        "error"
      );
    }
  };

  if (state.settings.miniMode) {
    return (
      <div className="app-stage mini-stage">
        <MiniBar state={state} onExpand={() => void handleToggleMini()} />
      </div>
    );
  }

  return (
    <div className="app-stage">
      <div className="app-shell">
        <TitleBar
          phase={state.phase}
          simulationMode={state.simulationMode}
          alwaysOnTop={state.settings.alwaysOnTop}
          gameMode={state.settings.gameMode}
          isMaximized={isMaximized}
          appVersion={state.appVersion || "0.1.0"}
          updateStatus={state.updateStatus}
          hotkey={state.settings.hotkey || "Alt+E"}
          gameModeHotkey={state.settings.gameModeHotkey || "Alt+H"}
          onTogglePin={() => void handleTogglePin()}
          onToggleGameMode={() => void handleToggleGameMode()}
          onToggleMini={() => void handleToggleMini()}
          onCycleSimulation={handleCycleSimulation}
          onCheckUpdate={() => void handleCheckUpdate()}
          onOpenSettings={() => setSettingsOpen((o) => !o)}
          onHide={() => void handleHideWindow()}
        />

        {!backendConnected && (
          <div className="conn-banner" role="status">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="conn-dot" />
              <span>正在連線本地服務（127.0.0.1），連線後自動同步...</span>
            </div>
          </div>
        )}

        <main className="app-body">
          <div className="view-container">
            {state.augmentRecommendation && (
              <AugmentPanel
                recommendation={state.augmentRecommendation}
                scanHotkey={state.settings.augmentScanHotkey || "F3"}
                activeQuests={state.inGame?.activeQuests ?? []}
                onToggleQuest={(id) => void handleToggleQuest(id)}
                onRescan={() => void handleScanAugments()}
                onClear={() => void handleClearAugments()}
              />
            )}

            {state.inGame ? (
              <InGameView
                data={state.inGame}
                augmentScanHotkey={state.settings.augmentScanHotkey || "F3"}
                switchBuildHotkey={state.settings.switchBuildHotkey || "F5"}
                onSelectVariant={(id) => void handleSelectVariant(id)}
                onToggleQuest={(id) => void handleToggleQuest(id)}
                onScanAugments={() => void handleScanAugments()}
                onSimulateAugments={() => void handleSimulateAugments()}
              />
            ) : state.champSelect ? (
              <ChampSelectView
                data={state.champSelect}
                applyingRunes={applyingRunes}
                syncingItemSet={syncingItemSet}
                onSelectVariant={(id) => void handleSelectVariant(id)}
                onApplyRunes={() => void handleApplyRunes()}
                onSyncItemSet={() => void handleSyncItemSet()}
              />
            ) : (
              <IdleStatusView
                state={state}
                backendConnected={backendConnected}
                onStartSim={(mode) => void handleSelectSimulation(mode)}
                onSimulateAugments={() => void handleSimulateAugments()}
              />
            )}
          </div>
        </main>

        <SettingsDrawer
          open={settingsOpen}
          settings={state.settings}
          simulationMode={state.simulationMode}
          patchVersion={state.patchVersion}
          updateStatus={state.updateStatus}
          refreshingCache={refreshingCache}
          onClose={() => setSettingsOpen(false)}
          onUpdateSetting={(patch) => void handleUpdateSetting(patch)}
          onSelectSimulation={(mode) => void handleSelectSimulation(mode)}
          onRefreshCache={() => void handleRefreshCache()}
          onCheckUpdate={() => void handleCheckUpdate()}
          onApplyUpdate={() => void handleApplyUpdate()}
        />

        {toast && (
          <div className={`toast-float ${toast.tone}`} role="status">
            <span>{toast.text}</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 18, height: 18 }}
              onClick={() => setToast(null)}
              aria-label="關閉通知"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
export default App;
