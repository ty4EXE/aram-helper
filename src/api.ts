import type {
  AppSettings,
  AppStatePayload,
  OpggRunePage,
  SimulationMode,
} from "../shared/types";

export interface ApiActionResult {
  ok: boolean;
  messageZh?: string;
  state?: AppStatePayload;
}

export const DEFAULT_SETTINGS: AppSettings = {
  hotkey: "Alt+E",
  gameModeHotkey: "Alt+H",
  hudInteractiveHotkey: "F2",
  augmentScanHotkey: "F3",
  detailPanelHotkey: "F4",
  switchBuildHotkey: "F5",
  autoDetectAugments: true,
  autostart: false,
  alwaysOnTop: false,
  miniMode: false,
  autoSyncItemSets: true,
  autoWakeOnLol: true,
  gameMode: false,
  hudInteractive: false,
  hudOpacity: 0.88,
  autoGameModeInMatch: true,
};

export function createOfflineFallbackState(): AppStatePayload {
  return {
    phase: "Idle",
    simulationMode: "live",
    lcuConnected: false,
    liveClientConnected: false,
    patchVersion: "--",
    appVersion: "0.1.0",
    dataReady: false,
    lastUpdatedIso: new Date().toISOString(),
    statusMessageZh: "正在連線至本地 ARAM 助手服務...",
    settings: { ...DEFAULT_SETTINGS },
    updateStatus: {
      currentVersion: "0.1.0",
      latestVersion: null,
      tagName: null,
      hasUpdate: false,
      state: "idle",
      releaseUrl: "https://github.com/ty4EXE/aram-helper/releases",
      downloadUrl: null,
      assetName: null,
      assetSizeBytes: null,
      releaseNotes: null,
      checkedAtIso: null,
      messageZh: "目前版本 v0.1.0",
    },
    champSelect: null,
    inGame: null,
    augmentRecommendation: null,
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      parsed &&
      typeof parsed === "object" &&
      "messageZh" in parsed &&
      typeof (parsed as { messageZh: unknown }).messageZh === "string"
        ? (parsed as { messageZh: string }).messageZh
        : `請求失敗 (${res.status})`;
    throw new Error(errMsg);
  }

  return (parsed ?? { ok: true }) as T;
}

export function fetchState(): Promise<AppStatePayload> {
  return requestJson<AppStatePayload>("/api/state", { method: "GET" });
}

export function refreshCache(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/refresh-cache", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function applyRunes(payload?: {
  variantId?: string;
  name?: string;
  page?: OpggRunePage | null;
}): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/apply-runes", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export function syncItemSet(payload?: {
  variantId?: string;
}): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/sync-item-set", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export interface BuildQuestOption {
  id: string;
  labelZh: string;
  keywords: string[];
}

export const BUILD_QUEST_OPTIONS: BuildQuestOption[] = [
  { id: "ultra-hydra", labelZh: "究極九頭蛇", keywords: ["quest_ultrahydra", "究極九頭蛇"] },
  { id: "wooglet", labelZh: "烏莉特的法帽", keywords: ["woogletswitchcap", "烏莉特的法帽"] },
  { id: "void-immolation", labelZh: "伊卡西亞殞落", keywords: ["voidimmolation", "伊卡西亞殞落", "虛空獻祭"] },
  { id: "steel-your-heart", labelZh: "心鋼起來", keywords: ["steelyourheart", "心鋼起來"] },
];

export function matchBuildQuestId(apiName?: string, nameZh?: string): string | null {
  const api = (apiName ?? "").toLowerCase();
  const name = nameZh ?? "";
  for (const q of BUILD_QUEST_OPTIONS) {
    if (q.keywords.some((k) => api.includes(k) || name.includes(k))) {
      return q.id;
    }
  }
  return null;
}

export function selectVariant(variantId: string): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/select-variant", {
    method: "POST",
    body: JSON.stringify({ variantId }),
  });
}

export function cycleVariant(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/cycle-variant", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function toggleBuildQuest(
  questId: string,
  enabled?: boolean
): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/quests/toggle", {
    method: "POST",
    body: JSON.stringify(enabled === undefined ? { questId } : { questId, enabled }),
  });
}

export function setSimulationMode(
  mode: SimulationMode
): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/simulation", {
    method: "POST",
    body: JSON.stringify({ mode }),
  });
}

