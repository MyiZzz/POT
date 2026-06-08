import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { quantSignalCsv } from "@/lib/reports/quantCsv";
import { quantSignalMarkdown } from "@/lib/reports/markdown";
import { buildQuantSignalReport, type QuantSignalFamily, type QuantSignalLabel } from "@/lib/quant/signals";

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

  it("keeps family representatives in small top slices", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 7 });
    const families = new Set(report.signals.map((signal) => signal.family));

    expect(report.signals).toHaveLength(7);
    expect(families.size).toBe(7);
  });

  it("renders quant reports as markdown and csv", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 25 });
    const markdown = quantSignalMarkdown(report);
    const csv = quantSignalCsv(report);

    expect(markdown).toContain("# Quant Signals");
    expect(markdown).toContain("trend_momentum");
    expect(csv.split("\n")[0]).toContain("asset_name");
    expect(csv).toContain("relative_strength");
  });
});
