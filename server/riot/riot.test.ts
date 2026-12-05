import { describe, expect, it } from "vitest";
import type { ChampionStatic, OpggRunePage, StaticDataStore } from "../../shared/types.js";
import {
  ARAM_HELPER_ITEM_SET_UID,
  LcuClient,
  isAramGameflowSession,
  mergeAramItemSets,
  parseChampSelectSession,
  parseGameflowSession,
  parseLiveClientAllGameData,
  parseLockfileContent,
  parseUxCommandLine,
  type LcuRequestFn,
  type RiotItemSet,
} from "./index.js";

function makeStaticData(): StaticDataStore {
  const champs: ChampionStatic[] = [
    {
      id: 145,
      key: "Kaisa",
      nameZh: "凱莎",
      titleZh: "虛空之女",
      tags: ["Marksman", "Mage"],
      iconUrl: "",
    },
    {
      id: 54,
      key: "Malphite",
      nameZh: "墨菲特",
      titleZh: "巨石碎片",
      tags: ["Tank", "Mage"],
      iconUrl: "",
    },
    {
      id: 16,
      key: "Soraka",
      nameZh: "索拉卡",
      titleZh: "眾星之子",
      tags: ["Support", "Mage"],
      iconUrl: "",
    },
    {
      id: 62,
      key: "MonkeyKing",
      nameZh: "悟空",
      titleZh: "齊天大聖",
      tags: ["Fighter", "Tank"],
      iconUrl: "",
    },
    {
      id: 99,
      key: "Lux",
      nameZh: "拉克絲",
      titleZh: "光之少女",
      tags: ["Mage", "Support"],
      iconUrl: "",
    },
  ];

  const championsById = new Map<number, ChampionStatic>();
  const championsByKey = new Map<string, ChampionStatic>();
  const championsByNameZh = new Map<string, ChampionStatic>();

  for (const c of champs) {
    championsById.set(c.id, c);
    championsByKey.set(c.key.toLowerCase(), c);
    championsByNameZh.set(c.nameZh, c);
  }

  return {
    patchVersion: "15.1.1",
    championsById,
    championsByKey,
    championsByNameZh,
    itemsById: new Map(),
    runesById: new Map(),
    runeStylesById: new Map(),
    spellsById: new Map(),
  };
}

describe("parseLockfileContent & parseUxCommandLine", () => {
  it("parses valid lockfile string with trailing newline", () => {
    const parsed = parseLockfileContent("LeagueClient:12345:54321:secret_Token-1:https\r\n");
    expect(parsed).toEqual({
      name: "LeagueClient",
      pid: 12345,
      port: 54321,
      password: "secret_Token-1",
      protocol: "https",
    });
  });

  it("returns null for malformed lockfile content", () => {
    expect(parseLockfileContent("")).toBeNull();
    expect(parseLockfileContent("LeagueClient:abc:54321:pw:https")).toBeNull();
    expect(parseLockfileContent("LeagueClient:123:99999:pw:https")).toBeNull();
    expect(parseLockfileContent("LeagueClient:123:443:pw")).toBeNull();
  });

  it("extracts port and auth token from LeagueClientUx.exe command line", () => {
    const cmd =
      '"C:\\Riot Games\\League of Legends\\LeagueClientUx.exe" --app-port=61234 --remoting-auth-token="AbC_123-xyz" --app-pid=8899';
    expect(parseUxCommandLine(cmd)).toEqual({
      name: "LeagueClient",
      pid: 8899,
      port: 61234,
      password: "AbC_123-xyz",
      protocol: "https",
    });
  });
});

