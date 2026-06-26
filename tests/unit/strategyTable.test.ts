import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StrategyTable } from "@/components/StrategyTable";
import { defaultScannerStrategyFilters } from "@/lib/strategies/strategyFilters";
import type { Strategy } from "@/lib/types";

function makeStrategy(): Strategy {
  return {
    id: "strategy-table-fixture",
    type: "triangular",
    familyLabel: "experimental",
    title: "Strategy table fixture",
    league: "Runes of Aldur",
    realm: "poe2",
    generatedAt: "2026-06-21T11:50:00.000Z",
    freshnessMinutes: 10,
    steps: [{ action: "buy", assetName: "Exalted Orb", quantity: 1, priceEx: 1, notes: "fixture" }],
    capitalRequiredEx: 10,
    grossProfitEx: 1,
    grossRoi: 0.1,
    sourceDisagreement: 0.12,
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
    sourceRefs: [{
      sourceId: "poe2scout",
      capturedAt: "2026-06-21T11:50:00.000Z",
      priceField: "priceEx",
    }],
    manualExecution: [],
    rejectConditions: [],
  };
}

describe("StrategyTable", () => {
  it("surfaces next-hour and fill estimates in the scanner row", () => {
    const html = renderToStaticMarkup(createElement(StrategyTable, {
      strategies: [makeStrategy()],
      locale: "en",
      initialFilters: {
        ...defaultScannerStrategyFilters,
        family: "experimental",
        minRoiPct: 3.5,
        sourceId: "poe2scout",
      },
      initialGraphCaps: { graphMaxEdges: 30, graphMaxOutgoing: 3 },
      initialTop: 40,
      initialPool: 120,
    }));

    expect(html).toContain("Expected T+1h 7.0%");
    expect(html).toContain("Fill probability 80.0%");
    expect(html).toContain("floor 20.000 Ex / size 5.000 Ex");
    expect(html).toContain("/api/strategies?minRoiPct=3.5");
    expect(html).toContain("family=experimental");
    expect(html).toContain("sourceId=poe2scout");
    expect(html).toContain("graphMaxEdges=30");
    expect(html).toContain("graphMaxOutgoing=3");
    expect(html).toContain("name=\"top\" value=\"40\"");
    expect(html).toContain("name=\"pool\" value=\"120\"");
    expect(html).toContain("top=40");
    expect(html).toContain("pool=120");
    expect(html).toContain("format=csv");
    expect(html).toContain("format=markdown");
  });
});
