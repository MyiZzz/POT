import { makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { buildBacktestRunHistoryReportMock } = vi.hoisted(() => ({
  buildBacktestRunHistoryReportMock: vi.fn(),
}));

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  const { runBacktest } = await import("@/lib/simulation/backtest");
  return {
    loadLatestBacktest: vi.fn(async () => runBacktest({ capitalEx: 1000, states: makeHistoricalFixtureStates() })),
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

vi.mock("@/lib/reports/backtestHistory", () => ({
  buildBacktestRunHistoryReport: buildBacktestRunHistoryReportMock,
}));

import BacktestPage from "@/app/backtest/page";

describe("backtest page", () => {
  beforeEach(() => {
    buildBacktestRunHistoryReportMock.mockReset();
  });

  it("renders persisted warehouse backtest run evidence", async () => {
    const runId = "backtest:Runes of Aldur:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:abcdef";
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: true,
      skipped: false,
      limit: 8,
      runs: [{
        runId,
        runType: "backtest",
        generatedAt: "2026-06-07T00:00:00.000Z",
        league: "Runes of Aldur",
        realm: "poe2",
        from: "2026-06-01T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        capitalEx: 500,
        totalNetRoi: 0.12,
        winRate: 0.67,
        maxDrawdown: 0.04,
        tradeCount: 3,
        parameters: null,
      }],
    });

    const element = await BacktestPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(buildBacktestRunHistoryReportMock).toHaveBeenCalledWith("remote", 8, undefined, undefined);
    expect(html).toContain("Persisted backtest runs");
    expect(html).toContain("Warehouse evidence");
    expect(html).toContain("All <small>stored runs</small>");
    expect(html).toContain("backtest");
    expect(html).toContain("2026-06-01T00:00:00.000Z");
    expect(html).toContain("500");
    const jsonHref = `/api/backtest/history?${new URLSearchParams({ runId, includeTrades: "true", tradeLimit: "500" }).toString()}`;
    const markdownHref = `/api/backtest/history?${new URLSearchParams({ runId, includeTrades: "true", tradeLimit: "500", format: "markdown" }).toString()}`;
    const csvHref = `/api/backtest/history?${new URLSearchParams({ runId, includeTrades: "true", tradeLimit: "500", format: "csv" }).toString()}`;
    expect(html).toContain(jsonHref.replaceAll("&", "&amp;"));
    expect(html).toContain(markdownHref.replaceAll("&", "&amp;"));
    expect(html).toContain(csvHref.replaceAll("&", "&amp;"));
  }, 30_000);

  it("summarizes persisted run types for quick warehouse drilldown", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: true,
      skipped: false,
      limit: 8,
      runs: [
        {
          runId: "backtest:Runes of Aldur:summary-a",
          runType: "backtest",
          generatedAt: "2026-06-08T00:00:00.000Z",
          league: "Runes of Aldur",
          realm: "poe2",
          from: "2026-06-01T00:00:00.000Z",
          to: "2026-06-07T00:00:00.000Z",
          capitalEx: 500,
          totalNetRoi: 0.15,
          winRate: 0.5,
          maxDrawdown: 0.04,
          tradeCount: 2,
          parameters: null,
        },
        {
          runId: "quant-backtest:Runes of Aldur:summary-b",
          runType: "quant-backtest",
          generatedAt: "2026-06-09T00:00:00.000Z",
          league: "Runes of Aldur",
          realm: "poe2",
          from: "2026-06-01T00:00:00.000Z",
          to: "2026-06-07T00:00:00.000Z",
          capitalEx: null,
          totalNetRoi: null,
          winRate: 0.75,
          maxDrawdown: 0.02,
          tradeCount: 4,
          parameters: null,
        },
      ],
    });

    const element = await BacktestPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Run type summary");
    expect(html).toContain("signal replay <small>quant-backtest</small>");
    expect(html).toContain("strategy replay <small>backtest</small>");
    expect(html).toContain("2026-06-09T00:00:00.000Z");
    expect(html).toContain("75.0%");
    expect(html).toContain("50.0%");
    expect(html).toContain("15.0%");
    expect(html).toContain("4.0%");
  }, 30_000);

  it("passes persisted run type filters through the backtest page warehouse controls", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: true,
      skipped: false,
      limit: 8,
      runType: "quant-backtest",
      runs: [],
    });

    const element = await BacktestPage({ searchParams: Promise.resolve({ runType: "quant-backtest" }) });
    const html = renderToStaticMarkup(element);

    expect(buildBacktestRunHistoryReportMock).toHaveBeenCalledWith("remote", 8, undefined, "quant-backtest");
    expect(html).toContain("0 quant-backtest runs from remote");
    expect(html).toContain("<strong>quant-backtest</strong>");
    expect(html).toContain('/backtest?runType=backtest');
    expect(html).toContain('/backtest?runType=quant-backtest');
    expect(html).toContain('/api/backtest/history?format=markdown&amp;limit=8&amp;runType=quant-backtest');
    expect(html).toContain('/api/backtest/history?format=csv&amp;limit=8&amp;runType=quant-backtest');
  }, 30_000);

  it("passes the selected local warehouse target through persisted backtest controls", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "local",
      configured: false,
      skipped: true,
      reason: "POT_LOCAL_DATABASE_URL is not configured.",
      limit: 8,
      runType: "backtest",
      runs: [],
    });

    const element = await BacktestPage({ searchParams: Promise.resolve({ target: "local", runType: "backtest" }) });
    const html = renderToStaticMarkup(element);

    expect(buildBacktestRunHistoryReportMock).toHaveBeenCalledWith("local", 8, undefined, "backtest");
    expect(html).toContain("POT_LOCAL_DATABASE_URL is not configured.");
    expect(html).toContain("<strong>local</strong>");
    expect(html).toContain('/backtest?runType=backtest');
    expect(html).toContain('/backtest?target=local&amp;runType=backtest');
    expect(html).toContain('/backtest?target=local&amp;runType=quant-backtest');
    expect(html).toContain('/api/backtest/history?format=markdown&amp;limit=8&amp;target=local&amp;runType=backtest');
    expect(html).toContain('/api/backtest/history?format=csv&amp;limit=8&amp;target=local&amp;runType=backtest');
  }, 30_000);

  it("preserves the selected local warehouse target on persisted run artifact links", async () => {
    const runId = "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z";
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "local",
      configured: true,
      skipped: false,
      limit: 8,
      runType: "quant-backtest",
      runs: [{
        runId,
        runType: "quant-backtest",
        generatedAt: "2026-06-07T01:00:00.000Z",
        league: "Runes of Aldur",
        realm: "poe2",
        from: "2026-06-01T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        capitalEx: null,
        totalNetRoi: null,
        winRate: 0.6,
        maxDrawdown: 0.05,
        tradeCount: 4,
        parameters: null,
      }],
    });

    const element = await BacktestPage({
      searchParams: Promise.resolve({
        target: "local",
        runType: "quant-backtest",
        family: "trend_momentum",
        label: "watch",
        category: "runes",
      }),
    });
    const html = renderToStaticMarkup(element);
    const jsonHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "trend_momentum",
      label: "Watch",
      category: "runes",
    }).toString()}`;
    const markdownHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "trend_momentum",
      label: "Watch",
      category: "runes",
      format: "markdown",
    }).toString()}`;
    const csvHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "trend_momentum",
      label: "Watch",
      category: "runes",
      format: "csv",
    }).toString()}`;

    expect(buildBacktestRunHistoryReportMock).toHaveBeenCalledWith("local", 8, undefined, "quant-backtest");
    expect(html).toContain("1 quant-backtest runs from local");
    expect(html).toContain(jsonHref.replaceAll("&", "&amp;"));
    expect(html).toContain(markdownHref.replaceAll("&", "&amp;"));
    expect(html).toContain(csvHref.replaceAll("&", "&amp;"));
  }, 30_000);

  it("preserves active presets on persisted quant run artifact links", async () => {
    const runId = "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z";
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "local",
      configured: true,
      skipped: false,
      limit: 8,
      runType: "quant-backtest",
      runs: [{
        runId,
        runType: "quant-backtest",
        generatedAt: "2026-06-07T01:00:00.000Z",
        league: "Runes of Aldur",
        realm: "poe2",
        from: "2026-06-01T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        capitalEx: null,
        totalNetRoi: null,
        winRate: 0.6,
        maxDrawdown: 0.05,
        tradeCount: 4,
        parameters: null,
      }],
    });

    const element = await BacktestPage({
      searchParams: Promise.resolve({
        target: "local",
        runType: "quant-backtest",
        preset: "season-demand",
        category: "runes",
      }),
    });
    const html = renderToStaticMarkup(element);
    const jsonHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "season_phase",
      label: "Accumulate Candidate",
      preset: "season-demand",
      category: "runes",
    }).toString()}`;
    const markdownHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "season_phase",
      label: "Accumulate Candidate",
      preset: "season-demand",
      category: "runes",
      format: "markdown",
    }).toString()}`;
    const csvHref = `/api/backtest/history?${new URLSearchParams({
      runId,
      includeTrades: "true",
      tradeLimit: "500",
      target: "local",
      family: "season_phase",
      label: "Accumulate Candidate",
      preset: "season-demand",
      category: "runes",
      format: "csv",
    }).toString()}`;

    expect(buildBacktestRunHistoryReportMock).toHaveBeenCalledWith("local", 8, undefined, "quant-backtest");
    expect(html).toContain(jsonHref.replaceAll("&", "&amp;"));
    expect(html).toContain(markdownHref.replaceAll("&", "&amp;"));
    expect(html).toContain(csvHref.replaceAll("&", "&amp;"));
  }, 30_000);

  it("renders the warehouse unavailable state without database credentials", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 8,
      runs: [],
    });

    const element = await BacktestPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Persisted runs unavailable");
    expect(html).toContain("DATABASE_URL is not configured.");
    expect(html).toContain("No persisted warehouse backtest runs available.");
  }, 30_000);

  it("renders quant replay preset handoff links", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 8,
      runs: [],
    });

    const element = await BacktestPage({
      searchParams: Promise.resolve({
        preset: "season-demand",
        top: "20",
        horizonHours: "1",
        maxWindows: "4",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Season demand");
    expect(html).toContain("T+1h");
    expect(html).toContain("Preset / category drilldown");
    expect(html).toContain("Category-aware replay slices");
    expect(html).toContain("/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("&amp;category=");
    expect(html).not.toContain("No preset category rows match this replay window.");
    expect(html).toContain("/quant?preset=season-demand");
    expect(html).toContain("/api/quant/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=4&amp;format=csv");
    expect(html).toContain("/api/quant/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=4&amp;format=markdown");
    expect(html).toMatch(new RegExp("/api/quant/backtest\\?preset=[a-z-]+&amp;category=[^\"]+&amp;top=20&amp;horizonHours=1&amp;maxWindows=4&amp;format=csv"));
    expect(html).toMatch(new RegExp("/api/quant/backtest\\?preset=[a-z-]+&amp;category=[^\"]+&amp;top=20&amp;horizonHours=1&amp;maxWindows=4&amp;format=markdown"));
  }, 30_000);

  it("normalizes quant replay max windows before rendering export links", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 8,
      runs: [],
    });

    const element = await BacktestPage({
      searchParams: Promise.resolve({
        preset: "season-demand",
        top: "20",
        horizonHours: "1",
        maxWindows: "1",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("/api/quant/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=2&amp;format=csv");
    expect(html).toContain("/api/quant/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=2&amp;format=markdown");
    expect(html).not.toContain("maxWindows=1");
  }, 30_000);

  it("keeps replay controls when clearing label and category filters", async () => {
    buildBacktestRunHistoryReportMock.mockResolvedValueOnce({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 8,
      runs: [],
    });

    const element = await BacktestPage({
      searchParams: Promise.resolve({
        preset: "season-demand",
        category: "currency",
        top: "20",
        horizonHours: "1",
        maxWindows: "4",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("/backtest?family=season_phase&amp;category=currency&amp;top=20&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("/backtest?label=accumulate_candidate&amp;category=currency&amp;top=20&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).toContain("/backtest?preset=season-demand&amp;top=20&amp;horizonHours=1&amp;maxWindows=4");
    expect(html).not.toContain("href=\"/backtest?family=season_phase\">filter</a>");
    expect(html).not.toContain("href=\"/backtest?label=accumulate_candidate\">filter</a>");
    expect(html).not.toContain("href=\"/backtest?category=currency\">filter</a>");
    expect(html).not.toContain("href=\"/backtest\">Clear</a>");
  }, 30_000);
});