describe("isAramGameflowSession & LCU session parsers", () => {
  it("detects ARAM by queueId 450/2400, mapId 12, or gameMode ARAM/KIWI", () => {
    expect(isAramGameflowSession({ queueId: 450, mapId: 11, gameMode: "CLASSIC" })).toBe(true);
    expect(isAramGameflowSession({ queueId: 2400, mapId: 0, gameMode: "KIWI" })).toBe(true);
    expect(isAramGameflowSession({ queueId: 0, mapId: 0, gameMode: "KIWI" })).toBe(true);
    expect(isAramGameflowSession({ queueId: 0, mapId: 12, gameMode: "" })).toBe(true);
    expect(isAramGameflowSession({ queueId: 0, mapId: 0, gameMode: "ARAM" })).toBe(true);
    expect(isAramGameflowSession({ queueId: 420, mapId: 11, gameMode: "CLASSIC" })).toBe(false);
    expect(isAramGameflowSession(null)).toBe(false);
  });

  it("parses LCU gameflow session payload", () => {
    const summary = parseGameflowSession({
      gameData: { queue: { id: 450, gameMode: "ARAM" } },
      map: { id: 12, gameMode: "ARAM" },
    });
    expect(summary).toEqual({ queueId: 450, mapId: 12, gameMode: "ARAM" });
    expect(isAramGameflowSession(summary)).toBe(true);
  });

  it("parses LCU champ select session including bench and rerolls", () => {
    const session = parseChampSelectSession({
      localPlayerCellId: 2,
      myTeam: [
        { cellId: 0, championId: 103 },
        { cellId: 1, championId: 99 },
        { cellId: 2, championId: 145 },
      ],
      benchChampions: [{ championId: 111, isPriority: false }, { championId: 37 }],
      rerollsRemaining: 2,
    });
    expect(session).toEqual({
      localPlayerCellId: 2,
      myChampionId: 145,
      myTeamChampionIds: [103, 99, 145],
      benchChampionIds: [111, 37],
      rerollsRemaining: 2,
    });
  });
});

describe("mergeAramItemSets", () => {
  const newSet: RiotItemSet = {
    uid: ARAM_HELPER_ITEM_SET_UID,
    title: "[ARAM助手] 凱莎",
    associatedMaps: [12],
    associatedChampions: [145],
    blocks: [{ type: "核心出裝", items: [{ id: "6672", count: 1 }] }],
  };

  it("preserves all existing user item sets and appends aram-helper-auto when absent", () => {
    const existing = {
      accountId: 998877,
      itemSets: [
        {
          uid: "user-custom-1",
          title: "我的專屬凱莎",
          associatedMaps: [11, 12],
          associatedChampions: [145],
          blocks: [],
        },
        {
          uid: "user-custom-2",
          title: "坦克通用",
          associatedMaps: [12],
          associatedChampions: [],
          blocks: [],
        },
      ],
    };

    const merged = mergeAramItemSets(existing, newSet);
    expect(merged.accountId).toBe(998877);
    expect(merged.itemSets).toHaveLength(3);
    expect(merged.itemSets[0].uid).toBe("user-custom-1");
    expect(merged.itemSets[1].uid).toBe("user-custom-2");
    expect(merged.itemSets[2]).toEqual(newSet);
  });

  it("replaces ONLY uid === 'aram-helper-auto' and keeps all other user sets intact", () => {
    const existing = {
      accountId: 42,
      itemSets: [
        {
          uid: "user-custom-1",
          title: "保留裝備頁1",
          associatedMaps: [11],
          associatedChampions: [],
          blocks: [],
        },
        {
          uid: ARAM_HELPER_ITEM_SET_UID,
          title: "[ARAM助手] 舊英雄",
          associatedMaps: [12],
          associatedChampions: [99],
          blocks: [],
        },
        {
          uid: "user-custom-2",
          title: "保留裝備頁2",
          associatedMaps: [12],
          associatedChampions: [],
          blocks: [],
        },
      ],
    };

    const merged = mergeAramItemSets(existing, newSet);
    expect(merged.itemSets).toHaveLength(3);
    expect(merged.itemSets[0].title).toBe("保留裝備頁1");
    expect(merged.itemSets[1]).toEqual(newSet);
    expect(merged.itemSets[2].title).toBe("保留裝備頁2");
  });
});

