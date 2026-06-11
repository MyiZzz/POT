import { describe, expect, it } from "vitest";
import { GET as backtestApiGET } from "@/app/api/backtest/route";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { backtestMarkdown } from "@/lib/reports/markdown";
import { runBacktest } from "@/lib/simulation/backtest";
import type { MarketState } from "@/lib/types";

describe("fixture backtest", () => {
  it("produces bounded replay metrics without network access", () => {
    const result = runBacktest({ capitalEx: 1000 });

    expect(result.strategiesGenerated).toBeGreaterThan(0);
    expect(result.equityCurve.length).toBeGreaterThan(1);
    expect(result.winRate).toBeGreaterThanOrEqual(0);
    expect(result.winRate).toBeLessThanOrEqual(1);
    expect(result.maxDrawdown).toBeGreaterThanOrEqual(0);
    expect(result.falsePositiveRateProxy).toBeGreaterThanOrEqual(0);
    expect(result.falsePositiveRateProxy).toBeLessThanOrEqual(1);
    expect(result.byType.quadrilateral.count).toBeGreaterThan(0);
    expect(result.trades.some((trade) => trade.type === "quadrilateral")).toBe(true);
  });

  it("does not use future-window strategies when opening backtest trades", () => {
    const emptyOpeningState: MarketState = {
      ...fixtureMarketState,
      refreshedAt: "2026-06-07T08:00:00.000Z",
      snapshots: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [],
      notes: ["Opening window intentionally has no strategy inputs."],
    };
    const futureOpportunityState: MarketState = {
      ...fixtureMarketState,
      refreshedAt: "2026-06-07T09:00:00.000Z",
    };

    const result = runBacktest({
      capitalEx: 1000,
      states: [emptyOpeningState, futureOpportunityState],
    });

    expect(result.strategiesGenerated).toBe(0);
    expect(result.trades).toHaveLength(0);
    expect(result.strategiesRejected).toBe(5);
    expect(result.equityCurve).toEqual([
      { time: emptyOpeningState.refreshedAt, equityEx: 1000 },
      { time: futureOpportunityState.refreshedAt, equityEx: 1000 },
    ]);
  });

  it("renders backtest markdown with by-type and false-positive evidence", () => {
    const result = runBacktest({ capitalEx: 1000 });
    const markdown = backtestMarkdown(result);

    expect(markdown).toContain("# Backtest Summary");
    expect(markdown).toContain("- average net ROI:");
    expect(markdown).toContain("- median net ROI:");
    expect(markdown).toContain("- false-positive proxy:");
    expect(markdown).toContain("## By Strategy Type");
    expect(markdown).toContain("| type | trades | net ROI | win rate |");
    expect(markdown).toContain("## Failure Reasons");
  });

  it("exposes backtest summaries through the read-only API as JSON and markdown", async () => {
    const jsonResponse = await backtestApiGET(new Request("https://pot.test/api/backtest"));
    const json = await jsonResponse.json();
    const markdownResponse = await backtestApiGET(new Request("https://pot.test/api/backtest?format=markdown"));
    const markdown = await markdownResponse.text();

    expect(jsonResponse.status).toBe(200);
    expect(json.trades.length).toBeGreaterThan(0);
    expect(json.byType.triangular).toBeDefined();
    expect(markdownResponse.status).toBe(200);
    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdownResponse.headers.get("content-disposition")).toContain("backtest-summary.md");
    expect(markdown).toContain("# Backtest Summary");
    expect(markdown).toContain("## By Strategy Type");
  });
});
