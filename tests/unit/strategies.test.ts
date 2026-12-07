import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

import { GET as strategiesApiGET } from "@/app/api/strategies/route";
import { GET as strategyDetailApiGET } from "@/app/api/strategies/[id]/route";
import { GET as strategyBenchmarkApiGET } from "@/app/api/strategies/benchmark/route";
import { fixtureMarketState, makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { round } from "@/lib/market/currencyUnits";
import { calculateWear } from "@/lib/market/wear";
import { computePriceFeatures } from "@/lib/prediction/features";
import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun, runScannerDryRun } from "@/lib/simulation/dryRun";
import { buildExchangeGraphAuditGuide } from "@/lib/strategies/graph/auditGuide";
import { scanCrossCurrencyFlips } from "@/lib/strategies/crossCurrencyFlip";
import { buildExchangeGraph, edgeKey } from "@/lib/strategies/graph/buildExchangeGraph";
import { cycleKey, findSimpleCycles, isSimpleCycle } from "@/lib/strategies/graph/cycleSearch";
import { buildRouteExecutionPlan } from "@/lib/strategies/graph/executionPlan";
import { routeVolumeCap } from "@/lib/strategies/graph/routePricing";
import { buildStrategyBenchmarkReport } from "@/lib/strategies/benchmarks";
import { buildStrategyBenchmarkEvidence, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";
import { strategyFamilyLabel } from "@/lib/strategies/familyMeta";
import { scanTriangularAndMultiHop } from "@/lib/strategies/triangularArbitrage";
import { routeGraphAuditCsv, strategiesCsv } from "@/lib/reports/csv";
import { strategyBenchmarkCsv } from "@/lib/reports/benchmarkCsv";
import { routeGraphAuditMarkdown, strategiesMarkdown, strategyBenchmarkMarkdown } from "@/lib/reports/markdown";
import type { ExchangeRateEdge, MarketState } from "@/lib/types";
import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
  freshnessMinutes,
  scannerStrategyFiltersFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
  strategySourceIds,
} from "@/lib/strategies/strategyFilters";
import { lookupStrategy, recipeStrategyId } from "@/lib/strategies/strategyLookup";

function exchangeEdge(overrides: Partial<ExchangeRateEdge> = {}): ExchangeRateEdge {
  return {
    sourceId: "fixture",
    league: fixtureMarketState.league,
    realm: fixtureMarketState.realm,
    capturedAt: fixtureMarketState.refreshedAt,
    fromAssetId: "a",
    fromAssetName: "A",
    toAssetId: "b",
    toAssetName: "B",
    rate: 1.1,
    confidence: 0.8,
    ...overrides,
  };
}

function csvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted && char === "\"" && line[index + 1] === "\"") {
      current += "\"";
      index += 1;
    } else if (char === "\"") {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

function csvValue(header: string[], row: string[], field: string): string {
  const index = header.indexOf(field);
  if (index === -1) {
    throw new Error(`Missing CSV field: ${field}`);
  }
  return row[index];
}

describe("dry-run strategy scanner", () => {
  it("generates recipe, cross-source, triangular, and quadrilateral opportunities from fixture data", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });
    const types = new Set(result.strategies.map((strategy) => strategy.type));

    expect(types.has("recipe_3_to_1")).toBe(true);
    expect(types.has("cross_currency_flip")).toBe(true);
    expect(types.has("triangular")).toBe(true);
    expect(types.has("quadrilateral")).toBe(true);
  });

  it("clamps direct scanner top options to at least one candidate", () => {
    const result = runDryRun(fixtureMarketState, { top: -2, minRoi: 0.03, minLiquidity: 10 });

    expect(result.strategies).toHaveLength(1);
  });

  it("preserves scanner parameter orchestration across pages and APIs", () => {
    const params = new URLSearchParams({
      family: "all",
      minRoiPct: "1",
      minLiquidityScore: "4",
      minSpreadPersistencePct: "25",
      maxSourceDisagreementPct: "40",
      graphMaxEdges: "30",
      graphMaxOutgoing: "3",
      top: "30",
      pool: "80",
    });
    const scan = runScannerDryRun(fixtureMarketState, params);
    const expectedResult = runDryRun(fixtureMarketState, {
      top: 80,
      minRoi: 0.01,
      minLiquidity: 4,
      minSpreadPersistence: 0.25,
      maxSourceDisagreement: 0.4,
      graphMaxEdges: 30,
      graphMaxOutgoing: 3,
    });

    expect(scan).toMatchObject({ top: 30, pool: 80, graphCaps: { graphMaxEdges: 30, graphMaxOutgoing: 3 } });
    expect(scan.result).toEqual(expectedResult);
    expect(scan.filteredStrategies).toEqual(filterStrategiesForScanner(expectedResult.strategies, scan.filters).slice(0, 30));
    expect(runScannerDryRun(fixtureMarketState, {}).top).toBe(20);
    expect(runScannerDryRun(fixtureMarketState, {}, 50).top).toBe(50);
    expect(runScannerDryRun(fixtureMarketState, { top: "250", pool: "20" }).pool).toBe(250);
  });

  it("groups cross-source spreads by normalized asset name when source ids differ", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [],
      notes: [],
      snapshots: [
        {
          sourceId: "poe2scout",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "poe2scout-perfect-jeweller",
          assetName: "Perfect Jeweller's Orb",
          category: "currency",
          iconUrl: "https://web.poecdn.com/fixture/perfect.png",
          priceEx: 10,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 10 },
          history: [{ time: capturedAt, priceEx: 10, quantity: 500 }],
        },
        {
          sourceId: "poe-ninja",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "ninja-perfect-jeweller",
          assetName: "Perfect   Jeweller's Orb",
          category: "currency",
          iconUrl: "https://web.poecdn.com/fixture/perfect.png",
          priceEx: 24,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 24 },
          history: [{ time: capturedAt, priceEx: 24, quantity: 500 }],
        },
      ],
    };

    const result = runDryRun(state, { top: 5, minRoi: 0.01, minLiquidity: 0 });
    const flip = result.strategies.find((strategy) => strategy.type === "cross_currency_flip");

    expect(flip).toBeDefined();
    if (!flip) {
      throw new Error("Expected cross-source flip");
    }
    expect(flip.sourceRefs.map((ref) => ref.sourceId).sort()).toEqual(["poe-ninja", "poe2scout"]);
    expect(flip.sourceRefs.map((ref) => ref.assetId).sort()).toEqual([
      "ninja-perfect-jeweller",
      "poe2scout-perfect-jeweller",
    ]);
    expect(flip.sourceRefs.map((ref) => ref.category)).toEqual(["currency", "currency"]);
    expect(strategiesCsv([flip])).toContain("category=currency");
    expect(strategiesMarkdown([flip])).toContain("| source | asset | category | icon | captured_at | field | price |");
    expect(strategiesMarkdown([flip])).toContain("| poe-ninja | Perfect   Jeweller's Orb | currency |");
  });

  it("preserves first snapshot matches and stable extrema ties for cross-source spreads", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const snapshots = [
      { sourceId: "name-first", assetId: "name-first", assetName: "Tie Asset", priceEx: 15, prices: [15, 10, 8, 15] },
      { sourceId: "first-low", assetId: "first-low", assetName: "Tie   Asset", priceEx: 10, prices: [10, 10, 10, 10] },
      { sourceId: "last-low", assetId: "last-low", assetName: "Tie Asset", priceEx: 10, prices: [10, 11, 10, 10] },
      { sourceId: "last-high", assetId: "last-high", assetName: "Tie Asset", priceEx: 15, prices: [15, 15, 15, 15] },
    ].map(({ prices, ...snapshot }) => ({
      ...snapshot,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      category: "currency",
      volume24h: 5_000,
      supply: 1_000,
      confidence: 0.95,
      sourcePriceFields: { CurrentPrice: snapshot.priceEx },
      history: prices.map((priceEx, index) => ({ time: `2026-06-24T${String(20 + index).padStart(2, "0")}:00:00.000Z`, priceEx, quantity: 500 })),
    }));
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [],
      notes: [],
      snapshots,
    };

    const [flip] = scanCrossCurrencyFlips(state, { minRoi: -10, minLiquidity: 0, maxSourceDisagreement: 2 });

    expect(flip?.sourceRefs.map((ref) => ref.sourceId)).toEqual(["first-low", "last-high"]);
    expect(flip?.spreadPersistence).toBe(round(computePriceFeatures(snapshots[0]).spreadPersistence));
  });

  it("does not group cross-source spreads across different asset categories", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [],
      notes: [],
      snapshots: [
        {
          sourceId: "poe2scout",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "poe2scout-storm-rune",
          assetName: "Storm Rune",
          category: "runes",
          priceEx: 10,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 10 },
          history: [{ time: capturedAt, priceEx: 10, quantity: 500 }],
        },
        {
          sourceId: "poe-ninja",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "ninja-storm-rune-fragment",
          assetName: "Storm   Rune",
          category: "fragments",
          priceEx: 24,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 24 },
          history: [{ time: capturedAt, priceEx: 24, quantity: 500 }],
        },
      ],
    };

    const result = runDryRun(state, { top: 5, minRoi: 0.01, minLiquidity: 0 });

    expect(result.strategies.some((strategy) => strategy.type === "cross_currency_flip")).toBe(false);
  });

  it("does not group category-ambiguous edge prices into unknown cross-source spreads", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      exchangeEdges: [
        {
          sourceId: "poe2scout",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          fromAssetId: "edge-rune",
          fromAssetName: "Storm Rune",
          toAssetId: "exalted-orb",
          toAssetName: "Exalted Orb",
          rate: 1,
          fromPriceEx: 10,
          confidence: 0.95,
          volumeEx: 5_000,
        },
        {
          sourceId: "poe-ninja",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          fromAssetId: "edge-fragment",
          fromAssetName: "Storm   Rune",
          toAssetId: "exalted-orb",
          toAssetName: "Exalted Orb",
          rate: 1,
          fromPriceEx: 24,
          confidence: 0.95,
          volumeEx: 5_000,
        },
      ],
      recipes: [],
      rawSamples: [],
      notes: [],
      snapshots: [
        {
          sourceId: "poe2scout",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "snapshot-rune",
          assetName: "Storm Rune",
          category: "runes",
          priceEx: 12,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 12 },
          history: [{ time: capturedAt, priceEx: 12, quantity: 500 }],
        },
        {
          sourceId: "poe-ninja",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          capturedAt,
          assetId: "snapshot-fragment",
          assetName: "Storm   Rune",
          category: "fragments",
          priceEx: 12,
          volume24h: 5_000,
          supply: 1_000,
          confidence: 0.95,
          sourcePriceFields: { CurrentPrice: 12 },
          history: [{ time: capturedAt, priceEx: 12, quantity: 500 }],
        },
      ],
    };

    const result = runDryRun(state, { top: 5, minRoi: 0.01, minLiquidity: 0 });

    expect(result.strategies.some((strategy) => strategy.type === "cross_currency_flip")).toBe(false);
  });

  it("keeps every strategy traceable and manual-only", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });

    for (const strategy of result.strategies) {
      expect(strategy.sourceRefs.length).toBeGreaterThan(0);
      expect(strategy.familyLabel).toBe(strategyFamilyLabel(strategy.type));
      expect(strategy.sourceRefs.some((ref) => ref.iconUrl?.startsWith("https://web.poecdn.com/fixture/"))).toBe(true);
      expect(strategy.steps.some((step) => step.assetIconUrl || step.outputAssetIconUrl)).toBe(true);
      const playbook = strategy.manualExecution.join(" ").toLowerCase();
      expect(playbook).toContain("verify");
      expect(playbook).toContain("step 1:");
      expect(playbook).toContain("expected net profit");
      expect(playbook).toContain("total gold cost");
      expect(playbook).toContain("abort");
      expect(strategy.steps.every((step) => step.action !== "verify" || step.notes.length > 0)).toBe(true);
      expect(strategy.wear.totalWearEx).toBeGreaterThan(0);
      expect(Number.isFinite(strategy.sourceDisagreement)).toBe(true);
      expect(strategy.sourceDisagreement).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(strategy.spreadPersistence)).toBe(true);
      expect(strategy.spreadPersistence).toBeGreaterThanOrEqual(0);
      expect(strategy.spreadPersistence).toBeLessThanOrEqual(1);
      expect(strategy.netProfitEx).toBeLessThan(strategy.grossProfitEx);
      expect(Number.isFinite(strategy.volumeMinEx)).toBe(true);
      expect(strategy.volumeMinEx).toBeGreaterThan(0);
      expect(Number.isFinite(strategy.roundingLossEx)).toBe(true);
      expect(strategy.roundingLossEx).toBeGreaterThanOrEqual(0);
      expect(strategy.riskReasons.length).toBeGreaterThan(0);
      expect(strategy.rejectConditions.length).toBeGreaterThan(0);
    }
  });

  it("charges fee and wear across stale, source disagreement, volatility, and liquidity penalties", () => {
    const wear = calculateWear({
      capitalEx: 100,
      tradeValueEx: 200,
      steps: 3,
      freshnessMinutes: 120,
      sourceDisagreement: 0.2,
      volatility: 0.1,
      liquidityScore: 60,
      riskMultiplier: 0.5,
    });

    expect(wear.goldCost).toBe(13450);
    expect(wear.goldCostExEquivalent).toBe(0.0942);
    expect(wear.slippageWearEx).toBe(1.42);
    expect(wear.staleDataWearEx).toBe(2.76);
    expect(wear.sourceDisagreementWearEx).toBe(14);
    expect(wear.volatilityWearEx).toBe(10);
    expect(wear.totalWearEx).toBe(28.2742);
  });

  it("searches directed simple exchange cycles without duplicate rotations", () => {
    const graph = buildExchangeGraph(fixtureMarketState.exchangeEdges);
    const triangles = findSimpleCycles(graph, { length: 3 });
    const quadrilaterals = findSimpleCycles(graph, { length: 4 });

    expect(triangles.length).toBeGreaterThan(0);
    expect(quadrilaterals.length).toBeGreaterThan(0);
    expect(triangles.every((cycle) => isSimpleCycle(cycle, 3))).toBe(true);
    expect(quadrilaterals.every((cycle) => isSimpleCycle(cycle, 4))).toBe(true);
    expect(new Set(quadrilaterals.map(cycleKey)).size).toBe(quadrilaterals.length);
  });

  it("deduplicates directed graph edges before max-edge truncation", () => {
    const graph = buildExchangeGraph([
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 100, stock: 10 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 90, stock: 200 }),
      exchangeEdge({ fromAssetId: "b", toAssetId: "c", volumeEx: 1, stock: 1 }),
    ], { maxEdges: 2, maxOutgoing: 4 });

    expect(graph.edges.map(edgeKey).sort()).toEqual(["a->b", "b->c"]);
    expect(graph.edges.find((edge) => edgeKey(edge) === "a->b")?.volumeEx).toBe(100);
    expect(graph.adjacency.get("a")?.map(edgeKey)).toEqual(["a->b"]);
    expect(graph.audit.duplicateDirectedEdges).toBe(1);
    expect(graph.audit.maxEdgesDropped).toBe(0);
  });

  it("audits graph edge filtering and dropped route samples", () => {
    const graph = buildExchangeGraph([
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 100 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 90 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "c", volumeEx: 80 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "d", volumeEx: 70 }),
      exchangeEdge({ fromAssetId: "b", toAssetId: "c", volumeEx: 60 }),
      exchangeEdge({ fromAssetId: "c", toAssetId: "d", rate: 0, volumeEx: 50 }),
      exchangeEdge({ fromAssetId: "d", toAssetId: "e", confidence: 0.1, volumeEx: 40 }),
    ], { maxEdges: 3, maxOutgoing: 1, minConfidence: 0.25 });

    expect(graph.edges.map(edgeKey)).toEqual(["a->b", "a->c", "a->d"]);
    expect(graph.adjacency.get("a")?.map(edgeKey)).toEqual(["a->b"]);
    expect(graph.audit).toMatchObject({
      inputEdges: 7,
      duplicateDirectedEdges: 1,
      invalidRateEdges: 1,
      lowConfidenceEdges: 1,
      eligibleEdges: 4,
      retainedEdges: 3,
      maxEdgesDropped: 1,
      adjacencyEdges: 1,
      maxOutgoingDropped: 2,
    });
    expect(graph.audit.droppedEdges.map((edge) => `${edge.reason}:${edge.key}`)).toEqual([
      "max_edges:b->c",
      "max_outgoing:a->c",
      "max_outgoing:a->d",
    ]);
  });

  it("explains route graph audit caps for API and UI consumers", () => {
    const graph = buildExchangeGraph([
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 100 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 90 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "c", volumeEx: 80 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "d", volumeEx: 70 }),
      exchangeEdge({ fromAssetId: "b", toAssetId: "c", volumeEx: 60 }),
      exchangeEdge({ fromAssetId: "c", toAssetId: "d", rate: 0, volumeEx: 50 }),
      exchangeEdge({ fromAssetId: "d", toAssetId: "e", confidence: 0.1, volumeEx: 40 }),
    ], { maxEdges: 3, maxOutgoing: 1, minConfidence: 0.25 });
    const guide = buildExchangeGraphAuditGuide(graph.audit);

    expect(guide.pressure).toBe("high");
    expect(guide.summary).toContain("Route graph search pressure is high");
    expect(guide.items.map((item) => item.label)).toEqual([
      "retained edges",
      "maxEdges drops",
      "maxOutgoing drops",
      "duplicates",
    ]);
    expect(guide.items.find((item) => item.label === "maxEdges drops")?.meaning).toContain("global maxEdges=3");
    expect(guide.items.find((item) => item.label === "maxOutgoing drops")?.meaning).toContain("maxOutgoing=1");
  });

  it("renders route graph audits as a standalone markdown report block", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });
    const markdown = routeGraphAuditMarkdown(result.graphAudit, result.graphAuditGuide);

    expect(markdown).toContain("# Route Graph Audit");
    expect(markdown).toContain("## How To Read It");
    expect(markdown).toContain("| maxEdges drops |");
    expect(markdown).toContain("Route graph search pressure");
    expect(markdown).toContain("## Representative Drops");
  });

  it("renders strategy markdown with executable playbook evidence and abort conditions", () => {
    const result = runDryRun(fixtureMarketState, { top: 3, minRoi: 0.03, minLiquidity: 10 });
    const markdown = strategiesMarkdown(result.strategies);

    expect(markdown).toContain("# Execution Playbooks");
    expect(markdown).toContain("# Family Comparison");
    expect(markdown).toContain("| family | strategy_types | candidates | min_net_roi | median_net_roi | max_net_roi | false_positive_proxy |");
    expect(markdown).toContain("avg_source_disagreement");
    expect(markdown).toContain("median_suggested_size");
    expect(markdown).toContain("# Research Benchmark Notes");
    expect(markdown).toContain("## experimental Research Notes");
    expect(markdown).toContain("- recommendation:");
    expect(markdown).toContain("- source disagreement profile:");
    expect(markdown).toContain("- liquidity profile:");
    expect(markdown).toContain("- fill risk profile:");
    expect(markdown).toContain("- spread persistence profile:");
    expect(markdown).toContain("- hypotheses:");
    expect(markdown).toContain("- expected edges:");
    expect(markdown).toContain("| rank | type | family | route |");
    expect(markdown).toContain("route_ideal_gross_roi");
    expect(markdown).toContain("route_realized_gross_roi");
    expect(markdown).toContain("route_rounding_roi_drag");
    expect(markdown).toContain("source_disagreement");
    expect(markdown).toContain("spread_persistence");
    expect(markdown).toContain("route_size_count");
    expect(markdown).toContain("route_selected_size");
    expect(markdown).toContain("route_size_net_roi_min");
    expect(markdown).toContain("route_size_net_roi_max");
    expect(markdown).toContain("family label:");
    expect(markdown).toContain("route ideal gross ROI:");
    expect(markdown).toContain("route realized gross ROI:");
    expect(markdown).toContain("route rounding ROI drag:");
    expect(markdown).toContain("source disagreement:");
    expect(markdown).toContain("spread persistence:");
    expect(markdown).toContain("route evaluated size count:");
    expect(markdown).toContain("route selected size:");
    expect(markdown).toContain("route sizing net ROI range:");
    expect(markdown).toContain("### Manual Playbook");
    expect(markdown).toContain("### Route Steps");
    expect(markdown).toContain("### Risk Reasons");
    expect(markdown).toContain("### Abort Conditions");
    expect(markdown).toContain("### Source References");
    expect(markdown).toContain("total wear:");
    expect(markdown.toLowerCase()).toContain("expected net profit");
    expect(markdown.toLowerCase()).toContain("total gold cost");
    expect(markdown).toContain("| step | action | asset | asset_icon | output_asset | output_icon | input_qty | output_qty | dust_qty | dust_value | price | notes |");
    expect(markdown).toContain("| source | asset | category | icon | captured_at | field | price |");
    expect(markdown).toContain("https://web.poecdn.com/fixture/");
    expect(markdown).toContain("Manual boundary: these are dry-run suggestions only.");
  });

  it("renders route graph audits as a machine-readable csv table", () => {
    const graph = buildExchangeGraph([
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 100 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "b", volumeEx: 90 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "c", volumeEx: 80 }),
      exchangeEdge({ fromAssetId: "a", toAssetId: "d", volumeEx: 70 }),
      exchangeEdge({ fromAssetId: "b", toAssetId: "c", volumeEx: 60 }),
      exchangeEdge({ fromAssetId: "c", toAssetId: "d", rate: 0, volumeEx: 50 }),
      exchangeEdge({ fromAssetId: "d", toAssetId: "e", confidence: 0.1, volumeEx: 40 }),
    ], { maxEdges: 3, maxOutgoing: 1, minConfidence: 0.25 });
    const csv = routeGraphAuditCsv(graph.audit, buildExchangeGraphAuditGuide(graph.audit));

    expect(csv.split("\n")[0]).toContain("row_type,label,value");
    expect(csv).toContain("counter,input_edges");
    expect(csv).toContain("counter,max_edges_dropped");
    expect(csv).toContain("guide,maxEdges drops");
    expect(csv).toContain("drop,representative_drop");
  });

  it("surfaces route graph audit notes in dry-run output", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });

    expect(result.graphAudit.inputEdges).toBe(fixtureMarketState.exchangeEdges.length);
    expect(result.graphAudit.retainedEdges).toBeLessThanOrEqual(result.graphAudit.eligibleEdges);
    expect(result.graphAuditGuide.summary).toContain("Route graph search pressure");
    expect(result.notes).toContain(result.graphAuditGuide.summary);
    expect(result.notes.some((note) => note.startsWith("Route graph audit:"))).toBe(true);
  });

  it("uses scan graph caps in dry-run audit evidence", () => {
    const result = runDryRun(fixtureMarketState, {
      top: 20,
      minRoi: 0.03,
      minLiquidity: 10,
      graphMaxEdges: 1,
      graphMaxOutgoing: 1,
    });

    expect(result.graphAudit.maxEdges).toBe(1);
    expect(result.graphAudit.maxOutgoing).toBe(1);
    expect(result.graphAudit.retainedEdges).toBeLessThanOrEqual(1);
    expect(result.notes.some((note) => note.includes("maxEdges=1"))).toBe(true);
    expect(result.notes.some((note) => note.includes("maxOutgoing=1"))).toBe(true);
  });

  it("builds integer graph route execution plans with explicit dust", () => {
    const graph = buildExchangeGraph(fixtureMarketState.exchangeEdges);
    const cycle = findSimpleCycles(graph, { length: 3 })[0];
    const plan = buildRouteExecutionPlan(cycle, { capitalEx: 100 });

    expect(plan.feasible).toBe(true);
    expect(plan.steps).toHaveLength(cycle.length);
    expect(plan.steps.every((step) => Number.isInteger(step.quantity))).toBe(true);
    expect(plan.steps.every((step) => Number.isInteger(step.expectedOutputQuantity))).toBe(true);
    expect(plan.steps.every((step) => typeof step.dustQuantity === "number" && typeof step.dustEx === "number")).toBe(true);
    expect(plan.legs.every((leg) => Number.isInteger(leg.inputQuantity) && Number.isInteger(leg.outputQuantity))).toBe(true);
    expect(plan.roundingLossEx).toBeGreaterThanOrEqual(0);
    const numberedSteps = plan.manualExecution.filter((item) => /^Step \d+:/.test(item));
    expect(numberedSteps).toHaveLength(cycle.length);
    expect(numberedSteps[0]).toContain("verify the visible quote");
    expect(numberedSteps[numberedSteps.length - 1]).toContain(`close back into ${cycle[0].fromAssetName}`);
    expect(plan.manualExecution.join(" ")).toContain("Expected integer loop output");
    expect(plan.abortConditions).toHaveLength(cycle.length + 2);
    expect(plan.abortConditions[0]).toContain("returns fewer than");
    expect(plan.abortConditions.join(" ")).toContain("final loop output");
    expect(plan.abortConditions.join(" ")).toContain("route dust");
  });

  it("charges graph strategies for integer route dust instead of hiding rounding loss", () => {
    const strategies = runDryRun(fixtureMarketState, { top: 50, minRoi: 0.02, minLiquidity: 10 }).strategies;
    const graphStrategies = strategies.filter((strategy) =>
      strategy.type === "triangular" || strategy.type === "quadrilateral" || strategy.type === "multi_hop",
    );

    expect(graphStrategies.length).toBeGreaterThan(0);
    expect(graphStrategies.some((strategy) => strategy.roundingLossEx > 0)).toBe(true);
    for (const strategy of graphStrategies) {
      expect(strategy.steps.every((step) => Number.isInteger(step.quantity))).toBe(true);
      expect(strategy.steps.every((step) => Number.isInteger(step.expectedOutputQuantity))).toBe(true);
      expect(strategy.steps.every((step) => typeof step.dustQuantity === "number" && typeof step.dustEx === "number")).toBe(true);
      const playbook = strategy.manualExecution.join(" ");
      expect(playbook).toContain("visible quote would round lower");
      expect(playbook).toContain("Expected net profit");
      expect(playbook).toContain("Source disagreement proxy");
      expect(playbook).toContain("Spread persistence proxy");
      expect(playbook).toContain("total gold cost");
      expect(playbook).toContain("rounding loss");
      expect(strategy.rejectConditions.some((condition) => condition.includes("returns fewer than"))).toBe(true);
      expect(strategy.rejectConditions.some((condition) => condition.includes("final loop output"))).toBe(true);
      expect(strategy.rejectConditions.some((condition) => condition.includes("route dust"))).toBe(true);
      const firstStep = strategy.steps[0];
      const finalStep = strategy.steps[strategy.steps.length - 1];
      const realizedGrossRoi = ((finalStep.expectedOutputQuantity ?? 0) / firstStep.quantity) - 1;
      expect(strategy.grossRoi).toBe(round(realizedGrossRoi));
      expect(strategy.routeRealizedGrossRoi).toBe(strategy.grossRoi);
      expect(strategy.routeIdealGrossRoi).toBeGreaterThanOrEqual(strategy.routeRealizedGrossRoi ?? 0);
      expect(strategy.routeRoundingRoiDrag).toBe(round((strategy.routeIdealGrossRoi ?? 0) - (strategy.routeRealizedGrossRoi ?? 0)));
      expect(strategy.routeEvaluatedSizeCount).toBeGreaterThan(0);
      expect(strategy.routeSelectedSizeEx).toBe(strategy.capitalRequiredEx);
      expect(strategy.routeSizingNetRoiMin).toBeLessThanOrEqual(strategy.netRoi);
      expect(strategy.routeSizingNetRoiMax).toBeGreaterThanOrEqual(strategy.netRoi);
      expect(strategy.capitalRequiredEx).toBeLessThanOrEqual(strategy.maxRecommendedSizeEx);
      expect(strategy.sourceDisagreement).toBeGreaterThan(0);
      expect(strategy.wear.sourceDisagreementWearEx).toBeGreaterThan(0);
      expect(strategy.riskReasons.some((reason) => reason.includes("source disagreement proxy"))).toBe(true);
      expect(strategy.spreadPersistence).toBeGreaterThan(0);
    }
    expect(graphStrategies.some((strategy) =>
      strategy.riskReasons.some((reason) => reason.includes("reduces ideal route ROI")),
    )).toBe(true);
    expect(graphStrategies.some((strategy) =>
      strategy.riskReasons.some((reason) => reason.includes("Capital sizing selected")),
    )).toBe(true);
  });

  it("rejects graph routes when the minimum recommended size exceeds route capacity", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      snapshots: [],
      recipes: [],
      rawSamples: [],
      notes: [],
      exchangeEdges: [
        exchangeEdge({
          capturedAt,
          fromAssetId: "thin-a",
          fromAssetName: "Thin A",
          toAssetId: "thin-b",
          toAssetName: "Thin B",
          rate: 3,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: 2,
          confidence: 1,
        }),
        exchangeEdge({
          capturedAt,
          fromAssetId: "thin-b",
          fromAssetName: "Thin B",
          toAssetId: "thin-c",
          toAssetName: "Thin C",
          rate: 1.5,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: 2,
          confidence: 1,
        }),
        exchangeEdge({
          capturedAt,
          fromAssetId: "thin-c",
          fromAssetName: "Thin C",
          toAssetId: "thin-a",
          toAssetName: "Thin A",
          rate: 0.5,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: 2,
          confidence: 1,
        }),
      ],
    };

    const result = runDryRun(state, { top: 10, minRoi: 0.01, minLiquidity: 0 });

    expect(result.strategies.some((strategy) => strategy.type === "triangular")).toBe(false);
  });

  it("rejects graph routes without observed volume or stock capacity", () => {
    const capturedAt = "2026-06-25T00:00:00.000Z";
    const state: MarketState = {
      refreshedAt: capturedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      sourceHealth: [],
      snapshots: [],
      recipes: [],
      rawSamples: [],
      notes: [],
      exchangeEdges: [
        exchangeEdge({
          capturedAt,
          fromAssetId: "unknown-a",
          fromAssetName: "Unknown A",
          toAssetId: "unknown-b",
          toAssetName: "Unknown B",
          rate: 3,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: undefined,
          stock: undefined,
          confidence: 1,
        }),
        exchangeEdge({
          capturedAt,
          fromAssetId: "unknown-b",
          fromAssetName: "Unknown B",
          toAssetId: "unknown-c",
          toAssetName: "Unknown C",
          rate: 2,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: undefined,
          stock: undefined,
          confidence: 1,
        }),
        exchangeEdge({
          capturedAt,
          fromAssetId: "unknown-c",
          fromAssetName: "Unknown C",
          toAssetId: "unknown-a",
          toAssetName: "Unknown A",
          rate: 0.5,
          fromPriceEx: 1,
          toPriceEx: 1,
          volumeEx: undefined,
          stock: undefined,
          confidence: 1,
        }),
      ],
    };

    const result = runDryRun(state, { top: 10, minRoi: 0.01, minLiquidity: 0 });

    expect(routeVolumeCap(state.exchangeEdges)).toBe(0);
    expect(result.strategies.some((strategy) => strategy.type === "triangular")).toBe(false);
  });

  it("prices graph route volatility from route asset history", () => {
    const routeAssetIds = new Set(["exalted", "chaos", "vaal"]);
    const withRouteHistory = (multipliers: number[]): MarketState => ({
      ...fixtureMarketState,
      snapshots: fixtureMarketState.snapshots.map((snapshot) => (
        routeAssetIds.has(snapshot.assetId)
          ? {
              ...snapshot,
              history: multipliers.map((multiplier, index) => ({
                time: new Date(Date.parse(snapshot.capturedAt) - (multipliers.length - index) * 60 * 60 * 1000).toISOString(),
                priceEx: snapshot.priceEx * multiplier,
                quantity: snapshot.supply ?? 100,
              })),
            }
          : snapshot
      )),
    });
    const routeById = (state: MarketState, id: string) => runDryRun(state, { top: 50, minRoi: -1, minLiquidity: 10 }).strategies.find((strategy) => strategy.id === id);
    const routeId = "triangular-chaos-vaal-exalted";
    const smooth = routeById(withRouteHistory([1, 1.01, 1.02, 1.03, 1.04]), routeId);
    const volatile = routeById(withRouteHistory([1, 1.1, 0.95, 1.12, 0.98]), routeId);

    expect(smooth).toBeTruthy();
    expect(volatile).toBeTruthy();
    expect(volatile?.wear.volatilityWearEx).toBeGreaterThan(smooth?.wear.volatilityWearEx ?? 0);
    expect(volatile?.expectedNetRoiNext1h).toBeLessThan(smooth?.expectedNetRoiNext1h ?? 0);
    expect(volatile?.riskReasons.some((reason) => reason.includes("volatility"))).toBe(true);
  });

  it("uses the greatest finite route volatility across asset-id and name matches", () => {
    const routeId = "triangular-chaos-vaal-exalted";
    const snapshotFor = (sourceId: string, assetId: string, assetName: string, prices: number[]): MarketState["snapshots"][number] => ({
      ...fixtureMarketState.snapshots[0],
      sourceId,
      assetId,
      assetName,
      iconUrl: undefined,
      priceEx: prices[prices.length - 1],
      history: prices.slice(0, -1).map((priceEx, index) => ({
        time: `2026-06-24T${String(20 + index).padStart(2, "0")}:00:00.000Z`,
        priceEx,
      })),
    });
    const idMatch = snapshotFor("id-match", "exalted", "Unrelated Name", [10, 15, 10, 15]);
    const nameMatch = snapshotFor("name-match", "unrelated-id", "eXaLtEd OrB", [10, 20, 5, 20]);
    const nonFiniteMatch = snapshotFor("non-finite", "chaos", "Unrelated Name", [Number.MAX_VALUE, Number.MIN_VALUE, Number.MAX_VALUE]);
    const routeWith = (...snapshots: MarketState["snapshots"]) => scanTriangularAndMultiHop({
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, ...snapshots],
    }, { minRoi: -1, minLiquidity: 0 }).find((strategy) => strategy.id === routeId);
    const baseline = routeWith();
    const byId = routeWith(idMatch);
    const byName = routeWith(nameMatch);
    const combined = routeWith(idMatch, nameMatch, nonFiniteMatch);

    expect(byId?.wear.volatilityWearEx).toBeGreaterThan(baseline?.wear.volatilityWearEx ?? 0);
    expect(byName?.wear.volatilityWearEx).toBeGreaterThan(byId?.wear.volatilityWearEx ?? 0);
    expect(combined).toEqual(byName);
  });

  it("prices graph route stale data from edge timestamps", () => {
    const withEdgeAge = (ageMinutes: number): MarketState => ({
      ...fixtureMarketState,
      exchangeEdges: fixtureMarketState.exchangeEdges.map((edge) => ({
        ...edge,
        capturedAt: new Date(Date.parse(fixtureMarketState.refreshedAt) - ageMinutes * 60 * 1000).toISOString(),
      })),
    });
    const routeById = (state: MarketState, id: string) => runDryRun(state, { top: 50, minRoi: -1, minLiquidity: 10 }).strategies.find((strategy) => strategy.id === id);
    const routeId = "triangular-chaos-vaal-exalted";
    const fresh = routeById(withEdgeAge(0), routeId);
    const stale = routeById(withEdgeAge(120), routeId);

    expect(fresh).toBeTruthy();
    expect(stale).toBeTruthy();
    expect(stale?.freshnessMinutes).toBe(120);
    expect(stale?.wear.staleDataWearEx).toBeGreaterThan(fresh?.wear.staleDataWearEx ?? 0);
    expect(stale?.expectedNetRoiNext1h).toBeLessThan(fresh?.expectedNetRoiNext1h ?? 0);
    expect(stale?.riskReasons.some((reason) => reason.includes("older than 90 minutes"))).toBe(true);
  });

  it("uses stock as the graph route capacity fallback when volume is unavailable", () => {
    expect(routeVolumeCap([
      exchangeEdge({ volumeEx: undefined, stock: 60 }),
      exchangeEdge({ volumeEx: undefined, stock: 45 }),
      exchangeEdge({ volumeEx: undefined, stock: 80 }),
    ])).toBe(45);
    expect(routeVolumeCap([
      exchangeEdge({ volumeEx: 12, stock: 2 }),
      exchangeEdge({ volumeEx: undefined, stock: 80 }),
    ])).toBe(12);
    expect(routeVolumeCap([
      exchangeEdge(),
      exchangeEdge({ volumeEx: Number.NaN, stock: -1 }),
    ])).toBe(0);
  });

  it("benchmarks baseline and experimental strategy families separately", () => {
    const backtest = runBacktest({ capitalEx: 1000, states: makeHistoricalFixtureStates() });
    const report = buildStrategyBenchmarkReport(fixtureMarketState, {
      top: 50,
      minRoi: 0.02,
      minLiquidity: 10,
      backtest,
      backtestEvidenceSource: "unit_fixture",
    });
    const byType = Object.fromEntries(report.families.map((family) => [family.type, family]));

    expect(report.benchmarkBaseline).toBe("triangular");
    expect(byType.triangular.label).toBe("baseline");
    expect(byType.quadrilateral.label).toBe("experimental");
    expect(byType.multi_hop.label).toBe("experimental");
    expect(byType.quadrilateral.candidateCount).toBeGreaterThan(0);
    expect(byType.quadrilateral.averageTotalWearEx).toBeGreaterThan(0);
    expect(byType.quadrilateral.recommendation).not.toBe("promote");
    expect(byType.quadrilateral.expectedEdge).toContain("fourth exchange leg");
    expect(byType.quadrilateral.routeEvaluatedSizeCountMedian).toBeGreaterThan(0);
    expect(byType.quadrilateral.routeSelectedSizeMedianEx).toBeGreaterThan(0);
    expect(byType.quadrilateral.routeSizingNetRoiMin).toBeLessThanOrEqual(byType.quadrilateral.routeSizingNetRoiMax);
    expect(byType.quadrilateral.routeSizingProfile).toContain("capital-aware sizing");
    expect(byType.quadrilateral.averageSourceDisagreement).toBeGreaterThan(0);
    expect(byType.quadrilateral.sourceDisagreementProfile).toContain("source disagreement");
    expect(byType.quadrilateral.averageSpreadPersistence).toBeGreaterThan(0);
    expect(byType.quadrilateral.spreadPersistenceProfile).toContain("spread persistence");
    expect(byType.quadrilateral.liquidityProfile).toContain("liquidity");
    expect(byType.quadrilateral.fillRiskProfile).toContain("fill risk");
    expect(byType.quadrilateral.drawdownEvidence.status).toBe("backtested");
    expect(byType.quadrilateral.drawdownEvidence.tradeCount).toBeGreaterThan(0);
    expect(byType.quadrilateral.drawdownEvidence.evidenceSource).toBe("unit_fixture");
    expect(byType.quadrilateral.drawdownEvidence.maxDrawdown).toBeGreaterThanOrEqual(0);
    expect(byType.quadrilateral.persistenceEvidence.status).toBe("persistent");
    expect(byType.quadrilateral.persistenceEvidence.observedWindows).toBe(4);
    expect(byType.quadrilateral.persistenceEvidence.requiredWindows).toBe(2);
    expect(byType.quadrilateral.promotionGate.minimumAverageLiquidityScore).toBe(60);
    expect(byType.quadrilateral.promotionGate.baselineMedianNetRoi).toBe(byType.triangular.netRoiMedian);
    expect(Array.isArray(byType.quadrilateral.promotionGate.failures)).toBe(true);
    expect(byType.multi_hop.drawdownEvidence.status).toBe("no_backtest_trades");
    expect(byType.multi_hop.persistenceEvidence.status).toBe("no_backtest_trades");
    expect(byType.multi_hop.benchmarkBaseline).toBe("triangular");
  });

  it("records graph caps in strategy benchmark evidence", () => {
    const report = buildStrategyBenchmarkEvidence(fixtureMarketState, {
      top: 20,
      minRoi: 0.02,
      minLiquidity: 10,
      graphMaxEdges: 30,
      graphMaxOutgoing: 3,
    });

    expect(report.graphCaps).toEqual({ maxEdges: 30, maxOutgoing: 3 });
    expect(report.notes).toContain("Route graph caps: maxEdges 30, maxOutgoing 3.");
  });

  it("summarizes baseline and experimental strategy families for scanner outputs", () => {
    const strategies = runDryRun(fixtureMarketState, { top: 50, minRoi: 0.02, minLiquidity: 10 }).strategies;
    const summary = summarizeStrategyFamilies(strategies);
    const baseline = summary.families.find((family) => family.label === "baseline");
    const experimental = summary.families.find((family) => family.label === "experimental");

    expect(summary.totalCandidates).toBe(strategies.length);
    expect(summary.baselineCandidateCount + summary.experimentalCandidateCount).toBe(strategies.length);
    expect(summary.baselineCandidateCount).toBeGreaterThan(0);
    expect(summary.experimentalCandidateCount).toBeGreaterThan(0);
    expect(experimental?.highRiskShare).toBeGreaterThanOrEqual(0);
    expect(experimental?.falsePositiveProxy).toBe(experimental?.highRiskShare);
    expect(experimental?.strategyTypes).toEqual(["quadrilateral", "multi_hop"]);
    expect(experimental?.benchmarkBaselines).toEqual(["triangular"]);
    expect(experimental?.hypotheses.join(" ")).toContain("Four-leg cycles");
    expect(experimental?.expectedEdges.join(" ")).toContain("constrained cycle");
    expect(experimental?.averageTotalWearEx).toBeGreaterThan(0);
    expect(experimental?.averageSourceDisagreement).toBeGreaterThan(0);
    expect(experimental?.averageSpreadPersistence).toBeGreaterThan(0);
    expect(experimental?.volumeMinMedianEx).toBeGreaterThan(0);
    expect(experimental?.maxRecommendedSizeMedianEx).toBeGreaterThan(0);
    expect(experimental?.sourceDisagreementProfile).toContain("source disagreement");
    expect(experimental?.spreadPersistenceProfile).toContain("spread persistence");
    expect(experimental?.liquidityProfile).toContain("liquidity");
    expect(experimental?.fillRiskProfile).toContain("fill risk");
    expect(experimental?.recommendation).toMatch(/watch|reject/);
    expect(experimental?.reason).toContain("Experimental");
    expect(experimental?.bestStrategyId).toBeTruthy();
    expect(baseline?.recommendation).toBe("baseline");
    expect(baseline?.bestStrategyId).toBeTruthy();
  });

  it("renders benchmark reports as markdown and csv", () => {
    const report = buildStrategyBenchmarkReport(fixtureMarketState, {
      top: 50,
      minRoi: 0.02,
      minLiquidity: 10,
      backtest: runBacktest({ capitalEx: 1000, states: makeHistoricalFixtureStates() }),
      backtestEvidenceSource: "unit_fixture",
    });
    const markdown = strategyBenchmarkMarkdown(report);
    const csv = strategyBenchmarkCsv(report);

    expect(markdown).toContain("# Strategy Benchmark");
    expect(markdown).toContain("quadrilateral");
    expect(markdown).toContain("avg wear");
    expect(markdown).toContain("avg source disagreement");
    expect(markdown).toContain("avg spread persistence");
    expect(markdown).toContain("size candidates");
    expect(markdown).toContain("selected size");
    expect(markdown).toContain("sizing ROI range");
    expect(markdown).toContain("capital-aware sizing");
    expect(markdown).toContain("gate failures");
    expect(markdown).toContain("Expected edge:");
    expect(markdown).toContain("backtested");
    expect(markdown).toContain("persistence");
    expect(csv.split("\n")[0]).toContain("false_positive_proxy");
    expect(csv.split("\n")[0]).toContain("average_total_wear_ex");
    expect(csv.split("\n")[0]).toContain("average_source_disagreement");
    expect(csv.split("\n")[0]).toContain("average_spread_persistence");
    expect(csv.split("\n")[0]).toContain("source_disagreement_profile");
    expect(csv.split("\n")[0]).toContain("spread_persistence_profile");
    expect(csv.split("\n")[0]).toContain("route_evaluated_size_count_median");
    expect(csv.split("\n")[0]).toContain("route_selected_size_median_ex");
    expect(csv.split("\n")[0]).toContain("route_sizing_net_roi_min");
    expect(csv.split("\n")[0]).toContain("route_sizing_net_roi_max");
    expect(csv.split("\n")[0]).toContain("route_sizing_profile");
    expect(csv.split("\n")[0]).toContain("expected_edge");
    expect(csv.split("\n")[0]).toContain("promotion_gate_failures");
    expect(csv.split("\n")[0]).toContain("drawdown_status");
    expect(csv.split("\n")[0]).toContain("drawdown_trade_count");
    expect(csv.split("\n")[0]).toContain("drawdown_evidence_source");
    expect(csv.split("\n")[0]).toContain("persistence_status");
    expect(csv.split("\n")[0]).toContain("persistence_observed_windows");
    expect(csv).toContain("multi_hop");
  });

  it("exposes strategy benchmark evidence through the read-only API", async () => {
    const response = await strategyBenchmarkApiGET(new Request("https://pot.test/api/strategies/benchmark?top=50&minRoi=0.02&minLiquidity=10&minPersistenceWindows=1&graphMaxEdges=30&graphMaxOutgoing=3"));
    const body = await response.json();
    const quadrilateral = body.report.families.find((family: { type: string }) => family.type === "quadrilateral");

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.report.benchmarkBaseline).toBe("triangular");
    expect(body.report.graphCaps).toEqual({ maxEdges: 30, maxOutgoing: 3 });
    expect(quadrilateral.drawdownEvidence.evidenceSource).toBe("no_history");
    expect(quadrilateral.persistenceEvidence.status).toBe("no_backtest_trades");
    expect(body.report.families.every((family: { routeSizingProfile: string }) =>
      typeof family.routeSizingProfile === "string" && family.routeSizingProfile.includes("sizing"),
    )).toBe(true);
  });

  it("bounds strategy benchmark API numeric parameters", async () => {
    const invalidResponse = await strategyBenchmarkApiGET(new Request(
      "https://pot.test/api/strategies/benchmark?top=50&pool=50&minRoi=-1&minLiquidity=-20&capitalEx=-10&backtestMaxTrades=0&backtestMaxPerType=99&minPersistenceWindows=0&graphMaxEdges=9999&graphMaxOutgoing=999",
    ));
    const boundedResponse = await strategyBenchmarkApiGET(new Request(
      "https://pot.test/api/strategies/benchmark?top=50&pool=50&minRoi=0&minLiquidity=0&capitalEx=1&backtestMaxTrades=1&backtestMaxPerType=10&minPersistenceWindows=1&graphMaxEdges=500&graphMaxOutgoing=50",
    ));
    const invalid = await invalidResponse.json();
    const bounded = await boundedResponse.json();
    const familyShape = (family: {
      type: string;
      candidateCount: number;
      promotedCount: number;
      rejectedCount: number;
      persistenceEvidence: { requiredWindows: number };
      drawdownEvidence: { tradeCount: number };
    }) => ({
      type: family.type,
      candidateCount: family.candidateCount,
      promotedCount: family.promotedCount,
      rejectedCount: family.rejectedCount,
      requiredWindows: family.persistenceEvidence.requiredWindows,
      drawdownTradeCount: family.drawdownEvidence.tradeCount,
    });

    expect(invalidResponse.status).toBe(200);
    expect(boundedResponse.status).toBe(200);
    expect(invalid.ok).toBe(true);
    expect(invalid.report.graphCaps).toEqual({ maxEdges: 500, maxOutgoing: 50 });
    expect(invalid.report.totalCandidates).toBe(bounded.report.totalCandidates);
    expect(invalid.report.families.map(familyShape)).toEqual(bounded.report.families.map(familyShape));
    expect(invalid.report.families.every((family: { persistenceEvidence: { requiredWindows: number } }) =>
      family.persistenceEvidence.requiredWindows >= 1,
    )).toBe(true);
  }, 15_000);

  it("renders strategy benchmark API evidence as markdown and csv", async () => {
    const jsonResponse = await strategyBenchmarkApiGET(new Request("https://pot.test/api/strategies/benchmark?top=1&backtest=false"));
    const markdownResponse = await strategyBenchmarkApiGET(new Request("https://pot.test/api/strategies/benchmark?format=markdown&top=50&minPersistenceWindows=1"));
    const csvResponse = await strategyBenchmarkApiGET(new Request("https://pot.test/api/strategies/benchmark?format=csv&top=50&minPersistenceWindows=1"));
    const json = await jsonResponse.json();
    const markdown = await markdownResponse.text();
    const csv = await csvResponse.text();

    expect(jsonResponse.status).toBe(200);
    expect(json.report.totalCandidates).toBe(1);
    expect(markdownResponse.status).toBe(200);
    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdownResponse.headers.get("content-disposition")).toContain("strategy-benchmark.md");
    expect(markdown).toContain("# Strategy Benchmark");
    expect(markdown).toContain("## Research Notes");
    expect(csvResponse.status).toBe(200);
    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("strategy-benchmark.csv");
    expect(csv.split("\n")[0]).toContain("promotion_gate_failures");
    expect(csv).toContain("quadrilateral");
  }, 15_000);

  it("rejects unknown strategy API formats", async () => {
    const listResponse = await strategiesApiGET(new Request("https://pot.test/api/strategies?format=yaml&top=1"));
    const benchmarkResponse = await strategyBenchmarkApiGET(new Request("https://pot.test/api/strategies/benchmark?format=yaml&top=1"));
    const detailResponse = await strategyDetailApiGET(
      new Request("https://pot.test/api/strategies/missing-strategy?format=yaml"),
      { params: Promise.resolve({ id: "missing-strategy" }) },
    );

    for (const response of [listResponse, benchmarkResponse, detailResponse]) {
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body).toMatchObject({
        ok: false,
        error: "unknown_format",
        format: "yaml",
        supportedFormats: ["json", "markdown", "md", "csv"],
      });
    }
  });

  it("exports scanner strategies from the API route as markdown and csv", async () => {
    const scanUrl = "https://pot.test/api/strategies?top=5&family=baseline&minRoiPct=10&minLiquidityScore=10&graphMaxEdges=30&graphMaxOutgoing=3";
    const jsonResponse = await strategiesApiGET(new Request(scanUrl));
    const baselineResponse = await strategiesApiGET(new Request("https://pot.test/api/strategies?top=5&family=baseline"));
    const allResponse = await strategiesApiGET(new Request("https://pot.test/api/strategies?top=50&family=all&minRoi=0.02&minLiquidityScore=10"));
    const markdownResponse = await strategiesApiGET(new Request(`${scanUrl}&format=markdown`));
    const csvResponse = await strategiesApiGET(new Request(`${scanUrl}&format=csv`));
    const json = await jsonResponse.json();
    const baselineJson = await baselineResponse.json();
    const allJson = await allResponse.json();
    const markdown = await markdownResponse.text();
    const csv = await csvResponse.text();

    expect(jsonResponse.status).toBe(200);
    expect(json.graphAudit.maxEdges).toBe(30);
    expect(json.graphAudit.maxOutgoing).toBe(3);
    expect(json.graphCaps.graphMaxEdges).toBe(30);
    expect(json.graphCaps.graphMaxOutgoing).toBe(3);
    expect(json.top).toBe(5);
    expect(json.pool).toBe(250);
    expect(json.filters.family).toBe("baseline");
    expect(json.filters.minRoiPct).toBe(10);
    expect(json.filters.minLiquidityScore).toBe(10);
    expect(json.strategies[0].familyLabel).toBe(strategyFamilyLabel(json.strategies[0].type));
    expect(json.strategies.every((strategy: { familyLabel: string }) => strategy.familyLabel === "baseline")).toBe(true);
    expect(json.filteredFamilySummary.totalCandidates).toBe(json.strategies.length);
    expect(json.filteredFamilySummary.experimentalCandidateCount).toBe(0);
    expect(json.candidateFamilySummary.baselineCandidateCount + json.candidateFamilySummary.experimentalCandidateCount).toBe(json.candidateCount);
    expect(baselineResponse.status).toBe(200);
    expect(baselineJson.filters.family).toBe("baseline");
    expect(baselineJson.strategies.length).toBeGreaterThan(0);
    expect(baselineJson.strategies.every((strategy: { familyLabel: string }) => strategy.familyLabel === "baseline")).toBe(true);
    expect(baselineJson.filteredFamilySummary.experimentalCandidateCount).toBe(0);
    expect(allResponse.status).toBe(200);
    expect(allJson.filters.family).toBe("all");
    expect(allJson.filteredFamilySummary.totalCandidates).toBe(allJson.strategies.length);
    expect(allJson.filteredFamilySummary.baselineCandidateCount + allJson.filteredFamilySummary.experimentalCandidateCount).toBe(allJson.strategies.length);
    expect(json.strategies.some((strategy: { sourceRefs: { iconUrl?: string }[] }) =>
      strategy.sourceRefs.some((ref) => Boolean(ref.iconUrl)),
    )).toBe(true);
    expect(json.strategies.some((strategy: { steps: { assetIconUrl?: string; outputAssetIconUrl?: string }[] }) =>
      strategy.steps.some((step) => step.assetIconUrl || step.outputAssetIconUrl),
    )).toBe(true);
    expect(markdownResponse.status).toBe(200);
    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdownResponse.headers.get("content-disposition")).toContain("strategy-scan.md");
    expect(markdown).toContain("# Strategy Scan");
    expect(markdown).toContain("- filter family: baseline");
    expect(markdown).toContain("- filter min ROI pct: 10");
    expect(markdown).toContain("- filter min liquidity score: 10");
    expect(markdown).toContain("- graph max edges: 30");
    expect(markdown).toContain("- graph max outgoing: 3");
    expect(markdown).toContain("# Family Comparison");
    expect(markdown).toContain("- baseline filtered:");
    expect(markdown).toContain("- experimental filtered:");
    expect(markdown).toContain("# Execution Playbooks");
    expect(csvResponse.status).toBe(200);
    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("strategy-scan.csv");
    const header = csv.split("\n")[0];
    expect(header).toContain("net_roi");
    expect(header).toContain("gross_roi");
    expect(header).toContain("source_disagreement");
    expect(header).toContain("spread_persistence");
    expect(header).toContain("route_ideal_gross_roi");
    expect(header).toContain("route_realized_gross_roi");
    expect(header).toContain("route_rounding_roi_drag");
    expect(header).toContain("route_evaluated_size_count");
    expect(header).toContain("route_selected_size_ex");
    expect(header).toContain("route_sizing_net_roi_min");
    expect(header).toContain("route_sizing_net_roi_max");
    expect(header).toContain("expected_next_hour_net_roi");
    expect(header).toContain("fill_probability");
    expect(header).toContain("total_wear_ex");
    expect(header).toContain("source_disagreement_wear_ex");
    expect(header).toContain("source_ids");
    expect(header).toContain("source_refs");
    expect(header).toContain("playbook_steps");
    expect(header).toContain("risk_reasons");
    expect(header).toContain("abort_conditions");
    expect(header).toContain("family_label");
    expect(header).toContain("asset_icon_urls");
    expect(header).toContain("filter_family");
    expect(header).toContain("filter_min_roi_pct");
    expect(header).toContain("filter_min_liquidity_score");
    expect(header).toContain("candidate_count");
    expect(header).toContain("filtered_count");
    expect(header).toContain("graph_max_edges");
    expect(header).toContain("graph_max_outgoing");
    const csvHeader = csvRow(csv.split("\n")[0]);
    const firstCsvRow = csvRow(csv.split("\n")[1]);
    expect(csvValue(csvHeader, firstCsvRow, "scan_row_type")).toBe("strategy");
    expect(csvValue(csvHeader, firstCsvRow, "filter_top")).toBe("5");
    expect(csvValue(csvHeader, firstCsvRow, "filter_pool")).toBe("250");
    expect(csvValue(csvHeader, firstCsvRow, "filter_min_roi_pct")).toBe("10");
    expect(csvValue(csvHeader, firstCsvRow, "filter_min_liquidity_score")).toBe("10");
    expect(csvValue(csvHeader, firstCsvRow, "filter_family")).toBe("baseline");
    expect(csvValue(csvHeader, firstCsvRow, "graph_max_edges")).toBe("30");
    expect(csvValue(csvHeader, firstCsvRow, "graph_max_outgoing")).toBe("3");
    expect(csv).toContain("field=");
    expect(csvValue(csvHeader, firstCsvRow, "playbook_steps")).toContain("Step 1:");
    expect(csv).toContain("https://web.poecdn.com/");
  }, 15_000);

  it("keeps scanner CSV provenance when filters return no strategies", async () => {
    const response = await strategiesApiGET(new Request(
      "https://pot.test/api/strategies?format=csv&top=5&family=experimental&source=missing-source&minRoiPct=10&minLiquidityScore=10&graphMaxEdges=30&graphMaxOutgoing=3",
    ));
    const csv = await response.text();
    const lines = csv.trim().split("\n");
    const header = csvRow(lines[0]);
    const contextRow = csvRow(lines[1]);

    expect(response.status).toBe(200);
    expect(lines).toHaveLength(2);
    expect(csvValue(header, contextRow, "scan_row_type")).toBe("scan_context");
    expect(csvValue(header, contextRow, "filtered_count")).toBe("0");
    expect(csvValue(header, contextRow, "filter_family")).toBe("experimental");
    expect(csvValue(header, contextRow, "filter_min_roi_pct")).toBe("10");
    expect(csvValue(header, contextRow, "filter_min_liquidity_score")).toBe("10");
    expect(csvValue(header, contextRow, "graph_max_edges")).toBe("30");
    expect(csvValue(header, contextRow, "graph_max_outgoing")).toBe("3");
  }, 15_000);

  it("exports strategy detail from the API route as markdown and csv", async () => {
    const listResponse = await strategiesApiGET(new Request("https://pot.test/api/strategies?top=1"));
    const list = await listResponse.json();
    const id = list.strategies[0].id as string;
    const playbookStep = list.strategies[0].manualExecution[0] as string;
    const response = await strategyDetailApiGET(
      new Request(`https://pot.test/api/strategies/${encodeURIComponent(id)}?format=markdown`),
      { params: Promise.resolve({ id }) },
    );
    const csvResponse = await strategyDetailApiGET(
      new Request(`https://pot.test/api/strategies/${encodeURIComponent(id)}?format=csv`),
      { params: Promise.resolve({ id }) },
    );
    const markdown = await response.text();
    const csv = await csvResponse.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(response.headers.get("content-disposition")).toContain("strategy-detail.md");
    expect(markdown).toContain("# Strategy Detail:");
    expect(markdown).toContain(id);
    expect(markdown).toContain("family label:");
    expect(markdown).toContain("asset_icon");
    expect(markdown).toContain("## Benchmark Family");
    expect(markdown).toContain("### Promotion Gate Audit");
    expect(markdown).toContain("| median_roi_gate |");
    expect(markdown).toContain("| false_positive_proxy |");
    expect(markdown).toContain("Manual boundary:");
    expect(csvResponse.status).toBe(200);
    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("strategy-detail.csv");
    const csvHeader = csv.split("\n")[0];
    expect(csvHeader).toContain("strategy_id");
    expect(csvHeader).toContain("route_ideal_gross_roi");
    expect(csvHeader).toContain("source_disagreement");
    expect(csvHeader).toContain("spread_persistence");
    expect(csvHeader).toContain("route_realized_gross_roi");
    expect(csvHeader).toContain("route_rounding_roi_drag");
    expect(csvHeader).toContain("route_evaluated_size_count");
    expect(csvHeader).toContain("route_selected_size_ex");
    expect(csvHeader).toContain("route_sizing_net_roi_min");
    expect(csvHeader).toContain("route_sizing_net_roi_max");
    expect(csvHeader).toContain("benchmark_baseline");
    expect(csvHeader).toContain("source_refs");
    expect(csvHeader).toContain("playbook_steps");
    expect(csvHeader).toContain("benchmark_average_source_disagreement");
    expect(csvHeader).toContain("benchmark_average_spread_persistence");
    expect(csvHeader).toContain("promotion_gate_failures");
    expect(csvHeader).toContain("median_roi_gate");
    expect(csvHeader).toContain("false_positive_proxy");
    expect(csv).toContain(id);
    expect(csv).toContain("field=");
    expect(csv).toContain(playbookStep);
    expect(csv).toContain("research-only; does not execute trades");

    const missingResponse = await strategyDetailApiGET(
      new Request("https://pot.test/api/strategies/missing-strategy?format=csv"),
      { params: Promise.resolve({ id: "missing-strategy" }) },
    );
    const missingCsv = await missingResponse.text();

    expect(missingResponse.status).toBe(404);
    expect(missingResponse.headers.get("content-type")).toContain("text/csv");
    expect(missingResponse.headers.get("content-disposition")).toContain("strategy-detail.csv");
    expect(missingCsv.split("\n")[0]).toContain("error");
    expect(missingCsv).toContain("strategy_not_found");
  }, 15_000);

  it("resolves scanner-exported strategy ids with matching detail scan params", async () => {
    const scanParams = "top=80&family=all&minRoi=0.02&minLiquidityScore=10";
    const listResponse = await strategiesApiGET(new Request(`https://pot.test/api/strategies?${scanParams}`));
    const markdownResponse = await strategiesApiGET(new Request(`https://pot.test/api/strategies?format=markdown&${scanParams}`));
    const csvResponse = await strategiesApiGET(new Request(`https://pot.test/api/strategies?format=csv&${scanParams}`));
    const list = await listResponse.json();
    const exportedStrategy = list.strategies.at(-1);
    const markdown = await markdownResponse.text();
    const csv = await csvResponse.text();

    expect(listResponse.status).toBe(200);
    expect(markdownResponse.status).toBe(200);
    expect(csvResponse.status).toBe(200);
    expect(list.strategies.length).toBeGreaterThan(0);
    expect(exportedStrategy.id).toBeTruthy();
    expect(markdown).toContain(exportedStrategy.id);
    expect(csv).toContain(exportedStrategy.id);

    const detailResponse = await strategyDetailApiGET(
      new Request(`https://pot.test/api/strategies/${encodeURIComponent(exportedStrategy.id)}?${scanParams}`),
      { params: Promise.resolve({ id: exportedStrategy.id }) },
    );
    const detail = await detailResponse.json();

    expect(detailResponse.status).toBe(200);
    expect(detail.ok).toBe(true);
    expect(detail.strategy.id).toBe(exportedStrategy.id);
  }, 15_000);

  it("looks up benchmark family evidence for strategy detail panels", () => {
    const report = buildStrategyBenchmarkEvidence(fixtureMarketState, { top: 50, minRoi: 0.02, minLiquidity: 10, backtest: runBacktest({ states: makeHistoricalFixtureStates() }) });
    const family = strategyBenchmarkFamily(report, "quadrilateral");

    expect(family?.type).toBe("quadrilateral");
    expect(family?.drawdownEvidence.status).toBe("backtested");
    expect(family?.persistenceEvidence.status).toBe("persistent");
    expect(strategyBenchmarkFamily(report, "multi_hop")?.drawdownEvidence.status).toBe("no_backtest_trades");
    expect(strategyBenchmarkFamily(report, "multi_hop")?.persistenceEvidence.status).toBe("no_backtest_trades");
  });

  it("filters scanner strategies by family, liquidity, source quality, source, and freshness", () => {
    const strategies = runDryRun(fixtureMarketState, { top: 50, minRoi: 0.02, minLiquidity: 10 }).strategies;
    const sourceId = strategySourceIds(strategies[0])[0];
    const now = new Date(Date.parse(strategies[0].generatedAt) + 30 * 60_000);
    const experimental = filterStrategiesForScanner(strategies, {
      ...defaultScannerStrategyFilters,
      family: "experimental",
    }, now);

    expect(strategySourceIds(strategies[0]).length).toBeGreaterThan(0);
    expect(freshnessMinutes(strategies[0], now)).toBe(30);
    expect(experimental.length).toBeGreaterThan(0);
    expect(experimental.every((strategy) => strategy.familyLabel === "experimental")).toBe(true);

    const filtered = filterStrategiesForScanner(strategies, {
      ...defaultScannerStrategyFilters,
      family: "baseline",
      minLiquidityScore: 50,
      minSpreadPersistencePct: 50,
      maxSourceDisagreementPct: 20,
      sourceId,
      freshness: "60m",
    }, now);

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((strategy) => strategy.familyLabel === "baseline")).toBe(true);
    expect(filtered.every((strategy) => strategy.liquidityScore >= 50)).toBe(true);
    expect(filtered.every((strategy) => strategy.spreadPersistence >= 0.5)).toBe(true);
    expect(filtered.every((strategy) => strategy.sourceDisagreement <= 0.2)).toBe(true);
    expect(filtered.every((strategy) => strategySourceIds(strategy).includes(sourceId))).toBe(true);
    expect(filtered.every((strategy) => freshnessMinutes(strategy, now) <= 60)).toBe(true);
  });

  it("parses scanner filter params for shareable UI and API queries", () => {
    const params = new URLSearchParams({
      minRoi: "0.12",
      minLiquidityScore: "65",
      minSpreadPersistencePct: "55",
      maxSourceDisagreementPct: "12",
      risk: "high",
      type: "quadrilateral",
      family: "experimental",
      source: "poe2scout",
      freshness: "24h",
      top: "40",
      pool: "300",
    });
    const filters = scannerStrategyFiltersFromParams(params);

    expect(filters.minRoiPct).toBe(12);
    expect(filters.minLiquidityScore).toBe(65);
    expect(filters.minSpreadPersistencePct).toBe(55);
    expect(filters.maxSourceDisagreementPct).toBe(12);
    expect(filters.risk).toBe("high");
    expect(filters.type).toBe("quadrilateral");
    expect(filters.family).toBe("experimental");
    expect(filters.sourceId).toBe("poe2scout");
    expect(filters.freshness).toBe("24h");
    expect(scannerStrategyLimitFromParams(params)).toBe(40);
    expect(scannerStrategyPoolFromParams(params)).toBe(300);
  });

  it("looks up strategy details and recipe fallback ids for APIs and pages", () => {
    const strategies = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 }).strategies;
    const found = lookupStrategy(strategies, fixtureMarketState, strategies[0].id);
    const fallbackRecipe = {
      id: "fixture-filtered-recipe",
      inputAssetName: "Filtered Input",
      outputAssetName: "Filtered Output",
      inputQuantity: 3,
      outputQuantity: 1,
      sourceId: "poe2db",
      confidence: 0.9,
      notes: "Fixture recipe used to verify unavailable strategy detail context.",
    };
    const stateWithFallback = {
      ...fixtureMarketState,
      recipes: [...fixtureMarketState.recipes, fallbackRecipe],
    };
    const missing = lookupStrategy(strategies, stateWithFallback, recipeStrategyId(fallbackRecipe));

    expect(found.found).toBe(true);
    expect(found.strategy?.id).toBe(strategies[0].id);
    expect(missing.found).toBe(false);
    expect(missing.recipe?.outputAssetName).toBe("Filtered Output");
  });
});
