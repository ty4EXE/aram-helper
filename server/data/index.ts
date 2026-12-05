import { promises as fs } from "node:fs";
import path from "node:path";
import type {
  AppSettings,
  AramAugmentStatic,
  AramBalanceMod,
  OpggAramData,
  OpggMayhemAugmentStat,
  StaticDataStore,
} from "../../shared/types.js";
import {
  FALLBACK_ARAM_AUGMENTS,
  loadAramAugments,
  parseCherryAndArenaAugments,
} from "./augments.js";
import {
  DEFAULT_SETTINGS,
  getCacheDir,
  loadSettings as loadSettingsFromDisk,
  readCacheJson,
  resolveBaseDir,
  saveSettings as saveSettingsToDisk,
  writeCacheJson,
} from "./cache.js";
import {
  createEmptyStaticDataStore,
  fetchLatestPatchVersion,
  loadDdragonStaticData,
  parseDdragonItemStats,
  parseDdragonStaticData,
} from "./ddragon.js";
import {
  buildFallbackOpggData,
  loadOpggAramData,
  loadOpggMayhemAugments,
  OPGG_CACHE_TTL_MS,
  parseOpggAramResponse,
  parseOpggMayhemAugmentsHtml,
} from "./opgg.js";
import {
  extractWikiLuaFromApiJson,
  loadWikiAramBalance,
  parseWikiChampionDataLua,
} from "./wikiAram.js";

export {
  DEFAULT_SETTINGS,
  getCacheDir,
  readCacheJson,
  resolveBaseDir,
  writeCacheJson,
  createEmptyStaticDataStore,
  fetchLatestPatchVersion,
  loadDdragonStaticData,
  parseDdragonItemStats,
  parseDdragonStaticData,
  buildFallbackOpggData,
  loadOpggAramData,
  loadOpggMayhemAugments,
  parseOpggAramResponse,
  parseOpggMayhemAugmentsHtml,
  extractWikiLuaFromApiJson,
  loadWikiAramBalance,
  parseWikiChampionDataLua,
  FALLBACK_ARAM_AUGMENTS,
  loadAramAugments,
  parseCherryAndArenaAugments,
};

export interface DataRepositoryOptions {
  baseDir?: string;
}

/**
 * Central repository managing DDragon static data, Wiki ARAM balance modifiers,
 * OP.GG ARAM build data, and persisted user settings.
 */
export class DataRepository {
  private readonly baseDir: string;
  private staticData: StaticDataStore = createEmptyStaticDataStore();
  private aramBalance: Map<number, AramBalanceMod> = new Map();
  private augments: AramAugmentStatic[] = [...FALLBACK_ARAM_AUGMENTS];
  private opggMemoryCache = new Map<
    number,
    { data: OpggAramData; loadedAt: number }
  >();
  private opggInFlight = new Map<number, Promise<OpggAramData>>();
  private opggMayhemCache = new Map<
    number,
    { data: OpggMayhemAugmentStat[]; loadedAt: number }
  >();
  private opggMayhemInFlight = new Map<number, Promise<OpggMayhemAugmentStat[]>>();
  private ready = false;
  private initInFlight: Promise<void> | null = null;

  constructor(options?: DataRepositoryOptions) {
    this.baseDir = options?.baseDir ?? resolveBaseDir();
  }

  /**
   * Initializes static DDragon data and Wiki ARAM balance modifiers (cache-first).
   */
  async init(): Promise<void> {
    if (this.ready) return;
    if (this.initInFlight) {
      return this.initInFlight;
    }
    this.initInFlight = this.loadAll(false).finally(() => {
      this.initInFlight = null;
    });
    return this.initInFlight;
  }

  /**
   * Forces a refresh of DDragon static data, Wiki ARAM modifiers, and cached OP.GG builds.
   */
  async refreshCache(): Promise<void> {
    await this.loadAll(true);
    this.opggMemoryCache.clear();
    this.opggMayhemCache.clear();
    const patch = this.staticData.patchVersion;
    if (patch && patch !== "0.0.0") {
      await this.clearOpggDiskCache(patch);
    }
  }

