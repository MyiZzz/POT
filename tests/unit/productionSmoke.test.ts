import { describe, expect, it } from "vitest";
import {
  productionCacheRefreshCsv,
  productionCacheRefreshMarkdown,
  productionSmokeCsv,
  productionSmokeMarkdown,
  runProductionCacheRefresh,
  runProductionSmoke,
} from "@/lib/ingestion/productionSmoke";

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(value: string, status = 200): Response {
  return new Response(value, {
    status,
    headers: { "content-type": "text/plain" },
  });
}

function htmlResponse(value: string, status = 200): Response {
  return new Response(value, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function ingestionCsvSmokeResponse(): Response {
  return new Response("ok,cache_freshness,commands\ntrue,fresh,npm run cli -- ingestion status --format markdown\n", {
    status: 200,
    headers: { "content-type": "text/csv; charset=utf-8" },
  });
}

function pageSmokeResponse(url: URL, method: string): Response | null {
  if (method !== "GET") {
    return null;
  }
  if (url.pathname === "/") {
    return htmlResponse("<html>POT Ingestion operations Top manual strategy candidates</html>");
  }
  if (url.pathname === "/dashboard") {
    return htmlResponse("<html>Ingestion operations Long-term quant Top manual strategy candidates</html>");
  }
  if (url.pathname === "/scanner") {
    return htmlResponse("<html>current candidates best net ROI retained graph edges</html>");
  }
  if (url.pathname === "/market") {
    return htmlResponse("<html>Market browser tracked assets price unit</html>");
  }
  if (decodeURIComponent(url.pathname) === "/market/poe2scout:divine") {
    return htmlResponse("<html>Hourly price Daily OHLC Source comparison Quant signals Related strategies Raw source refs</html>");
  }
  if (url.pathname === "/quant") {
    return htmlResponse("<html>Quant signals Signal replay Explainable signals</html>");
  }
  if (url.pathname === "/backtest") {
    return htmlResponse("<html>Warehouse evidence Quant signal replay Recent evaluated trades</html>");
  }
  if (url.pathname === "/sources") {
    return htmlResponse("<html>Sources and ingestion Local cache audit Raw samples</html>");
  }
  return null;
}

function sourceSmokeResponse(url: URL, method: string): Response | null {
  if (url.pathname !== "/api/sources" || method !== "GET") {
    return null;
  }
  if (url.searchParams.get("format") === "markdown") {
    return new Response("# Source Health\n\n| source | status |\n", {
      status: 200,
      headers: { "content-type": "text/markdown; charset=utf-8" },
    });
  }
  if (url.searchParams.get("format") === "csv") {
    return new Response("source_id,status\npoe2scout,ok\n", {
      status: 200,
      headers: { "content-type": "text/csv; charset=utf-8" },
    });
  }
  return jsonResponse([{ sourceId: "poe2scout", status: "ok" }]);
}

function marketSmokeResponse(url: URL, method: string): Response | null {
  if (method !== "GET") {
    return null;
  }
  if (url.pathname === "/api/market") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Market Assets\n\n## Assets\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("asset_key,asset_name\npoe2scout:divine,Divine Orb\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({
      assets: [
        {
          assetKey: "poe2scout:divine",
          assetName: "Divine Orb",
        },
      ],
    });
  }
  if (decodeURIComponent(url.pathname) === "/api/market/poe2scout:divine") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Asset Research: Divine Orb\n\n## Source Comparison\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("asset_key,asset_name,row_type\npoe2scout:divine,Divine Orb,summary\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({
      ok: true,
      asset: {
        assetKey: "poe2scout:divine",
        assetName: "Divine Orb",
        category: "currency",
        iconUrl: null,
        priceEx: 1,
        priceDiv: 1,
        priceChaos: 120,
        volume24h: 100,
        history: [],
        sourceComparisons: [],
        relatedStrategies: [],
        rawSourceRefs: [],
        dailyOhlcHistory: [],
        volumeHistory: [],
        quantSignals: [],
      },
    });
  }
  if (decodeURIComponent(url.pathname) === "/api/market/poe2scout:divine/history") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Asset History: Divine Orb\n\n## Hourly Price\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("asset_key,asset_name,category,row_type\npoe2scout:divine,Divine Orb,currency,hourly_price\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({
      ok: true,
      asset: {
        assetKey: "poe2scout:divine",
        assetName: "Divine Orb",
      },
      hourly: [{ time: "2026-06-11T00:00:00.000Z", priceEx: 120 }],
      dailyOhlc: [{ day: "2026-06-11", openEx: 120, highEx: 121, lowEx: 119, closeEx: 120, volume: 10 }],
      volume: [{ time: "2026-06-11T00:00:00.000Z", volume: 10 }],
    });
  }
  return null;
}

