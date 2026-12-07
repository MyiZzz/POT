import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

import { GET as quantApiGET } from "@/app/api/quant/route";
import { GET as quantBacktestApiGET } from "@/app/api/quant/backtest/route";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { summarizeMarketAssets } from "@/lib/market/browser";
import { buildQuantBacktestStatesFromMarketState, runQuantSignalBacktest } from "@/lib/quant/backtest";
import { quantBacktestCsv, quantSignalCsv } from "@/lib/reports/quantCsv";
import { quantBacktestMarkdown, quantSignalMarkdown } from "@/lib/reports/markdown";
import {
  buildQuantSignalReport,
  buildQuantSignalsForAsset,
  parseQuantSignalLabel,
  type QuantSignalFamily,
  type QuantSignalLabel,
} from "@/lib/quant/signals";
import {
  filterQuantSignalReport,
  parseQuantSignalFamily,
  parseQuantSignalFilterPreset,
  parseQuantSignalFilters,
  QUANT_SIGNAL_FILTER_PRESETS,
  quantBacktestFamilyLabelDrilldowns,
  quantBacktestPresetCategoryDrilldowns,
  quantSignalDrilldownGroups,
  quantSignalHref,
} from "@/lib/quant/view";
import type { MarketSnapshot } from "@/lib/types";

