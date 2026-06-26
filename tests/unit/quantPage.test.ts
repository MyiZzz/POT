import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
  DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS,
  DEFAULT_QUANT_PAGE_BACKTEST_TOP,
} from "@/lib/quant/view";
import { QUANT_SIGNAL_FAMILIES, QUANT_SIGNAL_LABELS } from "@/lib/quant/signals";

const { runQuantSignalBacktestMock } = vi.hoisted(() => ({
  runQuantSignalBacktestMock: vi.fn(),
}));

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

vi.mock("@/lib/quant/backtest", () => ({
  runQuantSignalBacktest: runQuantSignalBacktestMock,
}));

import QuantPage from "@/app/quant/page";

function emptyStats() {
  return {
    count: 0,
    winRate: 0,
    averageReturn: 0,
    medianReturn: 0,
    falsePositiveRateProxy: 0,
    liquidityImpactProxy: 0,
  };
}

function statsRecord<T extends string>(keys: readonly T[]): Record<T, ReturnType<typeof emptyStats>> {
  return Object.fromEntries(keys.map((key) => [key, emptyStats()])) as Record<T, ReturnType<typeof emptyStats>>;
}

describe("quant page", () => {
  beforeEach(() => {
    runQuantSignalBacktestMock.mockReset();
    runQuantSignalBacktestMock.mockReturnValue({
      generatedAt: "2026-06-13T00:00:00.000Z",
      from: "2026-06-12T00:00:00.000Z",
      to: "2026-06-13T00:00:00.000Z",
      league: "Runes of Aldur",
      realm: "poe2",
      horizonHours: DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
      windowCount: 3,
      signalsEvaluated: 60,
      winRate: 0.55,
      averageReturn: 0.02,
      medianReturn: 0.01,
      maxDrawdown: 0.03,
      turnover: 0.12,
      liquidityImpactProxy: 0.2,
      falsePositiveRateProxy: 0.45,
      byFamily: statsRecord(QUANT_SIGNAL_FAMILIES),
      byLabel: statsRecord(QUANT_SIGNAL_LABELS),
      byCategory: {},
      equityCurve: [
        { time: "2026-06-12T00:00:00.000Z", equity: 1 },
        { time: "2026-06-13T00:00:00.000Z", equity: 1.02 },
      ],
      trades: [],
      notes: ["bounded page replay"],
    });
  });

  it("keeps the page replay bounded and links heavier research through explicit params", async () => {
    const element = await QuantPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(runQuantSignalBacktestMock).toHaveBeenCalledWith(expect.objectContaining({
      top: DEFAULT_QUANT_PAGE_BACKTEST_TOP,
      horizonHours: DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
      maxWindows: DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS,
    }));
    expect(html).toContain("T+1h, 3 windows, 60 evaluated signals");
    expect(html).toContain("/api/quant?top=120&amp;format=markdown");
    expect(html).toContain("top=20&amp;format=csv&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("top=20&amp;format=markdown&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("/backtest?top=20&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("24h trend is 13.74% across 4 observed hour(s).");
  }, 30_000);

  it("renders persistence filter presets and applies the selected preset to replay", async () => {
    const element = await QuantPage({ searchParams: Promise.resolve({ preset: "cross-source-persistence" }) });
    const html = renderToStaticMarkup(element);

    expect(runQuantSignalBacktestMock).toHaveBeenCalledWith(expect.objectContaining({
      family: "cross_source_disagreement",
      label: "Watch",
      top: DEFAULT_QUANT_PAGE_BACKTEST_TOP,
      horizonHours: DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
      maxWindows: DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS,
    }));
    expect(html).toContain("Cross-source persistence");
    expect(html).toContain("/quant?preset=cross-source-persistence");
    expect(html).toContain("/api/quant?preset=cross-source-persistence&amp;family=cross_source_disagreement&amp;label=watch&amp;top=120&amp;format=markdown");
    expect(html).toContain("/api/quant/backtest?preset=cross-source-persistence&amp;family=cross_source_disagreement&amp;label=watch&amp;top=20&amp;format=markdown&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("family=cross_source_disagreement&amp;label=watch");
  }, 30_000);
});
