import { describe, expect, it } from "vitest";
import type { BacktestRunDetailReport, BacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { filterBacktestRunDetailTrades, summarizePersistedQuantBacktestDetail } from "@/lib/reports/backtestHistory";
import { backtestRunDetailCsv, backtestRunHistoryCsv } from "@/lib/reports/csv";
import { backtestRunDetailMarkdown, backtestRunHistoryMarkdown } from "@/lib/reports/markdown";

const quantSummary: NonNullable<BacktestRunDetailReport["summary"]> = {
  runId: "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z",
  runType: "quant-backtest",
  generatedAt: "2026-06-07T01:00:00.000Z",
  league: "Runes of Aldur",
  realm: "poe2",
  from: "2026-06-01T00:00:00.000Z",
  to: "2026-06-07T00:00:00.000Z",
  capitalEx: null,
  totalNetRoi: null,
  winRate: 0.67,
  maxDrawdown: 0.04,
  tradeCount: 3,
  parameters: null,
};

const quantTrades: BacktestRunDetailReport["trades"] = [
  {
    tradeIndex: 0,
    strategyId: "signal-a",
    openedAt: "2026-06-01T00:00:00.000Z",
    closedAt: "2026-06-01T01:00:00.000Z",
    netRoi: 0.1,
    payload: {
      family: "trend_momentum",
      label: "Watch",
      category: "runes",
      directionAdjustedReturn: 0.1,
      liquidityImpactProxy: 0.2,
      outcome: "win",
    },
  },
  {
    tradeIndex: 1,
    strategyId: "signal-b",
    openedAt: "2026-06-01T00:00:00.000Z",
    closedAt: "2026-06-01T01:00:00.000Z",
    netRoi: -0.05,
    payload: {
      family: "trend_momentum",
      label: "Watch",
      category: "currency",
      directionAdjustedReturn: -0.05,
      liquidityImpactProxy: 0.3,
      outcome: "loss",
    },
  },
  {
    tradeIndex: 2,
    strategyId: "signal-c",
    openedAt: "2026-06-01T00:00:00.000Z",
    closedAt: "2026-06-01T01:00:00.000Z",
    netRoi: 0.08,
    payload: {
      family: "relative_strength",
      label: "Accumulate Candidate",
      category: "runes",
      directionAdjustedReturn: 0.08,
      liquidityImpactProxy: 0.1,
      outcome: "win",
    },
  },
];

describe("persisted backtest reports", () => {
  it("includes quant replay parameters in persisted backtest history Markdown and CSV", () => {
    const report: BacktestRunHistoryReport = {
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: true,
      skipped: false,
      limit: 8,
      runType: "quant-backtest",
      runs: [{
        runId: quantSummary.runId,
        runType: "quant-backtest",
        generatedAt: quantSummary.generatedAt,
        league: quantSummary.league,
        realm: quantSummary.realm,
        from: quantSummary.from,
        to: quantSummary.to,
        capitalEx: null,
        totalNetRoi: null,
        winRate: 0.67,
        maxDrawdown: 0.04,
        tradeCount: 3,
        parameters: {
          category: "runes",
          family: "trend_momentum",
          label: "Watch",
          preset: "season-demand",
          top: 12,
          horizonHours: 1,
          maxWindows: 5,
        },
      }],
    };
    const markdown = backtestRunHistoryMarkdown(report);
    const csv = backtestRunHistoryCsv(report);

    for (const output of [markdown, csv]) {
      expect(output).toContain("category=runes");
      expect(output).toContain("family=trend_momentum");
      expect(output).toContain("label=Watch");
      expect(output).toContain("preset=season-demand");
      expect(output).toContain("top=12");
      expect(output).toContain("horizonHours=1");
      expect(output).toContain("maxWindows=5");
    }
    expect(csv.split("\n")[0]).toContain("parameters");
  });

  it("summarizes persisted quant backtest detail trades by family, label, and category", () => {
    const summary = summarizePersistedQuantBacktestDetail(quantSummary, quantTrades);

    expect(summary).toMatchObject({
      tradesAnalyzed: 3,
      byFamily: [
        {
          group: "trend_momentum",
          count: 2,
          winRate: 0.5,
          averageReturn: 0.025,
          medianReturn: 0.025,
          falsePositiveRateProxy: 0.5,
          liquidityImpactProxy: 0.25,
        },
        {
          group: "relative_strength",
          count: 1,
          winRate: 1,
          averageReturn: 0.08,
          medianReturn: 0.08,
          falsePositiveRateProxy: 0,
          liquidityImpactProxy: 0.1,
        },
      ],
    });
    expect(summary?.byLabel.find((row) => row.group === "Watch")).toMatchObject({
      count: 2,
      winRate: 0.5,
      averageReturn: 0.025,
    });
    expect(summary?.byCategory.find((row) => row.group === "runes")).toMatchObject({
      count: 2,
      winRate: 1,
      averageReturn: 0.09,
      liquidityImpactProxy: 0.15,
    });
  });

  it("does not summarize regular persisted backtest trades as quant detail", () => {
    const summary = summarizePersistedQuantBacktestDetail(
      { ...quantSummary, runType: "backtest", runId: "backtest:Runes of Aldur:abc123" },
      quantTrades,
    );

    expect(summary).toBeUndefined();
  });

  it("filters persisted quant detail trades by normalized family, label, and category payload fields", () => {
    const filtered = filterBacktestRunDetailTrades(quantTrades, {
      family: "trend-momentum",
      label: "watch",
      category: "runes",
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toMatchObject({
      strategyId: "signal-a",
      payload: {
        family: "trend_momentum",
        label: "Watch",
        category: "runes",
      },
    });
    expect(summarizePersistedQuantBacktestDetail(quantSummary, filtered)).toMatchObject({
      tradesAnalyzed: 1,
      byFamily: [{ group: "trend_momentum", count: 1, winRate: 1 }],
    });
  });

  it("renders persisted quant detail summaries in Markdown before raw trades", () => {
    const quantDetail = summarizePersistedQuantBacktestDetail(quantSummary, quantTrades);
    const markdown = backtestRunDetailMarkdown({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "local",
      configured: true,
      skipped: false,
      found: true,
      runId: quantSummary.runId,
      tradeLimit: 500,
      truncated: false,
      filters: {
        family: "trend_momentum",
        label: "watch",
        preset: "season-demand",
      },
      summary: quantSummary,
      trades: quantTrades,
      quantSummary: quantDetail,
    });

    expect(markdown).toContain("## Quant Detail Summary");
    expect(markdown).toContain("- trades analyzed: 3");
    expect(markdown).toContain("- family filter: trend_momentum");
    expect(markdown).toContain("- label filter: watch");
    expect(markdown).toContain("- preset filter: season-demand");
    expect(markdown).toContain("### By Family");
    expect(markdown).toContain("| trend_momentum | 2 | 50.0% | 2.5% | 2.5% | 50.0% | 25.0% |");
    expect(markdown).toContain("### By Category");
    expect(markdown).toContain("| runes | 2 | 100.0% | 9.0% | 9.0% | 0.0% | 15.0% |");
    expect(markdown.indexOf("## Quant Detail Summary")).toBeLessThan(markdown.indexOf("## Trades"));
  });

  it("renders persisted quant detail trades as filter-aware CSV rows", () => {
    const csv = backtestRunDetailCsv({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "local",
      configured: true,
      skipped: false,
      found: true,
      runId: quantSummary.runId,
      tradeLimit: 500,
      truncated: false,
      filters: {
        family: "trend_momentum",
        label: "watch",
        preset: "season-demand",
        category: "runes",
      },
      summary: quantSummary,
      trades: quantTrades,
      quantSummary: summarizePersistedQuantBacktestDetail(quantSummary, quantTrades),
    });
    const rows = csv.split("\n");

    expect(rows[0]).toContain("generated_at,target,configured,skipped,found,reason,run_id");
    expect(rows[0]).toContain("filter_family,filter_label,filter_preset,filter_category");
    expect(rows[0]).toContain("family,label,category,outcome,direction_adjusted_return,liquidity_impact_proxy");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toContain("trend_momentum,watch,season-demand,runes");
    expect(rows[1]).toContain("signal-a,2026-06-01T00:00:00.000Z,2026-06-01T01:00:00.000Z,0.1");
    expect(rows[1]).toContain("trend_momentum,Watch,runes,win,0.1,0.2");
  });

  it("renders skipped persisted backtest history as an ops-safe CSV row", () => {
    const csv = backtestRunHistoryCsv({
      generatedAt: "2026-06-13T00:00:00.000Z",
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 7,
      runType: "quant-backtest",
      runs: [],
    });
    const rows = csv.split("\n");

    expect(rows[0]).toContain("generated_at,target,configured,skipped,reason,limit");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain("remote,false,true,DATABASE_URL is not configured.,7");
    expect(rows[1]).toContain("quant-backtest");
    expect(csv).not.toContain("postgres://");
    expect(csv).not.toContain("password");
  });
});