describe("quant signal report", () => {
  it("generates every required signal family from fixture history", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 300 });
    const families = new Set(report.signals.map((signal) => signal.family));
    const required: QuantSignalFamily[] = [
      "trend_momentum",
      "mean_reversion",
      "volume_expansion",
      "relative_strength",
      "volatility_breakout",
      "season_phase",
      "cross_source_disagreement",
    ];

    for (const family of required) {
      expect(families.has(family)).toBe(true);
      expect(report.byFamily[family]).toBeGreaterThan(0);
    }
  });

  it("keeps full report bytes and shared season age metrics stable", () => {
    const report = buildQuantSignalReport({
      ...fixtureMarketState,
      league: "Runes of Aldur",
      snapshots: fixtureMarketState.snapshots.map((row) => ({ ...row, league: "Runes of Aldur" })),
      exchangeEdges: fixtureMarketState.exchangeEdges.map((row) => ({ ...row, league: "Runes of Aldur" })),
    }, { top: 300 });
    const hash = createHash("sha256").update(JSON.stringify(report)).digest("hex");
    const seasonSignals = report.signals.filter((signal) => signal.family === "season_phase");

    expect(hash).toBe("56e712db76ec852d070fa8347f6164c40616add5bab3f6b65266909d527d0635");
    expect(seasonSignals).toHaveLength(11);
    expect(seasonSignals.every((signal) => signal.metrics.observedAgeHours === 5 && signal.metrics.seasonPhase === "early")).toBe(true);
  });

  it("reuses market summaries without changing filtered signals or mutating inputs", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const original = JSON.stringify(assets);
    for (const options of [{}, { category: "currency", top: 8 }, { assetLimit: 0 }]) {
      expect(buildQuantSignalReport(fixtureMarketState, options, assets)).toEqual(buildQuantSignalReport(fixtureMarketState, options));
    }
    expect(JSON.stringify(assets)).toBe(original);
  });

  it("uses the required research labels and explainable reasons", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 300 });
    const labels: QuantSignalLabel[] = [
      "Watch",
      "Accumulate Candidate",
      "Avoid / Distribution Risk",
      "Experimental",
    ];

    for (const label of labels) {
      expect(report.byLabel[label]).toBeGreaterThanOrEqual(0);
    }
    expect(report.signals.length).toBeGreaterThan(0);
    expect(report.signals.every((signal) => signal.reasons.length > 0)).toBe(true);
    expect(report.signals.every((signal) => signal.score >= 0 && signal.score <= 100)).toBe(true);
    expect(report.signals.every((signal) => signal.confidence >= 0 && signal.confidence <= 1)).toBe(true);
  });

  it("tracks recent-high breakout and consecutive close runs for trend signals", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyPrices = [100, 103, 106, 110, 116, 130];
    const breakoutSnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "momentum-breakout",
      assetName: "Momentum Breakout",
      category: "currency",
      subcategory: "test",
      priceEx: 130,
      priceDiv: 1.3,
      priceChaos: 1300,
      volume24h: 250,
      supply: 75,
      demand: 140,
      confidence: 0.84,
      sourcePriceFields: {
        priceEx: 130,
        unit: "exalted",
      },
      history: historyPrices.map((price, index) => ({
        time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
        priceEx: price,
        quantity: 50 + index * 5,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, breakoutSnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:momentum-breakout")
      .find((candidate) => candidate.family === "trend_momentum");

    expect(signal?.label).toBe("Accumulate Candidate");
    expect(signal?.metrics.breakoutAboveRecentHigh).toBe(1);
    expect(signal?.metrics.priorHigh).toBe(116);
    expect(signal?.metrics.breakoutPct).toBeCloseTo(14 / 116, 4);
    expect(signal?.metrics.higherCloseRun).toBe(5);
    expect(signal?.metrics.lowerCloseRun).toBe(0);
    expect(signal?.metrics.nHourTrendWindowHours).toBe(24);
    expect(signal?.metrics.nDayTrendWindowDays).toBe(7);
    expect(signal?.metrics.nHourMomentum).toBeCloseTo(0.3, 4);
    expect(signal?.metrics.nDayMomentum).toBeCloseTo(0.3, 4);
    expect(signal?.metrics.nHourObservedHours).toBe(5);
    expect(signal?.metrics.nDayObservedHours).toBe(5);
    expect(Number(signal?.metrics.shortAverageSlope)).toBeGreaterThan(0);
    expect(signal?.reasons.join(" ")).toContain("24h trend");
    expect(signal?.reasons.join(" ")).toContain("7d trend");
    expect(signal?.reasons.join(" ")).toContain("Recent-high breakout");
    expect(signal?.reasons.join(" ")).toContain("5 higher");
  });

  it("calculates separate 24h and 7d trend windows when longer history exists", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const history = [
      { hoursAgo: 192, priceEx: 100 },
      { hoursAgo: 168, priceEx: 104 },
      { hoursAgo: 144, priceEx: 106 },
      { hoursAgo: 120, priceEx: 110 },
      { hoursAgo: 96, priceEx: 115 },
      { hoursAgo: 72, priceEx: 120 },
      { hoursAgo: 48, priceEx: 126 },
      { hoursAgo: 24, priceEx: 132 },
      { hoursAgo: 0, priceEx: 150 },
    ];
    const windowedSnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "windowed-trend",
      assetName: "Windowed Trend",
      category: "currency",
      subcategory: "test",
      priceEx: 150,
      priceDiv: 1.5,
      priceChaos: 1500,
      volume24h: 400,
      supply: 120,
      demand: 180,
      confidence: 0.86,
      sourcePriceFields: {
        priceEx: 150,
        unit: "exalted",
      },
      history: history.map((point) => ({
        time: new Date(Date.parse(capturedAt) - point.hoursAgo * 60 * 60 * 1000).toISOString(),
        priceEx: point.priceEx,
        quantity: 80,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, windowedSnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:windowed-trend")
      .find((candidate) => candidate.family === "trend_momentum");

    expect(signal?.metrics.momentum).toBeCloseTo(0.5, 4);
    expect(signal?.metrics.nHourMomentum).toBeCloseTo(18 / 132, 4);
    expect(signal?.metrics.nHourObservedHours).toBe(24);
    expect(signal?.metrics.nDayMomentum).toBeCloseTo(46 / 104, 4);
    expect(signal?.metrics.nDayObservedHours).toBe(168);
  });

  it("compares relative strength against Divine, Chaos, and Exalted base currencies", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const makeSnapshot = (assetId: string, assetName: string, historyPrices: number[], quantity: number): MarketSnapshot => {
      const priceEx = historyPrices[historyPrices.length - 1];
      return {
        sourceId: "poe2scout",
        league: fixtureMarketState.league,
        realm: fixtureMarketState.realm,
        capturedAt,
        assetId,
        assetName,
        category: "currency",
        subcategory: "test",
        priceEx,
        priceDiv: priceEx / 100,
        priceChaos: priceEx / 10,
        volume24h: priceEx * quantity,
        supply: quantity,
        demand: Math.round(quantity * 0.8),
        confidence: 0.82,
        sourcePriceFields: {
          priceEx,
          unit: "exalted",
        },
        history: historyPrices.map((price, index) => ({
          time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
          priceEx: price,
          quantity: quantity + index,
        })),
      };
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [
        makeSnapshot("relative-power", "Relative Power", [100, 110], 500),
        makeSnapshot("divine", "Divine Orb", [80, 100], 10_000),
        makeSnapshot("chaos", "Chaos Orb", [100, 104], 20_000),
        makeSnapshot("exalted", "Exalted Orb", [1, 1], 100_000),
      ],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:relative-power")
      .find((candidate) => candidate.family === "relative_strength");

    expect(signal?.metrics.benchmarkAsset).toBe("Divine Orb");
    expect(signal?.metrics.assetMomentum).toBeCloseTo(0.1, 4);
    expect(signal?.metrics.benchmarkMomentum).toBeCloseTo(0.25, 4);
    expect(signal?.metrics.relativeStrength).toBeCloseTo(-0.15, 4);
    expect(signal?.metrics.relativeStrengthVsDivine).toBeCloseTo(-0.15, 4);
    expect(signal?.metrics.relativeStrengthVsChaos).toBeCloseTo(0.06, 4);
    expect(signal?.metrics.relativeStrengthVsExalted).toBeCloseTo(0.1, 4);
    expect(signal?.metrics.availableBaseCurrencyBenchmarks).toBe(3);
    expect(signal?.reasons.join(" ")).toContain("Base-currency lenses");
    expect(signal?.reasons.join(" ")).toContain("Divine");
    expect(signal?.reasons.join(" ")).toContain("Chaos");
    expect(signal?.reasons.join(" ")).toContain("Exalted");
  });

  it("gates low-price mean reversion candidates by historical percentile and liquidity", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const makeSnapshot = (
      assetId: string,
      assetName: string,
      confidence: number,
      quantity: number,
      volume24h: number,
    ): MarketSnapshot => {
      const historyPrices = [120, 115, 111, 108, 80];
      return {
        sourceId: "poe2scout",
        league: fixtureMarketState.league,
        realm: fixtureMarketState.realm,
        capturedAt,
        assetId,
        assetName,
        category: "currency",
        subcategory: "test",
        priceEx: 80,
        priceDiv: 0.8,
        priceChaos: 800,
        volume24h,
        supply: quantity,
        demand: Math.max(0, quantity - 1),
        confidence,
        sourcePriceFields: {
          priceEx: 80,
          unit: "exalted",
        },
        history: historyPrices.map((price, index) => ({
          time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
          priceEx: price,
          quantity,
        })),
      };
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [
        makeSnapshot("liquid-dip", "Liquid Dip", 0.78, 600, 48_000),
        makeSnapshot("illiquid-dip", "Illiquid Dip", 0.2, 1, 0),
        ...fixtureMarketState.snapshots,
      ],
    };

    const liquidSignal = buildQuantSignalsForAsset(state, "poe2scout:liquid-dip")
      .find((candidate) => candidate.family === "mean_reversion");
    const illiquidSignal = buildQuantSignalsForAsset(state, "poe2scout:illiquid-dip")
      .find((candidate) => candidate.family === "mean_reversion");

    expect(liquidSignal?.label).toBe("Accumulate Candidate");
    expect(liquidSignal?.metrics.lowPriceSignal).toBe(1);
    expect(liquidSignal?.metrics.liquidityAcceptable).toBe(1);
    expect(liquidSignal?.metrics.historicalPercentile).toBe(0);
    expect(Number(liquidSignal?.metrics.distanceFromMovingAverage)).toBeLessThan(0);
    expect(liquidSignal?.reasons.join(" ")).toContain("Historical percentile");
    expect(liquidSignal?.reasons.join(" ")).toContain("Liquidity gate is acceptable");

    expect(illiquidSignal?.metrics.lowPriceSignal).toBe(1);
    expect(illiquidSignal?.metrics.liquidityAcceptable).toBe(0);
    expect(illiquidSignal?.label).not.toBe("Accumulate Candidate");
    expect(illiquidSignal?.reasons.join(" ")).toContain("Liquidity gate rejected");
  });

  it("classifies volume expansion, stable-price spikes, collapse warnings, and low-volume noise", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const makeSnapshot = (
      assetId: string,
      assetName: string,
      historyPrices: number[],
      quantities: number[],
      confidence = 0.82,
    ): MarketSnapshot => {
      const priceEx = historyPrices[historyPrices.length - 1];
      return {
        sourceId: "poe2scout",
        league: fixtureMarketState.league,
        realm: fixtureMarketState.realm,
        capturedAt,
        assetId,
        assetName,
        category: "currency",
        subcategory: "test",
        priceEx,
        priceDiv: priceEx / 100,
        priceChaos: priceEx / 10,
        volume24h: priceEx * quantities[quantities.length - 1],
        supply: quantities[quantities.length - 1],
        demand: Math.round(quantities[quantities.length - 1] * 0.75),
        confidence,
        sourcePriceFields: {
          priceEx,
          unit: "exalted",
        },
        history: historyPrices.map((price, index) => ({
          time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
          priceEx: price,
          quantity: quantities[index],
        })),
      };
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [
        makeSnapshot("volume-confirmed", "Volume Confirmed", [100, 101, 103, 106], [100, 110, 120, 220]),
        makeSnapshot("stable-spike", "Stable Spike", [100, 100.4, 100.6, 100.7], [100, 100, 105, 250]),
        makeSnapshot("volume-collapse", "Volume Collapse", [100, 102, 103, 104], [400, 410, 420, 100]),
        makeSnapshot("thin-noise", "Thin Noise", [100, 101, 140], [1, 1, 2], 0.28),
        ...fixtureMarketState.snapshots,
      ],
    };

    const findVolumeSignal = (assetKey: string) => buildQuantSignalsForAsset(state, assetKey)
      .find((candidate) => candidate.family === "volume_expansion");

    const confirmed = findVolumeSignal("poe2scout:volume-confirmed");
    const stable = findVolumeSignal("poe2scout:stable-spike");
    const collapse = findVolumeSignal("poe2scout:volume-collapse");
    const noise = findVolumeSignal("poe2scout:thin-noise");

    expect(confirmed?.metrics.priceIncreaseWithVolumeExpansion).toBe(1);
    expect(confirmed?.metrics.stablePriceVolumeSpike).toBe(0);
    expect(confirmed?.metrics.lowVolumeNoise).toBe(0);
    expect(confirmed?.label).toBe("Watch");
    expect(confirmed?.reasons.join(" ")).toContain("Price increase is confirmed");

    expect(stable?.metrics.priceIncreaseWithVolumeExpansion).toBe(0);
    expect(stable?.metrics.stablePriceVolumeSpike).toBe(1);
    expect(stable?.metrics.volumeCollapseWarning).toBe(0);
    expect(stable?.reasons.join(" ")).toContain("price remains stable");

    expect(collapse?.metrics.volumeCollapseWarning).toBe(1);
    expect(collapse?.label).toBe("Avoid / Distribution Risk");
    expect(collapse?.reasons.join(" ")).toContain("Volume collapse warning is active");

    expect(noise?.metrics.lowVolumeNoise).toBe(1);
    expect(noise?.label).toBe("Experimental");
    expect(noise?.reasons.join(" ")).toContain("Low-volume noise guard is active");
  });

  it("parses quant label URL aliases for API drilldowns", () => {
    expect(parseQuantSignalLabel("Watch")).toBe("Watch");
    expect(parseQuantSignalLabel("accumulate_candidate")).toBe("Accumulate Candidate");
    expect(parseQuantSignalLabel("avoid-distribution-risk")).toBe("Avoid / Distribution Risk");
    expect(parseQuantSignalLabel("experimental")).toBe("Experimental");
    expect(parseQuantSignalLabel("unknown")).toBeUndefined();
  });

  it("parses quant view filters from URL aliases", () => {
    expect(parseQuantSignalFamily("Trend Momentum")).toBe("trend_momentum");
    expect(parseQuantSignalFamily("volatility-breakout")).toBe("volatility_breakout");
    expect(parseQuantSignalFamily("unknown")).toBeUndefined();
    expect(parseQuantSignalFilterPreset("Cross Source Persistence")?.id).toBe("cross-source-persistence");
    expect(parseQuantSignalFilterPreset("unknown")).toBeUndefined();
    expect(QUANT_SIGNAL_FILTER_PRESETS.map((preset) => preset.id)).toEqual([
      "cross-source-persistence",
      "volatility-compression",
      "season-demand",
    ]);

    const filters = parseQuantSignalFilters({
      category: ["currency"],
      family: "mean-reversion",
      label: "avoid",
      top: "999",
    });

    expect(filters).toEqual({
      category: "currency",
      family: "mean_reversion",
      label: "Avoid / Distribution Risk",
      top: 300,
    });

    const presetFilters = parseQuantSignalFilters({
      preset: "cross-source-persistence",
      top: "24",
    });

    expect(presetFilters).toEqual({
      family: "cross_source_disagreement",
      label: "Watch",
      preset: "cross-source-persistence",
      top: 24,
    });

    const presetOverrideFilters = parseQuantSignalFilters({
      preset: "cross-source-persistence",
      family: "season-phase",
      label: "accumulate",
    });

    expect(presetOverrideFilters).toEqual({
      family: "season_phase",
      label: "Accumulate Candidate",
      preset: "cross-source-persistence",
      top: 120,
    });
  });

  it("serializes quant links without changing ordered parameter semantics", () => {
    const extra: Record<string, string | number | undefined> = { format: "csv", top: 20, horizonHours: 1 };
    expect(quantSignalHref("/quant", {})).toBe("/quant");
    expect(quantSignalHref("/quant", { family: undefined, category: "" })).toBe("/quant?category=");
    expect(quantSignalHref("/api/quant", { top: 120, ...extra }))
      .toBe("/api/quant?top=20&format=csv&horizonHours=1");
  });

  it("filters quant signal reports by category, family, and label", () => {
    const sourceReport = buildQuantSignalReport(fixtureMarketState, { top: 300 });
    const target = sourceReport.signals.find((signal) => signal.label === "Watch") ?? sourceReport.signals[0];
    const filtered = filterQuantSignalReport(sourceReport, {
      category: target.category,
      family: target.family,
      label: target.label,
      top: 25,
    });

    expect(filtered.signals.length).toBeGreaterThan(0);
    expect(filtered.signals.length).toBeLessThanOrEqual(25);
    expect(filtered.signals.every((signal) => signal.category === target.category)).toBe(true);
    expect(filtered.signals.every((signal) => signal.family === target.family)).toBe(true);
    expect(filtered.signals.every((signal) => signal.label === target.label)).toBe(true);
    expect(filtered.byFamily[target.family]).toBe(filtered.signals.length);
    expect(filtered.byLabel[target.label]).toBe(filtered.signals.length);
  });

  it("keeps family representatives in small top slices", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 7 });
    const families = new Set(report.signals.map((signal) => signal.family));

    expect(report.signals).toHaveLength(7);
    expect(families.size).toBe(7);
  });

  it("can bound source assets for first-screen quant previews", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 50, assetLimit: 3 });
    const assetKeys = new Set(report.signals.map((signal) => signal.assetKey));

    expect(assetKeys.size).toBeLessThanOrEqual(3);
    expect(report.signals.length).toBeLessThanOrEqual(21);
    expect(report.signals.length).toBeGreaterThan(0);
  });

  it("builds quant UI drilldowns for persistence-oriented signal families", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 300 });
    const groups = quantSignalDrilldownGroups(report.signals, 2);
    const byFamily = new Map(groups.map((group) => [group.family, group]));

    expect(byFamily.get("trend_momentum")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("relative_strength")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("mean_reversion")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("volume_expansion")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("volatility_breakout")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("season_phase")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("cross_source_disagreement")?.rows.length).toBeGreaterThan(0);
    expect(byFamily.get("trend_momentum")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "24h",
      "7d",
      "ma slope",
      "breakout",
      "higher run",
    ]);
    expect(byFamily.get("relative_strength")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "vs divine",
      "vs chaos",
      "vs exalted",
      "benchmark",
      "power",
    ]);
    expect(byFamily.get("mean_reversion")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "z-score",
      "percentile",
      "distance",
      "low price",
      "liquidity",
    ]);
    expect(byFamily.get("volume_expansion")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "expansion",
      "rel vol",
      "price+vol",
      "stable spike",
      "noise",
    ]);
    expect(byFamily.get("volatility_breakout")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "compression",
      "hours",
      "range",
      "direction",
      "vol risk",
    ]);
    expect(byFamily.get("season_phase")?.rows[0].metrics.map((metric) => metric.label)).toContain("power");
    expect(byFamily.get("cross_source_disagreement")?.rows[0].metrics.map((metric) => metric.label)).toEqual([
      "current",
      "trend",
      "class",
      "liquidity",
      "history",
    ]);
    expect(groups.every((group) => group.rows.length <= 2)).toBe(true);
  });

  it("calculates cross-source disagreement from a shared source-price index", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const priorCapturedAt = new Date(Date.parse(capturedAt) - 60 * 60 * 1000).toISOString();
    const sourceA: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt: priorCapturedAt,
      assetId: "divergent-orb-a",
      assetName: "Divergent Orb",
      category: "currency",
      subcategory: "test",
      priceEx: 100,
      priceDiv: 1,
      priceChaos: 1000,
      volume24h: 1_000_000,
      supply: 5000,
      demand: 4500,
      confidence: 0.8,
      sourcePriceFields: { priceEx: 100 },
      history: [{ time: priorCapturedAt, priceEx: 100, quantity: 5000 }],
    };
    const sourceB: MarketSnapshot = {
      ...sourceA,
      sourceId: "poe_ninja",
      assetId: "divergent-orb-b",
      capturedAt,
      priceEx: 130,
      priceDiv: 1.3,
      priceChaos: 1300,
      sourcePriceFields: { priceEx: 130 },
      history: [{ time: capturedAt, priceEx: 130, quantity: 4500 }],
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [sourceA, sourceB, ...fixtureMarketState.snapshots],
    };

    const report = buildQuantSignalReport(state, { top: 80, assetLimit: 10 });
    const signal = report.signals.find((candidate) =>
      candidate.assetName === "Divergent Orb" && candidate.family === "cross_source_disagreement");

    expect(signal?.metrics.minSourcePrice).toBe(100);
    expect(signal?.metrics.maxSourcePrice).toBe(130);
    expect(signal?.metrics.disagreement).toBeCloseTo(30 / 115, 4);
  });

  it("tracks persistent cross-source disagreement from source histories", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyTimes = [3, 2, 1].map((hoursAgo) =>
      new Date(Date.parse(capturedAt) - hoursAgo * 60 * 60 * 1000).toISOString());
    const sourceA: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "persistent-divergence-a",
      assetName: "Persistent Divergence",
      category: "currency",
      subcategory: "test",
      priceEx: 100,
      priceDiv: 1,
      priceChaos: 1000,
      volume24h: 900_000,
      supply: 4200,
      demand: 4000,
      confidence: 0.82,
      sourcePriceFields: { priceEx: 100 },
      history: [90, 94, 98].map((price, index) => ({
        time: historyTimes[index],
        priceEx: price,
        quantity: 4200 - index * 100,
      })),
    };
    const sourceB: MarketSnapshot = {
      ...sourceA,
      sourceId: "poe_ninja",
      assetId: "persistent-divergence-b",
      priceEx: 130,
      priceDiv: 1.3,
      priceChaos: 1300,
      confidence: 0.78,
      sourcePriceFields: { priceEx: 130 },
      history: [112, 121, 127].map((price, index) => ({
        time: historyTimes[index],
        priceEx: price,
        quantity: 3900 - index * 100,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [sourceA, sourceB, ...fixtureMarketState.snapshots],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:persistent-divergence-a")
      .find((candidate) => candidate.family === "cross_source_disagreement");

    expect(signal?.label).toBe("Watch");
    expect(signal?.metrics.observedSourcePrices).toBe(2);
    expect(signal?.metrics.historySourceCount).toBe(2);
    expect(signal?.metrics.disagreement).toBeCloseTo(30 / 115, 4);
    expect(signal?.metrics.priorDisagreement).toBeCloseTo(22 / 101, 4);
    expect(signal?.metrics.disagreementChange).toBeGreaterThan(0);
    expect(signal?.metrics.persistentDisagreement).toBe(1);
    expect(signal?.metrics.divergenceTrend).toBe("widening");
    expect(signal?.metrics.sourceDisagreementClassification).toBe("opportunity");
    expect(signal?.metrics.sourceDisagreementOpportunity).toBe(1);
    expect(signal?.metrics.sourceDisagreementRisk).toBe(0);
    expect(signal?.metrics.liquidityAcceptable).toBe(1);
    expect(signal?.metrics.maxHistoryHours).toBeGreaterThanOrEqual(3);
    expect(signal?.reasons.join(" ")).toContain("Divergence persisted");
    expect(signal?.reasons.join(" ")).toContain("classification is opportunity");
  });

  it("classifies thin persistent cross-source disagreement as risk", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyTimes = [3, 2, 1].map((hoursAgo) =>
      new Date(Date.parse(capturedAt) - hoursAgo * 60 * 60 * 1000).toISOString());
    const sourceA: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "thin-divergence-a",
      assetName: "Thin Divergence",
      category: "currency",
      subcategory: "test",
      priceEx: 100,
      priceDiv: 1,
      priceChaos: 1000,
      volume24h: 0,
      supply: 2,
      demand: 1,
      confidence: 0.3,
      sourcePriceFields: { priceEx: 100 },
      history: [90, 94, 98].map((price, index) => ({
        time: historyTimes[index],
        priceEx: price,
        quantity: 2,
      })),
    };
    const sourceB: MarketSnapshot = {
      ...sourceA,
      sourceId: "poe_ninja",
      assetId: "thin-divergence-b",
      priceEx: 130,
      priceDiv: 1.3,
      priceChaos: 1300,
      confidence: 0.3,
      sourcePriceFields: { priceEx: 130 },
      history: [112, 121, 127].map((price, index) => ({
        time: historyTimes[index],
        priceEx: price,
        quantity: 2,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [sourceA, sourceB, ...fixtureMarketState.snapshots],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:thin-divergence-a")
      .find((candidate) => candidate.family === "cross_source_disagreement");

    expect(signal?.label).toBe("Avoid / Distribution Risk");
    expect(signal?.metrics.persistentDisagreement).toBe(1);
    expect(signal?.metrics.sourceDisagreementClassification).toBe("risk");
    expect(signal?.metrics.sourceDisagreementOpportunity).toBe(0);
    expect(signal?.metrics.sourceDisagreementRisk).toBe(1);
    expect(signal?.metrics.liquidityAcceptable).toBe(0);
    expect(signal?.reasons.join(" ")).toContain("liquidity is thin");
  });

  it("treats ritual omens as season-phase demand assets", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyPrices = [70, 72, 75, 78, 80];
    const omenSnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "omen-of-abyssal-echoes",
      assetName: "Omen of Abyssal Echoes",
      category: "ritual",
      subcategory: "ritual",
      priceEx: 80,
      volume24h: 55,
      supply: 22,
      demand: 68,
      confidence: 0.74,
      sourcePriceFields: {
        priceEx: 80,
        unit: "exalted",
      },
      history: historyPrices.map((price, index) => ({
        time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
        priceEx: price,
        quantity: 15 + index * 2,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, omenSnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:omen-of-abyssal-echoes")
      .find((candidate) => candidate.family === "season_phase");

    expect(signal?.metrics.seasonSensitive).toBe(1);
    expect(signal?.metrics.demandDriver).toBe("omen_ritual");
    expect(signal?.metrics.seasonPhase).toBe("early");
    expect(signal?.metrics.baseCurrencyBenchmark).toBe("Chaos Orb");
    expect(typeof signal?.metrics.purchasingPowerMomentum).toBe("number");
    expect(signal?.label).toBe("Watch");
    expect(signal?.reasons.join(" ")).toContain("omen ritual");
    expect(signal?.reasons.join(" ")).toContain("Purchasing-power momentum");
  });

  it("promotes late-phase high-end uniques with positive purchasing-power momentum", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyPrices = [800, 840, 880, 940, 1000];
    const lateUniqueSnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "headhunter-fixture",
      assetName: "Headhunter Fixture",
      category: "unique",
      subcategory: "unique",
      priceEx: 1000,
      volume24h: 40_000,
      supply: 12,
      demand: 32,
      confidence: 0.83,
      sourcePriceFields: {
        priceEx: 1000,
        unit: "exalted",
      },
      history: historyPrices.map((price, index) => ({
        time: new Date(Date.parse(capturedAt) - (30 - index * 2) * 24 * 60 * 60 * 1000).toISOString(),
        priceEx: price,
        quantity: 10 + index,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, lateUniqueSnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:headhunter-fixture")
      .find((candidate) => candidate.family === "season_phase");

    expect(signal?.label).toBe("Accumulate Candidate");
    expect(signal?.metrics.seasonPhase).toBe("late");
    expect(signal?.metrics.demandDriver).toBe("high_end_unique");
    expect(signal?.metrics.phaseBias).toBeGreaterThan(0);
    expect(signal?.metrics.purchasingPowerMomentum).toBeGreaterThan(0.16);
    expect(signal?.reasons.join(" ")).toContain("late league context");
  });

  it("detects volatility breakouts after a prior compression window", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyPrices = [100, 100.4, 100.1, 100.3, 100.2, 108];
    const breakoutSnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "compressed-breakout",
      assetName: "Compressed Breakout",
      category: "currency",
      subcategory: "test",
      priceEx: 108,
      volume24h: 120,
      supply: 40,
      demand: 85,
      confidence: 0.82,
      sourcePriceFields: {
        priceEx: 108,
        unit: "exalted",
      },
      history: historyPrices.map((price, index) => ({
        time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
        priceEx: price,
        quantity: 20 + index,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, breakoutSnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:compressed-breakout")
      .find((candidate) => candidate.family === "volatility_breakout");

    expect(signal?.label).toBe("Watch");
    expect(signal?.metrics.breakout).toBe(1);
    expect(signal?.metrics.priorVolatility).toBeLessThan(0.025);
    expect(signal?.metrics.compressionRun).toBeGreaterThanOrEqual(3);
    expect(signal?.metrics.compressionPersistence).toBeGreaterThan(0.75);
    expect(signal?.metrics.compressionWindowHours).toBeGreaterThanOrEqual(3);
    expect(signal?.metrics.rangeCompression).toBeGreaterThan(0.5);
    expect(signal?.metrics.breakoutDirection).toBe("up");
    expect(signal?.reasons.join(" ")).toContain("Breakout after compression");
  });

  it("penalizes high-volatility assets without durable compression", () => {
    const capturedAt = fixtureMarketState.refreshedAt;
    const historyPrices = [100, 142, 82, 135, 73, 158];
    const highVolatilitySnapshot: MarketSnapshot = {
      sourceId: "poe2scout",
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      capturedAt,
      assetId: "unstable-whipsaw",
      assetName: "Unstable Whipsaw",
      category: "currency",
      subcategory: "test",
      priceEx: 158,
      volume24h: 90,
      supply: 24,
      demand: 38,
      confidence: 0.66,
      sourcePriceFields: {
        priceEx: 158,
        unit: "exalted",
      },
      history: historyPrices.map((price, index) => ({
        time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
        priceEx: price,
        quantity: 12 + index,
      })),
    };
    const state = {
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots, highVolatilitySnapshot],
    };

    const signal = buildQuantSignalsForAsset(state, "poe2scout:unstable-whipsaw")
      .find((candidate) => candidate.family === "volatility_breakout");

    expect(signal?.label).toBe("Avoid / Distribution Risk");
    expect(signal?.metrics.breakout).toBe(0);
    expect(signal?.metrics.compression).toBe(0);
    expect(signal?.metrics.highVolatilityRisk).toBeGreaterThan(0.35);
    expect(signal?.reasons.join(" ")).toContain("High-volatility risk penalty");
  });

  it("renders quant reports as markdown and csv", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 25 });
    const markdown = quantSignalMarkdown(report);
    const csv = quantSignalCsv(report);

    expect(markdown).toContain("# Quant Signals");
    expect(markdown).toContain("trend_momentum");
    expect(csv.split("\n")[0]).toContain("asset_name");
    expect(csv.split("\n")[0]).toContain("asset_key");
    expect(csv.split("\n")[0]).toContain("metrics");
    expect(csv).toContain("demandDriver");
    expect(csv).toContain("relative_strength");
  });

  it("neutralizes spreadsheet formulas in quant signal csv text cells", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 1 });
    const signal = {
      ...report.signals[0],
      assetName: "=2+3",
      category: "+currency",
      score: -1,
      reasons: ["=reason"],
    };
    const csv = quantSignalCsv({ ...report, signals: [signal] });
    const row = csv.split("\n")[1];

    expect(row).toContain(",'=2+3,'+currency,");
    expect(row).toContain(`,${signal.label},-1,`);
    expect(row).toContain(",'=reason");
    expect(row).not.toContain(",=2+3,");
    expect(row).not.toContain(",+currency,");
    expect(row).not.toContain("'-1");
  });

  it("derives backtest states without future history leakage", () => {
    const states = buildQuantBacktestStatesFromMarketState(fixtureMarketState);

    expect(states.length).toBeGreaterThan(2);
    for (const state of states) {
      const cutoff = Date.parse(state.refreshedAt);
      for (const snapshot of state.snapshots) {
        for (const point of snapshot.history ?? []) {
          expect(Date.parse(point.time)).toBeLessThanOrEqual(cutoff);
        }
      }
    }
  });

  it("backtests quant signals with required performance metrics", () => {
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 20, horizonHours: 1 });

    expect(report.signalsEvaluated).toBeGreaterThan(0);
    expect(report.winRate).toBeGreaterThanOrEqual(0);
    expect(report.winRate).toBeLessThanOrEqual(1);
    expect(report.falsePositiveRateProxy).toBeGreaterThanOrEqual(0);
    expect(report.falsePositiveRateProxy).toBeLessThanOrEqual(1);
    expect(report.maxDrawdown).toBeGreaterThanOrEqual(0);
    expect(report.turnover).toBeGreaterThanOrEqual(0);
    expect(report.liquidityImpactProxy).toBeGreaterThanOrEqual(0);
    expect(Object.keys(report.byCategory).length).toBeGreaterThan(0);
    expect(report.byFamily.trend_momentum.count).toBeGreaterThan(0);
    expect(report.trades.every((trade) => Date.parse(trade.openedAt) < Date.parse(trade.closedAt))).toBe(true);
    expect(report.observedHorizonHours.min).toBeGreaterThanOrEqual(report.horizonHours);
    expect(report.observedHorizonHours.max).toBeGreaterThanOrEqual(report.observedHorizonHours.median);
    expect(report.trades.every((trade) => trade.observedHorizonHours >= trade.horizonHours)).toBe(true);
  });

  it("does not mutate caller-provided backtest state order", () => {
    const states = buildQuantBacktestStatesFromMarketState(fixtureMarketState, { maxWindows: 4 }).reverse();
    const inputOrder = states.map((state) => state.refreshedAt);
    const report = runQuantSignalBacktest({ states, top: 5, horizonHours: 1 });

    expect(report.trades.length).toBeGreaterThan(0);
    expect(states.map((state) => state.refreshedAt)).toEqual(inputOrder);
  });

  it("builds family and label drilldowns from quant backtest trades", () => {
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 20, horizonHours: 1 });
    const rows = quantBacktestFamilyLabelDrilldowns(report, 8);

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(8);
    expect(rows.every((row) => row.count > 0)).toBe(true);
    expect(rows.every((row) => row.winRate >= 0 && row.winRate <= 1)).toBe(true);
    expect(rows.every((row) => row.falsePositiveRateProxy >= 0 && row.falsePositiveRateProxy <= 1)).toBe(true);
    expect(rows[0].count).toBeGreaterThanOrEqual(rows[rows.length - 1].count);
    for (const row of rows) {
      const matchingTrades = report.trades.filter((trade) => trade.family === row.family && trade.label === row.label);
      expect(row.count).toBe(matchingTrades.length);
    }
  });

  it("builds preset and category drilldowns from preset quant backtest reports", () => {
    const presetReports = QUANT_SIGNAL_FILTER_PRESETS.map((preset) => ({
      preset,
      report: runQuantSignalBacktest({
        state: fixtureMarketState,
        top: 20,
        horizonHours: 1,
        maxWindows: 4,
        family: preset.family,
        label: preset.label,
      }),
    }));
    const rows = quantBacktestPresetCategoryDrilldowns(presetReports, 8);

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(8);
    expect(rows.every((row) => row.count > 0)).toBe(true);
    expect(rows.every((row) => row.winRate >= 0 && row.winRate <= 1)).toBe(true);
    expect(rows.every((row) => row.falsePositiveRateProxy >= 0 && row.falsePositiveRateProxy <= 1)).toBe(true);
    expect(rows[0].count).toBeGreaterThanOrEqual(rows[rows.length - 1].count);
    for (const row of rows) {
      const presetReport = presetReports.find((candidate) => candidate.preset.id === row.preset.id);
      const matchingTrades = presetReport?.report.trades.filter((trade) => trade.category === row.category) ?? [];
      expect(row.count).toBe(matchingTrades.length);
      expect(matchingTrades.every((trade) => trade.family === row.preset.family && trade.label === row.preset.label)).toBe(true);
    }
  });

  it("uses horizon hours as a real time threshold", () => {
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 5, horizonHours: 2 });

    expect(report.trades.length).toBeGreaterThan(0);
    for (const trade of report.trades) {
      const elapsedHours = (Date.parse(trade.closedAt) - Date.parse(trade.openedAt)) / (60 * 60 * 1000);
      expect(elapsedHours).toBeGreaterThanOrEqual(2);
      expect(trade.observedHorizonHours).toBeCloseTo(elapsedHours, 4);
    }
  });

  it("separates requested and observed horizon hours for sparse cache windows", () => {
    const states = buildQuantBacktestStatesFromMarketState(fixtureMarketState, { maxWindows: 2 }).map((state, index) => ({
      ...state,
      refreshedAt: index === 0 ? "2026-01-01T00:00:00.000Z" : "2026-01-01T03:00:00.000Z",
    }));
    const report = runQuantSignalBacktest({ states, top: 5, horizonHours: 2 });

    expect(report.horizonHours).toBe(2);
    expect(report.observedHorizonHours).toEqual({ min: 3, median: 3, max: 3 });
    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade) => trade.horizonHours === 2)).toBe(true);
    expect(report.trades.every((trade) => trade.observedHorizonHours === 3)).toBe(true);
  });

  it("filters quant backtests by category for research drilldowns", () => {
    const category = fixtureMarketState.snapshots[0].category;
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 40, category });

    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade) => trade.category === category)).toBe(true);
    expect(Object.keys(report.byCategory)).toEqual([category]);
  });

  it("filters quant backtests by label for research drilldowns", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: 40,
      label: "Watch",
    });

    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade) => trade.label === "Watch")).toBe(true);
    expect(report.byLabel.Watch.count).toBe(report.trades.length);
    expect(report.byLabel["Accumulate Candidate"].count).toBe(0);
    expect(report.byLabel["Avoid / Distribution Risk"].count).toBe(0);
    expect(report.byLabel.Experimental.count).toBe(0);
  });

  it("filters quant backtests by family for research drilldowns", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: 20,
      family: "trend_momentum",
    });

    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade) => trade.family === "trend_momentum")).toBe(true);
    expect(report.byFamily.trend_momentum.count).toBe(report.trades.length);
    expect(report.byFamily.mean_reversion.count).toBe(0);
    expect(report.byFamily.volume_expansion.count).toBe(0);
  });

  it("accepts quant signal filters through the API route", async () => {
    const response = await quantApiGET(new NextRequest("https://pot.test/api/quant?family=trend_momentum&top=12"));
    const report = await response.json() as {
      ok: boolean;
      filters: { category: string | null; family: string | null; label: string | null; top: number };
      counts: { sourceSignals: number; filteredSignals: number; categories: number; families: number; labels: number };
      signals: { family: string }[];
      byFamily: Record<string, number>;
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(report.ok).toBe(true);
    expect(report.filters).toEqual({
      category: null,
      family: "trend_momentum",
      label: null,
      top: 12,
    });
    expect(report.signals.length).toBeGreaterThan(0);
    expect(report.signals.length).toBeLessThanOrEqual(12);
    expect(report.signals.every((signal: { family: string }) => signal.family === "trend_momentum")).toBe(true);
    expect(report.byFamily.trend_momentum).toBe(report.signals.length);
    expect(report.counts.sourceSignals).toBeGreaterThan(report.counts.filteredSignals);
    expect(report.counts.filteredSignals).toBe(report.signals.length);
    expect(report.counts.categories).toBeGreaterThan(0);
    expect(report.counts.families).toBe(7);
    expect(report.counts.labels).toBe(4);
  });

  it("exports filtered quant signals from the API route as csv and markdown", async () => {
    const csvResponse = await quantApiGET(new NextRequest("https://pot.test/api/quant?family=trend_momentum&label=watch&top=5&format=csv"));
    const csv = await csvResponse.text();
    const rows = csv.split("\n");
    const csvHeader = rows[0].split(",");
    const csvDataRows = rows.slice(1).filter(Boolean);

    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("quant-signals.csv");
    expect(csvHeader).toContain("asset_key");
    expect(csvHeader.slice(-5)).toEqual(["filter_category", "filter_family", "filter_label", "filter_preset", "filter_top"]);
    expect(csvDataRows.every((row) => row.includes("trend_momentum"))).toBe(true);
    expect(csvDataRows.every((row) => row.split(",").slice(-5).join(",") === ",trend_momentum,Watch,,5")).toBe(true);

    const markdownResponse = await quantApiGET(new NextRequest("https://pot.test/api/quant?label=watch&top=5&format=markdown"));
    const markdown = await markdownResponse.text();

    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdown).toContain("# Quant Signals");
    expect(markdown).toContain("- filter category: all");
    expect(markdown).toContain("- filter family: all");
    expect(markdown).toContain("- filter label: Watch");
    expect(markdown).toContain("- filter preset: all");
    expect(markdown).toContain("- filter top: 5");
    expect(markdown).toContain("| rank | asset | family | label |");

    const presetMarkdownResponse = await quantApiGET(new NextRequest("https://pot.test/api/quant?preset=season-demand&top=5&format=markdown"));
    const presetMarkdown = await presetMarkdownResponse.text();

    expect(presetMarkdown).toContain("- filter family: season_phase");
    expect(presetMarkdown).toContain("- filter label: Accumulate Candidate");
    expect(presetMarkdown).toContain("- filter preset: season-demand");
  });

  it("rejects unknown quant API report formats", async () => {
    const signalsResponse = await quantApiGET(new NextRequest("https://pot.test/api/quant?format=yaml"));
    const backtestResponse = await quantBacktestApiGET(new NextRequest("https://pot.test/api/quant/backtest?format=yaml"));

    for (const response of [signalsResponse, backtestResponse]) {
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

  it("accepts quant backtest label filters through the API route", async () => {
    const response = await quantBacktestApiGET(new NextRequest("https://pot.test/api/quant/backtest?label=accumulate_candidate&top=10&maxWindows=2"));
    const report = await response.json() as {
      ok: boolean;
      filters: { category: string | null; family: string | null; label: string | null; top: number; horizonHours: number; maxWindows: number };
      counts: { trades: number; windows: number; equityPoints: number; categories: number; families: number; labels: number };
      trades: { label: string }[];
      byLabel: Record<string, { count: number }>;
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(report.ok).toBe(true);
    expect(report.filters).toEqual({
      category: null,
      family: null,
      label: "Accumulate Candidate",
      top: 10,
      horizonHours: 1,
      maxWindows: 2,
    });
    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade: { label: string }) => trade.label === "Accumulate Candidate")).toBe(true);
    expect(report.byLabel["Accumulate Candidate"].count).toBe(report.trades.length);
    expect(report.byLabel.Watch.count).toBe(0);
    expect(report.counts.trades).toBe(report.trades.length);
    expect(report.counts.windows).toBeGreaterThan(0);
    expect(report.counts.equityPoints).toBeGreaterThan(0);
    expect(report.counts.categories).toBeGreaterThan(0);
    expect(report.counts.families).toBe(7);
    expect(report.counts.labels).toBe(4);
  });

  it("bounds quant backtest API numeric filters", async () => {
    const cappedResponse = await quantBacktestApiGET(
      new NextRequest("https://pot.test/api/quant/backtest?top=9999&horizonHours=9999&maxWindows=9999"),
    );
    const capped = await cappedResponse.json() as {
      filters: { top: number; horizonHours: number; maxWindows: number };
    };

    expect(capped.filters).toMatchObject({
      top: 300,
      horizonHours: 168,
      maxWindows: 120,
    });

    const fallbackResponse = await quantBacktestApiGET(
      new NextRequest("https://pot.test/api/quant/backtest?top=bad&horizonHours=0&maxWindows=1"),
    );
    const fallback = await fallbackResponse.json() as {
      filters: { top: number; horizonHours: number; maxWindows: number };
    };

    expect(fallback.filters).toMatchObject({
      top: 80,
      horizonHours: 1,
      maxWindows: 2,
    });

    const fractionalResponse = await quantBacktestApiGET(
      new NextRequest("https://pot.test/api/quant/backtest?top=2.9&horizonHours=1.9&maxWindows=2.9"),
    );
    const fractional = await fractionalResponse.json() as {
      filters: { top: number; horizonHours: number; maxWindows: number };
    };

    expect(fractional.filters).toMatchObject({
      top: 2,
      horizonHours: 1,
      maxWindows: 2,
    });
  });

  it("accepts quant backtest family filters through the API route", async () => {
    const response = await quantBacktestApiGET(new NextRequest("https://pot.test/api/quant/backtest?family=trend_momentum&top=10&maxWindows=6"));
    const report = await response.json();

    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade: { family: string }) => trade.family === "trend_momentum")).toBe(true);
    expect(report.byFamily.mean_reversion.count).toBe(0);
    expect(report.byFamily.volume_expansion.count).toBe(0);
  });

  it("accepts quant backtest preset filters through the API route", async () => {
    const response = await quantBacktestApiGET(
      new NextRequest("https://pot.test/api/quant/backtest?preset=cross-source-persistence&top=10&maxWindows=3"),
    );
    const report = await response.json() as {
      filters: {
        category: string | null;
        family: string | null;
        label: string | null;
        preset?: string;
        top: number;
        horizonHours: number;
        maxWindows: number;
      };
      trades: { family: string; label: string }[];
    };

    expect(report.filters).toEqual({
      category: null,
      family: "cross_source_disagreement",
      label: "Watch",
      preset: "cross-source-persistence",
      top: 10,
      horizonHours: 1,
      maxWindows: 3,
    });
    expect(report.trades.every((trade) => trade.family === "cross_source_disagreement")).toBe(true);
    expect(report.trades.every((trade) => trade.label === "Watch")).toBe(true);
  });

  it("exports filtered quant backtests from the API route as csv and markdown", async () => {
    const csvResponse = await quantBacktestApiGET(new NextRequest("https://pot.test/api/quant/backtest?category=runes&family=trend_momentum&label=watch&top=8&horizonHours=2&maxWindows=6&format=csv"));
    const csv = await csvResponse.text();

    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("quant-backtest.csv");
    expect(csv.split("\n")[0]).toContain("row_type");
    expect(csv.split("\n")[0]).toContain("median_return");
    expect(csv.split("\n")[0]).toContain("direction_adjusted_return");
    expect(csv.split("\n")[0]).toContain("observed_horizon_hours");
    expect(csv.split("\n")[0]).toContain("filter_category");
    expect(csv.split("\n")[0]).toContain("filter_horizon_hours");
    expect(csv.split("\n")[0]).toContain("filter_max_windows");
    expect(csv).toContain("summary,overall,all");
    expect(csv).toContain("group,by_family,trend_momentum");
    expect(csv).toContain(",runes,trend_momentum,Watch,,8,2,6");
    expect(csv).toContain("trend_momentum");

    const markdownResponse = await quantBacktestApiGET(new NextRequest("https://pot.test/api/quant/backtest?category=runes&family=trend_momentum&label=watch&top=8&horizonHours=2&maxWindows=3&format=md"));
    const markdown = await markdownResponse.text();

    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdown).toContain("# Quant Signal Backtest");
    expect(markdown).toContain("- filter category: runes");
    expect(markdown).toContain("- filter family: trend_momentum");
    expect(markdown).toContain("- filter label: Watch");
    expect(markdown).toContain("- filter top: 8");
    expect(markdown).toContain("- filter horizon hours: 2");
    expect(markdown).toContain("- observed horizon hours:");
    expect(markdown).toContain("- filter max windows: 3");
    expect(markdown).toContain("## By Label");
  });

  it("renders quant backtests as markdown and csv", () => {
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 12 });
    const markdown = quantBacktestMarkdown(report);
    const csv = quantBacktestCsv(report);

    expect(markdown).toContain("# Quant Signal Backtest");
    expect(markdown).toContain("false-positive proxy");
    expect(markdown).toContain("| family | count | win rate | average return | median return | false-positive proxy | liquidity impact |");
    expect(markdown).toContain("## By Label");
    expect(markdown).toContain("| category | count | win rate | average return | median return | false-positive proxy | liquidity impact |");
    expect(markdown).toContain("| Watch |");
    expect(markdown).toContain("| Accumulate Candidate |");
    expect(csv.split("\n")[0]).toContain("row_type");
    expect(csv.split("\n")[0]).toContain("median_return");
    expect(csv.split("\n")[0]).toContain("max_drawdown");
    expect(csv.split("\n")[0]).toContain("turnover");
    expect(csv.split("\n")[0]).toContain("false_positive_rate_proxy");
    expect(csv.split("\n")[0]).toContain("direction_adjusted_return");
    expect(csv.split("\n")[0]).toContain("asset_key");
    expect(csv.split("\n")[0]).toContain("direction");
    expect(csv.split("\n")[0]).toContain("horizon_hours");
    expect(csv.split("\n")[0]).toContain("observed_horizon_min_hours");
    expect(csv.split("\n")[0]).toContain("observed_horizon_hours");
    expect(csv.split("\n")[0]).toContain("open_price_ex");
    expect(csv.split("\n")[0]).toContain("score");
    expect(markdown).toContain("- observed horizon hours:");
    expect(csv).toContain("summary,overall,all");
    expect(csv).toContain("group,by_category");
    expect(csv).toContain("trend_momentum");
  });
});
