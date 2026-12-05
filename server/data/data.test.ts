import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  getCacheDir,
  loadSettings,
  readCacheJson,
  saveSettings,
  writeCacheJson,
} from "./cache.js";
import { parseDdragonItemStats, parseDdragonStaticData } from "./ddragon.js";
import { DataRepository, parseCherryAndArenaAugments } from "./index.js";
import {
  buildFallbackOpggData,
  parseOpggAramResponse,
  parseOpggMayhemAugmentsHtml,
} from "./opgg.js";
import {
  extractWikiLuaFromApiJson,
  parseWikiChampionDataLua,
} from "./wikiAram.js";

const REALISTIC_WIKI_LUA = `
-- <pre>
return {
  ["Akali"] = {
    ["id"]         = 84,
    ["apiname"]    = "Akali",
    ["title"]      = "The Rogue Assassin",
    ["herotype"]   = "Assassin",
    ["resource"]   = "Energy",
    ["stats"] = {
      ["hp_base"] = 600,
      ["aram"] = {
        ["dmg_dealt"] = 1.05,
        ["dmg_taken"] = 0.95,
        ["energyregen_mod"] = 1.2,
        ["tenacity"] = 1.2,
      },
      ["ar"] = {
        ["hp_lvl"] = 2,
      },
      ["nb"] = {
        ["dmg_taken"] = 0.9,
        ["ability_haste"] = 20,
      },
    },
    ["rangetype"]    = "Melee",
    ["adaptivetype"] = "Physical",
  },
  ["Lux"] = {
    ["id"]         = 99,
    ["apiname"]    = "Lux",
    ["herotype"]   = {"Mage", "Support"},
    ["stats"] = {
      ["aram"] = {
        ["dmg_dealt"] = 0.9,
        ["dmg_taken"] = 1.1,
        ["shielding"] = 0.9,
        ["ability_haste"] = -20,
      },
    },
    ["rangetype"]    = "Ranged",
    ["adaptivetype"] = "Magic",
  },
  ["Sona"] = {
    ["id"]         = 37,
    ["apiname"]    = "Sona",
    ["herotype"]   = "Support",
    ["stats"] = {
      ["aram"] = {
        ["dmg_dealt"] = 1,
        ["dmg_taken"] = 1,
        ["healing"] = 0.85,
        ["shielding"] = 0.85,
        ["as_mod"] = 1.05,
      },
    },
    ["rangetype"]    = "Ranged",
    ["adaptivetype"] = "Magic",
  },
}
-- </pre>
`;

describe("wikiAram parser", () => {
  it("parses Akali, Lux, and Sona ARAM balance modifiers accurately", () => {
    const map = parseWikiChampionDataLua(REALISTIC_WIKI_LUA);
    expect(map.size).toBe(3);

    const akali = map.get(84);
    expect(akali).toEqual({
      championId: 84,
      dmgDealt: 1.05,
      dmgTaken: 0.95,
      healing: 1.0,
      shielding: 1.0,
      abilityHaste: 0,
      tenacity: 1.2,
      energyRegen: 1.2,
      attackSpeed: 1.0,
      heroTypes: ["Assassin"],
      adaptiveType: "Physical",
      rangeType: "Melee",
    });

    const lux = map.get(99);
    expect(lux).toEqual({
      championId: 99,
      dmgDealt: 0.9,
      dmgTaken: 1.1,
      healing: 1.0,
      shielding: 0.9,
      abilityHaste: -20,
      tenacity: 1.0,
      energyRegen: 1.0,
      attackSpeed: 1.0,
      heroTypes: ["Mage", "Support"],
      adaptiveType: "Magic",
      rangeType: "Ranged",
    });

    const sona = map.get(37);
    expect(sona).toEqual({
      championId: 37,
      dmgDealt: 1,
      dmgTaken: 1,
      healing: 0.85,
      shielding: 0.85,
      abilityHaste: 0,
      tenacity: 1.0,
      energyRegen: 1.0,
      attackSpeed: 1.05,
      heroTypes: ["Support"],
      adaptiveType: "Magic",
      rangeType: "Ranged",
    });
  });

  it("does not leak stats from nb/ar blocks into aram mods", () => {
    const map = parseWikiChampionDataLua(REALISTIC_WIKI_LUA);
    // Akali's nb block has ability_haste = 20, while aram has none -> should stay 0.
    expect(map.get(84)?.abilityHaste).toBe(0);
  });

  it("extracts Lua dynamically regardless of MediaWiki page ID", () => {
    const apiPayload = {
      query: {
        pages: {
          "987654": {
            pageid: 987654,
            title: "Module:ChampionData/data",
            revisions: [{ "*": REALISTIC_WIKI_LUA }],
          },
        },
      },
    };
    const lua = extractWikiLuaFromApiJson(apiPayload);
    expect(lua).toContain('["Akali"]');
    expect(extractWikiLuaFromApiJson({})).toBeNull();
  });
});