function benchmarkSmokeResponse(url: URL, method: string): Response | null {
  if (url.pathname !== "/api/strategies/benchmark" || method !== "GET") {
    return null;
  }
  if (url.searchParams.get("format") === "markdown") {
    return new Response("# Strategy Benchmark\n\n## Research Notes\n", {
      status: 200,
      headers: { "content-type": "text/markdown; charset=utf-8" },
    });
  }
  if (url.searchParams.get("format") === "csv") {
    return new Response("type,label,promotion_gate_failures\ntriangular,baseline,\n", {
      status: 200,
      headers: { "content-type": "text/csv; charset=utf-8" },
    });
  }
  return jsonResponse({ ok: true, report: { generatedAt: "2026-06-11T00:00:00.000Z" } });
}

function backtestSmokeResponse(url: URL, method: string): Response | null {
  if (method !== "GET") {
    return null;
  }
  if (url.pathname === "/api/backtest") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Backtest Summary\n\n## By Strategy Type\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("row_type,total_net_roi,trade_strategy_id\nsummary,0.1,\ntrade,0.1,fixture-strategy\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({ trades: [{ strategyId: "fixture-strategy" }] });
  }
  if (url.pathname !== "/api/backtest/history") {
    return null;
  }
  if (url.searchParams.get("format") === "markdown") {
    return new Response("# Backtest Run History\n\n| run id | type |\n", {
      status: 200,
      headers: { "content-type": "text/markdown; charset=utf-8" },
    });
  }
  if (url.searchParams.get("format") === "csv") {
    return new Response("run_id,run_type,generated_at\nfixture-run,backtest,2026-06-11T00:00:00.000Z\n", {
      status: 200,
      headers: { "content-type": "text/csv; charset=utf-8" },
    });
  }
  return jsonResponse({
    skipped: false,
    runs: [
      {
        runId: "fixture-run",
        runType: "backtest",
        generatedAt: "2026-06-11T00:00:00.000Z",
      },
    ],
  });
}

function quantSmokeResponse(url: URL, method: string): Response | null {
  if (method !== "GET") {
    return null;
  }
  if (url.pathname === "/api/quant") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Quant Signals\n\n| rank | asset | family | label |\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("id,asset_key,asset_name,family\nsignal-1,poe2scout:divine,Divine Orb,trend_momentum\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({ signals: [{ id: "signal-1", assetKey: "poe2scout:divine" }] });
  }
  if (url.pathname === "/api/quant/backtest") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Quant Signal Backtest\n\n## By Family\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("signal_id,asset_key,direction_adjusted_return\nsignal-1,poe2scout:divine,0.12\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({ trades: [{ signalId: "signal-1", assetKey: "poe2scout:divine" }] });
  }
  return null;
}

function strategySmokeResponse(url: URL, method: string): Response | null {
  if (method !== "GET") {
    return null;
  }
  if (url.pathname === "/api/strategies") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Strategy Scan\n\n# Execution Playbooks\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("id,type,title,net_roi\nfixture-strategy,triangular,Fixture Strategy,0.12\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({
      strategies: [
        {
          id: "fixture-strategy",
          title: "Fixture Strategy",
        },
      ],
    });
  }
  if (url.pathname === "/api/strategies/fixture-strategy") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Strategy Detail: Fixture Strategy\n\n## Strategy Evidence\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return new Response("strategy_id,type,title\nfixture-strategy,triangular,Fixture Strategy\n", {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    }
    return jsonResponse({
      ok: true,
      strategy: {
        id: "fixture-strategy",
        title: "Fixture Strategy",
      },
    });
  }
  return null;
}

