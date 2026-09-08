import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES,
  FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES,
  poe2ScoutAdapter,
  poe2ScoutCurrencyCategoriesFromResponse,
  poe2ScoutUniqueCategoriesFromResponse,
} from "@/lib/sources/poe2scout";
import { getFetchRetries, getFetchTimeoutMs } from "@/lib/sources/http";
import { poe2DbAdapter } from "@/lib/sources/poe2db";
import { poeNinjaAdapter } from "@/lib/sources/poeNinja";
import { sourceRegistry } from "@/lib/sources/sourceRegistry";
import { DEFAULT_LEAGUE, DEFAULT_REALM } from "@/lib/types";

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(value: string, status: number): Response {
  return new Response(value, {
    status,
    headers: { "content-type": "text/plain" },
  });
}

beforeEach(() => {
  vi.stubEnv("POE2ARB_FETCH_TIMEOUT_MS", "1000");
  vi.stubEnv("POE2ARB_FETCH_RETRIES", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("source HTTP configuration", () => {
  it("bounds fetch timeout and retry overrides from env", () => {
    vi.stubEnv("POE2ARB_FETCH_TIMEOUT_MS", "8000");
    vi.stubEnv("POE2ARB_FETCH_RETRIES", "0");
    expect(getFetchTimeoutMs()).toBe(8000);
    expect(getFetchRetries(2)).toBe(0);

    vi.stubEnv("POE2ARB_FETCH_TIMEOUT_MS", "10");
    vi.stubEnv("POE2ARB_FETCH_RETRIES", "99");
    expect(getFetchTimeoutMs()).toBe(1000);
    expect(getFetchRetries(2)).toBe(5);

    vi.stubEnv("POE2ARB_FETCH_TIMEOUT_MS", "not-a-number");
    vi.stubEnv("POE2ARB_FETCH_RETRIES", "not-a-number");
    expect(getFetchTimeoutMs()).toBe(20000);
    expect(getFetchRetries(2)).toBe(2);
  });
});

describe("poe.ninja source adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the PoE2 exchange overview query contract and normalizes current currency rows", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = new URL(String(url));

      expect(`${href.origin}${href.pathname}`).toBe("https://poe.ninja/poe2/api/economy/exchange/current/overview");
      expect(href.searchParams.get("league")).toBe(DEFAULT_LEAGUE);
      expect(href.searchParams.get("type")).toBe("Currency");

      return jsonResponse({
        core: {
          primary: "divine",
          secondary: "exalted",
          rates: {
            exalted: 100,
            chaos: 10,
          },
        },
        items: [
          {
            id: "alch",
            name: "Orb of Alchemy",
            detailsId: "orb-of-alchemy",
            category: "Currency",
            image: "/gen/image/alch.png",
          },
          {
            id: "divine",
            name: "Divine Orb",
            detailsId: "divine-orb",
            category: "Currency",
          },
        ],
        lines: [
          {
            id: "alch",
            primaryValue: 0.025,
            volumePrimaryValue: 200,
            maxVolumeRate: 4,
          },
          {
            id: "divine",
            primaryValue: 1,
            volumePrimaryValue: 10,
          },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const health = await poeNinjaAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:00:00.000Z",
    });
    const result = await poeNinjaAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:00:00.000Z",
    });

    const alch = result.snapshots.find((snapshot) => snapshot.assetId === "orb-of-alchemy");
    expect(health).toMatchObject({
      sourceId: "poe_ninja",
      status: "ok",
      sampleItemCount: 2,
    });
    expect(result.health).toMatchObject({
      sourceId: "poe_ninja",
      status: "ok",
      sampleItemCount: 2,
    });
    expect(result.snapshots).toHaveLength(2);
    expect(result.rawSamples).toHaveLength(1);
    expect(alch).toMatchObject({
      assetName: "Orb of Alchemy",
      category: "currency",
      iconUrl: "https://poe.ninja/gen/image/alch.png",
      priceEx: 2.5,
      priceDiv: 0.025,
      priceChaos: 0.25,
      volume24h: 500,
      supply: 200,
    });
    expect(alch?.sourcePriceFields).toMatchObject({
      primaryValue: 0.025,
      volumePrimaryValue: 200,
      maxVolumeRate: 4,
    });
  });

  it("keeps poe.ninja degraded when the exchange overview query fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => textResponse("bad query", 400)));

    const result = await poeNinjaAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:00:00.000Z",
    });

    expect(result.health).toMatchObject({
      sourceId: "poe_ninja",
      status: "degraded",
      sampleItemCount: 0,
    });
    expect(result.snapshots).toHaveLength(0);
    expect(result.rawSamples).toHaveLength(1);
    expect(result.notes.join(" ")).toContain("poe.ninja exchange overview is unavailable");
  });

  it("normalizes poe.ninja string volumes and ignores malformed supply values", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({
      core: {
        rates: {
          exalted: "100",
          chaos: "10",
        },
      },
      items: [
        {
          id: "alch",
          name: "Orb of Alchemy",
          detailsId: "orb-of-alchemy",
          category: "Currency",
        },
        {
          id: "divine",
          name: "Divine Orb",
          detailsId: "divine-orb",
          category: "Currency",
        },
      ],
      lines: [
        {
          id: "alch",
          primaryValue: "0.025",
          count: "not-a-number",
          volumePrimaryValue: "200",
        },
        {
          id: "divine",
          primaryValue: "1",
          count: "bad",
          volumePrimaryValue: "-1",
        },
      ],
    })));

    const result = await poeNinjaAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:15:00.000Z",
    });

    const alch = result.snapshots.find((snapshot) => snapshot.assetId === "orb-of-alchemy");
    const divine = result.snapshots.find((snapshot) => snapshot.assetId === "divine-orb");
    expect(result.snapshots).toHaveLength(2);
    expect(alch).toMatchObject({
      priceEx: 2.5,
      priceChaos: 0.25,
      priceDiv: 0.025,
      supply: 200,
      volume24h: 500,
    });
    expect(divine?.supply).toBeUndefined();
    expect(divine?.volume24h).toBeUndefined();
    expect(divine?.confidence).toBe(0.35);
    expect(Number.isNaN(divine?.confidence)).toBe(false);
  });

  it("keeps poe.ninja validation degraded when lines is not an array", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({
      core: {
        rates: {
          exalted: 100,
        },
      },
      lines: { id: "alch", primaryValue: 0.025 },
      items: [],
    })));

    const health = await poeNinjaAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:30:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe_ninja",
      status: "degraded",
      sampleItemCount: 0,
      errorMessage: "Endpoint returned a non-array lines field.",
    });
  });

  it("treats a missing poe.ninja lines field as empty rather than malformed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ items: [] })));

    const health = await poeNinjaAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:35:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe_ninja",
      status: "degraded",
      sampleItemCount: 0,
      errorMessage: "Endpoint returned no lines.",
    });
  });

  it("keeps usable poe.ninja rows while degrading malformed collection fields", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({
      core: {
        rates: {
          exalted: 100,
          chaos: 10,
        },
      },
      items: { id: "alch", name: "Orb of Alchemy" },
      lines: [
        null,
        {
          id: "alch",
          name: "Orb of Alchemy",
          detailsId: "orb-of-alchemy",
          primaryValue: 0.025,
          volumePrimaryValue: 200,
        },
      ],
    })));

    const result = await poeNinjaAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T11:45:00.000Z",
    });

    expect(result.health).toMatchObject({
      sourceId: "poe_ninja",
      status: "degraded",
      sampleItemCount: 1,
    });
    expect(result.snapshots).toHaveLength(1);
    expect(result.snapshots[0]).toMatchObject({
      assetName: "Orb of Alchemy",
      assetId: "orb-of-alchemy",
      priceEx: 2.5,
    });
    expect(result.notes).toContain("poe.ninja exchange overview returned a non-array items field; item metadata lookup skipped.");
    expect(result.notes).toContain("poe.ninja exchange overview ignored 1 line rows that were not objects.");
  });
});