describe("ddragon parser", () => {
  it("parses item maps['12'], ItemStats, lethality, abilityHaste, and StaticDataStore indices", () => {
    const store = parseDdragonStaticData("16.23.1", {
      championJson: {
        data: {
          Kaisa: {
            id: "Kaisa",
            key: "145",
            name: "凱莎",
            title: "虛空之女",
            tags: ["Marksman", "Mage"],
            image: { full: "Kaisa.png" },
          },
          MonkeyKing: {
            id: "MonkeyKing",
            key: "62",
            name: "悟空",
            title: "齊天大聖",
            tags: ["Fighter", "Tank"],
            image: { full: "MonkeyKing.png" },
          },
        },
      },
      itemJson: {
        data: {
          "3142": {
            name: "妖夢鬼刀",
            plaintext: "提升物理攻擊、物理致命與跑速",
            description:
              "<mainText><stats><attention>55</attention> 物理攻擊<br><attention>18</attention>物理致命<br><attention>4%</attention> 跑速</stats><br><br><passive>鬼影漫遊</passive></mainText>",
            gold: { total: 2800 },
            maps: { "11": true, "12": true },
            tags: ["Damage", "Lane"],
            stats: { FlatPhysicalDamageMod: 55, PercentMovementSpeedMod: 0.04 },
            from: ["3134", "3133"],
            into: [],
          },
          "3158": {
            name: "愛歐尼亞之靴",
            plaintext: "減少技能冷卻時間",
            description:
              "<mainText><stats><attention>10</attention> 技能加速<br><attention>45</attention> 跑速</stats></mainText>",
            gold: { total: 900 },
            maps: { "11": true, "12": true },
            tags: ["Boots"],
            stats: { FlatMovementSpeedMod: 45 },
            from: ["1001"],
          },
          "1234": {
            name: "僅限峽谷測試裝",
            plaintext: "",
            description: "",
            gold: { total: 3000 },
            maps: { "11": true, "12": false },
            tags: ["Armor", "Health"],
            stats: {
              FlatHPPoolMod: 400,
              FlatArmorMod: 50,
              FlatSpellBlockMod: 30,
              FlatMagicDamageMod: 80,
              PercentAttackSpeedMod: 0.35,
              FlatCritChanceMod: 0.25,
              PercentLifeStealMod: 0.12,
            },
          },
        },
      },
      runesReforgedJson: [
        {
          id: 8000,
          key: "Precision",
          icon: "perk-images/Styles/7201_Precision.png",
          name: "精密",
          slots: [
            {
              runes: [
                {
                  id: 8008,
                  key: "LethalTempo",
                  icon: "perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png",
                  name: "致命節奏",
                },
              ],
            },
          ],
        },
      ],
      summonerJson: {
        data: {
          SummonerFlash: {
            id: "SummonerFlash",
            key: "4",
            name: "閃現",
            image: { full: "SummonerFlash.png" },
          },
          SummonerSnowball: {
            id: "SummonerSnowball",
            key: "32",
            name: "標記",
            image: { full: "SummonerSnowball.png" },
          },
        },
      },
    });

    expect(store.patchVersion).toBe("16.23.1");
    expect(store.championsById.get(145)?.nameZh).toBe("凱莎");
    expect(store.championsByKey.get("kaisa")?.id).toBe(145);
    expect(store.championsByKey.get("monkeyking")?.id).toBe(62);
    expect(store.championsByNameZh.get("悟空")?.id).toBe(62);

    const youmuu = store.itemsById.get(3142);
    expect(youmuu).toBeDefined();
    expect(youmuu?.isAramLegal).toBe(true);
    expect(youmuu?.goldTotal).toBe(2800);
    expect(youmuu?.from).toEqual([3134, 3133]);
    expect(youmuu?.into).toEqual([]);
    expect(youmuu?.iconUrl).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/3142.png",
    );
    expect(youmuu?.stats.ad).toBe(55);
    expect(youmuu?.stats.lethality).toBe(18);
    expect(youmuu?.stats.abilityHaste).toBe(0);

    const lucidity = store.itemsById.get(3158);
    expect(lucidity?.stats.abilityHaste).toBe(10);
    expect(lucidity?.stats.moveSpeed).toBe(45);

    const srOnly = store.itemsById.get(1234);
    expect(srOnly?.isAramLegal).toBe(false);
    expect(srOnly?.stats).toEqual({
      ap: 80,
      ad: 0,
      hp: 400,
      armor: 50,
      mr: 30,
      attackSpeed: 0.35,
      crit: 0.25,
      lethality: 0,
      abilityHaste: 0,
      lifeSteal: 0.12,
      moveSpeed: 0,
    });

    expect(store.runeStylesById.get(8000)?.nameZh).toBe("精密");
    expect(store.runesById.get(8008)?.nameZh).toBe("致命節奏");
    expect(store.runesById.get(8008)?.styleId).toBe(8000);
    expect(store.spellsById.get(4)?.nameZh).toBe("閃現");
    expect(store.spellsById.get(32)?.nameZh).toBe("標記");
  });

  it("defaults lethality and abilityHaste to 0 when absent", () => {
    const stats = parseDdragonItemStats(
      { FlatPhysicalDamageMod: 75, FlatCritChanceMod: 0.25 },
      "<mainText><stats><attention>75</attention> 物理攻擊</stats></mainText>",
    );
    expect(stats.lethality).toBe(0);
    expect(stats.abilityHaste).toBe(0);
    expect(stats.ad).toBe(75);
    expect(stats.crit).toBe(0.25);
  });
});