function completeSmokeResponse(url: URL, method: string): Response {
  const pageResponse = pageSmokeResponse(url, method);
  if (pageResponse) {
    return pageResponse;
  }
  const sourceResponse = sourceSmokeResponse(url, method);
  if (sourceResponse) {
    return sourceResponse;
  }
  const marketResponse = marketSmokeResponse(url, method);
  if (marketResponse) {
    return marketResponse;
  }
  const benchmarkResponse = benchmarkSmokeResponse(url, method);
  if (benchmarkResponse) {
    return benchmarkResponse;
  }
  const backtestResponse = backtestSmokeResponse(url, method);
  if (backtestResponse) {
    return backtestResponse;
  }
  const quantResponse = quantSmokeResponse(url, method);
  if (quantResponse) {
    return quantResponse;
  }
  const strategyResponse = strategySmokeResponse(url, method);
  if (strategyResponse) {
    return strategyResponse;
  }
  if (url.pathname === "/api/ingestion" && method === "GET") {
    if (url.searchParams.get("format") === "markdown") {
      return new Response("# Ingestion Status\n", {
        status: 200,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }
    if (url.searchParams.get("format") === "csv") {
      return ingestionCsvSmokeResponse();
    }
    return jsonResponse({
      cache: { freshness: { status: "fresh" }, audit: { sourceStatuses: {} } },
      database: { configured: true, connected: true, migrationsPending: 0 },
      cron: { protected: true, productionReady: true, missingRequirements: [] },
      sync: { status: "in_sync" },
      syncTargets: { local: { status: "in_sync" } },
    });
  }
  if (url.pathname === "/api/refresh" && method === "POST") {
    return jsonResponse({ ok: false }, 401);
  }
  if (url.pathname === "/api/cron/refresh" && method === "GET") {
    return jsonResponse({ ok: false }, 401);
  }
  return jsonResponse({ ok: false }, 404);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("production deployment smoke", () => {
  it("can refresh the protected production cache before smoke without exposing the secret", async () => {
    let observedAuthorization: string | null = null;
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      observedAuthorization = typeof init?.headers === "object" && init.headers !== null && !Array.isArray(init.headers)
        ? (init.headers as Record<string, string>).authorization ?? null
        : null;

      expect(url.pathname).toBe("/api/cron/refresh");
      expect(url.searchParams.get("force")).toBe("1");
      expect(url.searchParams.get("persist")).toBe("disabled");
      expect(init?.method).toBe("GET");
      return jsonResponse({ ok: true, refreshedAt: "2026-06-12T06:00:00.000Z" });
    };

    const report = await runProductionCacheRefresh({
      baseUrl: "pot.example.com/",
      secret: "test-refresh-secret",
      generatedAt: "2026-06-12T06:00:01.000Z",
      fetcher,
    });
    const markdown = productionCacheRefreshMarkdown(report);
    const csv = productionCacheRefreshCsv(report);

    expect(observedAuthorization).toBe("Bearer test-refresh-secret");
    expect(report).toMatchObject({
      baseUrl: "https://pot.example.com",
      path: "/api/cron/refresh?force=1&persist=disabled",
      ok: true,
      status: 200,
      contentType: "application/json",
    });
    expect(markdown).toContain("- cache refresh ok: yes");
    expect(markdown).not.toContain("test-refresh-secret");
    expect(csv.split("\n")[0]).toBe("row_type,section,name,value,status,method,path,expected_status,actual_status,content_type,duration_ms,action_items,notes,error,body_preview,manual_boundary");
    expect(csv).toContain("cache_refresh,request,refresh,sent,pass,GET,/api/cron/refresh?force=1&persist=disabled,,200,application/json");
    expect(csv).toContain("deployment smoke evidence only; does not deploy, trade, click, order, or send game input");
    expect(csv).not.toContain("test-refresh-secret");
  });

  it("can require Postgres persistence for production cache refresh smoke", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/cron/refresh");
      expect(url.searchParams.get("force")).toBe("1");
      expect(url.searchParams.get("persist")).toBe("required");
      expect(init?.method).toBe("GET");
      return jsonResponse({ ok: true, persisted: true });
    };

    const report = await runProductionCacheRefresh({
      baseUrl: "https://pot.example.com",
      secret: "test-refresh-secret",
      persist: "required",
      generatedAt: "2026-06-12T06:00:01.000Z",
      fetcher,
    });

    expect(report).toMatchObject({
      path: "/api/cron/refresh?force=1&persist=required",
      ok: true,
      status: 200,
      contentType: "application/json",
    });
    expect(productionCacheRefreshMarkdown(report)).toContain("- path: /api/cron/refresh?force=1&persist=required");
    expect(productionCacheRefreshCsv(report)).toContain("cache_refresh,request,refresh,sent,pass,GET,/api/cron/refresh?force=1&persist=required,,200,application/json");
  });

  it("does not call production refresh when no refresh secret is configured", async () => {
    let called = false;
    const report = await runProductionCacheRefresh({
      baseUrl: "https://pot.example.com",
      secret: "",
      fetcher: async () => {
        called = true;
        return jsonResponse({ ok: true });
      },
    });

    expect(called).toBe(false);
    expect(report).toMatchObject({
      ok: false,
      status: null,
      errorMessage: "CRON_SECRET or POE2ARB_REFRESH_SECRET is required for --refresh-cache.",
    });
  });

  it("proves deployed endpoints and preserves Phase 1 warehouse blockers", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const marketResponse = marketSmokeResponse(url, method);
      if (marketResponse) {
        return marketResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      const strategyResponse = strategySmokeResponse(url, method);
      if (strategyResponse) {
        return strategyResponse;
      }
      if (url.pathname === "/" && method === "GET") {
        return textResponse("<html>POT</html>");
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Ingestion Status\n\n## Cron Readiness\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        return jsonResponse({
          ok: true,
          cache: {
            ageMinutes: 7,
            freshness: {
              status: "fresh",
              actionItems: [],
            },
            audit: {
              refreshedAt: "2026-06-11T07:00:00.000Z",
              marketSnapshots: 1129,
              exchangePairs: 3016,
              rawSamples: 29,
              sourceStatuses: {
                poe2scout: "degraded",
                poe_ninja: "ok",
                poe2db: "ok",
              },
            },
          },
          strategies: { latestCount: 20 },
          backtest: { available: true },
          database: {
            configured: false,
            connected: false,
            migrationsPending: 2,
          },
          cron: {
            protected: true,
            productionReady: false,
            missingRequirements: ["DATABASE_URL"],
            actionItems: ["Set DATABASE_URL in the Vercel production environment."],
          },
          sync: {
            status: "not_configured",
            actionItems: [
              "Set DATABASE_URL for the remote warehouse.",
              "Run npm run cli -- db status after configuring the database URL.",
            ],
          },
          syncTargets: {
            local: {
              status: "not_configured",
              actionItems: [
                "Set POT_LOCAL_DATABASE_URL for the local warehouse.",
                "Run npm run cli -- db status --local after configuring the database URL.",
              ],
            },
          },
        });
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: false, error: "Unauthorized refresh secret." }, 401);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: false, error: "Unauthorized refresh secret." }, 401);
      }
      return jsonResponse({ ok: false }, 404);
    };

    const report = await runProductionSmoke({
      baseUrl: "pot.example.com/",
      generatedAt: "2026-06-11T07:15:00.000Z",
      fetcher,
    });

    expect(report.baseUrl).toBe("https://pot.example.com");
    expect(report.ok).toBe(true);
    expect(report.endpointOk).toBe(true);
    expect(report.phase1Ready).toBe(false);
    expect(report.ingestion).toMatchObject({
      cacheStatus: "fresh",
      marketSnapshots: 1129,
      exchangePairs: 3016,
      rawSamples: 29,
      cronProtected: true,
      actionItems: [
        "Set DATABASE_URL in the Vercel production environment.",
        "Set DATABASE_URL for the remote warehouse.",
        "Run npm run cli -- db status after configuring the database URL.",
        "Set POT_LOCAL_DATABASE_URL for the local warehouse.",
        "Run npm run cli -- db status --local after configuring the database URL.",
      ],
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "home")).toMatchObject({
      path: "/",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "dashboard_page")).toMatchObject({
      path: "/dashboard",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "scanner_page")).toMatchObject({
      path: "/scanner",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_page")).toMatchObject({
      path: "/market",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_page")).toMatchObject({
      path: "/quant",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_page")).toMatchObject({
      path: "/backtest",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "sources_page")).toMatchObject({
      path: "/sources",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "sources")).toMatchObject({
      path: "/api/sources",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "ingestion")).toMatchObject({
      path: "/api/ingestion",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "ingestion_markdown")).toMatchObject({
      path: "/api/ingestion?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "ingestion_csv")).toMatchObject({
      path: "/api/ingestion?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "sources_markdown")).toMatchObject({
      path: "/api/sources?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "sources_csv")).toMatchObject({
      path: "/api/sources?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market")).toMatchObject({
      path: "/api/market",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_markdown")).toMatchObject({
      path: "/api/market?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_csv")).toMatchObject({
      path: "/api/market?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_page")).toMatchObject({
      path: "/market/poe2scout%3Adivine",
      status: 200,
      ok: true,
      contentType: "text/html; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_markdown")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_csv")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine/history",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history_markdown")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine/history?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history_csv")).toMatchObject({
      path: "/api/market/poe2scout%3Adivine/history?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategies")).toMatchObject({
      path: "/api/strategies?top=5",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategies_markdown")).toMatchObject({
      path: "/api/strategies?format=markdown&top=5",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategies_csv")).toMatchObject({
      path: "/api/strategies?format=csv&top=5",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail")).toMatchObject({
      path: "/api/strategies/fixture-strategy",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail_markdown")).toMatchObject({
      path: "/api/strategies/fixture-strategy?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail_csv")).toMatchObject({
      path: "/api/strategies/fixture-strategy?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_benchmark")).toMatchObject({
      path: "/api/strategies/benchmark?backtest=false&top=50",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_benchmark_markdown")).toMatchObject({
      path: "/api/strategies/benchmark?format=markdown&backtest=false&top=50",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_benchmark_csv")).toMatchObject({
      path: "/api/strategies/benchmark?format=csv&backtest=false&top=50",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest")).toMatchObject({
      path: "/api/backtest",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_markdown")).toMatchObject({
      path: "/api/backtest?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_csv")).toMatchObject({
      path: "/api/backtest?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_history")).toMatchObject({
      path: "/api/backtest/history",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_history_markdown")).toMatchObject({
      path: "/api/backtest/history?format=markdown",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "backtest_history_csv")).toMatchObject({
      path: "/api/backtest/history?format=csv",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_signals")).toMatchObject({
      path: "/api/quant?top=50",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_signals_markdown")).toMatchObject({
      path: "/api/quant?format=markdown&top=50",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_signals_csv")).toMatchObject({
      path: "/api/quant?format=csv&top=50",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_backtest")).toMatchObject({
      path: "/api/quant/backtest?top=20&maxWindows=4",
      status: 200,
      ok: true,
      contentType: "application/json",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_backtest_markdown")).toMatchObject({
      path: "/api/quant/backtest?format=markdown&top=20&maxWindows=4",
      status: 200,
      ok: true,
      contentType: "text/markdown; charset=utf-8",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_backtest_csv")).toMatchObject({
      path: "/api/quant/backtest?format=csv&top=20&maxWindows=4",
      status: 200,
      ok: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(report.phase1Blockers).toEqual(expect.arrayContaining([
      "DATABASE_URL",
      "remote sync not_configured",
      "local sync not_configured",
    ]));
    expect(productionSmokeMarkdown(report)).toContain("- cron protected: yes");
    expect(productionSmokeMarkdown(report)).toContain("## Phase 1 Action Items");
    expect(productionSmokeMarkdown(report)).toContain("Set DATABASE_URL in the Vercel production environment.");
    expect(productionSmokeMarkdown(report)).toContain("Set POT_LOCAL_DATABASE_URL for the local warehouse.");
    expect(productionSmokeMarkdown(report)).toContain("/api/sources?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/sources?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/ingestion?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/ingestion?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest/history");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest/history?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/backtest/history?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/quant?top=50");
    expect(productionSmokeMarkdown(report)).toContain("/api/quant?format=markdown&top=50");
    expect(productionSmokeMarkdown(report)).toContain("/api/quant/backtest?top=20&maxWindows=4");
    expect(productionSmokeMarkdown(report)).toContain("/api/quant/backtest?format=csv&top=20&maxWindows=4");
    expect(productionSmokeMarkdown(report)).toContain("/api/strategies?format=markdown&top=5");
    expect(productionSmokeMarkdown(report)).toContain("/api/strategies/fixture-strategy?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/strategies/fixture-strategy?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/strategies/benchmark?backtest=false&top=50");
    expect(productionSmokeMarkdown(report)).toContain("/api/strategies/benchmark?format=markdown&backtest=false&top=50");
    expect(productionSmokeMarkdown(report)).toContain("/api/market?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/market?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/market/poe2scout%3Adivine?format=markdown");
    expect(productionSmokeMarkdown(report)).toContain("/api/market/poe2scout%3Adivine?format=csv");
    expect(productionSmokeMarkdown(report)).toContain("/api/market/poe2scout%3Adivine/history?format=csv");
    expect(productionSmokeMarkdown(report)).not.toContain("## Endpoint Failure Details");

    const csv = productionSmokeCsv(report);
    expect(csv.split("\n")[0]).toBe("row_type,section,name,value,status,method,path,expected_status,actual_status,content_type,duration_ms,action_items,notes,error,body_preview,manual_boundary");
    expect(csv).toContain("summary,smoke,phase1_ready,false,blocked");
    expect(csv).toContain("endpoint,endpoint_checks,ingestion_csv,pass,pass,GET,/api/ingestion?format=csv,200,200,text/csv; charset=utf-8");
    expect(csv).toContain("endpoint,endpoint_checks,backtest_history_csv,pass,pass,GET,/api/backtest/history?format=csv,200,200,text/csv; charset=utf-8");
    expect(csv).toContain("ingestion,production,market_snapshots,1129,blocked");
    expect(csv).toContain("source,source_status,poe2scout,degraded,degraded");
    expect(csv).toContain("blocker,phase1,blocker_1,DATABASE_URL,blocked");
    expect(csv).toContain("action_item,phase1,action_1,Set DATABASE_URL in the Vercel production environment.,blocked");
    expect(csv).toContain("deployment smoke evidence only; does not deploy, trade, click, order, or send game input");
    expect(csv).not.toContain("# Production Deployment Smoke");
    expect(csv).not.toContain("postgres://");
  });

  it("fails page route smoke when required page content is missing", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      if (url.pathname === "/dashboard" && method === "GET") {
        return htmlResponse("<html>blank shell</html>");
      }
      return completeSmokeResponse(url, method);
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      retryCount: 0,
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpointOk).toBe(false);
    expect(report.phase1Ready).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "dashboard_page")).toMatchObject({
      path: "/dashboard",
      status: 200,
      ok: false,
      contentType: "text/html; charset=utf-8",
      errorMessage: 'Missing body marker(s): "Ingestion operations", "Long-term quant", "Top manual strategy candidates".',
      bodyPreview: "<html>blank shell</html>",
    });
  });

  it("fails page route smoke when any required page section marker is missing", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      if (url.pathname === "/quant" && method === "GET") {
        return htmlResponse("<html>Quant signals Signal replay</html>");
      }
      return completeSmokeResponse(url, method);
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      retryCount: 0,
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpointOk).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "quant_page")).toMatchObject({
      path: "/quant",
      status: 200,
      ok: false,
      contentType: "text/html; charset=utf-8",
      errorMessage: 'Missing body marker(s): "Explainable signals".',
      bodyPreview: "<html>Quant signals Signal replay</html>",
    });
    expect(productionSmokeMarkdown(report)).toContain("## Endpoint Failure Details");
    expect(productionSmokeMarkdown(report)).toContain("### GET /quant");
    expect(productionSmokeMarkdown(report)).toContain('- error: Missing body marker(s): "Explainable signals".');
    expect(productionSmokeMarkdown(report)).toContain("- body preview: <html>Quant signals Signal replay</html>");
  });

  it("surfaces production cache stale recovery action items in smoke evidence", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const response = completeSmokeResponse(url, method);
      if (url.pathname === "/api/ingestion" && method === "GET" && url.searchParams.get("format") === "csv") {
        return ingestionCsvSmokeResponse();
      }
      if (url.pathname === "/api/ingestion" && method === "GET" && url.searchParams.get("format") !== "markdown") {
        return jsonResponse({
          ok: true,
          cache: {
            ageMinutes: 145,
            freshness: {
              status: "stale",
              actionItems: [
                "Run npm run cli -- data refresh or verify the protected cron/GitHub Actions refresh path.",
                "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
              ],
            },
            audit: {
              refreshedAt: "2026-06-12T10:41:59.644Z",
              marketSnapshots: 1133,
              exchangePairs: 3146,
              rawSamples: 29,
              sourceStatuses: {
                poe2scout: "ok",
                poe_ninja: "degraded",
              },
            },
          },
          strategies: { latestCount: 20 },
          backtest: { available: true },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      return response;
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
    });
    const markdown = productionSmokeMarkdown(report);

    expect(report.endpointOk).toBe(true);
    expect(report.phase1Ready).toBe(false);
    expect(report.phase1Blockers).toEqual(["production cache stale"]);
    expect(report.ingestion?.actionItems).toEqual(expect.arrayContaining([
      "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
    ]));
    expect(markdown).toContain("- cache status: stale");
    expect(markdown).toContain("workflow_dispatch");
    expect(markdown).toContain("deploy smoke --refresh-cache");
  });

  it("bounds concurrent endpoint probes for proxy reliability", async () => {
    let activeFetches = 0;
    let maxActiveFetches = 0;
    const fetcher: typeof fetch = async (input, init) => {
      activeFetches += 1;
      maxActiveFetches = Math.max(maxActiveFetches, activeFetches);
      await wait(5);
      activeFetches -= 1;

      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      return completeSmokeResponse(url, method);
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
      retryDelayMs: 0,
    });

    expect(report.endpointOk).toBe(true);
    expect(maxActiveFetches).toBeLessThanOrEqual(2);
  });

  it("bounds retry and concurrency options for production smoke probes", async () => {
    let activeFetches = 0;
    let maxActiveFetches = 0;
    const attemptsByPath = new Map<string, number>();
    const fetcher: typeof fetch = async (input) => {
      const url = new URL(String(input));
      const path = `${url.pathname}${url.search}`;
      attemptsByPath.set(path, (attemptsByPath.get(path) ?? 0) + 1);
      activeFetches += 1;
      maxActiveFetches = Math.max(maxActiveFetches, activeFetches);
      await wait(1);
      activeFetches -= 1;

      return new Response("temporary failure", {
        status: 503,
        headers: { "content-type": "text/plain" },
      });
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
      retryCount: 999,
      retryDelayMs: -1,
      concurrency: 999,
    });

    expect(report.endpointOk).toBe(false);
    expect(maxActiveFetches).toBeLessThanOrEqual(8);
    expect(Math.max(...attemptsByPath.values())).toBe(6);
  });

  it("fails when protected refresh endpoints are accidentally public", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const marketResponse = marketSmokeResponse(url, method);
      if (marketResponse) {
        return marketResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      const strategyResponse = strategySmokeResponse(url, method);
      if (strategyResponse) {
        return strategyResponse;
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: true }, 200);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: true }, 200);
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Ingestion Status\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        return jsonResponse({
          cache: { freshness: { status: "fresh" }, audit: {} },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      return textResponse("ok");
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "refresh_unauthorized")).toMatchObject({
      expectedStatus: 401,
      status: 200,
      ok: false,
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "cron_unauthorized")).toMatchObject({
      expectedStatus: 401,
      status: 200,
      ok: false,
    });
  });

  it("retries transient endpoint failures before marking production smoke failed", async () => {
    let ingestionAttempts = 0;
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const marketResponse = marketSmokeResponse(url, method);
      if (marketResponse) {
        return marketResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      const strategyResponse = strategySmokeResponse(url, method);
      if (strategyResponse) {
        return strategyResponse;
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Ingestion Status\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        ingestionAttempts += 1;
        if (ingestionAttempts === 1) {
          return jsonResponse({ ok: false, error: "warming" }, 503);
        }
        return jsonResponse({
          cache: { freshness: { status: "fresh" }, audit: { sourceStatuses: {} } },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: false }, 401);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: false }, 401);
      }
      return textResponse("ok");
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
      retryDelayMs: 0,
    });

    expect(ingestionAttempts).toBe(2);
    expect(report.endpointOk).toBe(true);
    expect(report.phase1Ready).toBe(true);
    expect(report.endpoints.find((endpoint) => endpoint.id === "ingestion")).toMatchObject({
      status: 200,
      ok: true,
    });
  });

  it("fails when the ingestion Markdown report is missing its report marker", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const marketResponse = marketSmokeResponse(url, method);
      if (marketResponse) {
        return marketResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      const strategyResponse = strategySmokeResponse(url, method);
      if (strategyResponse) {
        return strategyResponse;
      }
      if (url.pathname === "/api/ingestion" && method === "GET" && url.searchParams.get("format") === "markdown") {
        return textResponse("<html>not the report</html>", 200);
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        return jsonResponse({
          cache: { freshness: { status: "fresh" }, audit: { sourceStatuses: {} } },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: false }, 401);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: false }, 401);
      }
      return textResponse("ok");
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "ingestion_markdown")).toMatchObject({
      status: 200,
      ok: false,
      contentType: "text/plain",
      errorMessage: 'Expected content-type containing "text/markdown", received "text/plain". Missing body marker(s): "# Ingestion Status".',
    });
  });

  it("fails when the market browser cannot provide an asset for detail smoke checks", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      const strategyResponse = strategySmokeResponse(url, method);
      if (strategyResponse) {
        return strategyResponse;
      }
      if (url.pathname === "/api/market" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Market Assets\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return new Response("asset_key,asset_name\n", {
            status: 200,
            headers: { "content-type": "text/csv; charset=utf-8" },
          });
        }
        return jsonResponse({ assets: [] });
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Ingestion Status\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        return jsonResponse({
          cache: { freshness: { status: "fresh" }, audit: { sourceStatuses: {} } },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: false }, 401);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: false }, 401);
      }
      return textResponse("ok");
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_page")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_markdown")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_csv")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history_markdown")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "market_asset_history_csv")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No assetKey was available in /api/market response.",
    });
  });

  it("fails when the strategies list cannot provide a detail id for smoke checks", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const pageResponse = pageSmokeResponse(url, method);
      if (pageResponse) {
        return pageResponse;
      }
      const sourceResponse = sourceSmokeResponse(url, method);
      if (sourceResponse) {
        return sourceResponse;
      }
      const marketResponse = marketSmokeResponse(url, method);
      if (marketResponse) {
        return marketResponse;
      }
      const benchmarkResponse = benchmarkSmokeResponse(url, method);
      if (benchmarkResponse) {
        return benchmarkResponse;
      }
      const backtestResponse = backtestSmokeResponse(url, method);
      if (backtestResponse) {
        return backtestResponse;
      }
      const quantResponse = quantSmokeResponse(url, method);
      if (quantResponse) {
        return quantResponse;
      }
      if (url.pathname === "/api/strategies" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Strategy Scan\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return new Response("id,type,title,net_roi\n", {
            status: 200,
            headers: { "content-type": "text/csv; charset=utf-8" },
          });
        }
        return jsonResponse({ strategies: [] });
      }
      if (url.pathname === "/api/ingestion" && method === "GET") {
        if (url.searchParams.get("format") === "markdown") {
          return new Response("# Ingestion Status\n", {
            status: 200,
            headers: { "content-type": "text/markdown; charset=utf-8" },
          });
        }
        if (url.searchParams.get("format") === "csv") {
          return ingestionCsvSmokeResponse();
        }
        return jsonResponse({
          cache: { freshness: { status: "fresh" }, audit: { sourceStatuses: {} } },
          database: { configured: true, connected: true, migrationsPending: 0 },
          cron: { protected: true, productionReady: true, missingRequirements: [] },
          sync: { status: "in_sync" },
          syncTargets: { local: { status: "in_sync" } },
        });
      }
      if (url.pathname === "/api/refresh" && method === "POST") {
        return jsonResponse({ ok: false }, 401);
      }
      if (url.pathname === "/api/cron/refresh" && method === "GET") {
        return jsonResponse({ ok: false }, 401);
      }
      return textResponse("ok");
    };

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
    });

    expect(report.ok).toBe(false);
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No strategy id was available in /api/strategies response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail_markdown")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No strategy id was available in /api/strategies response.",
    });
    expect(report.endpoints.find((endpoint) => endpoint.id === "strategy_detail_csv")).toMatchObject({
      status: null,
      ok: false,
      errorMessage: "No strategy id was available in /api/strategies response.",
    });
  });

  it("reports Vercel deployment disabled as the primary production blocker", async () => {
    const fetcher: typeof fetch = async () => textResponse("Payment required\n\nDEPLOYMENT_DISABLED", 402);

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
      retryCount: 0,
    });
    const markdown = productionSmokeMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.endpointOk).toBe(false);
    expect(report.phase1Ready).toBe(false);
    expect(report.phase1Blockers).toEqual(["Vercel deployment disabled"]);
    expect(markdown).toContain("- Vercel deployment disabled");
    expect(markdown).toContain("Restore the Vercel project or account live state before rerunning production deployment checks.");
  });

  it("reports Vercel fair-use blocks as the primary production blocker", async () => {
    const fetcher: typeof fetch = async () => textResponse("Your Team exceeded our fair use limits and has been blocked.", 402);

    const report = await runProductionSmoke({
      baseUrl: "https://pot.example.com",
      fetcher,
      retryCount: 0,
    });
    const markdown = productionSmokeMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.endpointOk).toBe(false);
    expect(report.phase1Ready).toBe(false);
    expect(report.phase1Blockers).toEqual(["Vercel fair-use block"]);
    expect(markdown).toContain("- Vercel fair-use block");
    expect(markdown).toContain("Resolve the Vercel team fair-use block before rerunning production deployment checks.");
  });
});
