import { describe, expect, it } from "vitest";
import { fixtureMarketState, makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { runBacktest } from "@/lib/simulation/backtest";
import { scanStrategies } from "@/lib/strategies/ranking";
import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
} from "@/lib/strategies/strategyFilters";

describe("1h-lag resilience & Alva live break-even guard", () => {
  it("attaches additive lagResilience metadata and live break-even prices to scanned strategies", () => {
    const strategies = scanStrategies(fixtureMarketState, { top: 50, minRoi: 0.03, minLiquidity: 10 });
    expect(strategies.length).toBeGreaterThan(0);

    for (const strategy of strategies) {
      expect(strategy.lagResilience).toBeDefined();
      const lr = strategy.lagResilience!;
      expect(lr.lagHorizonMinutes).toBeGreaterThanOrEqual(60);
      expect(lr.volatilityDragRoi).toBeGreaterThan(0);
      expect(lr.persistenceScore).toBeGreaterThanOrEqual(0);
      expect(lr.persistenceScore).toBeLessThanOrEqual(100);
      expect(lr.liveBreakEven.summary.length).toBeGreaterThan(10);
      if (strategy.type === "recipe_3_to_1") {
        expect(lr.liveBreakEven.maxBuyPriceEx).toBeGreaterThan(0);
        expect(lr.liveBreakEven.minSellPriceEx).toBeGreaterThan(0);
      } else if (strategy.type === "triangular" || strategy.type === "quadrilateral") {
        expect(lr.liveBreakEven.minLoopMultiplier).toBeGreaterThan(1);
      }
    }
  });

  it("keeps default scanner filters unchanged and supports optional lagResilientOnly URL toggle", () => {
    const parsedDefault = scannerStrategyFiltersFromParams(new URLSearchParams());
    expect(parsedDefault).toEqual(defaultScannerStrategyFilters);
    expect("lagResilientOnly" in parsedDefault).toBe(false);

    const parsedEnabled = scannerStrategyFiltersFromParams(new URLSearchParams({ lagResilientOnly: "1" }));
    expect(parsedEnabled.lagResilientOnly).toBe(true);

    const parsedAlias = scannerStrategyFiltersFromParams(new URLSearchParams({ makerOnly: "true" }));
    expect(parsedAlias.lagResilientOnly).toBe(true);

    const strategies = scanStrategies(fixtureMarketState, { top: 50, minRoi: 0.03, minLiquidity: 10 });
    const filtered = filterStrategiesForScanner(strategies, {
      ...defaultScannerStrategyFilters,
      family: "all",
      lagResilientOnly: true,
    });
    expect(filtered.every((strategy) => strategy.lagResilience?.makerReady === true)).toBe(true);
  });

  it("supports lagResilientOnly and maker executionStyle in runBacktest without altering defaults", () => {
    const states = makeHistoricalFixtureStates();
    const defaultResult = runBacktest({ states, capitalEx: 1000, minRoi: 0.03, minLiquidity: 10 });
    const makerResult = runBacktest({
      states,
      capitalEx: 1000,
      minRoi: 0.03,
      minLiquidity: 10,
      lagResilientOnly: true,
      executionStyle: "maker",
    });

    expect(defaultResult.strategiesGenerated).toBeGreaterThan(0);
    expect(makerResult.strategiesGenerated).toBeGreaterThan(0);
    expect(makerResult.strategiesGenerated).toBeLessThanOrEqual(defaultResult.strategiesGenerated);
    expect(makerResult.winRate).toBeGreaterThanOrEqual(0);
    expect(makerResult.winRate).toBeLessThanOrEqual(1);
  });
});