describe("opgg parser", () => {
  it("maps valid OP.GG ARAM payload into OpggAramData", () => {
    const raw = {
      meta: { version: "16.23" },
      data: {
        summary: {
          average_stats: {
            win_rate: 0.4888,
            pick_rate: 0.1235,
            tier: 4,
          },
        },
        starter_items: [{ ids: [2031, 3051], play: 1000, win: 510, pick_rate: 0.24 }],
        boots: [{ ids: [3006], play: 2000, win: 1020, pick_rate: 0.64 }],
        core_items: [{ ids: [6672, 3124, 3302], play: 1100, win: 550, pick_rate: 0.09 }],
        last_items: [{ ids: [3153], play: 900, win: 495, pick_rate: 0.15 }],
        summoner_spells: [{ ids: [4, 6], play: 5000, win: 2500, pick_rate: 0.5 }],
        runes: [
          {
            primary_page_id: 8000,
            secondary_page_id: 8100,
            primary_rune_ids: [8008, 8009, 9103, 8014],
            secondary_rune_ids: [8135, 8139],
            stat_mod_ids: [5005, 5008, 5001],
            play: 1000,
            win: 520,
            pick_rate: 0.41,
          },
        ],
        skills: [
          {
            order: ["Q", "W", "E", "W", "W", "R"],
            play: 1000,
            win: 530,
            pick_rate: 0.21,
          },
        ],
      },
    };

    const parsed = parseOpggAramResponse(145, raw);
    expect(parsed.isFallback).toBe(false);
    expect(parsed.championId).toBe(145);
    expect(parsed.patch).toBe("16.23");
    expect(parsed.winRate).toBeCloseTo(0.4888);
    expect(parsed.tier).toBe(4);
    expect(parsed.starterItems[0].ids).toEqual([2031, 3051]);
    expect(parsed.boots[0].ids).toEqual([3006]);
    expect(parsed.coreItems[0].ids).toEqual([6672, 3124, 3302]);
    expect(parsed.lastItems[0].ids).toEqual([3153]);
    expect(parsed.summonerSpells[0].ids).toEqual([4, 6]);
    expect(parsed.runes[0]).toEqual({
      primaryStyleId: 8000,
      subStyleId: 8100,
      primaryPerkIds: [8008, 8009, 9103, 8014],
      secondaryPerkIds: [8135, 8139],
      statModIds: [5005, 5008, 5001],
      pickRate: 0.41,
      winRate: 0.52,
    });
    expect(parsed.skillOrders[0]).toEqual({
      order: ["Q", "W", "E", "W", "W", "R"],
      pickRate: 0.21,
      winRate: 0.53,
    });
  });

  it("returns graceful fallback when OP.GG payload is empty or invalid", () => {
    expect(parseOpggAramResponse(145, null)).toEqual(buildFallbackOpggData(145));
    expect(parseOpggAramResponse(145, { data: {} }).isFallback).toBe(true);
  });
});