  private async loadAll(forceRefresh: boolean): Promise<void> {
    const store = await loadDdragonStaticData({
      forceRefresh,
      baseDir: this.baseDir,
    });
    this.staticData = store;

    const balance = await loadWikiAramBalance({
      patch: store.patchVersion,
      forceRefresh,
      baseDir: this.baseDir,
    });
    this.aramBalance = balance;

    this.augments = await loadAramAugments({
      patch: store.patchVersion,
      forceRefresh,
      baseDir: this.baseDir,
    });
    this.ready = store.championsById.size > 0;
  }

  private async clearOpggDiskCache(patch: string): Promise<void> {
    const dir = getCacheDir(patch, this.baseDir);
    try {
      const files = await fs.readdir(dir);
      await Promise.all(
        files
          .filter((name) => /^opgg_(?:aram|mayhem_augments)_\d+\.json$/i.test(name))
          .map((name) => fs.unlink(path.join(dir, name)).catch(() => undefined)),
      );
    } catch {
      // Directory may not exist yet; safe to ignore.
    }
  }

  getStaticData(): StaticDataStore {
    return this.staticData;
  }

  getAramBalance(champId: number): AramBalanceMod | null {
    return this.aramBalance.get(champId) ?? null;
  }

  getAugments(): AramAugmentStatic[] {
    return this.augments;
  }

  async getOpggData(
    champId: number,
    forceRefresh = false,
  ): Promise<OpggAramData> {
    if (!forceRefresh) {
      const mem = this.opggMemoryCache.get(champId);
      if (mem && Date.now() - mem.loadedAt < OPGG_CACHE_TTL_MS) {
        return mem.data;
      }
    }

    const existing = this.opggInFlight.get(champId);
    if (existing && !forceRefresh) {
      return existing;
    }

    const patch = this.staticData.patchVersion || "default";
    const promise = loadOpggAramData({
      championId: champId,
      patch,
      forceRefresh,
      baseDir: this.baseDir,
    })
      .then((data) => {
        if (!data.isFallback) {
          this.opggMemoryCache.set(champId, {
            data,
            loadedAt: Date.now(),
          });
        }
        return data;
      })
      .finally(() => {
        this.opggInFlight.delete(champId);
      });

    this.opggInFlight.set(champId, promise);
    return promise;
  }

  getCachedOpggMayhemAugments(champId: number): OpggMayhemAugmentStat[] {
    return this.opggMayhemCache.get(champId)?.data ?? [];
  }

  async getOpggMayhemAugments(
    champId: number,
    forceRefresh = false,
  ): Promise<OpggMayhemAugmentStat[]> {
    if (!forceRefresh) {
      const mem = this.opggMayhemCache.get(champId);
      if (mem && Date.now() - mem.loadedAt < OPGG_CACHE_TTL_MS) {
        return mem.data;
      }
    }

    const existing = this.opggMayhemInFlight.get(champId);
    if (existing && !forceRefresh) {
      return existing;
    }

    const champ = this.staticData.championsById.get(champId);
    const champKey = champ?.key ?? "";
    if (!champKey) {
      return [];
    }

    const patch = this.staticData.patchVersion || "default";
    const promise = loadOpggMayhemAugments({
      championId: champId,
      championKey: champKey,
      patch,
      forceRefresh,
      baseDir: this.baseDir,
    })
      .then((data) => {
        if (data.length > 0) {
          this.opggMayhemCache.set(champId, {
            data,
            loadedAt: Date.now(),
          });
        }
        return data;
      })
      .finally(() => {
        this.opggMayhemInFlight.delete(champId);
      });

    this.opggMayhemInFlight.set(champId, promise);
    return promise;
  }

  isReady(): boolean {
    return this.ready;
  }

  getPatchVersion(): string {
    return this.staticData.patchVersion;
  }

  async loadSettings(): Promise<AppSettings> {
    return loadSettingsFromDisk(this.baseDir);
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    return saveSettingsToDisk(settings, this.baseDir);
  }
}