describe("parseLiveClientAllGameData", () => {
  const staticData = makeStaticData();

  it("returns null for non-ARAM games", () => {
    const raw = {
      gameData: { gameMode: "CLASSIC", mapNumber: 11, gameTime: 120 },
      activePlayer: { riotId: "Me#TW2", currentGold: 500 },
      allPlayers: [{ riotId: "Me#TW2", team: "ORDER", championName: "凱莎", items: [] }],
    };
    expect(parseLiveClientAllGameData(raw, staticData)).toBeNull();
  });

  it("resolves rawChampionName, falls back to zh_TW championName, and splits allies/enemies", () => {
    const raw = {
      gameData: { gameMode: "ARAM", mapNumber: 12, gameTime: 485.5 },
      activePlayer: {
        riotId: "HeroPlayer#TW2",
        summonerName: "HeroPlayer",
        currentGold: 1450,
      },
      allPlayers: [
        {
          riotId: "HeroPlayer#TW2",
          summonerName: "HeroPlayer",
          team: "ORDER",
          championName: "凱莎",
          rawChampionName: "game_character_displayname_Kaisa",
          items: [{ itemID: 6672 }, { itemID: 3006 }],
        },
        {
          riotId: "AllyMonkey#TW2",
          team: "ORDER",
          championName: "悟空",
          rawChampionName: "game_character_displayname_MonkeyKing",
          items: [{ itemID: 6610 }],
        },
        {
          riotId: "AllyLux#TW2",
          team: "ORDER",
          championName: "拉克絲",
          // Missing rawChampionName -> must resolve via zh_TW name!
          items: [{ itemID: 6655 }],
        },
        {
          riotId: "EnemyMalph#TW2",
          team: "CHAOS",
          championName: "墨菲特",
          rawChampionName: "game_character_displayname_UnknownInternal",
          // Fallback to zh_TW championName when rawChampionName lookup fails!
          items: [{ itemID: 6657 }, { itemID: 4645 }],
        },
        {
          riotId: "EnemySoraka#TW2",
          team: "CHAOS",
          championName: "索拉卡",
          items: [{ itemID: 6617 }],
        },
      ],
    };

    const snapshot = parseLiveClientAllGameData(raw, staticData);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.gameMode).toBe("ARAM");
    expect(snapshot!.mapNumber).toBe(12);
    expect(snapshot!.gameTimeSec).toBe(485.5);

    expect(snapshot!.activePlayer).toEqual({
      championId: 145,
      team: "ORDER",
      ownedItemIds: [6672, 3006],
      currentGold: 1450,
    });

    expect(snapshot!.allies).toEqual([
      {
        championId: 62,
        purchasedItemIds: [6610],
        summonerName: "AllyMonkey#TW2",
        team: "ORDER",
      },
      {
        championId: 99,
        purchasedItemIds: [6655],
        summonerName: "AllyLux#TW2",
        team: "ORDER",
      },
    ]);

    expect(snapshot!.enemies).toEqual([
      {
        championId: 54,
        purchasedItemIds: [6657, 4645],
        summonerName: "EnemyMalph#TW2",
        team: "CHAOS",
      },
      {
        championId: 16,
        purchasedItemIds: [6617],
        summonerName: "EnemySoraka#TW2",
        team: "CHAOS",
      },
    ]);
  });

  it("parses ARAM: Mayhem (KIWI) live game with float currentGold and riotIdTagLine matching", () => {
    const raw = {
      gameData: { gameMode: "KIWI", mapNumber: 12, gameTime: 612.8 },
      activePlayer: {
        riotIdGameName: "MayhemHero",
        riotIdTagLine: "TW2",
        currentGold: 1842.75,
      },
      allPlayers: [
        {
          riotId: "MayhemHero#TW2",
          team: "CHAOS",
          championName: "凱莎",
          rawChampionName: "game_character_displayname_Kaisa",
          items: [{ itemID: 6672 }],
        },
        {
          riotId: "EnemyLux#TW2",
          team: "ORDER",
          championName: "拉克絲",
          items: [{ itemID: 6655 }],
        },
      ],
    };

    const snapshot = parseLiveClientAllGameData(raw, staticData);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.gameMode).toBe("KIWI");
    expect(snapshot!.activePlayer.championId).toBe(145);
    expect(snapshot!.activePlayer.currentGold).toBeCloseTo(1842.75);
    expect(snapshot!.enemies).toHaveLength(1);
  });
});

