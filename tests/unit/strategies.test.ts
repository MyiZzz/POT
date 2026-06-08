import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { runDryRun } from "@/lib/simulation/dryRun";
import { buildExchangeGraph } from "@/lib/strategies/graph/buildExchangeGraph";
import { cycleKey, findSimpleCycles, isSimpleCycle } from "@/lib/strategies/graph/cycleSearch";

describe("dry-run strategy scanner", () => {
  it("generates recipe, cross-source, triangular, and quadrilateral opportunities from fixture data", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });
    const types = new Set(result.strategies.map((strategy) => strategy.type));

    expect(types.has("recipe_3_to_1")).toBe(true);
    expect(types.has("cross_currency_flip")).toBe(true);
    expect(types.has("triangular")).toBe(true);
    expect(types.has("quadrilateral")).toBe(true);
  });

  it("keeps every strategy traceable and manual-only", () => {
    const result = runDryRun(fixtureMarketState, { top: 20, minRoi: 0.03, minLiquidity: 10 });

    for (const strategy of result.strategies) {
      expect(strategy.sourceRefs.length).toBeGreaterThan(0);
      expect(strategy.manualExecution.join(" ").toLowerCase()).toContain("verify");
      expect(strategy.steps.every((step) => step.action !== "verify" || step.notes.length > 0)).toBe(true);
      expect(strategy.wear.totalWearEx).toBeGreaterThan(0);
      expect(strategy.netProfitEx).toBeLessThan(strategy.grossProfitEx);
      expect(strategy.riskReasons.length).toBeGreaterThan(0);
    }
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
});
