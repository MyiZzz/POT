import { describe, expect, it } from "vitest";

import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
  freshnessMinutes,
  scannerStrategyFiltersFromParams,
  scannerStrategyGraphCapsFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
  strategySourceIds,
  type ScannerStrategyFilters,
} from "@/lib/strategies/strategyFilters";
import type { Strategy } from "@/lib/types";

const NOW = new Date("2026-06-21T12:00:00.000Z");

function makeStrategy(overrides: Partial<Strategy> & Pick<Strategy, "id">): Strategy {
  const base: Strategy = {
    id: overrides.id,
    type: "triangular",
    familyLabel: "experimental",
    title: overrides.id,
    league: "Runes of Aldur",
    realm: "poe2",
    generatedAt: "2026-06-21T11:50:00.000Z",
    freshnessMinutes: 10,
    steps: [
      {
        action: "buy",
        assetName: "Exalted Orb",
        quantity: 1,
        priceEx: 1,
        notes: "fixture",
      },
    ],
    capitalRequiredEx: 10,
    grossProfitEx: 1,
    grossRoi: 0.1,
    sourceDisagreement: 0,
    spreadPersistence: 0.72,
    wear: {
      goldCost: 100,
      goldCostExEquivalent: 0.01,
      slippageWearEx: 0.01,
      staleDataWearEx: 0,
      sourceDisagreementWearEx: 0,
      volatilityWearEx: 0,
      totalWearEx: 0.02,
    },
    netProfitEx: 0.8,
    netRoi: 0.08,
    expectedNetRoiNext1h: 0.07,
    volumeMinEx: 20,
    maxRecommendedSizeEx: 5,
    roundingLossEx: 0,
    liquidityScore: 75,
    predictionScore: 70,
    fillProbabilityEstimate: 0.8,
    riskLevel: "medium",
    riskReasons: [],
    predictionExplanation: [],
    sourceRefs: [
      {
        sourceId: "poe_ninja",
        capturedAt: "2026-06-21T11:50:00.000Z",
        priceField: "chaosValue",
      },
    ],
    manualExecution: [],
    rejectConditions: [],
  };

  return { ...base, ...overrides };
}

function filters(overrides: Partial<ScannerStrategyFilters> = {}): ScannerStrategyFilters {
  return {
    ...defaultScannerStrategyFilters,
    minRoiPct: 0,
    family: "all",
    ...overrides,
  };
}

describe("scannerStrategyFiltersFromParams", () => {
  it("parses current and legacy scanner query params", () => {
    const parsed = scannerStrategyFiltersFromParams(
      new URLSearchParams({
        minRoi: "0.125",
        minLiquidity: "42",
        minSpreadPersistence: "0.5",
        maxSourceDisagreement: "0.18",
        risk: "high",
        type: "quadrilateral",
        label: "experimental",
        source: "poe2scout",
        freshness: "60m",
      }),
    );

    expect(parsed).toEqual({
      minRoiPct: 12.5,
      minLiquidityScore: 42,
      minSpreadPersistencePct: 50,
      maxSourceDisagreementPct: 18,
      risk: "high",
      type: "quadrilateral",
      family: "experimental",
      sourceId: "poe2scout",
      freshness: "60m",
    });
  });

  it("clamps numeric params and falls back from invalid enum values", () => {
    const parsed = scannerStrategyFiltersFromParams({
      minRoiPct: "999",
      minLiquidityScore: "-5",
      minSpreadPersistencePct: "101",
      maxSourceDisagreementPct: "-10",
      risk: "critical",
      type: "loop",
      family: "unreviewed",
      sourceId: "  poe_ninja  ",
      freshness: "soon",
    });

    expect(parsed).toEqual({
      minRoiPct: 500,
      minLiquidityScore: 0,
      minSpreadPersistencePct: 100,
      maxSourceDisagreementPct: 0,
      risk: "all",
      type: "all",
      family: "baseline",
      sourceId: "poe_ninja",
      freshness: "all",
    });
  });

  it("bounds scanner result limits independently from filters", () => {
    expect(scannerStrategyLimitFromParams({ top: "0" })).toBe(1);
    expect(scannerStrategyLimitFromParams({ top: "13.6" })).toBe(14);
    expect(scannerStrategyLimitFromParams({ top: "999" })).toBe(250);
    expect(scannerStrategyPoolFromParams({ pool: "5" })).toBe(20);
    expect(scannerStrategyPoolFromParams({ pool: "999" })).toBe(500);
  });

  it("parses scanner graph caps from API and CLI-style query params", () => {
    expect(scannerStrategyGraphCapsFromParams({
      graphMaxEdges: "30.4",
      graphMaxOutgoing: "3",
    })).toEqual({ graphMaxEdges: 30, graphMaxOutgoing: 3 });
    expect(scannerStrategyGraphCapsFromParams(new URLSearchParams({
      "graph-max-edges": "25",
      "graph-max-outgoing": "2.2",
    }))).toEqual({ graphMaxEdges: 25, graphMaxOutgoing: 2 });
    expect(scannerStrategyGraphCapsFromParams({
      graphMaxEdges: "0.2",
      graphMaxOutgoing: "999",
    })).toEqual({ graphMaxEdges: 1, graphMaxOutgoing: 50 });
  });
});

