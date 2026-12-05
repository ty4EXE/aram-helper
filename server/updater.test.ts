import { describe, expect, it } from "vitest";
import { compareSemver, parseGithubReleasePayload } from "./updater.js";

describe("GitHub Releases Updater", () => {
  it("compares SemVer versions accurately", () => {
    expect(compareSemver("0.1.1", "0.1.0")).toBe(1);
    expect(compareSemver("v0.2.0", "0.1.9")).toBe(1);
    expect(compareSemver("1.0.0", "0.9.9")).toBe(1);
    expect(compareSemver("v0.1.0", "0.1.0")).toBe(0);
    expect(compareSemver("0.1.0", "0.1.1")).toBe(-1);
  });

  it("picks lightweight update zip when bundled runtime exists and full portable zip otherwise", () => {
    const rawRelease = {
      tag_name: "v0.2.0",
      html_url: "https://github.com/wongtinyautinyau/aram-helper/releases/tag/v0.2.0",
      body: "新增 OP.GG 增幅統計與一鍵更新功能",
      assets: [
        {
          name: "ARAM-Helper-Portable-win-x64.zip",
          browser_download_url: "https://example.com/ARAM-Helper-Portable-win-x64.zip",
          size: 98000000,
        },
        {
          name: "ARAM-Helper-Update-win-x64.zip",
          browser_download_url: "https://example.com/ARAM-Helper-Update-win-x64.zip",
          size: 26000000,
        },
      ],
    };

    const light = parseGithubReleasePayload(rawRelease, "0.1.0", true);
    expect(light.hasUpdate).toBe(true);
    expect(light.state).toBe("available");
    expect(light.latestVersion).toBe("0.2.0");
    expect(light.assetName).toBe("ARAM-Helper-Update-win-x64.zip");

    const full = parseGithubReleasePayload(rawRelease, "0.1.0", false);
    expect(full.hasUpdate).toBe(true);
    expect(full.assetName).toBe("ARAM-Helper-Portable-win-x64.zip");

    const upToDate = parseGithubReleasePayload(rawRelease, "0.2.0", true);
    expect(upToDate.hasUpdate).toBe(false);
    expect(upToDate.state).toBe("up_to_date");
  });
});
