import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AppSettings,
  AppStatePayload,
  BuildStyleTag,
  ChampSelectRecommendation,
  ChampionStatic,
  OpggRunePage,
  SimulationMode,
} from "../shared/types.js";
import { DEFAULT_SETTINGS, DataRepository } from "./data/index.js";
import {
  BUILD_QUEST_SPECS,
  buildChampSelectRecommendation,
  buildInGameRecommendation,
  buildRiotItemSet,
  buildSimulatedAugmentRecommendation,
  evaluateAugmentChoices,
  getSimulatedChampSelect,
  getSimulatedInGame,
  matchAugmentsFromOcr,
} from "./engine/index.js";
import {
  LcuClient,
  fetchLiveClientAllGameData,
  findLockfile,
  isAramGameflowSession,
  type ChampSelectSessionInfo,
  type LiveGameSnapshot,
} from "./riot/index.js";
import {
  checkForGithubUpdate,
  createInitialUpdateStatus,
  readLocalAppVersion,
} from "./updater.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// When compiled to dist-server/server/index.js, project root is ../../ ; when run via tsx server/index.ts, root is ../
function resolveDistDir(): string {
  const candidates = [
    path.resolve(__dirname, "..", "dist"),
    path.resolve(__dirname, "..", "..", "dist"),
    path.resolve(process.cwd(), "dist"),
  ];
  return candidates[0];
}