describe("source registry", () => {
  it("requests the current Scout API and refuses another league's exchange rates", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      expect(String(url)).toBe("https://api.poe2scout.com/poe2/Leagues");
      return jsonResponse([{ Value: "Another league", IsCurrent: true, DivinePrice: 999, ChaosDivinePrice: 99 }]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const context = { league: "Forbidden Rites", realm: DEFAULT_REALM, capturedAt: "2026-09-09T00:00:00.000Z" };
    const result = await poe2ScoutAdapter.refresh(context);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.poe2scout.com/poe2/Leagues");
    expect(result.health.status).toBe("down");
    expect(result.snapshots).toEqual([]);
    expect(result.exchangeEdges).toEqual([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("validates PoE2DB only when the reforging reference page contains expected evidence", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      "<html><h1>Reforging Bench</h1><p>Use 3 to 1 adjacent item families as a conservative reference.</p></html>",
      {
        status: 200,
        headers: { "content-type": "text/html" },
      },
    )));

    const health = await poe2DbAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T12:00:00.000Z",
    });
    const result = await poe2DbAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T12:00:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe2db",
      status: "ok",
      sampleItemCount: 1,
    });
    expect(result.health.status).toBe("ok");
    expect(result.rawSamples).toHaveLength(1);
    expect(result.notes.join(" ")).toContain("static recipe reference");
  });

  it("keeps PoE2DB degraded when an HTTP 200 page lacks reforging evidence", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      "<html><h1>Temporary edge page</h1><p>No reference content here.</p></html>",
      {
        status: 200,
        headers: { "content-type": "text/html" },
      },
    )));

    const health = await poe2DbAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T12:15:00.000Z",
    });
    const result = await poe2DbAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T12:15:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe2db",
      status: "degraded",
      sampleItemCount: 0,
      errorMessage: "PoE2DB reference page did not contain reforging bench evidence.",
    });
    expect(result.health).toMatchObject({
      sourceId: "poe2db",
      status: "degraded",
      sampleItemCount: 0,
      errorMessage: "PoE2DB reference page did not contain reforging bench evidence.",
    });
    expect(result.rawSamples).toHaveLength(1);
    expect(result.notes).toContain("PoE2DB reference page did not contain reforging bench evidence. Recipe rules remain conservative local hypotheses.");
  });

  it("keeps reference and optional official sources out of automatic collection by default", () => {
    const divineTendies = sourceRegistry.find((source) => source.id === "divine_tendies");
    const gggCx = sourceRegistry.find((source) => source.id === "ggg_cxapi");

    expect(divineTendies?.implemented).toBe(false);
    expect(divineTendies?.reliability).toBe("reference-only");
    expect(gggCx?.implemented).toBe(false);
    expect(gggCx?.requiresAuth).toBe(true);
  });

  it("discovers POE2Scout currency categories from the categories endpoint", () => {
    const categories = poe2ScoutCurrencyCategoriesFromResponse({
      CurrencyCategories: [
        { ApiId: "currency", Label: "Currency", Icon: "" },
        { ApiId: "ritual", Label: "Ritual Omens", Icon: "" },
        { ApiId: "uncutgems", Label: "Uncut Gems", Icon: "" },
        { ApiId: "lineagesupportgems", Label: "Lineage Support Gems", Icon: "" },
      ],
      UniqueCategories: [
        { ApiId: "weapon", Label: "Weapons", Icon: "" },
      ],
    });

    expect(categories).toEqual(["currency", "lineagesupportgems", "ritual", "uncutgems"]);
  });

  it("falls back to built-in POE2Scout currency categories when discovery is empty", () => {
    expect(poe2ScoutCurrencyCategoriesFromResponse({ CurrencyCategories: [] })).toEqual([...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES]);
  });

  it("falls back to built-in POE2Scout categories when discovery fields are not arrays", () => {
    expect(poe2ScoutCurrencyCategoriesFromResponse({
      CurrencyCategories: { ApiId: "currency", Label: "Currency", Icon: "" },
    } as unknown as Parameters<typeof poe2ScoutCurrencyCategoriesFromResponse>[0])).toEqual([...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES]);
    expect(poe2ScoutUniqueCategoriesFromResponse({
      UniqueCategories: { ApiId: "weapon", Label: "Weapons", Icon: "" },
    } as unknown as Parameters<typeof poe2ScoutUniqueCategoriesFromResponse>[0])).toEqual([...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES]);
  });

  it("discovers POE2Scout unique item categories separately from currency surfaces", () => {
    expect(poe2ScoutUniqueCategoriesFromResponse({
      CurrencyCategories: [
        { ApiId: "currency", Label: "Currency", Icon: "" },
      ],
      UniqueCategories: [
        { ApiId: "weapon", Label: "Weapons", Icon: "" },
        { ApiId: "armour", Label: "Armour", Icon: "" },
        { ApiId: "accessory", Label: "Accessories", Icon: "" },
      ],
    })).toEqual(["accessory", "armour", "weapon"]);
  });

  it("falls back to built-in POE2Scout unique categories when discovery is empty", () => {
    expect(poe2ScoutUniqueCategoriesFromResponse({ UniqueCategories: [] })).toEqual([...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES]);
  });

  it("normalizes POE2Scout refresh fixture shapes into full market state rows", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
            { ApiId: "runes", Label: "Runes", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              IconUrl: "https://cdn.example/exalted.png",
              CurrentPrice: 1,
              CurrentQuantity: 120,
              ItemMetadata: {
                base_type: "Exalted Orb",
                max_stack_size: 20,
              },
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: 1, Quantity: 120 },
              ],
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=runes")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 2,
              ItemId: 20,
              CurrencyCategoryId: 200,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: "2.5",
              CurrentQuantity: "40",
              ItemMetadata: {
                base_type: "Storm Rune",
                icon: "https://cdn.example/storm-rune.png",
                stack_size: 1,
                max_stack_size: 10,
                effect: ["Adds lightning pressure"],
              },
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: "2.25", Quantity: 32 },
                { Time: "2026-06-09T01:00:00.000Z", Price: "2.5", Quantity: 40 },
              ],
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              IconUrl: null,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              IsChanceable: true,
              CurrentPrice: "18",
              CurrentQuantity: "3",
              ItemMetadata: {
                base_type: "Claw",
                icon: "https://cdn.example/fixture-fang.png",
              },
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: 17, Quantity: 2 },
              ],
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([
          {
            Volume: "250",
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 2,
              ItemId: 20,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: 2.5,
              ItemMetadata: {
                base_type: "Storm Rune",
                icon: "https://cdn.example/storm-rune.png",
              },
            },
            CurrencyOneData: {
              RelativePrice: "1",
              HighestStock: 300,
            },
            CurrencyTwoData: {
              RelativePrice: "2.5",
              HighestStock: 80,
            },
          },
        ]);
      }

      throw new Error(`Unexpected POE2Scout fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T02:00:00.000Z",
    });
    const stormRune = result.snapshots.find((snapshot) => snapshot.assetId === "storm-rune");
    const unique = result.snapshots.find((snapshot) => snapshot.assetId === "unique-3000");

    expect(result.health.status).toBe("ok");
    expect(result.snapshots).toHaveLength(3);
    expect(result.exchangeEdges).toHaveLength(2);
    expect(result.rawSamples).toHaveLength(6);
    expect(stormRune).toMatchObject({
      assetName: "Storm Rune",
      category: "runes",
      subcategory: "Storm Rune",
      iconUrl: "https://cdn.example/storm-rune.png",
      priceEx: 2.5,
      priceDiv: 0.025,
      priceChaos: 3.75,
      supply: 40,
    });
    expect(stormRune?.metadata).toMatchObject({
      kind: "currency",
      baseType: "Storm Rune",
      maxStackSize: 10,
      metadataIconUrl: "https://cdn.example/storm-rune.png",
    });
    expect(stormRune?.history).toEqual([
      { time: "2026-06-09T00:00:00.000Z", priceEx: 2.25, quantity: 32 },
      { time: "2026-06-09T01:00:00.000Z", priceEx: 2.5, quantity: 40 },
    ]);
    expect(unique).toMatchObject({
      assetName: "Fixture Fang",
      category: "weapon",
      subcategory: "Claw",
      iconUrl: "https://cdn.example/fixture-fang.png",
      priceEx: 18,
      supply: 3,
    });
    expect(unique?.metadata).toMatchObject({
      kind: "unique",
      uniqueItemId: 300,
      isChanceable: true,
      metadataIconUrl: "https://cdn.example/fixture-fang.png",
    });
    expect(unique?.metadata).not.toHaveProperty("sourceIconUrl");
    expect(result.exchangeEdges.map((edge) => `${edge.fromAssetId}->${edge.toAssetId}`).sort()).toEqual([
      "exalted-orb->storm-rune",
      "storm-rune->exalted-orb",
    ]);
    expect(result.exchangeEdges.every((edge) => edge.volumeEx === 250 && edge.stock === 300)).toBe(true);
  });

  it("keeps all POE2Scout snapshot pairs instead of truncating to the highest-liquidity subset", async () => {
    const currencyItem = (index: number, side: "from" | "to") => ({
      CurrencyItemId: index * 10 + (side === "from" ? 1 : 2),
      ItemId: index * 10 + (side === "from" ? 1 : 2),
      CurrencyCategoryId: 100,
      ApiId: `${side}-${index}`,
      Text: `${side} ${index}`,
      CategoryApiId: "currency",
      CurrentPrice: side === "from" ? 1 : 2,
      CurrentQuantity: 10,
    });
    const pairs = [
      ...Array.from({ length: 700 }, (_, index) => ({
        Volume: String(1000 - index),
        CurrencyOne: currencyItem(index, "from"),
        CurrencyTwo: currencyItem(index, "to"),
        CurrencyOneData: { RelativePrice: "1", VolumeTraded: 10, HighestStock: 20 },
        CurrencyTwoData: { RelativePrice: "2", VolumeTraded: 10, HighestStock: 20 },
      })),
      {
        Volume: "1",
        CurrencyOne: currencyItem(700, "from"),
        CurrencyTwo: currencyItem(700, "to"),
        CurrencyOneData: { RelativePrice: "1", VolumeTraded: 1, HighestStock: 1 },
        CurrencyTwoData: { RelativePrice: "2", VolumeTraded: 1, HighestStock: 1 },
      },
    ];
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 1,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: 1, Quantity: 120 },
              ],
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 0,
          Items: [],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse(pairs);
      }

      throw new Error(`Unexpected POE2Scout full pair fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T02:30:00.000Z",
    });

    expect(result.exchangeEdges).toHaveLength(pairs.length * 2);
    expect(result.exchangeEdges.map((edge) => `${edge.fromAssetId}->${edge.toAssetId}`)).toEqual(expect.arrayContaining([
      "from-700->to-700",
      "to-700->from-700",
    ]));
  });

  it("keeps POE2Scout refresh degraded but usable when discovery and pair endpoints fail", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return textResponse("category discovery unavailable", 404);
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: 1, Quantity: 120 },
              ],
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 0,
          Items: [],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 0,
          Items: [],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return textResponse("snapshot pairs unavailable", 400);
      }

      throw new Error(`Unexpected POE2Scout degraded fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T03:00:00.000Z",
    });
    const fetchedFallbackCategories = new Set(
      fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes("/Currencies/ByCategory"))
        .map((url) => new URL(url).searchParams.get("Category")),
    );
    const fetchedFallbackUniqueCategories = new Set(
      fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes("/Uniques/ByCategory"))
        .map((url) => new URL(url).searchParams.get("Category")),
    );

    expect(result.health).toMatchObject({
      sourceId: "poe2scout",
      status: "degraded",
      sampleItemCount: 1,
    });
    expect(result.snapshots).toHaveLength(1);
    expect(result.snapshots[0]).toMatchObject({
      assetId: "exalted-orb",
      assetName: "Exalted Orb",
      priceEx: 1,
    });
    expect(result.exchangeEdges).toHaveLength(0);
    expect(result.notes.join(" ")).toContain(`falling back to ${FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES.length} built-in currency categories and ${FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES.length} built-in unique categories`);
    expect(result.notes.join(" ")).toContain("snapshot pairs failed");
    expect(fetchedFallbackCategories).toEqual(new Set(FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES));
    expect(fetchedFallbackUniqueCategories).toEqual(new Set(FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES));
    expect(result.rawSamples).toHaveLength(2 + FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES.length + FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES.length + 1);
    expect(result.rawSamples.some((sample) => sample.excerpt.includes("HTTP 404"))).toBe(true);
    expect(result.rawSamples.some((sample) => sample.excerpt.includes("HTTP 400"))).toBe(true);
  });

  it("keeps paginated POE2Scout category data when later category pages fail", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
            { ApiId: "runes", Label: "Runes", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency") && href.includes("Page=1")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 2,
          Total: 2,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency") && href.includes("Page=2")) {
        return jsonResponse({
          CurrentPage: 2,
          Pages: 2,
          Total: 2,
          Items: [
            {
              CurrencyItemId: 2,
              ItemId: 20,
              CurrencyCategoryId: 100,
              ApiId: "divine-orb",
              Text: "Divine Orb",
              CategoryApiId: "currency",
              CurrentPrice: 100,
              CurrentQuantity: 24,
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=runes")) {
        return textResponse("rune page unavailable", 503);
      }

      if (href.includes("/Uniques/ByCategory") && href.includes("Page=1")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 2,
          Total: 2,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: 18,
              CurrentQuantity: 3,
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory") && href.includes("Page=2")) {
        return textResponse("unique page unavailable", 500);
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([]);
      }

      throw new Error(`Unexpected POE2Scout pagination fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T04:00:00.000Z",
    });
    const fetchedUrls = fetchMock.mock.calls.map(([url]) => String(url));

    expect(result.health.status).toBe("degraded");
    expect(result.snapshots.map((snapshot) => snapshot.assetId).sort()).toEqual([
      "divine-orb",
      "exalted-orb",
      "unique-3000",
    ]);
    expect(result.exchangeEdges).toHaveLength(0);
    expect(result.rawSamples).toHaveLength(8);
    expect(fetchedUrls.some((url) => url.includes("Category=currency") && url.includes("Page=2"))).toBe(true);
    expect(fetchedUrls.some((url) => url.includes("/Uniques/ByCategory") && url.includes("Page=2"))).toBe(true);
    expect(result.notes.join(" ")).toContain("category runes page 1 failed");
    expect(result.notes.join(" ")).toContain("unique category weapon page 2 failed");
    expect(result.rawSamples.some((sample) => sample.excerpt.includes("HTTP 503"))).toBe(true);
    expect(result.rawSamples.some((sample) => sample.excerpt.includes("HTTP 500"))).toBe(true);
  });

  it("reports POE2Scout category discovery drift without dropping usable categories", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
            { ApiId: "currency", Label: "Currency duplicate", Icon: "" },
            { ApiId: " ", Label: "Blank category", Icon: "" },
            { ApiId: "lineagesupportgems", Label: "Lineage Support Gems", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
            { ApiId: "weapon", Label: "Weapons duplicate", Icon: "" },
            { ApiId: "", Label: "Blank unique", Icon: "" },
            { ApiId: "accessory", Label: "Accessories", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=lineagesupportgems")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 9,
              ItemId: 90,
              CurrencyCategoryId: 900,
              ApiId: "uncut-skill-gem",
              Text: "Uncut Skill Gem",
              CategoryApiId: "lineagesupportgems",
              CurrentPrice: 4,
              CurrentQuantity: 20,
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory") && href.includes("Category=accessory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 0,
          Items: [],
        });
      }

      if (href.includes("/Uniques/ByCategory") && href.includes("Category=weapon")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: 18,
              CurrentQuantity: 3,
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([]);
      }

      throw new Error(`Unexpected POE2Scout category drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T06:00:00.000Z",
    });
    const fetchedCurrencyCategories = new Set(
      fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes("/Currencies/ByCategory"))
        .map((url) => new URL(url).searchParams.get("Category")),
    );
    const fetchedUniqueCategories = new Set(
      fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes("/Uniques/ByCategory"))
        .map((url) => new URL(url).searchParams.get("Category")),
    );

    expect(result.health.status).toBe("degraded");
    expect(result.snapshots.map((snapshot) => snapshot.assetId).sort()).toEqual([
      "exalted-orb",
      "uncut-skill-gem",
      "unique-3000",
    ]);
    expect(fetchedCurrencyCategories).toEqual(new Set(["currency", "lineagesupportgems"]));
    expect(fetchedUniqueCategories).toEqual(new Set(["accessory", "weapon"]));
    expect(result.notes).toContain("POE2 Scout ignored 1 currency category rows without usable ApiId values.");
    expect(result.notes).toContain("POE2 Scout collapsed 1 duplicate currency category ApiId values.");
    expect(result.notes).toContain("POE2 Scout ignored 1 unique category rows without usable ApiId values.");
    expect(result.notes).toContain("POE2 Scout collapsed 1 duplicate unique category ApiId values.");
  });

  it("keeps POE2Scout refresh degraded when collection fields drift away from arrays", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
            { ApiId: "runes", Label: "Runes", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=currency")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            null,
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
            },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory") && href.includes("Category=runes")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: { ApiId: "storm-rune", Text: "Storm Rune" },
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: { UniqueItemId: 300, Name: "Fixture Fang" },
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse({
          CurrencyOne: { ApiId: "exalted-orb" },
          CurrencyTwo: { ApiId: "storm-rune" },
        });
      }

      throw new Error(`Unexpected POE2Scout array drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T06:30:00.000Z",
    });

    expect(result.health.status).toBe("degraded");
    expect(result.snapshots.map((snapshot) => snapshot.assetId)).toEqual(["exalted-orb"]);
    expect(result.exchangeEdges).toHaveLength(0);
    expect(result.notes).toContain("POE2 Scout skipped 1 currency items with missing or non-positive prices.");
    expect(result.notes).toContain("POE2 Scout category runes page 1 returned a non-array Items field; skipped page.");
    expect(result.notes).toContain("POE2 Scout unique category weapon page 1 returned a non-array Items field; skipped page.");
    expect(result.notes).toContain("POE2 Scout snapshot pairs endpoint returned a non-array response; skipped exchange pairs.");
  });

  it("keeps POE2Scout validation degraded when the probe category Items field is not an array", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: { ApiId: "exalted-orb", Text: "Exalted Orb" },
        });
      }

      throw new Error(`Unexpected POE2Scout validation drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const health = await poe2ScoutAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T06:45:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe2scout",
      status: "degraded",
      sampleItemCount: 1,
      errorMessage: "Category endpoint returned a non-array Items field.",
    });
  });

  it("keeps POE2Scout validation degraded when SnapshotPairs is not an array", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse({
          CurrencyOne: { ApiId: "exalted-orb" },
          CurrencyTwo: { ApiId: "storm-rune" },
        });
      }

      throw new Error(`Unexpected POE2Scout validation pair fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const health = await poe2ScoutAdapter.validate({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T06:50:00.000Z",
    });

    expect(health).toMatchObject({
      sourceId: "poe2scout",
      status: "degraded",
      sampleItemCount: 2,
      endpoint: expect.stringContaining("/SnapshotPairs"),
      errorMessage: "SnapshotPairs endpoint returned a non-array response.",
    });
  });

  it("reports POE2Scout history field drift without dropping valid history points", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
              PriceLogs: [
                { Time: "2026-06-09T00:00:00.000Z", Price: "1.25", Quantity: "32" },
                { Time: "2026-06-09T01:00:00.000Z", Price: 1.5, Quantity: "not-a-number" },
                null,
                "not-a-history-object",
                { Price: 1.75, Quantity: 20 },
                { Time: "2026-06-09T02:00:00.000Z", Price: 0, Quantity: 20 },
                { Time: "not-a-date", Price: 2, Quantity: 20 },
              ],
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: 18,
              CurrentQuantity: 3,
              PriceLogs: { Time: "2026-06-09T00:00:00.000Z", Price: 18, Quantity: 3 },
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([]);
      }

      throw new Error(`Unexpected POE2Scout history drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T07:00:00.000Z",
    });
    const currency = result.snapshots.find((snapshot) => snapshot.assetId === "exalted-orb");
    const unique = result.snapshots.find((snapshot) => snapshot.assetId === "unique-3000");

    expect(result.health.status).toBe("degraded");
    expect(currency?.history).toEqual([
      { time: "2026-06-09T00:00:00.000Z", priceEx: 1.25, quantity: 32 },
      { time: "2026-06-09T01:00:00.000Z", priceEx: 1.5, quantity: undefined },
    ]);
    expect(unique?.history).toBeUndefined();
    expect(result.notes).toContain("POE2 Scout skipped 6 history points with missing times, invalid times, or non-positive prices.");
  });

  it("reports POE2Scout metadata field drift without dropping usable metadata", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              IconUrl: 123,
              CurrentPrice: 1,
              CurrentQuantity: 120,
              ItemMetadata: {
                name: "",
                base_type: " ",
                icon: 42,
                stack_size: "5",
                max_stack_size: "bad",
                description: 99,
                effect: ["Valid effect", "", 42],
              },
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              IconUrl: " ",
              Text: "Fixture Staff",
              Name: "Fixture Staff",
              CategoryApiId: "weapon",
              Type: " ",
              CurrentPrice: 18,
              CurrentQuantity: 3,
              ItemMetadata: {
                name: "Fixture Metadata Staff",
                base_type: "Staff",
                icon: "https://cdn.example/fixture-staff.png",
                stack_size: -1,
                max_stack_size: "10",
                description: "Kept description",
                effect: "not-an-array",
              },
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([]);
      }

      throw new Error(`Unexpected POE2Scout metadata drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T08:00:00.000Z",
    });
    const currency = result.snapshots.find((snapshot) => snapshot.assetId === "exalted-orb");
    const unique = result.snapshots.find((snapshot) => snapshot.assetId === "unique-3000");

    expect(result.health.status).toBe("degraded");
    expect(currency).toMatchObject({
      assetName: "Exalted Orb",
      iconUrl: undefined,
      subcategory: undefined,
    });
    expect(currency?.metadata).toMatchObject({
      kind: "currency",
      stackSize: 5,
      effects: ["Valid effect"],
    });
    expect(currency?.metadata).not.toHaveProperty("metadataName");
    expect(currency?.metadata).not.toHaveProperty("baseType");
    expect(currency?.metadata).not.toHaveProperty("metadataIconUrl");
    expect(currency?.metadata).not.toHaveProperty("maxStackSize");
    expect(unique).toMatchObject({
      assetName: "Fixture Staff",
      iconUrl: "https://cdn.example/fixture-staff.png",
      subcategory: "Staff",
    });
    expect(unique?.metadata).toMatchObject({
      kind: "unique",
      metadataName: "Fixture Metadata Staff",
      baseType: "Staff",
      maxStackSize: 10,
      description: "Kept description",
      metadataIconUrl: "https://cdn.example/fixture-staff.png",
    });
    expect(unique?.metadata).not.toHaveProperty("stackSize");
    expect(unique?.metadata).not.toHaveProperty("effects");
    expect(result.notes).toContain("POE2 Scout ignored 8 item metadata fields with unusable icon, text, stack size, or effect values.");
  });

  it("reports POE2Scout quantity and liquidity drift without poisoning confidence", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: -5,
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: 18,
              CurrentQuantity: "not-a-number",
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([
          {
            Volume: "-10",
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 4,
              ItemId: 40,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: 2.5,
            },
            CurrencyOneData: {
              RelativePrice: "1",
              HighestStock: "bad-stock",
            },
            CurrencyTwoData: {
              RelativePrice: "2.5",
              HighestStock: "25",
            },
          },
        ]);
      }

      throw new Error(`Unexpected POE2Scout quantity drift fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T09:00:00.000Z",
    });
    const currency = result.snapshots.find((snapshot) => snapshot.assetId === "exalted-orb");
    const unique = result.snapshots.find((snapshot) => snapshot.assetId === "unique-3000");

    expect(result.health.status).toBe("degraded");
    expect(currency).toMatchObject({
      volume24h: undefined,
      supply: undefined,
      demand: undefined,
      confidence: 0.28,
    });
    expect(unique).toMatchObject({
      volume24h: undefined,
      supply: undefined,
      demand: undefined,
      confidence: 0.22,
    });
    expect(result.exchangeEdges).toHaveLength(2);
    expect(result.exchangeEdges.every((edge) => Number.isFinite(edge.confidence))).toBe(true);
    expect(result.exchangeEdges.every((edge) => edge.volumeEx === undefined && edge.stock === 25)).toBe(true);
    expect(result.notes).toContain("POE2 Scout ignored 2 item quantity fields with invalid or negative current quantity values.");
    expect(result.notes).toContain("POE2 Scout ignored 2 exchange liquidity fields with invalid or negative volume or stock values.");
  });

  it("uses POE2Scout side volume traded when pair volume is missing", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 1,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 20,
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 0,
          Items: [],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([
          {
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 4,
              ItemId: 40,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: 2.5,
            },
            CurrencyOneData: {
              RelativePrice: "1",
              VolumeTraded: "12",
              HighestStock: "18",
            },
            CurrencyTwoData: {
              RelativePrice: "2.5",
              VolumeTraded: "bad-volume",
              HighestStock: "30",
            },
          },
        ]);
      }

      throw new Error(`Unexpected POE2Scout volume traded fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T10:00:00.000Z",
    });

    expect(result.health.status).toBe("degraded");
    expect(result.exchangeEdges).toHaveLength(2);
    expect(result.exchangeEdges.every((edge) => edge.volumeEx === 12 && edge.stock === 30)).toBe(true);
    expect(result.exchangeEdges.every((edge) => Number.isFinite(edge.confidence))).toBe(true);
    expect(result.notes).toContain("POE2 Scout ignored 1 exchange liquidity fields with invalid or negative volume or stock values.");
  });

  it("reports invalid POE2Scout price rows and malformed snapshot pairs without dropping valid rows", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);

      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([
          {
            Value: DEFAULT_LEAGUE,
            IsCurrent: true,
            DivinePrice: 100,
            ChaosDivinePrice: 150,
          },
        ]);
      }

      if (href.includes("/Items/Categories")) {
        return jsonResponse({
          CurrencyCategories: [
            { ApiId: "currency", Label: "Currency", Icon: "" },
          ],
          UniqueCategories: [
            { ApiId: "weapon", Label: "Weapons", Icon: "" },
          ],
        });
      }

      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 3,
          Items: [
            {
              CurrencyItemId: 1,
              ItemId: 10,
              CurrencyCategoryId: 100,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
              CurrentQuantity: 120,
            },
            {
              CurrencyItemId: 2,
              ItemId: 20,
              CurrencyCategoryId: 100,
              ApiId: "zero-price",
              Text: "Zero Price",
              CategoryApiId: "currency",
              CurrentPrice: 0,
              CurrentQuantity: 5,
            },
            {
              CurrencyItemId: 3,
              ItemId: 30,
              CurrencyCategoryId: 100,
              ApiId: "missing-price",
              Text: "Missing Price",
              CategoryApiId: "currency",
              CurrentQuantity: 8,
            },
          ],
        });
      }

      if (href.includes("/Uniques/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 2,
          Items: [
            {
              UniqueItemId: 300,
              ItemId: 3000,
              Text: "Fixture Fang",
              Name: "Fixture Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: 18,
              CurrentQuantity: 3,
            },
            {
              UniqueItemId: 301,
              ItemId: 3001,
              Text: "Broken Fang",
              Name: "Broken Fang",
              CategoryApiId: "weapon",
              Type: "Claw",
              CurrentPrice: -1,
              CurrentQuantity: 3,
            },
          ],
        });
      }

      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([
          {
            Volume: "250",
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 4,
              ItemId: 40,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: 2.5,
            },
            CurrencyOneData: {
              RelativePrice: "1",
              HighestStock: 300,
            },
            CurrencyTwoData: {
              RelativePrice: "2.5",
              HighestStock: 80,
            },
          },
          {
            Volume: "125",
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 4,
              ItemId: 40,
              ApiId: "storm-rune",
              Text: "Storm Rune",
              CategoryApiId: "runes",
              CurrentPrice: 2.5,
            },
            CurrencyOneData: {
              RelativePrice: "1",
              HighestStock: 50,
            },
            CurrencyTwoData: {
              RelativePrice: "2.5",
              HighestStock: 30,
            },
          },
          {
            Volume: "10",
            CurrencyOne: {
              CurrencyItemId: 1,
              ItemId: 10,
              ApiId: "exalted-orb",
              Text: "Exalted Orb",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyTwo: {
              CurrencyItemId: 5,
              ItemId: 50,
              ApiId: "bad-rate",
              Text: "Bad Rate",
              CategoryApiId: "currency",
              CurrentPrice: 1,
            },
            CurrencyOneData: {
              RelativePrice: "1",
            },
            CurrencyTwoData: {
              RelativePrice: "0",
            },
          },
        ]);
      }

      throw new Error(`Unexpected POE2Scout malformed fixture URL: ${href}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-06-09T05:00:00.000Z",
    });

    expect(result.health.status).toBe("degraded");
    expect(result.snapshots.map((snapshot) => snapshot.assetId).sort()).toEqual([
      "exalted-orb",
      "unique-3000",
    ]);
    expect(result.exchangeEdges.map((edge) => `${edge.fromAssetId}->${edge.toAssetId}`).sort()).toEqual([
      "exalted-orb->storm-rune",
      "storm-rune->exalted-orb",
    ]);
    expect(result.exchangeEdges.reduce((product, edge) => product * edge.rate, 1)).toBeCloseTo(0.995 ** 2, 10);
    expect(result.exchangeEdges.every((edge) => edge.volumeEx === 250)).toBe(true);
    expect(result.rawSamples).toHaveLength(5);
    expect(result.notes).toContain("POE2 Scout skipped 2 currency items with missing or non-positive prices.");
    expect(result.notes).toContain("POE2 Scout skipped 1 unique items with missing or non-positive prices.");
    expect(result.notes).toContain("POE2 Scout skipped 1 snapshot pair rate fields with missing, blank, invalid, or non-positive relative prices.");
    expect(result.notes).toContain("POE2 Scout collapsed 2 duplicate directed exchange edges after selecting the strongest liquidity candidate.");
    expect(result.notes).toContain("POE2 Scout skipped 1 snapshot pairs with missing currencies or invalid relative prices.");
  });
});
