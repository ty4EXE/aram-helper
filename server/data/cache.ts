import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AppSettings } from "../../shared/types.js";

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

/**
 * Resolves the local application data root directory for aram-helper.
 */
export function resolveBaseDir(): string {
  const override = process.env.ARAM_HELPER_DATA_DIR?.trim();
  if (override) {
    return override;
  }

  const localAppData = process.env.LOCALAPPDATA?.trim();
  if (localAppData) {
    return path.join(localAppData, "aram-helper");
  }

  const home = os.homedir()?.trim();
  if (home) {
    return path.join(home, "AppData", "Local", "aram-helper");
  }

  return path.join(os.tmpdir(), "aram-helper");
}

function sanitizePathSegment(segment: string): string {
  const cleaned = segment.replace(/[^a-zA-Z0-9._-]/g, "_").trim();
  return cleaned || "default";
}

/**
 * Resolves the patch-scoped cache directory: `<baseDir>/cache/<patch>/`.
 */
export function getCacheDir(patch: string, baseDir = resolveBaseDir()): string {
  return path.join(baseDir, "cache", sanitizePathSegment(patch));
}

/**
 * Reads a JSON file from the patch-scoped cache directory.
 * Returns `null` if the file does not exist, fails to parse, or exceeds `maxAgeMs`.
 */
export async function readCacheJson<T>(
  patch: string,
  name: string,
  maxAgeMs?: number,
  baseDir = resolveBaseDir(),
): Promise<T | null> {
  const filePath = path.join(getCacheDir(patch, baseDir), name);
  try {
    if (maxAgeMs !== undefined) {
      const stat = await fs.stat(filePath);
      const ageMs = Date.now() - stat.mtimeMs;
      if (ageMs > maxAgeMs) {
        return null;
      }
    }
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Writes JSON data to the patch-scoped cache directory, creating directories as needed.
 */
export async function writeCacheJson(
  patch: string,
  name: string,
  data: unknown,
  baseDir = resolveBaseDir(),
): Promise<void> {
  const dir = getCacheDir(patch, baseDir);
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, name);
  await fs.writeFile(filePath, JSON.stringify(data), "utf8");
}

/**
 * Lists cached patch directory names sorted newest-first by modification time.
 */
export async function listCachedPatches(
  baseDir = resolveBaseDir(),
): Promise<string[]> {
  const cacheRoot = path.join(baseDir, "cache");
  try {
    const entries = await fs.readdir(cacheRoot, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory());
    const withMtime = await Promise.all(
      dirs.map(async (d) => {
        try {
          const stat = await fs.stat(path.join(cacheRoot, d.name));
          return { name: d.name, mtimeMs: stat.mtimeMs };
        } catch {
          return { name: d.name, mtimeMs: 0 };
        }
      }),
    );
    withMtime.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return withMtime.map((item) => item.name);
  } catch {
    return [];
  }
}

function normalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const rawGameModeHotkey =
    typeof obj.gameModeHotkey === "string" && obj.gameModeHotkey.trim().length > 0
      ? obj.gameModeHotkey.trim()
      : DEFAULT_SETTINGS.gameModeHotkey;
  // Migrate legacy Alt+G default which collides with Gemini Desktop global shortcut on Windows
  const migratedGameModeHotkey =
    rawGameModeHotkey.toUpperCase() === "ALT+G"
      ? DEFAULT_SETTINGS.gameModeHotkey
      : rawGameModeHotkey;
  return {
    hotkey:
      typeof obj.hotkey === "string" && obj.hotkey.trim().length > 0
        ? obj.hotkey.trim()
        : DEFAULT_SETTINGS.hotkey,
    gameModeHotkey: migratedGameModeHotkey,
    hudInteractiveHotkey:
      typeof obj.hudInteractiveHotkey === "string" && obj.hudInteractiveHotkey.trim().length > 0
        ? obj.hudInteractiveHotkey.trim()
        : DEFAULT_SETTINGS.hudInteractiveHotkey,
    augmentScanHotkey:
      typeof obj.augmentScanHotkey === "string" && obj.augmentScanHotkey.trim().length > 0
        ? obj.augmentScanHotkey.trim()
        : DEFAULT_SETTINGS.augmentScanHotkey,
    detailPanelHotkey:
      typeof obj.detailPanelHotkey === "string" && obj.detailPanelHotkey.trim().length > 0
        ? obj.detailPanelHotkey.trim()
        : DEFAULT_SETTINGS.detailPanelHotkey,
    switchBuildHotkey:
      typeof obj.switchBuildHotkey === "string" && obj.switchBuildHotkey.trim().length > 0
        ? obj.switchBuildHotkey.trim()
        : DEFAULT_SETTINGS.switchBuildHotkey,
    autoDetectAugments:
      typeof obj.autoDetectAugments === "boolean"
        ? obj.autoDetectAugments
        : DEFAULT_SETTINGS.autoDetectAugments,
    autostart:
      typeof obj.autostart === "boolean"
        ? obj.autostart
        : DEFAULT_SETTINGS.autostart,
    alwaysOnTop:
      typeof obj.alwaysOnTop === "boolean"
        ? obj.alwaysOnTop
        : DEFAULT_SETTINGS.alwaysOnTop,
    miniMode:
      typeof obj.miniMode === "boolean"
        ? obj.miniMode
        : DEFAULT_SETTINGS.miniMode,
    autoSyncItemSets:
      typeof obj.autoSyncItemSets === "boolean"
        ? obj.autoSyncItemSets
        : DEFAULT_SETTINGS.autoSyncItemSets,
    autoWakeOnLol:
      typeof obj.autoWakeOnLol === "boolean"
        ? obj.autoWakeOnLol
        : DEFAULT_SETTINGS.autoWakeOnLol,
    gameMode:
      typeof obj.gameMode === "boolean"
        ? obj.gameMode
        : DEFAULT_SETTINGS.gameMode,
    hudInteractive:
      typeof obj.hudInteractive === "boolean"
        ? obj.hudInteractive
        : DEFAULT_SETTINGS.hudInteractive,
    hudOpacity:
      typeof obj.hudOpacity === "number" && Number.isFinite(obj.hudOpacity)
        ? Math.min(1.0, Math.max(0.45, obj.hudOpacity))
        : DEFAULT_SETTINGS.hudOpacity,
    autoGameModeInMatch:
      typeof obj.autoGameModeInMatch === "boolean"
        ? obj.autoGameModeInMatch
        : DEFAULT_SETTINGS.autoGameModeInMatch,
  };
}

/**
 * Loads user settings from `settings.json`, falling back to defaults for missing fields.
 */
export async function loadSettings(
  baseDir = resolveBaseDir(),
): Promise<AppSettings> {
  const settingsPath = path.join(baseDir, "settings.json");
  try {
    const raw = await fs.readFile(settingsPath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return normalizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Persists user settings to `settings.json`.
 */
export async function saveSettings(
  settings: AppSettings,
  baseDir = resolveBaseDir(),
): Promise<void> {
  await fs.mkdir(baseDir, { recursive: true });
  const settingsPath = path.join(baseDir, "settings.json");
  const normalized = normalizeSettings(settings);
  await fs.writeFile(settingsPath, JSON.stringify(normalized, null, 2), "utf8");
}
