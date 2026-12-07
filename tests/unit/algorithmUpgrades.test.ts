import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { summarizeMarketAssets } from "@/lib/market/browser";
import { computePriceFeatures } from "@/lib/prediction/features";
import { scorePrediction } from "@/lib/prediction/score";
import { detectMarketRegime } from "@/lib/quant/signals";
import { runBacktest } from "@/lib/simulation/backtest";
import { buildExchangeGraph, buildReferencePriceMap } from "@/lib/strategies/graph/buildExchangeGraph";
import { findSimpleCycles } from "@/lib/strategies/graph/cycleSearch";
import { compareRankedStrategies } from "@/lib/strategies/ranking";
import { scanTriangularAndMultiHop } from "@/lib/strategies/triangularArbitrage";
import type { ExchangeRateEdge, MarketSnapshot, MarketState } from "@/lib/types";

function makeSnapshot(assetId: string, assetName: string, prices: number[], confidence = 0.85): MarketSnapshot {
  const capturedAt = fixtureMarketState.refreshedAt;
  const priceEx = prices[prices.length - 1];
  return {
    sourceId: "poe2scout",
    league: fixtureMarketState.league,
    realm: fixtureMarketState.realm,
    capturedAt,
    assetId,
    assetName,
    category: "currency",
    priceEx,
    volume24h: 10_000,
    supply: 500,
    demand: 400,
    confidence,
    sourcePriceFields: { CurrentPrice: priceEx },
    history: prices.map((price, index) => ({
      time: new Date(Date.parse(capturedAt) - (prices.length - index) * 60 * 60 * 1000).toISOString(),
      priceEx: price,
      quantity: 500,
    })),
  };
}