describe("LcuClient rune page capacity check & item set sync", () => {
  const samplePage: OpggRunePage = {
    primaryStyleId: 8000,
    subStyleId: 8100,
    primaryPerkIds: [8008, 9111, 9104, 8014],
    secondaryPerkIds: [8139, 8135],
    statModIds: [5005, 5008, 5001],
    pickRate: 0.45,
    winRate: 0.53,
  };

  it("refuses to delete user pages and returns error when editable rune pages are full", async () => {
    const calls: { method: string; endpoint: string }[] = [];
    const mockReq: LcuRequestFn = async <T>(
      method: "GET" | "POST" | "PUT" | "DELETE",
      endpoint: string
    ) => {
      calls.push({ method, endpoint });
      if (endpoint === "/lol-perks/v1/pages") {
        return {
          status: 200,
          data: [
            { id: 1, name: "Preset Precision", isEditable: false },
            { id: 2, name: "Preset Domination", isEditable: false },
            { id: 10, name: "玩家自訂1", isEditable: true },
            { id: 11, name: "玩家自訂2", isEditable: true },
          ] as unknown as T,
        };
      }
      if (endpoint === "/lol-perks/v1/inventory") {
        return {
          status: 200,
          data: { ownedPageCount: 2 } as unknown as T,
        };
      }
      return { status: 500, data: null as unknown as T };
    };

    const client = new LcuClient(
      { name: "LeagueClient", pid: 1, port: 1234, password: "pw", protocol: "https" },
      { requestFn: mockReq }
    );

    const res = await client.applyAramRunePage("[ARAM助手] 凱莎", samplePage);
    expect(res).toEqual({
      ok: false,
      messageZh: "符文頁已滿，請先騰出 1 個可編輯欄位後再套用",
    });
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("replaces existing [ARAM助手] page even when capacity is full and sends all 9 perks", async () => {
    const calls: { method: string; endpoint: string; body?: unknown }[] = [];
    const mockReq: LcuRequestFn = async <T>(
      method: "GET" | "POST" | "PUT" | "DELETE",
      endpoint: string,
      body?: unknown
    ) => {
      calls.push({ method, endpoint, body });
      if (method === "GET" && endpoint === "/lol-perks/v1/pages") {
        return {
          status: 200,
          data: [
            { id: 1, name: "Preset", isEditable: false },
            { id: 10, name: "玩家自訂1", isEditable: true },
            { id: 11, name: "[ARAM助手] 舊頁面", isEditable: true },
          ] as unknown as T,
        };
      }
      if (method === "GET" && endpoint === "/lol-perks/v1/inventory") {
        return { status: 200, data: { ownedPageCount: 2 } as unknown as T };
      }
      if (method === "DELETE" && endpoint === "/lol-perks/v1/pages/11") {
        return { status: 204, data: null as unknown as T };
      }
      if (method === "POST" && endpoint === "/lol-perks/v1/pages") {
        return { status: 200, data: { id: 12 } as unknown as T };
      }
      return { status: 500, data: null as unknown as T };
    };

    const client = new LcuClient(
      { name: "LeagueClient", pid: 1, port: 1234, password: "pw", protocol: "https" },
      { requestFn: mockReq }
    );

    const res = await client.applyAramRunePage("[ARAM助手] 凱莎", samplePage);
    expect(res.ok).toBe(true);
    expect(calls.find((c) => c.method === "DELETE")?.endpoint).toBe("/lol-perks/v1/pages/11");
    const postCall = calls.find((c) => c.method === "POST");
    expect(postCall?.body).toEqual({
      name: "[ARAM助手] 凱莎",
      primaryStyleId: 8000,
      subStyleId: 8100,
      selectedPerkIds: [8008, 9111, 9104, 8014, 8139, 8135, 5005, 5008, 5001],
      current: true,
      isActive: true,
    });
  });

  it("syncAramItemSet preserves existing user item sets during PUT", async () => {
    let putPayload: unknown = null;
    const mockReq: LcuRequestFn = async <T>(
      method: "GET" | "POST" | "PUT" | "DELETE",
      endpoint: string,
      body?: unknown
    ) => {
      if (method === "GET" && endpoint === "/lol-item-sets/v1/item-sets/777/sets") {
        return {
          status: 200,
          data: {
            accountId: 777,
            itemSets: [{ uid: "user-keep", title: "My Set", associatedMaps: [11], associatedChampions: [], blocks: [] }],
          } as unknown as T,
        };
      }
      if (method === "PUT" && endpoint === "/lol-item-sets/v1/item-sets/777/sets") {
        putPayload = body;
        return { status: 204, data: null as unknown as T };
      }
      return { status: 500, data: null as unknown as T };
    };

    const client = new LcuClient(
      { name: "LeagueClient", pid: 1, port: 1234, password: "pw", protocol: "https" },
      { requestFn: mockReq }
    );

    const res = await client.syncAramItemSet(777, {
      uid: ARAM_HELPER_ITEM_SET_UID,
      title: "[ARAM助手] 凱莎",
      associatedMaps: [12],
      associatedChampions: [145],
      blocks: [],
    });

    expect(res.ok).toBe(true);
    const written = putPayload as { itemSets: RiotItemSet[] };
    expect(written.itemSets.map((s) => s.uid)).toEqual(["user-keep", ARAM_HELPER_ITEM_SET_UID]);
  });
});
