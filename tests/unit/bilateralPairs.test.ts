import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exchangePairRowsFromState } from "@/lib/db/marketRows";
import { pullMarketStateWithClient } from "@/lib/db/postgresPull";
import type { Queryable } from "@/lib/db/migrations";
import { poe2ScoutAdapter } from "@/lib/sources/poe2scout";
import { DEFAULT_LEAGUE, DEFAULT_REALM, type MarketState } from "@/lib/types";

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("Bilateral exchange pair volume/stock preservation", () => {
  beforeEach(() => {
    vi.stubEnv("POE2ARB_FETCH_TIMEOUT_MS", "1000");
    vi.stubEnv("POE2ARB_FETCH_RETRIES", "0");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("captures directional from/to VolumeTraded and HighestStock from poe2scout SnapshotPairs without breaking legacy fields", async () => {
    const fetchMock = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const href = String(url);
      if (href.endsWith("/poe2/Leagues")) {
        return jsonResponse([{ Value: DEFAULT_LEAGUE, IsCurrent: true, DivinePrice: 200, ChaosDivinePrice: 15 }]);
      }
      if (href.includes("/Items/Categories")) {
        return jsonResponse({ CurrencyCategories: [{ ApiId: "currency", Label: "Currency", Icon: "" }], UniqueCategories: [] });
      }
      if (href.includes("/Currencies/ByCategory")) {
        return jsonResponse({
          CurrentPage: 1,
          Pages: 1,
          Total: 2,
          Items: [
            { CurrencyItemId: 1, ItemId: 287, ApiId: "chaos", Text: "Chaos Orb", CategoryApiId: "currency", CurrentPrice: 13.5, CurrentQuantity: 500 },
            { CurrencyItemId: 2, ItemId: 291, ApiId: "divine", Text: "Divine Orb", CategoryApiId: "currency", CurrentPrice: 200, CurrentQuantity: 100 },
          ],
        });
      }
      if (href.includes("/SnapshotPairs")) {
        return jsonResponse([
          {
            Volume: 9999,
            CurrencyOne: { CurrencyItemId: 1, ItemId: 287, ApiId: "chaos", Text: "Chaos Orb", CategoryApiId: "currency" },
            CurrencyTwo: { CurrencyItemId: 2, ItemId: 291, ApiId: "divine", Text: "Divine Orb", CategoryApiId: "currency" },
            CurrencyOneData: { RelativePrice: "13.5", VolumeTraded: 4200, HighestStock: 850 },
            CurrencyTwoData: { RelativePrice: "200", VolumeTraded: 120, HighestStock: 45 },
          },
        ]);
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await poe2ScoutAdapter.refresh({
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      capturedAt: "2026-09-09T12:00:00.000Z",
    });

    const fwd = res.exchangeEdges.find((e) => e.fromAssetId === "chaos" && e.toAssetId === "divine");
    const rev = res.exchangeEdges.find((e) => e.fromAssetId === "divine" && e.toAssetId === "chaos");
    expect(fwd).toBeDefined();
    expect(rev).toBeDefined();

    expect(fwd?.volumeEx).toBe(9999);
    expect(fwd?.stock).toBe(850);
    expect(fwd?.fromVolumeTraded).toBe(4200);
    expect(fwd?.toVolumeTraded).toBe(120);
    expect(fwd?.fromHighestStock).toBe(850);
    expect(fwd?.toHighestStock).toBe(45);

    expect(rev?.fromVolumeTraded).toBe(120);
    expect(rev?.toVolumeTraded).toBe(4200);
    expect(rev?.fromHighestStock).toBe(45);
    expect(rev?.toHighestStock).toBe(850);

    // Verify Postgres marketRows serialization and postgresPull round-trip
    const state: MarketState = {
      refreshedAt: "2026-09-09T12:00:00.000Z",
      league: DEFAULT_LEAGUE,
      realm: DEFAULT_REALM,
      sourceHealth: [res.health],
      snapshots: res.snapshots,
      exchangeEdges: res.exchangeEdges,
      recipes: [],
      rawSamples: [],
      notes: [],
    };
    const pairRows = exchangePairRowsFromState(state);
    const fwdRow = pairRows.find((r) => r.fromAssetId === "chaos" && r.toAssetId === "divine");
    expect(fwdRow?.rawJson).toMatchObject({
      fromVolumeTraded: 4200,
      toVolumeTraded: 120,
      fromHighestStock: 850,
      toHighestStock: 45,
    });

    const fakeClient: Queryable = {
      async query<T = Record<string, unknown>>(sql: string): Promise<{ rows: T[]; rowCount: number | null }> {
        if (sql.includes("max(snapshot_hour)")) {
          return { rows: [{ latest_snapshot_hour: "2026-09-09T12:00:00.000Z" }] as T[], rowCount: 1 };
        }
        if (sql.includes("FROM market_snapshots_hourly")) {
          return {
            rows: [
              {
                source_id: "poe2scout",
                league: DEFAULT_LEAGUE,
                realm: DEFAULT_REALM,
                asset_id: "chaos",
                asset_name: "Chaos Orb",
                category: "currency",
                subcategory: null,
                icon_url: null,
                asset_metadata: {},
                captured_at: "2026-09-09T12:00:00.000Z",
                price_ex: 13.5,
                price_div: 0.0675,
                price_chaos: 1,
                volume: 6750,
                stock: 500,
                demand: 350,
                confidence: 0.9,
                raw_json: {},
              },
            ] as T[],
            rowCount: 1,
          };
        }
        if (sql.includes("FROM exchange_pairs_hourly")) {
          return {
            rows: [
              {
                source_id: "poe2scout",
                league: DEFAULT_LEAGUE,
                realm: DEFAULT_REALM,
                from_asset_id: "chaos",
                to_asset_id: "divine",
                from_asset_name: "Chaos Orb",
                to_asset_name: "Divine Orb",
                from_category: "currency",
                to_category: "currency",
                from_subcategory: null,
                to_subcategory: null,
                from_icon_url: null,
                to_icon_url: null,
                from_metadata: {},
                to_metadata: {},
                captured_at: "2026-09-09T12:00:00.000Z",
                rate: 0.067,
                volume: 9999,
                stock: 850,
                gold_cost: null,
                confidence: 0.9,
                raw_json: fwdRow?.rawJson ?? {},
              },
            ] as T[],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const pulled = await pullMarketStateWithClient(fakeClient, { league: DEFAULT_LEAGUE, realm: DEFAULT_REALM });
    expect(pulled.exchangeEdges[0]).toMatchObject({
      fromVolumeTraded: 4200,
      toVolumeTraded: 120,
      fromHighestStock: 850,
      toHighestStock: 45,
    });
  });
});