describe("algorithmic upgrades", () => {
  it("filters unit-inverted ghost edges against canonical snapshot reference prices", () => {
    const snapshots = [
      makeSnapshot("exalted", "Exalted Orb", [1, 1]),
      makeSnapshot("divine", "Divine Orb", [200, 200]),
      makeSnapshot("soul-core", "Soul Core", [5, 5]),
    ];
    const ghostEdge: ExchangeRateEdge = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt: fixtureMarketState.refreshedAt,
      fromAssetId: "soul-core",
      fromAssetName: "Soul Core",
      toAssetId: "divine",
      toAssetName: "Divine Orb",
      // Inverted API pair claims 1 Soul Core (5 Ex) = 40 Divine (8,000 Ex) -> 1,600x off canonical prices.
      rate: 40,
      fromPriceEx: 200,
      toPriceEx: 5,
      volumeEx: 50_000,
      confidence: 0.9,
    };
    const validEdge: ExchangeRateEdge = {
      ...ghostEdge,
      rate: 0.025,
      fromPriceEx: 5,
      toPriceEx: 200,
    };

    const refPrices = buildReferencePriceMap(snapshots);
    const graph = buildExchangeGraph([ghostEdge, validEdge], { referencePricesByAsset: refPrices });

    expect(graph.audit.invalidRateEdges).toBe(1);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0].rate).toBe(0.025);
  });

  it("prunes losing cycles with minProduct and returns highest-product cycles first", () => {
    const base = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt: fixtureMarketState.refreshedAt,
      volumeEx: 5000,
      confidence: 0.9,
    };
    const edges: ExchangeRateEdge[] = [
      // Losing triangle: 0.9 * 0.9 * 0.9 = 0.729
      { ...base, fromAssetId: "l1", fromAssetName: "L1", toAssetId: "l2", toAssetName: "L2", rate: 0.9, volumeEx: 90_000 },
      { ...base, fromAssetId: "l2", fromAssetName: "L2", toAssetId: "l3", toAssetName: "L3", rate: 0.9, volumeEx: 90_000 },
      { ...base, fromAssetId: "l3", fromAssetName: "L3", toAssetId: "l1", toAssetName: "L1", rate: 0.9, volumeEx: 90_000 },
      // Profitable triangle: 1.08 * 1.08 * 1.0 = 1.1664 (lower volume than losing triangle!)
      { ...base, fromAssetId: "w1", fromAssetName: "W1", toAssetId: "w2", toAssetName: "W2", rate: 1.08, volumeEx: 1000 },
      { ...base, fromAssetId: "w2", fromAssetName: "W2", toAssetId: "w3", toAssetName: "W3", rate: 1.08, volumeEx: 1000 },
      { ...base, fromAssetId: "w3", fromAssetName: "W3", toAssetId: "w1", toAssetName: "W1", rate: 1.0, volumeEx: 1000 },
    ];
    const graph = buildExchangeGraph(edges);
    const profitable = findSimpleCycles(graph, { length: 3, maxCycles: 1, minProduct: 1.01 });

    expect(profitable).toHaveLength(1);
    expect(profitable[0].map((e) => e.fromAssetId).sort()).toEqual(["w1", "w2", "w3"]);
  });

  it("does not double-count roundingLossEx on top of realized integer grossProfitEx", () => {
    const strategies = scanTriangularAndMultiHop(fixtureMarketState, { minRoi: 0.01, minLiquidity: 0 });
    expect(strategies.length).toBeGreaterThan(0);
    for (const s of strategies) {
      expect(s.netProfitEx).toBeCloseTo(s.grossProfitEx - s.wear.totalWearEx, 2);
    }
  });

  it("classifies expansion, mean-reverting, and contraction regimes strictly from causal history", () => {
    const summarize = (pricesList: number[][]) => summarizeMarketAssets({
      ...fixtureMarketState,
      snapshots: pricesList.map((prices, idx) => makeSnapshot(`a-${idx}`, `Asset ${idx}`, prices, 0.8)),
    });

    const bullAssets = summarize(Array.from({ length: 24 }, () => [10, 11, 12, 13.5]));
    const flatAssets = summarize(Array.from({ length: 24 }, (_, i) => (i % 2 === 0 ? [10, 10.1, 10.0, 10.05] : [10, 9.9, 10.0, 9.95])));
    const bearAssets = summarize(Array.from({ length: 24 }, () => [10, 9.5, 9.0, 8.2]));

    expect(detectMarketRegime(bullAssets).regime).toBe("expansion");
    expect(detectMarketRegime(flatAssets).regime).toBe("mean_reverting");
    expect(detectMarketRegime(bearAssets).regime).toBe("contraction");
  });

  it("marks backtest trades to actual T+1 prices and records real losses when prices crash", () => {
    const t0: MarketState = {
      ...fixtureMarketState,
      refreshedAt: "2026-06-07T08:00:00.000Z",
      exchangeEdges: [],
    };
    const t1Crash: MarketState = {
      ...t0,
      refreshedAt: "2026-06-07T09:00:00.000Z",
      // Crash every asset price by 70% at T+1 so T+0 recipes and flips lose money.
      snapshots: t0.snapshots.map((s) => ({
        ...s,
        capturedAt: "2026-06-07T09:00:00.000Z",
        priceEx: Number((s.priceEx * 0.3).toFixed(4)),
      })),
    };

    const result = runBacktest({ states: [t0, t1Crash], capitalEx: 1000, minRoi: 0.03, minLiquidity: 10 });
    expect(result.strategiesGenerated).toBeGreaterThan(0);
    expect(result.winRate).toBe(0);
    expect(result.totalNetRoi).toBeLessThan(0);
    expect(result.maxDrawdown).toBeGreaterThan(0);
  });

  it("ranks substantial Ex profit trades above tiny micro-trades with comparable ROI", () => {
    const micro = { id: "micro", netRoi: 1.35, predictionScore: 70, netProfitEx: 4, fillProbabilityEstimate: 0.7, steps: [{ action: "buy" as const, assetName: "A", quantity: 3, notes: "" }, { action: "sell" as const, assetName: "B", quantity: 1, notes: "" }] };
    const substantial = { id: "big", netRoi: 1.23, predictionScore: 70, netProfitEx: 66, fillProbabilityEstimate: 0.7, steps: [{ action: "buy" as const, assetName: "C", quantity: 3, notes: "" }, { action: "sell" as const, assetName: "D", quantity: 1, notes: "" }] };

    expect(compareRankedStrategies(substantial, micro)).toBeLessThan(0);
  });

  it("distinguishes smooth trends from whipsaw in spreadPersistence and scales volatility by staleness horizon", () => {
    const smooth = computePriceFeatures(makeSnapshot("s", "Smooth", [100, 101, 102, 103, 104]));
    const whipsaw = computePriceFeatures(makeSnapshot("w", "Whipsaw", [100, 110, 95, 112, 98]));
    expect(smooth.spreadPersistence).toBeGreaterThan(whipsaw.spreadPersistence + 0.3);

    const fresh = scorePrediction({ netRoi: 0.15, liquidityScore: 70, sourceDisagreement: 0.02, freshnessMinutes: 5, momentum: 0.02, volatility: 0.1, spreadPersistence: 0.8 });
    const stale = scorePrediction({ netRoi: 0.15, liquidityScore: 70, sourceDisagreement: 0.02, freshnessMinutes: 180, momentum: 0.02, volatility: 0.1, spreadPersistence: 0.8 });
    expect(stale.expectedNetRoiNext1h).toBeLessThan(fresh.expectedNetRoiNext1h);
  });
});