describe("filterStrategiesForScanner", () => {
  const strategies = [
    makeStrategy({
      id: "fresh-triangle",
      type: "triangular",
      familyLabel: "experimental",
      netRoi: 0.09,
      sourceDisagreement: 0.08,
      liquidityScore: 80,
      spreadPersistence: 0.74,
      riskLevel: "medium",
      generatedAt: "2026-06-21T11:50:00.000Z",
      sourceRefs: [
        {
          sourceId: "poe2scout",
          capturedAt: "2026-06-21T11:50:00.000Z",
          priceField: "ask",
        },
        {
          sourceId: "poe_ninja",
          capturedAt: "2026-06-21T11:50:00.000Z",
          priceField: "chaosValue",
        },
        {
          sourceId: "poe_ninja",
          capturedAt: "2026-06-21T11:50:00.000Z",
          priceField: "divineValue",
        },
      ],
    }),
    makeStrategy({
      id: "stale-cross-source",
      type: "cross_currency_flip",
      familyLabel: "baseline",
      netRoi: 0.04,
      sourceDisagreement: 0.18,
      liquidityScore: 90,
      spreadPersistence: 0.9,
      riskLevel: "low",
      generatedAt: "2026-06-20T09:30:00.000Z",
      sourceRefs: [
        {
          sourceId: "poe2scout",
          capturedAt: "2026-06-20T09:30:00.000Z",
          priceField: "ask",
        },
      ],
    }),
    makeStrategy({
      id: "low-roi-triangle",
      netRoi: 0.02,
      sourceDisagreement: 0.05,
      liquidityScore: 85,
      spreadPersistence: 0.8,
      generatedAt: "2026-06-21T11:55:00.000Z",
    }),
    makeStrategy({
      id: "thin-liquidity-triangle",
      netRoi: 0.12,
      sourceDisagreement: 0.04,
      liquidityScore: 10,
      spreadPersistence: 0.85,
      riskLevel: "high",
      generatedAt: "2026-06-21T11:55:00.000Z",
    }),
  ];

  it("keeps experimental routes out of the default scanner list", () => {
    const filtered = filterStrategiesForScanner(strategies, defaultScannerStrategyFilters, NOW);

    expect(defaultScannerStrategyFilters.family).toBe("baseline");
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((strategy) => strategy.familyLabel === "baseline")).toBe(true);
  });

  it("applies ROI, liquidity, risk, type, family, source, and freshness together", () => {
    const filtered = filterStrategiesForScanner(
      strategies,
      filters({
        minRoiPct: 5,
        minLiquidityScore: 50,
        minSpreadPersistencePct: 70,
        maxSourceDisagreementPct: 10,
        risk: "medium",
        type: "triangular",
        family: "experimental",
        sourceId: "poe_ninja",
        freshness: "15m",
      }),
      NOW,
    );

    expect(filtered.map((strategy) => strategy.id)).toEqual(["fresh-triangle"]);
  });

  it("can isolate stale opportunities for review", () => {
    const filtered = filterStrategiesForScanner(
      strategies,
      filters({
        freshness: "stale",
      }),
      NOW,
    );

    expect(filtered.map((strategy) => strategy.id)).toEqual(["stale-cross-source"]);
  });

  it("filters scanner candidates by spread persistence threshold", () => {
    const filtered = filterStrategiesForScanner(
      strategies,
      filters({
        minSpreadPersistencePct: 85,
      }),
      NOW,
    );

    expect(filtered.map((strategy) => strategy.id)).toEqual(["stale-cross-source", "thin-liquidity-triangle"]);
  });

  it("filters scanner candidates by maximum source disagreement threshold", () => {
    const filtered = filterStrategiesForScanner(
      strategies,
      filters({
        maxSourceDisagreementPct: 5,
      }),
      NOW,
    );

    expect(filtered.map((strategy) => strategy.id)).toEqual(["low-roi-triangle", "thin-liquidity-triangle"]);
  });

  it("returns sorted unique source ids for facet options", () => {
    expect(strategySourceIds(strategies[0])).toEqual(["poe2scout", "poe_ninja"]);
  });
});

describe("freshnessMinutes", () => {
  it("rounds strategy age in minutes and treats invalid timestamps as stale", () => {
    expect(freshnessMinutes({ generatedAt: "2026-06-21T11:44:31.000Z" }, NOW)).toBe(15);
    expect(freshnessMinutes({ generatedAt: "invalid" }, NOW)).toBe(Number.POSITIVE_INFINITY);
  });
});