describe("cache & settings persistence", () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aram-helper-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await fs.rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("round-trips patch-scoped cache JSON and respects maxAgeMs", async () => {
    const baseDir = await makeTempDir();
    const payload = { hello: "world", count: 42 };

    await writeCacheJson("16.23.1", "sample.json", payload, baseDir);
    const readBack = await readCacheJson<typeof payload>(
      "16.23.1",
      "sample.json",
      60_000,
      baseDir,
    );
    expect(readBack).toEqual(payload);

    // Backdate mtime by 2 hours to test maxAgeMs expiration
    const cachedFile = path.join(getCacheDir("16.23.1", baseDir), "sample.json");
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await fs.utimes(cachedFile, past, past);

    const expired = await readCacheJson<typeof payload>(
      "16.23.1",
      "sample.json",
      60 * 60 * 1000,
      baseDir,
    );
    expect(expired).toBeNull();

    // Without maxAgeMs it still reads
    const ignoreAge = await readCacheJson<typeof payload>(
      "16.23.1",
      "sample.json",
      undefined,
      baseDir,
    );
    expect(ignoreAge).toEqual(payload);
  });

  it("loads default settings and persists updated settings", async () => {
    const baseDir = await makeTempDir();
    const initial = await loadSettings(baseDir);
    expect(initial).toEqual(DEFAULT_SETTINGS);

    const updated = {
      ...initial,
      hotkey: "Alt+Q",
      gameModeHotkey: "Alt+M",
      hudInteractiveHotkey: "F2",
      augmentScanHotkey: "F3",
      detailPanelHotkey: "F5",
      autoDetectAugments: false,
      alwaysOnTop: true,
      miniMode: true,
      gameMode: true,
      hudInteractive: true,
      hudOpacity: 0.72,
      autoGameModeInMatch: false,
    };
    await saveSettings(updated, baseDir);

    const reloaded = await loadSettings(baseDir);
    expect(reloaded).toEqual(updated);

    // Clamp out-of-range hudOpacity
    await saveSettings({ ...updated, hudOpacity: 0.1 }, baseDir);
    expect((await loadSettings(baseDir)).hudOpacity).toBe(0.45);

    // Migrate legacy Alt+G gameModeHotkey to Alt+H
    await fs.writeFile(
      path.join(baseDir, "settings.json"),
      JSON.stringify({ ...updated, gameModeHotkey: "Alt+G" }),
      "utf8"
    );
    expect((await loadSettings(baseDir)).gameModeHotkey).toBe("Alt+H");
  });

  it("DataRepository loads cached static data, balance mods, and settings", async () => {
    const baseDir = await makeTempDir();
    const repo = new DataRepository({ baseDir });

    expect(repo.isReady()).toBe(false);
    expect(repo.getPatchVersion()).toBe("0.0.0");

    const settings = await repo.loadSettings();
    expect(settings.hotkey).toBe("Alt+E");
    await repo.saveSettings({ ...settings, miniMode: true });
    expect((await repo.loadSettings()).miniMode).toBe(true);
    expect(repo.getAugments().length).toBeGreaterThan(0);
  });

  it("parses ARAM Mayhem augments from CDragon cherry + arena JSON", () => {
    const cherry = [
      {
        id: 1205,
        augmentNameId: "ARAM_ADAPt",
        nameTRA: "靈活轉換",
        summaryDescription: "",
        augmentSmallIconPath: "/lol-game-data/assets/ASSETS/UX/Cherry/Augments/Icons/ADAPt_small.png",
        rarity: "kSilver",
        augmentDisplayTags: ["kGeneral"],
      },
      {
        id: 99,
        augmentNameId: "ArenaOnlyAugment",
        nameTRA: "競技場測試",
        summaryDescription: "僅測試",
        augmentSmallIconPath: "/lol-game-data/assets/UX/Test.png",
        rarity: "kPrismatic",
        augmentDisplayTags: ["kDamage"],
      },
    ];
    const arena = {
      augments: [
        {
          apiName: "ADAPt",
          name: "靈活轉換",
          desc: "獲得額外<scaleAP>魔法攻擊</scaleAP><br>@Value@。",
        },
      ],
    };

    const parsed = parseCherryAndArenaAugments(cherry, arena);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].isAramNative).toBe(true);
    expect(parsed[0].rarity).toBe("Silver");
    expect(parsed[0].descZh).toBe("獲得額外魔法攻擊 ?。");
    expect(parsed[0].iconUrl).toBe(
      "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/ux/cherry/augments/icons/adapt_small.png",
    );
    expect(parsed[1].isAramNative).toBe(false);
    expect(parsed[1].rarity).toBe("Prismatic");
  });

  it("parses OP.GG ARAM Mayhem augment tier, performance, and popular stats from SSR payload", () => {
    const inner = JSON.stringify([
      "$",
      "$L6b",
      null,
      {
        data: [
          {
            id: 1077,
            tier: 0,
            performance: 93.67,
            popular: 5.6,
            name: "靈魂虹吸",
            key: "ARAM_SoulSiphon",
          },
          {
            id: 1048,
            tier: 2,
            performance: 71.2,
            popular: 1.8,
            name: "寶石手套",
            key: "ARAM_JeweledGauntlet",
          },
        ],
      },
    ]);
    const payload = `6a:${inner}\n`;
    const encoded = JSON.stringify(payload).slice(1, -1);
    const html = `<html><script>self.__next_f.push([1,"${encoded}"])</script></html>`;

    const parsed = parseOpggMayhemAugmentsHtml(html);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      id: 1077,
      apiName: "ARAM_SoulSiphon",
      nameZh: "靈魂虹吸",
      tier: 0,
      performance: 93.67,
      popular: 5.6,
    });
    expect(parsed[1].tier).toBe(2);
  });
});