export function updateSettings(
  patch: Partial<AppSettings>
): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/settings", {
    method: "POST",
    body: JSON.stringify(patch),
  });
}

export function setWindowPin(alwaysOnTop: boolean): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/window/pin", {
    method: "POST",
    body: JSON.stringify({ alwaysOnTop }),
  });
}

export function setWindowMini(miniMode: boolean): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/window/mini", {
    method: "POST",
    body: JSON.stringify({ miniMode }),
  });
}

export function hideWindow(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/window/hide", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function setGameMode(payload: {
  gameMode?: boolean;
  hudInteractive?: boolean;
  hudOpacity?: number;
}): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/window/game-mode", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function scanAugments(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/augments/scan", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function simulateAugments(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/augments/simulate", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function clearAugments(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/augments/clear", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function checkAppUpdates(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/update/check", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function applyAppUpdate(): Promise<ApiActionResult> {
  return requestJson<ApiActionResult>("/api/update/apply", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export interface StateSubscriptionOptions {
  onState: (state: AppStatePayload) => void;
  onConnectionChange?: (connected: boolean) => void;
}

/**
 * Subscribe to server-sent `state` events on `/api/events` with clean reconnect handling.
 */
export function subscribeStateEvents(
  onStateOrOptions:
    | ((state: AppStatePayload) => void)
    | StateSubscriptionOptions
): () => void {
  const opts: StateSubscriptionOptions =
    typeof onStateOrOptions === "function"
      ? { onState: onStateOrOptions }
      : onStateOrOptions;

  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const handlePayload = (rawData: string) => {
    try {
      const parsed = JSON.parse(rawData) as AppStatePayload;
      if (parsed && typeof parsed === "object" && "phase" in parsed) {
        opts.onConnectionChange?.(true);
        opts.onState(parsed);
      }
    } catch {
      // Ignore malformed SSE keep-alive/comment chunks
    }
  };

  const cleanupSource = () => {
    if (source) {
      source.close();
      source = null;
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delayMs = Math.min(5000, 1000 + attempt * 800);
    attempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delayMs);
  };

  const connect = () => {
    if (closed) return;
    cleanupSource();

    const es = new EventSource("/api/events");
    source = es;

    es.onopen = () => {
      attempt = 0;
      opts.onConnectionChange?.(true);
    };

    es.addEventListener("state", (evt) => {
      if (evt instanceof MessageEvent && typeof evt.data === "string") {
        handlePayload(evt.data);
      }
    });

    es.onmessage = (evt) => {
      if (typeof evt.data === "string") {
        handlePayload(evt.data);
      }
    };

    es.onerror = () => {
      opts.onConnectionChange?.(false);
      if (es.readyState === EventSource.CLOSED) {
        cleanupSource();
        scheduleReconnect();
      } else {
        // Proactively close and control reconnect backoff cleanly
        cleanupSource();
        scheduleReconnect();
      }
    };
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    cleanupSource();
  };
}

export type NativeWindowAction =
  | "window-drag"
  | "window-minimize"
  | "window-maximize"
  | "window-hide";

interface WebViewHost {
  postMessage: (msg: unknown) => void;
  addEventListener?: (type: string, listener: (evt: MessageEvent) => void) => void;
  removeEventListener?: (type: string, listener: (evt: MessageEvent) => void) => void;
}

function getWebViewHost(): WebViewHost | undefined {
  return (window as unknown as { chrome?: { webview?: WebViewHost } }).chrome?.webview;
}

export function isNativeWebView(): boolean {
  return Boolean(getWebViewHost());
}

export function postNativeWindowMessage(type: NativeWindowAction): void {
  try {
    getWebViewHost()?.postMessage({ type });
  } catch {
    // Ignore when running outside native WebView2 shell
  }
}

export function subscribeNativeWindowState(
  onMaximizedChange: (maximized: boolean) => void
): () => void {
  const host = getWebViewHost();
  if (!host?.addEventListener || !host?.removeEventListener) {
    return () => {};
  }
  const handler = (evt: MessageEvent) => {
    const data = evt.data as { type?: string; maximized?: boolean } | null;
    if (data?.type === "window-state" && typeof data.maximized === "boolean") {
      onMaximizedChange(data.maximized);
    }
  };
  host.addEventListener("message", handler);
  return () => host.removeEventListener?.("message", handler);
}
