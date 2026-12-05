import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AppUpdateStatus } from "../shared/types.js";

export const GITHUB_REPO_OWNER = "wongtinyautinyau";
export const GITHUB_REPO_NAME = "aram-helper";
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createInitialUpdateStatus(currentVersion: string): AppUpdateStatus {
  return {
    currentVersion,
    latestVersion: null,
    tagName: null,
    hasUpdate: false,
    state: "idle",
    releaseUrl: GITHUB_RELEASES_PAGE,
    downloadUrl: null,
    assetName: null,
    assetSizeBytes: null,
    releaseNotes: null,
    checkedAtIso: null,
    messageZh: `目前版本 v${currentVersion}`,
  };
}

export async function readLocalAppVersion(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), "package.json"),
    path.resolve(__dirname, "..", "package.json"),
    path.resolve(__dirname, "..", "..", "package.json"),
  ];
  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed = JSON.parse(raw) as { version?: unknown };
      if (typeof parsed.version === "string" && parsed.version.trim()) {
        return parsed.version.trim();
      }
    } catch {
      // Try next path
    }
  }
  return "0.1.0";
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "").split("-")[0]?.trim() || "0.0.0";
}

/**
 * Returns `1` if `a > b`, `-1` if `a < b`, `0` if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(3, pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function hasBundledNodeRuntime(): boolean {
  const roots = [
    process.cwd(),
    path.resolve(__dirname, ".."),
    path.resolve(__dirname, "..", ".."),
  ];
  return roots.some((root) => existsSync(path.join(root, "runtime", "node.exe")));
}

interface GithubAssetRaw {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

interface GithubReleaseRaw {
  tag_name?: unknown;
  html_url?: unknown;
  body?: unknown;
  assets?: unknown;
}

export function parseGithubReleasePayload(
  raw: unknown,
  currentVersion: string,
  preferLightUpdate = hasBundledNodeRuntime()
): AppUpdateStatus {
  const checkedAtIso = new Date().toISOString();
  if (!raw || typeof raw !== "object") {
    return {
      ...createInitialUpdateStatus(currentVersion),
      state: "error",
      checkedAtIso,
      messageZh: "GitHub 版本回應格式異常",
    };
  }

  const obj = raw as GithubReleaseRaw;
  const tagName = typeof obj.tag_name === "string" ? obj.tag_name.trim() : "";
  const latestVersion = normalizeVersion(tagName);
  const releaseUrl =
    typeof obj.html_url === "string" && obj.html_url.trim()
      ? obj.html_url.trim()
      : GITHUB_RELEASES_PAGE;
  const releaseNotes =
    typeof obj.body === "string" && obj.body.trim()
      ? obj.body.trim().slice(0, 600)
      : null;

  const assets = Array.isArray(obj.assets)
    ? (obj.assets as GithubAssetRaw[]).filter(
        (a): a is GithubAssetRaw =>
          Boolean(a) &&
          typeof a === "object" &&
          typeof a.name === "string" &&
          typeof a.browser_download_url === "string"
      )
    : [];

  const updateZip = assets.find((a) =>
    String(a.name).toLowerCase().includes("update") &&
    String(a.name).toLowerCase().endsWith(".zip")
  );
  const portableZip = assets.find((a) =>
    String(a.name).toLowerCase().includes("portable") &&
    String(a.name).toLowerCase().endsWith(".zip")
  );
  const anyZip = assets.find((a) => String(a.name).toLowerCase().endsWith(".zip"));

  const chosen = preferLightUpdate
    ? (updateZip ?? portableZip ?? anyZip)
    : (portableZip ?? updateZip ?? anyZip);

  const hasUpdate = Boolean(tagName) && compareSemver(latestVersion, currentVersion) > 0;

  return {
    currentVersion,
    latestVersion: latestVersion || null,
    tagName: tagName || null,
    hasUpdate,
    state: hasUpdate ? "available" : "up_to_date",
    releaseUrl,
    downloadUrl: chosen ? String(chosen.browser_download_url) : null,
    assetName: chosen ? String(chosen.name) : null,
    assetSizeBytes: typeof chosen?.size === "number" ? chosen.size : null,
    releaseNotes,
    checkedAtIso,
    messageZh: hasUpdate
      ? `發現新版本 v${latestVersion}（目前為 v${currentVersion}）`
      : `目前已是最新版本 (v${currentVersion})`,
  };
}

export async function checkForGithubUpdate(
  currentVersion: string,
  preferLightUpdate = hasBundledNodeRuntime()
): Promise<AppUpdateStatus> {
  const checkedAtIso = new Date().toISOString();
  try {
    const resp = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: {
        "User-Agent": `AramHelper/${currentVersion}`,
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (resp.status === 404) {
      return {
        ...createInitialUpdateStatus(currentVersion),
        state: "up_to_date",
        checkedAtIso,
        messageZh: `目前版本 v${currentVersion}（GitHub 尚未建立更新發佈）`,
      };
    }

    if (!resp.ok) {
      return {
        ...createInitialUpdateStatus(currentVersion),
        state: "error",
        checkedAtIso,
        messageZh: `檢查更新失敗（GitHub HTTP ${resp.status}）`,
      };
    }

    const raw: unknown = await resp.json();
    return parseGithubReleasePayload(raw, currentVersion, preferLightUpdate);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "網路連線失敗";
    return {
      ...createInitialUpdateStatus(currentVersion),
      state: "error",
      checkedAtIso,
      messageZh: `無法連線 GitHub 檢查更新（${detail}）`,
    };
  }
}
