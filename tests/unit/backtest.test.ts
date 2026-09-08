import { describe, expect, it } from "vitest";
import { GET as backtestApiGET } from "@/app/api/backtest/route";
import { fixtureMarketState, makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { backtestMarkdown } from "@/lib/reports/markdown";
import { runBacktest } from "@/lib/simulation/backtest";
import type { MarketState } from "@/lib/types";

describe("fixture backtest", () => {
  it("does not fabricate history when no states are supplied", () => {
    const result = runBacktest();
    expect(result.trades).toEqual([]);
    expect(result.from).toBe("unavailable");
    expect(result.to).toBe("unavailable");
  });
  it("produces bounded replay metrics without network access", () => {
    const result = runBacktest({ capitalEx: 1000, states: makeHistoricalFixtureStates() });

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
    const result = runBacktest({ capitalEx: 1000, states: makeHistoricalFixtureStates() });
    const markdown = backtestMarkdown(result);

    expect(markdown).toContain("# Backtest Summary");
    expect(markdown).toContain("- average net ROI:");
    expect(markdown).toContain("- median net ROI:");
    expect(markdown).toContain("- false-positive proxy:");
    expect(markdown).toContain("## By Strategy Type");
    expect(markdown).toContain("| type | trades | net ROI | win rate |");
    expect(markdown).toContain("## Failure Reasons");
  });

  it("exposes backtest summaries through the read-only API as JSON, markdown, and csv", async () => {
    const jsonResponse = await backtestApiGET(new Request("https://pot.test/api/backtest"));
    const json = await jsonResponse.json();
    const markdownResponse = await backtestApiGET(new Request("https://pot.test/api/backtest?format=markdown"));
    const markdown = await markdownResponse.text();
    const csvResponse = await backtestApiGET(new Request("https://pot.test/api/backtest?format=csv"));
    const csv = await csvResponse.text();

    expect(jsonResponse.status).toBe(200);
    expect(json.trades).toEqual([]);
    expect(json.byType.triangular).toBeDefined();
    expect(markdownResponse.status).toBe(200);
    expect(markdownResponse.headers.get("content-type")).toContain("text/markdown");
    expect(markdownResponse.headers.get("content-disposition")).toContain("backtest-summary.md");
    expect(markdown).toContain("# Backtest Summary");
    expect(markdown).toContain("## By Strategy Type");
    expect(csvResponse.status).toBe(200);
    expect(csvResponse.headers.get("content-type")).toContain("text/csv");
    expect(csvResponse.headers.get("content-disposition")).toContain("backtest-summary.csv");
    const csvHeader = csv.split("\n")[0];
    expect(csvHeader).toContain("row_type");
    expect(csvHeader).toContain("false_positive_proxy");
    expect(csvHeader).toContain("trade_strategy_id");
    expect(csv).toContain("summary");
    expect(csv).toContain("by_type");
    expect(csv).toContain("trade");
  });

  it("rejects unknown backtest API formats", async () => {
    const response = await backtestApiGET(new Request("https://pot.test/api/backtest?format=yaml"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_format",
      format: "yaml",
      supportedFormats: ["json", "markdown", "md", "csv"],
    });
  });

  it("rejects invalid or reversed backtest API windows", async () => {
    const invalid = await backtestApiGET(new Request("https://pot.test/api/backtest?from=not-a-date&to=also-bad"));
    const invalidBody = await invalid.json();
    const reversed = await backtestApiGET(new Request("https://pot.test/api/backtest?from=2026-06-30&to=2026-06-01"));
    const reversedBody = await reversed.json();

    expect(invalid.status).toBe(400);
    expect(invalidBody).toMatchObject({
      ok: false,
      error: "Invalid from: not-a-date. Use an ISO date or timestamp.",
    });
    expect(reversed.status).toBe(400);
    expect(reversedBody).toMatchObject({
      ok: false,
      error: "Invalid backtest window: from must be before or equal to to.",
    });
  });

  it("passes bounded query parameters from the backtest API into the replay", async () => {
    const url =
      "https://pot.test/api/backtest?capitalEx=500&scanTop=20&minRoi=0.04&minLiquidity=20&maxTradesPerWindow=3&maxTradesPerType=1";
    const response = await backtestApiGET(new Request(url));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.parameters).toMatchObject({
      capitalEx: 500,
      scanTop: 20,
      minRoi: 0.04,
      minLiquidity: 20,
      maxTradesPerWindow: 3,
      maxTradesPerType: 1,
    });
    expect(json.capitalEx).toBe(500);
    expect(json.trades).toEqual([]);
  });

  it("renders requested backtest parameters in markdown exports", async () => {
    const url = "https://pot.test/api/backtest?format=markdown&capitalEx=750&scanTop=30&minRoiPct=3&minLiquidity=10";
    const response = await backtestApiGET(new Request(url));
    const markdown = await response.text();

    expect(response.status).toBe(200);
    expect(markdown).toContain("# Backtest Parameters");
    expect(markdown).toContain("- capital: 750 Ex");
    expect(markdown).toContain("- scan top: 30");
    expect(markdown).toContain("- min ROI: 3.00%");
    expect(markdown).toContain("# Backtest Summary");
  });

  it("clamps out-of-range backtest API parameters", async () => {
    const url =
      "https://pot.test/api/backtest?capitalEx=-10&scanTop=9999&minRoi=2&minLiquidity=-1&maxTradesPerWindow=0&maxTradesPerType=99";
    const response = await backtestApiGET(new Request(url));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.parameters).toMatchObject({
      capitalEx: 1,
      scanTop: 250,
      minRoi: 1,
      minLiquidity: 0,
      maxTradesPerWindow: 1,
      maxTradesPerType: 10,
    });
  });
});