async function findExistingDistDir(): Promise<string | null> {
  const candidates = [
    path.resolve(process.cwd(), "dist"),
    path.resolve(__dirname, "..", "dist"),
    path.resolve(__dirname, "..", "..", "dist"),
  ];
  for (const dir of candidates) {
    try {
      const stat = await fs.stat(path.join(dir, "index.html"));
      if (stat.isFile()) return dir;
    } catch {
      // continue
    }
  }
  return resolveDistDir();
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

interface SseClient {
  id: number;
  res: http.ServerResponse;
}

class AramHelperServer {
  private readonly repo = new DataRepository();
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private simulationMode: SimulationMode = "live";
  private preferredVariantId: string | null = null;
  private activeQuestIds: string[] = [];
  private lastChampSelectChampId = 0;
  private lastSyncedItemSetKey = "";
  private lastSyncedItemSetResult: { ok: boolean; messageZh: string } | null = null;
  private summonerIdCache: number | null = null;

  private lastChampSelectSession: ChampSelectSessionInfo | null = null;
  private lastLiveSnapshot: LiveGameSnapshot | null = null;
  private prevLivePhase: AppStatePayload["phase"] = "Idle";

  private sseClients = new Map<number, SseClient>();
  private nextSseId = 1;
  private stopRequested = false;
  private monitorTimer: NodeJS.Timeout | null = null;
  private monitorRunning = false;
  private consecutiveEmptyAutoScans = 0;
  private rerollHoldCount = 0;
  private consecutiveLiveMisses = 0;
  private lastBroadcastSig = "";
  private repoInitPromise: Promise<void> | null = null;

  private state: AppStatePayload = {
    phase: "Idle",
    simulationMode: "live",
    lcuConnected: false,
    liveClientConnected: false,
    patchVersion: "--",
    appVersion: "0.1.0",
    dataReady: false,
    lastUpdatedIso: new Date().toISOString(),
    statusMessageZh: "正在載入英雄聯盟繁中版本資料...",
    settings: { ...DEFAULT_SETTINGS },
    updateStatus: createInitialUpdateStatus("0.1.0"),
    champSelect: null,
    inGame: null,
    augmentRecommendation: null,
  };

  async start(port: number): Promise<http.Server> {
    this.settings = await this.repo.loadSettings();
    this.state.settings = { ...this.settings };
    const appVersion = await readLocalAppVersion();
    this.state.appVersion = appVersion;
    this.state.updateStatus = createInitialUpdateStatus(appVersion);

    const distDir = await findExistingDistDir();

    const server = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res, distDir);
    });
    // Prevent Node.js default 5-minute requestTimeout from closing SSE /api/events mid-match
    server.requestTimeout = 0;

    await new Promise<void>((resolve) => {
      server.listen(port, "127.0.0.1", () => resolve());
    });

    // Silent background update check shortly after launch
    setTimeout(() => {
      if (this.stopRequested) return;
      void this.performUpdateCheck(true);
    }, 3500);

    // Initialize static DDragon + Wiki ARAM data without blocking server startup
    this.repoInitPromise = this.repo
      .init()
      .then(() => {
        this.state.patchVersion = this.repo.getPatchVersion();
        this.state.dataReady = this.repo.isReady();
        if (this.state.phase === "Idle") {
          this.state.statusMessageZh = this.repo.isReady()
            ? "資料已就緒，等待進入 ARAM 隨機單中"
            : "離線降級模式：部分資料無法連線，仍可使用內建推薦與模擬";
        }
        return this.recomputeActiveState();
      })
      .catch(() => {
        this.state.dataReady = false;
        this.state.statusMessageZh = "版本資料載入失敗，已切換為離線備援模式";
        this.broadcastState();
      });

    this.scheduleMonitor(150);
    return server;
  }

  stop(): void {
    this.stopRequested = true;
    if (this.monitorTimer) {
      clearTimeout(this.monitorTimer);
      this.monitorTimer = null;
    }
    for (const client of this.sseClients.values()) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
    }
    this.sseClients.clear();
  }

  private scheduleMonitor(delayMs: number): void {
    if (this.stopRequested) return;
    if (this.monitorTimer) clearTimeout(this.monitorTimer);
    this.monitorTimer = setTimeout(() => {
      void this.runMonitorTick();
    }, delayMs);
  }

  private broadcastSse(event: string, payload: unknown): void {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const [id, client] of this.sseClients.entries()) {
      try {
        client.res.write(data);
      } catch {
        this.sseClients.delete(id);
      }
    }
  }

  private broadcastState(force = false): void {
    this.state.settings = { ...this.settings };
    this.state.patchVersion = this.repo.getPatchVersion();
    this.state.dataReady = this.repo.isReady();
    const { lastUpdatedIso: _ignored, ...stable } = this.state;
    const sig = JSON.stringify(stable);
    if (!force && sig === this.lastBroadcastSig) {
      return;
    }
    this.lastBroadcastSig = sig;
    this.state.lastUpdatedIso = new Date().toISOString();
    this.broadcastSse("state", this.state);
  }

  private broadcastWindowCmd(cmd: Record<string, unknown>): void {
    this.broadcastSse("window-cmd", cmd);
  }

  private async runMonitorTick(): Promise<void> {
    if (this.stopRequested || this.monitorRunning) return;
    this.monitorRunning = true;
    let nextDelay = 2500;

    try {
      if (this.simulationMode !== "live") {
        await this.recomputeActiveState();
        nextDelay = 3000;
      } else {
        nextDelay = await this.pollLiveRiotApis();
      }
    } catch {
      nextDelay = 2500;
    } finally {
      this.monitorRunning = false;
      this.scheduleMonitor(nextDelay);
    }
  }

  private async pollLiveRiotApis(): Promise<number> {
    // Ensure static DDragon data is loaded before resolving live champion/item IDs (fixes mid-game launch race)
    if (this.repoInitPromise && !this.repo.isReady()) {
      await this.repoInitPromise;
    }

    const lock = await findLockfile();

    if (!lock) {
      this.summonerIdCache = null;
      this.lastChampSelectSession = null;

      // Fallback check: Live Client Data might still be open even if lockfile wasn't found
      const liveSnapshot = await fetchLiveClientAllGameData(this.repo.getStaticData());
      if (liveSnapshot) {
        this.consecutiveLiveMisses = 0;
        this.lastLiveSnapshot = liveSnapshot;
        await this.applyLiveInGame(liveSnapshot, false);
        return 5000;
      }

      this.lastLiveSnapshot = null;
      this.prevLivePhase = "Idle";
      this.state = {
        ...this.state,
        phase: "Idle",
        lcuConnected: false,
        liveClientConnected: false,
        champSelect: null,
        inGame: null,
        statusMessageZh: this.repo.isReady()
          ? "待機中（未偵測到 LoL 用戶端）"
          : "正在初始化英雄聯盟資料並等待用戶端...",
      };
      this.broadcastState();
      return 2500;
    }

    const lcu = new LcuClient(lock);
    let gameflowPhase = "None";
    try {
      gameflowPhase = await lcu.getGameflowPhase();
    } catch {
      // LCU might be momentarily busy/minimized mid-game; still check Live Client Data on 2999
      const liveSnapshot = await fetchLiveClientAllGameData(this.repo.getStaticData());
      if (liveSnapshot) {
        this.consecutiveLiveMisses = 0;
        this.lastLiveSnapshot = liveSnapshot;
        await this.applyLiveInGame(liveSnapshot, false);
        return 5000;
      }

      this.state = {
        ...this.state,
        phase: "Idle",
        lcuConnected: false,
        liveClientConnected: false,
        champSelect: null,
        inGame: null,
        statusMessageZh: "LoL 用戶端連線中斷，等待重新連線...",
      };
      this.broadcastState();
      return 2500;
    }

    if (gameflowPhase === "ChampSelect") {
      const gfSession = await lcu.getGameflowSession().catch(() => null);
      if (gfSession && !isAramGameflowSession(gfSession)) {
        this.prevLivePhase = "Lobby";
        this.state = {
          ...this.state,
          phase: "Lobby",
          lcuConnected: true,
          liveClientConnected: false,
          champSelect: null,
          inGame: null,
          statusMessageZh: "偵測到非 ARAM 模式選角，本助手僅於隨機單中啟用",
        };
        this.broadcastState();
        return 2500;
      }

      const csSession = await lcu.getChampSelectSession().catch(() => null);
      if (csSession && csSession.myChampionId > 0) {
        if (csSession.myChampionId !== this.lastChampSelectChampId) {
          this.lastChampSelectChampId = csSession.myChampionId;
          this.preferredVariantId = null;
          this.activeQuestIds = [];
          this.lastSyncedItemSetResult = null;
        }
        this.lastChampSelectSession = csSession;
        await this.applyLiveChampSelect(csSession, lcu);
        return 1500;
      }

      this.state = {
        ...this.state,
        phase: "Lobby",
        lcuConnected: true,
        liveClientConnected: false,
        statusMessageZh: "已進入 ARAM 選角，等待英雄資訊...",
      };
      this.broadcastState();
      return 1200;
    }

    if (
      gameflowPhase === "InProgress" ||
      gameflowPhase === "GameStart" ||
      gameflowPhase === "Reconnect"
    ) {
      const [gfSession, liveSnapshot] = await Promise.all([
        lcu.getGameflowSession().catch(() => null),
        fetchLiveClientAllGameData(this.repo.getStaticData()),
      ]);
      if (liveSnapshot) {
        this.consecutiveLiveMisses = 0;
        this.lastLiveSnapshot = liveSnapshot;
        await this.applyLiveInGame(liveSnapshot, true);
        return 5000;
      }

      if (gfSession && !isAramGameflowSession(gfSession)) {
        this.prevLivePhase = "Lobby";
        this.state = {
          ...this.state,
          phase: "Lobby",
          lcuConnected: true,
          liveClientConnected: true,
          champSelect: null,
          inGame: null,
          statusMessageZh: "偵測到非 ARAM 對局，已自動休眠",
        };
        this.broadcastState();
        return 4000;
      }

      if (this.prevLivePhase === "InProgress" && this.consecutiveLiveMisses < 3) {
        this.consecutiveLiveMisses += 1;
        return 1500;
      }

      this.state = {
        ...this.state,
        phase: "Lobby",
        lcuConnected: true,
        liveClientConnected: false,
        statusMessageZh: "ARAM 對局載入中，等待 Live Client Data 就緒...",
      };
      this.broadcastState();
      return 1200;
    }

    // Lobby / Matchmaking / ReadyCheck / None / EndOfGame
    this.lastChampSelectSession = null;
    this.lastLiveSnapshot = null;
    this.activeQuestIds = [];
    const isLobbyPhase =
      gameflowPhase === "Lobby" ||
      gameflowPhase === "Matchmaking" ||
      gameflowPhase === "ReadyCheck";
    const nextPhase = isLobbyPhase ? "Lobby" : "Idle";
    this.prevLivePhase = nextPhase;

    this.state = {
      ...this.state,
      phase: nextPhase,
      lcuConnected: true,
      liveClientConnected: false,
      champSelect: null,
      inGame: null,
      augmentRecommendation:
        this.state.augmentRecommendation?.source === "simulated"
          ? this.state.augmentRecommendation
          : null,
      statusMessageZh: isLobbyPhase
        ? "已連線至 LoL 大廳，等待進入 ARAM 選角"
        : "已連線至 LoL 用戶端，等待 ARAM 配對",
    };
    this.broadcastState();
    return isLobbyPhase ? 1500 : 2000;
  }

  private async applyLiveChampSelect(
    session: ChampSelectSessionInfo,
    lcu: LcuClient
  ): Promise<void> {
    const opgg = await this.repo.getOpggData(session.myChampionId);
    const rec = buildChampSelectRecommendation({
      championId: session.myChampionId,
      teammateIds: session.myTeamChampionIds,
      benchIds: session.benchChampionIds,
      staticData: this.repo.getStaticData(),
      getBalance: (id) => this.repo.getAramBalance(id),
      opggData: opgg,
      preferredVariantId: this.preferredVariantId,
      itemSetSynced: this.lastSyncedItemSetResult?.ok ?? false,
      itemSetSyncMessage: this.lastSyncedItemSetResult?.messageZh ?? null,
    });

    if (this.settings.autoSyncItemSets) {
      const syncKey = `${session.myChampionId}:${rec.activeVariantId}:${this.repo.getPatchVersion()}`;
      if (syncKey !== this.lastSyncedItemSetKey) {
        const res = await this.performItemSetSync(lcu, rec);
        if (res.ok) {
          this.lastSyncedItemSetKey = syncKey;
        }
        this.lastSyncedItemSetResult = res;
        rec.itemSetSynced = res.ok;
        rec.itemSetSyncMessage = res.messageZh;
      }
    }

    const wasChampSelect = this.prevLivePhase === "ChampSelect";
    this.prevLivePhase = "ChampSelect";

    this.state = {
      ...this.state,
      phase: "ChampSelect",
      lcuConnected: true,
      liveClientConnected: false,
      champSelect: rec,
      inGame: null,
      statusMessageZh: `ARAM 選角偵測中：${rec.champion.nameZh}`,
    };
    this.broadcastState();

    if (!wasChampSelect && this.settings.autoWakeOnLol) {
      this.broadcastWindowCmd({ action: "wake" });
    }
  }

  private async applyLiveInGame(
    snapshot: LiveGameSnapshot,
    lcuConnected: boolean
  ): Promise<void> {
    const opgg = await this.repo.getOpggData(snapshot.activePlayer.championId);
    const rec = buildInGameRecommendation({
      championId: snapshot.activePlayer.championId,
      currentGold: snapshot.activePlayer.currentGold,
      ownedItemIds: snapshot.activePlayer.ownedItemIds,
      allyIds: snapshot.allies.map((a) => a.championId),
      enemies: snapshot.enemies.map((e) => ({
        championId: e.championId,
        purchasedItemIds: e.purchasedItemIds,
      })),
      gameTimeSec: snapshot.gameTimeSec,
      staticData: this.repo.getStaticData(),
      getBalance: (id) => this.repo.getAramBalance(id),
      opggData: opgg,
      preferredVariantId: this.preferredVariantId,
      activeQuestIds: this.activeQuestIds,
    });

    const wasInProgress = this.prevLivePhase === "InProgress";
    this.prevLivePhase = "InProgress";

    let autoSwitchedGameMode = false;
    if (!wasInProgress && this.settings.autoGameModeInMatch && !this.settings.gameMode) {
      this.settings.gameMode = true;
      this.settings.hudInteractive = false;
      await this.repo.saveSettings(this.settings);
      autoSwitchedGameMode = true;
    }

    this.state = {
      ...this.state,
      phase: "InProgress",
      lcuConnected,
      liveClientConnected: true,
      champSelect: null,
      inGame: rec,
      statusMessageZh: `對局即時追蹤中：${rec.champion.nameZh}`,
    };
    void this.repo.getOpggMayhemAugments(rec.champion.id).catch(() => undefined);
    this.broadcastState();

    if (autoSwitchedGameMode) {
      this.broadcastWindowCmd({
        action: "game-mode",
        gameMode: true,
        hudInteractive: false,
        hudOpacity: this.settings.hudOpacity,
      });
    } else if (!wasInProgress && this.settings.autoWakeOnLol) {
      this.broadcastWindowCmd({ action: "wake" });
    }
  }

  private async performItemSetSync(
    lcu: LcuClient,
    rec: ChampSelectRecommendation
  ): Promise<{ ok: boolean; messageZh: string }> {
    try {
      if (!this.summonerIdCache) {
        const summoner = await lcu.getCurrentSummoner();
        if (summoner?.summonerId) {
          this.summonerIdCache = summoner.summonerId;
        }
      }
      if (!this.summonerIdCache) {
        return { ok: false, messageZh: "找不到召喚師資訊，無法寫入裝備頁" };
      }
      const itemSet = buildRiotItemSet(rec);
      return await lcu.syncAramItemSet(this.summonerIdCache, itemSet);
    } catch {
      return { ok: false, messageZh: "寫入 [ARAM助手] 裝備頁失敗" };
    }
  }

  private async recomputeActiveState(): Promise<void> {
    if (this.simulationMode === "sim_champ_select") {
      const rec = await getSimulatedChampSelect(
        this.repo.getStaticData(),
        (id) => this.repo.getAramBalance(id),
        (id) => this.repo.getOpggData(id),
        this.preferredVariantId
      );
      this.state = {
        ...this.state,
        phase: "SimulatedChampSelect",
        simulationMode: "sim_champ_select",
        champSelect: rec,
        inGame: null,
        statusMessageZh: "模擬模式：選角 4AP 凱莎 + 備選池分析",
      };
      this.broadcastState();
      return;
    }

    if (this.simulationMode === "sim_in_game") {
      const rec = await getSimulatedInGame(
        this.repo.getStaticData(),
        (id) => this.repo.getAramBalance(id),
        (id) => this.repo.getOpggData(id),
        this.preferredVariantId,
        this.activeQuestIds
      );
      this.state = {
        ...this.state,
        phase: "SimulatedInGame",
        simulationMode: "sim_in_game",
        champSelect: null,
        inGame: rec,
        statusMessageZh: "模擬模式：對局 AP墨菲特 + 高回血陣容",
      };
      void this.repo.getOpggMayhemAugments(rec.champion.id).catch(() => undefined);
      this.broadcastState();
      return;
    }

    if (this.state.phase === "ChampSelect" && this.lastChampSelectSession) {
      const lock = await findLockfile();
      if (lock) {
        await this.applyLiveChampSelect(this.lastChampSelectSession, new LcuClient(lock));
        return;
      }
    }

    if (this.state.phase === "InProgress" && this.lastLiveSnapshot) {
      await this.applyLiveInGame(this.lastLiveSnapshot, this.state.lcuConnected);
      return;
    }

    this.broadcastState();
  }

  private getActiveAugmentContext(): {
    champion: ChampionStatic | null;
    balance: ReturnType<DataRepository["getAramBalance"]>;
    activeStyle: BuildStyleTag | null;
    threats: NonNullable<AppStatePayload["inGame"]>["threats"] | null;
  } {
    if (this.state.inGame) {
      const ig = this.state.inGame;
      const activeVar =
        ig.variants.find((v) => v.id === ig.activeVariantId) ?? ig.variants[0];
      return {
        champion: ig.champion,
        balance: ig.balance,
        activeStyle: activeVar?.styleTag ?? null,
        threats: ig.threats,
      };
    }
    if (this.state.champSelect) {
      const cs = this.state.champSelect;
      const activeVar =
        cs.variants.find((v) => v.id === cs.activeVariantId) ?? cs.variants[0];
      return {
        champion: cs.champion,
        balance: cs.balance,
        activeStyle: activeVar?.styleTag ?? null,
        threats: null,
      };
    }
    return {
      champion: null,
      balance: null,
      activeStyle: null,
      threats: null,
    };
  }

  private async handleHttpRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    distDir: string | null
  ): Promise<void> {
    const urlPath = (req.url ?? "/").split("?")[0];
    const method = (req.method ?? "GET").toUpperCase();

    if (urlPath === "/api/events" && method === "GET") {
      req.setTimeout(0);
      res.setTimeout(0);
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      });
      const id = this.nextSseId++;
      this.sseClients.set(id, { id, res });
      res.write(`event: state\ndata: ${JSON.stringify(this.state)}\n\n`);
      const heartbeat = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(heartbeat);
        }
      }, 20000);
      req.on("close", () => {
        clearInterval(heartbeat);
        this.sseClients.delete(id);
      });
      return;
    }

    if (urlPath.startsWith("/api/")) {
      await this.handleApiRoute(method, urlPath, req, res);
      return;
    }

    await this.serveStaticFile(urlPath, res, distDir);
  }

  private async readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  private sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(body);
  }

  private async handleApiRoute(
    method: string,
    urlPath: string,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    if (urlPath === "/api/state" && method === "GET") {
      this.sendJson(res, 200, this.state);
      return;
    }

    const body = method === "POST" ? await this.readJsonBody(req) : {};

    if (urlPath === "/api/refresh-cache" && method === "POST") {
      try {
        await this.repo.refreshCache();
        this.lastSyncedItemSetKey = "";
        await this.recomputeActiveState();
        this.sendJson(res, 200, {
          ok: true,
          messageZh: `已更新至版本 ${this.repo.getPatchVersion()} 與最新 ARAM 快取`,
          state: this.state,
        });
      } catch {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "更新版本快取失敗，請確認網路連線",
          state: this.state,
        });
      }
      return;
    }

    if (urlPath === "/api/select-variant" && method === "POST") {
      const variantId = typeof body.variantId === "string" ? body.variantId : null;
      this.preferredVariantId = variantId;
      await this.recomputeActiveState();
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/cycle-variant" && method === "POST") {
      const holder = this.state.inGame ?? this.state.champSelect;
      if (!holder) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "請先進入選角、對局或模擬模式再切換流派",
          state: this.state,
        });
        return;
      }
      if (holder.variants.length <= 1) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "此英雄目前僅有 1 套推薦流派",
          state: this.state,
        });
        return;
      }
      const curIdx = holder.variants.findIndex((v) => v.id === holder.activeVariantId);
      const nextIdx = curIdx >= 0 ? (curIdx + 1) % holder.variants.length : 0;
      const nextVariant = holder.variants[nextIdx];
      this.preferredVariantId = nextVariant.id;
      await this.recomputeActiveState();
      this.sendJson(res, 200, {
        ok: true,
        variant: nextVariant,
        messageZh: `已切換出裝流派：${nextVariant.labelZh}`,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/quests/toggle" && method === "POST") {
      const questId = typeof body.questId === "string" ? body.questId.trim() : "";
      const valid = BUILD_QUEST_SPECS.some((q) => q.id === questId);
      if (!valid) {
        this.sendJson(res, 400, { ok: false, messageZh: "無效的任務增幅 ID", state: this.state });
        return;
      }
      const explicitEnabled = typeof body.enabled === "boolean" ? body.enabled : null;
      const hasIt = this.activeQuestIds.includes(questId);
      const nextEnabled = explicitEnabled ?? !hasIt;
      if (nextEnabled && !hasIt) {
        this.activeQuestIds = [...this.activeQuestIds, questId];
      } else if (!nextEnabled && hasIt) {
        this.activeQuestIds = this.activeQuestIds.filter((id) => id !== questId);
      }
      await this.recomputeActiveState();
      const spec = BUILD_QUEST_SPECS.find((q) => q.id === questId);
      this.sendJson(res, 200, {
        ok: true,
        activeQuestIds: this.activeQuestIds,
        messageZh: nextEnabled
          ? `已啟用任務「${spec?.labelZh ?? questId}」出裝推薦與優先合成順序`
          : `已取消任務「${spec?.labelZh ?? questId}」出裝調整`,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/simulation" && method === "POST") {
      const mode = body.mode;
      if (mode === "live" || mode === "sim_champ_select" || mode === "sim_in_game") {
        this.simulationMode = mode;
        this.preferredVariantId = null;
        this.activeQuestIds = [];
        this.state.simulationMode = mode;
        if (mode === "live") {
          this.state.champSelect = null;
          this.state.inGame = null;
          this.state.phase = "Idle";
          this.state.statusMessageZh = "已切換回真實偵測模式，等待 LoL 用戶端...";
          this.broadcastState();
          this.scheduleMonitor(50);
        } else {
          await this.recomputeActiveState();
        }
        this.sendJson(res, 200, { ok: true, state: this.state });
        return;
      }
      this.sendJson(res, 400, { ok: false, messageZh: "無效的模擬模式" });
      return;
    }

    if (urlPath === "/api/apply-runes" && method === "POST") {
      const page =
        (body.page as OpggRunePage | null | undefined) ??
        this.state.champSelect?.runeDisplay.rawPage ??
        null;
      const name =
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim()
          : `[ARAM助手] ${this.state.champSelect?.champion.nameZh ?? "推薦"}`;

      if (!page) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "目前沒有可套用的符文資料",
          state: this.state,
        });
        return;
      }

      if (this.simulationMode !== "live") {
        const lock = await findLockfile();
        if (!lock) {
          this.sendJson(res, 200, {
            ok: true,
            messageZh: `模擬預覽成功（實際對局將寫入「${name}」至 LoL 用戶端）`,
            state: this.state,
          });
          return;
        }
        const lcu = new LcuClient(lock);
        const result = await lcu.applyAramRunePage(name, page);
        this.sendJson(res, 200, { ...result, state: this.state });
        return;
      }

      const lock = await findLockfile();
      if (!lock) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "尚未連線至 LoL 用戶端，無法寫入符文頁",
          state: this.state,
        });
        return;
      }
      const lcu = new LcuClient(lock);
      const result = await lcu.applyAramRunePage(name, page);
      this.sendJson(res, 200, { ...result, state: this.state });
      return;
    }

    if (urlPath === "/api/sync-item-set" && method === "POST") {
      const rec = this.state.champSelect;
      if (!rec) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "僅可在選角階段同步商店裝備頁",
          state: this.state,
        });
        return;
      }

      const lock = await findLockfile();
      if (!lock) {
        if (this.simulationMode !== "live") {
          this.sendJson(res, 200, {
            ok: true,
            messageZh: `模擬預覽：[ARAM助手] ${rec.champion.nameZh} 裝備頁格式已驗證（5 個針對區塊）`,
            state: this.state,
          });
          return;
        }
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "尚未連線至 LoL 用戶端，無法同步裝備頁",
          state: this.state,
        });
        return;
      }

      const lcu = new LcuClient(lock);
      const result = await this.performItemSetSync(lcu, rec);
      this.lastSyncedItemSetResult = result;
      rec.itemSetSynced = result.ok;
      rec.itemSetSyncMessage = result.messageZh;
      this.broadcastState();
      this.sendJson(res, 200, { ...result, state: this.state });
      return;
    }

    if (urlPath === "/api/settings" && method === "POST") {
      const prev = { ...this.settings };
      const patch = body as Partial<AppSettings>;
      this.settings = {
        hotkey:
          typeof patch.hotkey === "string" && patch.hotkey.trim()
            ? patch.hotkey.trim()
            : prev.hotkey,
        gameModeHotkey:
          typeof patch.gameModeHotkey === "string" && patch.gameModeHotkey.trim()
            ? patch.gameModeHotkey.trim()
            : prev.gameModeHotkey,
        hudInteractiveHotkey:
          typeof patch.hudInteractiveHotkey === "string" &&
          patch.hudInteractiveHotkey.trim()
            ? patch.hudInteractiveHotkey.trim()
            : prev.hudInteractiveHotkey,
        augmentScanHotkey:
          typeof patch.augmentScanHotkey === "string" &&
          patch.augmentScanHotkey.trim()
            ? patch.augmentScanHotkey.trim()
            : prev.augmentScanHotkey,
        detailPanelHotkey:
          typeof patch.detailPanelHotkey === "string" &&
          patch.detailPanelHotkey.trim()
            ? patch.detailPanelHotkey.trim()
            : prev.detailPanelHotkey,
        switchBuildHotkey:
          typeof patch.switchBuildHotkey === "string" &&
          patch.switchBuildHotkey.trim()
            ? patch.switchBuildHotkey.trim()
            : prev.switchBuildHotkey,
        autoDetectAugments:
          typeof patch.autoDetectAugments === "boolean"
            ? patch.autoDetectAugments
            : prev.autoDetectAugments,
        autostart:
          typeof patch.autostart === "boolean" ? patch.autostart : prev.autostart,
        alwaysOnTop:
          typeof patch.alwaysOnTop === "boolean"
            ? patch.alwaysOnTop
            : prev.alwaysOnTop,
        miniMode:
          typeof patch.miniMode === "boolean" ? patch.miniMode : prev.miniMode,
        autoSyncItemSets:
          typeof patch.autoSyncItemSets === "boolean"
            ? patch.autoSyncItemSets
            : prev.autoSyncItemSets,
        autoWakeOnLol:
          typeof patch.autoWakeOnLol === "boolean"
            ? patch.autoWakeOnLol
            : prev.autoWakeOnLol,
        gameMode:
          typeof patch.gameMode === "boolean" ? patch.gameMode : prev.gameMode,
        hudInteractive:
          typeof patch.hudInteractive === "boolean"
            ? patch.hudInteractive
            : prev.hudInteractive,
        hudOpacity:
          typeof patch.hudOpacity === "number" && Number.isFinite(patch.hudOpacity)
            ? Math.min(1.0, Math.max(0.45, patch.hudOpacity))
            : prev.hudOpacity,
        autoGameModeInMatch:
          typeof patch.autoGameModeInMatch === "boolean"
            ? patch.autoGameModeInMatch
            : prev.autoGameModeInMatch,
      };

      await this.repo.saveSettings(this.settings);
      this.broadcastState();

      if (this.settings.alwaysOnTop !== prev.alwaysOnTop) {
        this.broadcastWindowCmd({
          action: "pin",
          alwaysOnTop: this.settings.alwaysOnTop,
        });
      }
      if (this.settings.miniMode !== prev.miniMode) {
        this.broadcastWindowCmd({
          action: "mini",
          miniMode: this.settings.miniMode,
        });
      }
      if (this.settings.autostart !== prev.autostart) {
        this.broadcastWindowCmd({
          action: "autostart",
          autostart: this.settings.autostart,
        });
      }
      if (
        this.settings.gameMode !== prev.gameMode ||
        this.settings.hudInteractive !== prev.hudInteractive ||
        this.settings.hudOpacity !== prev.hudOpacity
      ) {
        this.broadcastWindowCmd({
          action: "game-mode",
          gameMode: this.settings.gameMode,
          hudInteractive: this.settings.hudInteractive,
          hudOpacity: this.settings.hudOpacity,
        });
      }
      if (
        this.settings.hotkey !== prev.hotkey ||
        this.settings.gameModeHotkey !== prev.gameModeHotkey ||
        this.settings.hudInteractiveHotkey !== prev.hudInteractiveHotkey ||
        this.settings.augmentScanHotkey !== prev.augmentScanHotkey ||
        this.settings.detailPanelHotkey !== prev.detailPanelHotkey ||
        this.settings.switchBuildHotkey !== prev.switchBuildHotkey
      ) {
        this.broadcastWindowCmd({
          action: "hotkeys",
          hotkey: this.settings.hotkey,
          gameModeHotkey: this.settings.gameModeHotkey,
          hudInteractiveHotkey: this.settings.hudInteractiveHotkey,
          augmentScanHotkey: this.settings.augmentScanHotkey,
          detailPanelHotkey: this.settings.detailPanelHotkey,
          switchBuildHotkey: this.settings.switchBuildHotkey,
        });
      }
      if (this.settings.autoDetectAugments !== prev.autoDetectAugments) {
        this.broadcastWindowCmd({
          action: "augment-config",
          autoDetectAugments: this.settings.autoDetectAugments,
        });
      }

      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/augments/ocr" && method === "POST") {
      const left = typeof body.left === "string" ? body.left : "";
      const center = typeof body.center === "string" ? body.center : "";
      const right = typeof body.right === "string" ? body.right : "";
      const slots3 = Array.isArray(body.slots3)
        ? body.slots3.filter((v): v is string => typeof v === "string")
        : undefined;
      const slots4 = Array.isArray(body.slots4)
        ? body.slots4.filter((v): v is string => typeof v === "string")
        : undefined;
      const source = body.source === "auto" ? "auto" : "manual";

      const matches = matchAugmentsFromOcr(
        { left, center, right, slots3, slots4 },
        this.repo.getAugments(),
        source
      );

      if (matches.length === 0) {
        if (source === "auto") {
          this.consecutiveEmptyAutoScans += 1;
          this.rerollHoldCount = 0;
          if (
            this.consecutiveEmptyAutoScans >= 2 &&
            this.state.augmentRecommendation?.source === "auto"
          ) {
            this.state.augmentRecommendation = null;
            this.broadcastState();
          }
          this.sendJson(res, 200, {
            ok: true,
            matchedCount: 0,
            recommendation: this.state.augmentRecommendation,
            state: this.state,
          });
          return;
        }

        this.sendJson(res, 200, {
          ok: false,
          matchedCount: 0,
          messageZh: "未偵測到增幅裝置選卡畫面（請於選卡視窗出現時按熱鍵掃描）",
          state: this.state,
        });
        return;
      }

      this.consecutiveEmptyAutoScans = 0;

      // Hold the previous card count briefly if 1 card drops mid-reroll flip/shimmer
      const prevRec = this.state.augmentRecommendation;
      if (
        source === "auto" &&
        prevRec &&
        prevRec.source !== "simulated" &&
        prevRec.choices.length >= 3 &&
        matches.length < prevRec.choices.length
      ) {
        const prevIdSet = new Set(prevRec.choices.map((c) => c.augment.id));
        const allStillSubset = matches.every((m) => prevIdSet.has(m.augment.id));
        if (allStillSubset && this.rerollHoldCount < 2) {
          this.rerollHoldCount += 1;
          this.sendJson(res, 200, {
            ok: true,
            matchedCount: matches.length,
            heldDuringReroll: true,
            messageZh: prevRec.summaryZh,
            recommendation: prevRec,
            state: this.state,
          });
          return;
        }
      }
      this.rerollHoldCount = 0;

      const ctx = this.getActiveAugmentContext();
      const opggAugments = ctx.champion
        ? await this.repo
            .getOpggMayhemAugments(ctx.champion.id)
            .catch(() => this.repo.getCachedOpggMayhemAugments(ctx.champion!.id))
        : [];
      const rec = evaluateAugmentChoices({
        matches,
        champion: ctx.champion,
        balance: ctx.balance,
        activeStyle: ctx.activeStyle,
        threats: ctx.threats,
        opggAugments,
        source,
      });

      const prevIds =
        this.state.augmentRecommendation?.choices.map((c) => c.augment.id).join(",") ?? "";
      const nextIds = rec.choices.map((c) => c.augment.id).join(",");
      this.state.augmentRecommendation = rec;
      if (source === "manual" || prevIds !== nextIds) {
        this.broadcastState();
      }

      this.sendJson(res, 200, {
        ok: true,
        matchedCount: matches.length,
        messageZh: rec.summaryZh,
        recommendation: rec,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/augments/scan" && method === "POST") {
      this.broadcastWindowCmd({ action: "scan-augments" });
      this.sendJson(res, 200, {
        ok: true,
        messageZh: "正在掃描畫面上的增幅裝置...",
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/augments/simulate" && method === "POST") {
      const ctx = this.getActiveAugmentContext();
      const opggAugments = ctx.champion
        ? await this.repo
            .getOpggMayhemAugments(ctx.champion.id)
            .catch(() => this.repo.getCachedOpggMayhemAugments(ctx.champion!.id))
        : [];
      this.state.augmentRecommendation = buildSimulatedAugmentRecommendation({
        augments: this.repo.getAugments(),
        champion: ctx.champion,
        balance: ctx.balance,
        activeStyle: ctx.activeStyle,
        threats: ctx.threats,
        opggAugments,
      });
      this.broadcastState();
      this.sendJson(res, 200, {
        ok: true,
        messageZh: this.state.augmentRecommendation.summaryZh,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/augments/clear" && method === "POST") {
      this.consecutiveEmptyAutoScans = 0;
      this.rerollHoldCount = 0;
      this.state.augmentRecommendation = null;
      this.broadcastState();
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/window/game-mode" && method === "POST") {
      if (typeof body.gameMode === "boolean") {
        this.settings.gameMode = body.gameMode;
      }
      if (typeof body.hudInteractive === "boolean") {
        this.settings.hudInteractive = body.hudInteractive;
      }
      if (typeof body.hudOpacity === "number" && Number.isFinite(body.hudOpacity)) {
        this.settings.hudOpacity = Math.min(1.0, Math.max(0.45, body.hudOpacity));
      }
      await this.repo.saveSettings(this.settings);
      this.broadcastState();
      this.broadcastWindowCmd({
        action: "game-mode",
        gameMode: this.settings.gameMode,
        hudInteractive: this.settings.hudInteractive,
        hudOpacity: this.settings.hudOpacity,
      });
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/window/pin" && method === "POST") {
      const alwaysOnTop = Boolean(body.alwaysOnTop);
      this.settings.alwaysOnTop = alwaysOnTop;
      await this.repo.saveSettings(this.settings);
      this.broadcastState();
      this.broadcastWindowCmd({ action: "pin", alwaysOnTop });
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/window/mini" && method === "POST") {
      const miniMode = Boolean(body.miniMode);
      this.settings.miniMode = miniMode;
      await this.repo.saveSettings(this.settings);
      this.broadcastState();
      this.broadcastWindowCmd({ action: "mini", miniMode });
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/window/hide" && method === "POST") {
      this.broadcastWindowCmd({ action: "hide" });
      this.sendJson(res, 200, { ok: true, state: this.state });
      return;
    }

    if (urlPath === "/api/update/check" && method === "POST") {
      const status = await this.performUpdateCheck(false);
      this.sendJson(res, 200, {
        ok: status.state !== "error",
        messageZh: status.messageZh,
        updateStatus: status,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/update/apply" && method === "POST") {
      let status = this.state.updateStatus;
      if (!status.downloadUrl) {
        status = await this.performUpdateCheck(false);
      }
      if (!status.downloadUrl) {
        this.sendJson(res, 200, {
          ok: false,
          messageZh: "找不到可下載的更新檔案，請前往 GitHub Releases 頁面手動下載",
          state: this.state,
        });
        return;
      }

      this.state.updateStatus = {
        ...status,
        state: "applying",
        messageZh: `正在下載並安裝 v${status.latestVersion ?? ""}，完成後將自動重啟...`,
      };
      this.broadcastState();
      this.broadcastWindowCmd({
        action: "apply-update",
        url: status.downloadUrl,
        version: status.latestVersion ?? "",
        releaseUrl: status.releaseUrl ?? "",
      });
      this.sendJson(res, 200, {
        ok: true,
        messageZh: this.state.updateStatus.messageZh,
        state: this.state,
      });
      return;
    }

    if (urlPath === "/api/shutdown" && method === "POST") {
      this.sendJson(res, 200, { ok: true });
      setTimeout(() => {
        this.stop();
        process.exit(0);
      }, 50);
      return;
    }

    this.sendJson(res, 404, { ok: false, messageZh: "找不到 API 端點" });
  }

  private async performUpdateCheck(silent: boolean) {
    if (!silent) {
      this.state.updateStatus = {
        ...this.state.updateStatus,
        state: "checking",
        messageZh: "正在連線 GitHub 檢查最新版本...",
      };
      this.broadcastState();
    }

    const result = await checkForGithubUpdate(this.state.appVersion);
    if (silent && result.state === "error") {
      return this.state.updateStatus;
    }
    this.state.updateStatus = result;
    this.broadcastState();
    return result;
  }

  private async serveStaticFile(
    urlPath: string,
    res: http.ServerResponse,
    distDir: string | null
  ): Promise<void> {
    if (!distDir) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Frontend dist/ not built yet. Run npm run build.");
      return;
    }

    const safeRel = path
      .normalize(urlPath === "/" ? "index.html" : urlPath)
      .replace(/^(\.\.(\/|\\|$))+/, "")
      .replace(/^[/\\]+/, "");

    let targetPath = path.join(distDir, safeRel);
    try {
      const stat = await fs.stat(targetPath);
      if (stat.isDirectory()) {
        targetPath = path.join(targetPath, "index.html");
      }
    } catch {
      // SPA fallback to index.html for unknown client routes
      targetPath = path.join(distDir, "index.html");
    }

    try {
      const data = await fs.readFile(targetPath);
      const ext = path.extname(targetPath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
    }
  }
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  const port = Number(process.env.PORT || "41735");
  const appServer = new AramHelperServer();
  void appServer.start(port).then(() => {
    console.log(`[ARAM Helper] listening on http://127.0.0.1:${port}`);
  });

  const shutdown = () => {
    appServer.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

export { AramHelperServer };
