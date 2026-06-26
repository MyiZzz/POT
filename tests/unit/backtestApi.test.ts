import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as backtestHistoryApiGET } from "@/app/api/backtest/history/route";

describe("backtest history API route", () => {
  const originalRemote = process.env.DATABASE_URL;
  const originalLocal = process.env.POT_LOCAL_DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.POT_LOCAL_DATABASE_URL;
  });

  afterEach(() => {
    if (originalRemote === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalRemote;
    }
    if (originalLocal === undefined) {
      delete process.env.POT_LOCAL_DATABASE_URL;
    } else {
      process.env.POT_LOCAL_DATABASE_URL = originalLocal;
    }
  });

  it("returns skipped persisted backtest history JSON when the warehouse is not configured", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?limit=7&runId=backtest%3Aabc123&runType=quant-backtest"),
    );
    const body = await response.json() as {
      target: string;
      configured: boolean;
      skipped: boolean;
      reason: string;
      limit: number;
      runId: string;
      runType: string;
      runs: unknown[];
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body).toMatchObject({
      target: "remote",
      configured: false,
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 7,
      runId: "backtest:abc123",
      runType: "quant-backtest",
      runs: [],
    });
    expect(JSON.stringify(body)).not.toContain("postgres://");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("returns an ops-safe Markdown attachment for persisted backtest history", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?format=markdown&target=local&limit=3&runId=quant-backtest%3Axyz789&type=quant-backtest"),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"backtest-run-history.md\"");
    expect(body).toContain("# Backtest Run History");
    expect(body).toContain("- target: local");
    expect(body).toContain("- reason: POT_LOCAL_DATABASE_URL is not configured.");
    expect(body).toContain("- limit: 3");
    expect(body).toContain("- run id: quant-backtest:xyz789");
    expect(body).toContain("- run type: quant-backtest");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });

  it("returns an ops-safe CSV attachment for persisted backtest history", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?format=csv&target=local&limit=3&runId=quant-backtest%3Axyz789&type=quant-backtest"),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"backtest-run-history.csv\"");
    expect(body.split("\n")[0]).toContain("generated_at,target,configured,skipped,reason,limit");
    expect(body).toContain("local,false,true,POT_LOCAL_DATABASE_URL is not configured.,3");
    expect(body).toContain("quant-backtest:xyz789");
    expect(body).toContain("quant-backtest");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });

  it("rejects unknown persisted backtest history formats", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?format=yaml&limit=3"),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_format",
      format: "yaml",
      supportedFormats: ["json", "markdown", "md", "csv"],
    });
  });

  it("rejects unknown persisted backtest database targets", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?target=locla&limit=3"),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_database_target",
      target: "locla",
      supportedTargets: ["remote", "local"],
    });
    expect(JSON.stringify(body)).not.toContain("postgres://");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("rejects unknown persisted backtest run types", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?runType=quantt&limit=3"),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_backtest_run_type",
      runType: "quantt",
      supportedRunTypes: ["backtest", "quant-backtest"],
    });
    expect(JSON.stringify(body)).not.toContain("postgres://");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("returns skipped persisted backtest run detail JSON when the warehouse is not configured", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?includeTrades=true&tradeLimit=12&runId=backtest%3Aabc123&preset=season-demand&category=runes"),
    );
    const body = await response.json() as {
      configured: boolean;
      skipped: boolean;
      found: boolean;
      reason: string;
      runId: string;
      tradeLimit: number;
      filters: {
        family: string;
        label: string;
        preset: string;
        category: string;
      };
      trades: unknown[];
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body).toMatchObject({
      configured: false,
      skipped: true,
      found: false,
      reason: "DATABASE_URL is not configured.",
      runId: "backtest:abc123",
      tradeLimit: 12,
      filters: {
        family: "season_phase",
        label: "accumulate_candidate",
        preset: "season-demand",
        category: "runes",
      },
      trades: [],
    });
    expect(JSON.stringify(body)).not.toContain("postgres://");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("returns an ops-safe Markdown attachment for persisted backtest run detail", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?includeTrades=1&format=markdown&target=local&tradeLimit=4&runId=quant-backtest%3Axyz789&family=relative_strength&category=currency"),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"backtest-run-detail.md\"");
    expect(body).toContain("# Backtest Run Detail");
    expect(body).toContain("- target: local");
    expect(body).toContain("- reason: POT_LOCAL_DATABASE_URL is not configured.");
    expect(body).toContain("- run id: quant-backtest:xyz789");
    expect(body).toContain("- trade limit: 4");
    expect(body).toContain("- family filter: relative_strength");
    expect(body).toContain("- category filter: currency");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });

  it("returns an ops-safe CSV attachment for persisted backtest run detail", async () => {
    const response = await backtestHistoryApiGET(
      new NextRequest("https://pot.test/api/backtest/history?includeTrades=1&format=csv&target=local&tradeLimit=4&runId=quant-backtest%3Axyz789&family=relative_strength&category=currency"),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"backtest-run-detail.csv\"");
    expect(body.split("\n")[0]).toContain("generated_at,target,configured,skipped,found,reason,run_id");
    expect(body.split("\n")[0]).toContain("filter_family,filter_label,filter_preset,filter_category");
    expect(body).toContain("local,false,true,false,POT_LOCAL_DATABASE_URL is not configured.,quant-backtest:xyz789,4");
    expect(body).toContain("relative_strength,,,currency");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });
});
