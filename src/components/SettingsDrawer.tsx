import { useEffect, useState } from "react";
import type {
  AppSettings,
  AppUpdateStatus,
  SimulationMode,
} from "../../shared/types";

type HotkeyField =
  | "hotkey"
  | "gameModeHotkey"
  | "hudInteractiveHotkey"
  | "augmentScanHotkey"
  | "detailPanelHotkey"
  | "switchBuildHotkey";

function formatKeyEventToHotkey(e: KeyboardEvent): string | null {
  if (
    e.key === "Control" ||
    e.key === "Alt" ||
    e.key === "Shift" ||
    e.key === "Meta"
  ) {
    return null;
  }

  let mainKey = "";
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(e.key)) {
    mainKey = e.key.toUpperCase();
  } else if (e.code.startsWith("Key") && e.code.length === 4) {
    mainKey = e.code.slice(3).toUpperCase();
  } else if (e.code.startsWith("Digit") && e.code.length === 6) {
    mainKey = e.code.slice(5);
  } else if (e.code.startsWith("Numpad") && /^Numpad[0-9]$/.test(e.code)) {
    mainKey = e.code;
  } else if (e.code === "Backquote") {
    mainKey = "`";
  } else if (e.code === "Space") {
    mainKey = "Space";
  } else if (
    ["Tab", "Insert", "Delete", "Home", "End", "PageUp", "PageDown", "Pause"].includes(
      e.key
    )
  ) {
    mainKey = e.key;
  } else if (e.key.length === 1 && /[a-zA-Z0-9`\[\];',./\\=-]/.test(e.key)) {
    mainKey = e.key.toUpperCase();
  } else {
    return null;
  }

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  // Single character letter/digit without modifiers or F-key is risky for typing except F1-F24 / ` / Insert / Pause
  const isSafeStandalone =
    /^F\d+$/.test(mainKey) ||
    ["`", "Insert", "Home", "PageUp", "PageDown", "Pause", "End"].includes(mainKey) ||
    mainKey.startsWith("Numpad");
  if (mods.length === 0 && !isSafeStandalone) {
    return null;
  }

  return [...mods, mainKey].join("+");
}

function HotkeyRecorderRow({
  label,
  hint,
  field,
  value,
  recordingField,
  allHotkeys,
  onStartRecord,
  onCancelRecord,
  onSaveHotkey,
}: {
  label: string;
  hint: string;
  field: HotkeyField;
  value: string;
  recordingField: HotkeyField | null;
  allHotkeys: Record<HotkeyField, string>;
  onStartRecord: (f: HotkeyField) => void;
  onCancelRecord: () => void;
  onSaveHotkey: (f: HotkeyField, nextKey: string) => void;
}) {
  const isRecording = recordingField === field;
  const [warnText, setWarnText] = useState<string | null>(null);

  useEffect(() => {
    if (!isRecording) {
      setWarnText(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        onCancelRecord();
        return;
      }

      const formatted = formatKeyEventToHotkey(e);
      if (!formatted) {
        setWarnText("單鍵請用 F1–F12 / ` / Insert，或搭配 Alt / Ctrl");
        return;
      }

      const conflict = (Object.entries(allHotkeys) as [HotkeyField, string][]).find(
        ([k, v]) => k !== field && v.toUpperCase() === formatted.toUpperCase()
      );
      if (conflict) {
        setWarnText(`與現有熱鍵 ${formatted} 重複`);
        return;
      }
      if (formatted.toUpperCase() === "ALT+G") {
        setWarnText("Alt+G 會與 Windows / Gemini 桌面快捷鍵衝突，請改用其他按鍵（如 Alt+H 或 F6）");
        return;
      }

      setWarnText(null);
      onSaveHotkey(field, formatted);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isRecording, field, allHotkeys, onCancelRecord, onSaveHotkey]);

  return (
    <div className="setting-row-col">
      <div className="setting-row">
        <div className="setting-text">
          <span className="setting-name">{label}</span>
          <span className="setting-hint">{hint}</span>
        </div>
        <button
          type="button"
          className={`hotkey-record-btn ${isRecording ? "recording" : ""}`}
          onClick={() => (isRecording ? onCancelRecord() : onStartRecord(field))}
          title="點擊後按下新按鍵（支援 F1–F12 單鍵或 Alt/Ctrl 組合鍵）"
        >
          {isRecording ? "按下按鍵..." : value}
        </button>
      </div>
      {isRecording && warnText && <div className="hotkey-warn">{warnText}</div>}
    </div>
  );
}

interface SettingsDrawerProps {
  open: boolean;
  settings: AppSettings;
  simulationMode: SimulationMode;
  patchVersion: string;
  updateStatus: AppUpdateStatus;
  refreshingCache: boolean;
  onClose: () => void;
  onUpdateSetting: (patch: Partial<AppSettings>) => void;
  onSelectSimulation: (mode: SimulationMode) => void;
  onRefreshCache: () => void;
  onCheckUpdate: () => void;
  onApplyUpdate: () => void;
}

const SIM_OPTIONS: { mode: SimulationMode; label: string; desc: string }[] = [
  {
    mode: "live",
    label: "真實偵測 (即時)",
    desc: "自動連線 LCU 選角與 Live Client 戰局",
  },
  {
    mode: "sim_champ_select",
    label: "模擬：選角 4AP 凱莎",
    desc: "測試陣容分析、AD 轉型建議與備選池評分",
  },
  {
    mode: "sim_in_game",
    label: "模擬：對局 AP墨菲特+高回血",
    desc: "測試敵方非主流 AP 流偵測與針對出裝",
  },
];

export function SettingsDrawer({
  open,
  settings,
  simulationMode,
  patchVersion,
  updateStatus,
  refreshingCache,
  onClose,
  onUpdateSetting,
  onSelectSimulation,
  onRefreshCache,
  onCheckUpdate,
  onApplyUpdate,
}: SettingsDrawerProps) {
  const [recordingField, setRecordingField] = useState<HotkeyField | null>(null);

  if (!open) return null;

  const allHotkeys: Record<HotkeyField, string> = {
    hotkey: settings.hotkey || "Alt+E",
    gameModeHotkey: settings.gameModeHotkey || "Alt+H",
    hudInteractiveHotkey: settings.hudInteractiveHotkey || "F2",
    augmentScanHotkey: settings.augmentScanHotkey || "F3",
    detailPanelHotkey: settings.detailPanelHotkey || "F4",
    switchBuildHotkey: settings.switchBuildHotkey || "F5",
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="設定與模擬切換"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setRecordingField(null);
          onClose();
        }
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <span className="drawer-title">設定與測試模式</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="關閉設定"
            onClick={() => {
              setRecordingField(null);
              onClose();
            }}
          >
            ✕
          </button>
        </div>

        <div className="drawer-body">
          <section className="hx-card">
            <div className="hx-card-title">
              <span>自訂快捷鍵（點擊錄製）</span>
              <button
                type="button"
                className="aug-mini-btn"
                onClick={() => {
                  setRecordingField(null);
                  onUpdateSetting({
                    hotkey: "Alt+E",
                    gameModeHotkey: "Alt+H",
                    hudInteractiveHotkey: "F2",
                    augmentScanHotkey: "F3",
                    detailPanelHotkey: "F4",
                    switchBuildHotkey: "F5",
                  });
                }}
              >
                恢復預設
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <HotkeyRecorderRow
                label="顯示 / 隱藏視窗"
                hint="召喚或隱藏助手 / HUD"
                field="hotkey"
                value={allHotkeys.hotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
              <HotkeyRecorderRow
                label="遊戲模式 HUD"
                hint="切換無邊框半透明疊加層"
                field="gameModeHotkey"
                value={allHotkeys.gameModeHotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
              <HotkeyRecorderRow
                label="HUD 穿透 ↔ 可觸碰滾動"
                hint="建議用 F2 / ` 等單鍵更順手"
                field="hudInteractiveHotkey"
                value={allHotkeys.hudInteractiveHotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
              <HotkeyRecorderRow
                label="掃描 / 重掃增幅裝置"
                hint="跳出增幅卡（支援 3/4 選 1）或重骰時重判"
                field="augmentScanHotkey"
                value={allHotkeys.augmentScanHotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
              <HotkeyRecorderRow
                label="召喚 / 切換完整詳細面板"
                hint="隨時一鍵拉出 1600×980 戰況詳情視窗（預設 F4）"
                field="detailPanelHotkey"
                value={allHotkeys.detailPanelHotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
              <HotkeyRecorderRow
                label="切換出裝流派（AD / AP / 坦）"
                hint="遊戲模式 HUD 與詳細面板即時輪流切換不同出裝流派（預設 F5）"
                field="switchBuildHotkey"
                value={allHotkeys.switchBuildHotkey}
                recordingField={recordingField}
                allHotkeys={allHotkeys}
                onStartRecord={setRecordingField}
                onCancelRecord={() => setRecordingField(null)}
                onSaveHotkey={(f, k) => {
                  setRecordingField(null);
                  onUpdateSetting({ [f]: k });
                }}
              />
            </div>
          </section>

          <section className="hx-card">
            <div className="hx-card-title">
              <span>遊戲內嵌入 HUD ＆ 增幅辨識</span>
              <span className="hx-subtitle">支援無邊框視窗化</span>
            </div>

            <div className="setting-row" style={{ marginBottom: 6 }}>
              <div className="setting-text">
                <span className="setting-name">
                  自動偵測大亂鬥增幅裝置
                </span>
                <span className="setting-hint">
                  對局中偵測三選一卡片並排出推薦順序
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoDetectAugments}
                className={`toggle-switch ${settings.autoDetectAugments ? "on" : ""}`}
                onClick={() =>
                  onUpdateSetting({
                    autoDetectAugments: !settings.autoDetectAugments,
                  })
                }
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row" style={{ marginBottom: 6 }}>
              <div className="setting-text">
                <span className="setting-name">
                  遊戲模式 HUD ({allHotkeys.gameModeHotkey})
                </span>
                <span className="setting-hint">
                  無邊框半透明置頂，預設滑鼠穿透防誤按
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.gameMode}
                className={`toggle-switch ${settings.gameMode ? "on" : ""}`}
                onClick={() => onUpdateSetting({ gameMode: !settings.gameMode })}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row" style={{ marginBottom: 6 }}>
              <div className="setting-text">
                <span className="setting-name">
                  可觸碰與滾動視窗 ({allHotkeys.hudInteractiveHotkey})
                </span>
                <span className="setting-hint">
                  開啟可滾輪捲動/拖曳；關閉則穿透回遊戲
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.hudInteractive}
                className={`toggle-switch ${settings.hudInteractive ? "on" : ""}`}
                onClick={() =>
                  onUpdateSetting({
                    gameMode: true,
                    hudInteractive: !settings.hudInteractive,
                  })
                }
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row" style={{ marginBottom: 6 }}>
              <div className="setting-text">
                <span className="setting-name">進對局自動開啟遊戲模式</span>
                <span className="setting-hint">
                  載入 ARAM 對局時自動切為穿透 HUD
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoGameModeInMatch}
                className={`toggle-switch ${settings.autoGameModeInMatch ? "on" : ""}`}
                onClick={() =>
                  onUpdateSetting({
                    autoGameModeInMatch: !settings.autoGameModeInMatch,
                  })
                }
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-text">
                <span className="setting-name">
                  HUD 透明度 ({Math.round(settings.hudOpacity * 100)}%)
                </span>
                <span className="setting-hint">調整嵌入式小視窗透明度</span>
              </div>
              <input
                type="range"
                min={45}
                max={100}
                value={Math.round(settings.hudOpacity * 100)}
                onChange={(e) =>
                  onUpdateSetting({
                    hudOpacity: Number(e.target.value) / 100,
                  })
                }
                className="opacity-slider"
                aria-label="HUD 透明度"
              />
            </div>
          </section>

          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-name">開機自動啟動</span>
              <span className="setting-hint">登入 Windows 後在背景待機</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autostart}
              className={`toggle-switch ${settings.autostart ? "on" : ""}`}
              onClick={() => onUpdateSetting({ autostart: !settings.autostart })}
            >
              <span className="toggle-knob" />
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-name">自動同步 ARAM 裝備頁</span>
              <span className="setting-hint">
                選角時自動更新 [ARAM助手] 商店配置
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSyncItemSets}
              className={`toggle-switch ${settings.autoSyncItemSets ? "on" : ""}`}
              onClick={() =>
                onUpdateSetting({
                  autoSyncItemSets: !settings.autoSyncItemSets,
                })
              }
            >
              <span className="toggle-knob" />
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-name">偵測到 LoL 自動喚醒</span>
              <span className="setting-hint">
                進入 ARAM 選角或對局時自動彈出視窗
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoWakeOnLol}
              className={`toggle-switch ${settings.autoWakeOnLol ? "on" : ""}`}
              onClick={() =>
                onUpdateSetting({ autoWakeOnLol: !settings.autoWakeOnLol })
              }
            >
              <span className="toggle-knob" />
            </button>
          </div>

          <section className="hx-card">
            <div className="hx-card-title">
              <span>軟體版本與線上更新</span>
              <span className="hx-subtitle tabular">
                v{updateStatus.currentVersion}
              </span>
            </div>
            <div className="setting-hint" style={{ lineHeight: 1.45 }}>
              {updateStatus.messageZh}
            </div>
            {updateStatus.hasUpdate && updateStatus.releaseNotes && (
              <div className="update-notes-box">
                {updateStatus.releaseNotes}
              </div>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-hextech-secondary"
                disabled={
                  updateStatus.state === "checking" ||
                  updateStatus.state === "applying"
                }
                onClick={onCheckUpdate}
                style={{ flex: 1 }}
              >
                {updateStatus.state === "checking"
                  ? "正在檢查 GitHub..."
                  : "檢查更新"}
              </button>
              {updateStatus.hasUpdate && updateStatus.downloadUrl && (
                <button
                  type="button"
                  className="btn-hextech-primary"
                  disabled={updateStatus.state === "applying"}
                  onClick={onApplyUpdate}
                  style={{ flex: 1 }}
                >
                  {updateStatus.state === "applying"
                    ? "下載安裝中..."
                    : `立即更新 v${updateStatus.latestVersion ?? ""}`}
                </button>
              )}
            </div>
            {updateStatus.releaseUrl && (
              <a
                href={updateStatus.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="update-release-link"
              >
                前往 GitHub Releases 查看更新日誌 ↗
              </a>
            )}
          </section>

          <section className="hx-card">
            <div className="hx-card-title">
              <span>版本與靜態資料快取</span>
              <span className="hx-subtitle tabular">Patch {patchVersion}</span>
            </div>
            <button
              type="button"
              className="btn-hextech-secondary"
              disabled={refreshingCache}
              onClick={onRefreshCache}
              style={{ width: "100%" }}
            >
              {refreshingCache
                ? "正在重新整理快取..."
                : "重新整理版本與出裝快取"}
            </button>
          </section>

          <section className="hx-card">
            <div className="hx-card-title">
              <span>偵測 / 模擬模式切換</span>
              <span className="hx-subtitle">免開遊戲即可預覽</span>
            </div>

            <div className="sim-btn-col">
              {SIM_OPTIONS.map((opt) => {
                const active = simulationMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    className={`sim-option ${active ? "active" : ""}`}
                    onClick={() => onSelectSimulation(opt.mode)}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{opt.label}</div>
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--text-muted)",
                          marginTop: 1,
                        }}
                      >
                        {opt.desc}
                      </div>
                    </div>
                    <span>{active ? "●" : "○"}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
