import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

import { GET as marketApiGET } from "@/app/api/market/route";
import { GET as assetApiGET } from "@/app/api/market/[assetId]/route";
import { GET as assetHistoryApiGET } from "@/app/api/market/[assetId]/history/route";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { filterMarketAssets, sortMarketAssets, summarizeMarketAssets } from "@/lib/market/browser";

function firstStormRune() {
  const asset = summarizeMarketAssets(fixtureMarketState).find((item) => item.assetName === "Storm Rune");
  expect(asset).toBeDefined();
  return asset!;
}

function assetParams(assetKey: string) {
  return {
    params: Promise.resolve({ assetId: encodeURIComponent(assetKey) }),
  };
}

describe("market API route", () => {
  it("rejects unknown market API report formats", async () => {
    const listResponse = await marketApiGET(new NextRequest("https://pot.test/api/market?format=yaml"));
    const asset = firstStormRune();
    const detailResponse = await assetApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}?format=yaml`),
      assetParams(asset.assetKey),
    );
    const historyResponse = await assetHistoryApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}/history?format=yaml`),
      assetParams(asset.assetKey),
    );

    for (const response of [listResponse, detailResponse, historyResponse]) {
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

  it("returns market asset JSON by default", async () => {
    const response = await marketApiGET(new NextRequest("https://pot.test/api/market"));
    const body = await response.json() as {
      ok: boolean;
      filters: { category: string | null; query: string | null; unit: string; sort: string };
      counts: { totalAssets: number; filteredAssets: number; categories: number };
      categories: { category: string; count: number }[];
      assets: { assetName: string }[];
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.ok).toBe(true);
    expect(body.filters).toEqual({ category: null, query: null, unit: "ex", sort: "volume" });
    expect(body.counts.totalAssets).toBe(body.assets.length);
    expect(body.counts.filteredAssets).toBe(body.assets.length);
    expect(body.counts.categories).toBe(body.categories.length);
    expect(body.categories.length).toBeGreaterThan(0);
    expect(body.assets.some((asset) => asset.assetName === "Storm Rune")).toBe(true);
  });

  it("returns market asset JSON with filter and count metadata", async () => {
    const response = await marketApiGET(new NextRequest("https://pot.test/api/market?category=runes&q=storm"));
    const body = await response.json() as {
      ok: boolean;
      filters: { category: string | null; query: string | null; unit: string; sort: string };
      counts: { totalAssets: number; filteredAssets: number; categories: number };
      assets: { assetName: string; category: string }[];
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.ok).toBe(true);
    expect(body.filters).toEqual({ category: "runes", query: "storm", unit: "ex", sort: "volume" });
    expect(body.counts.totalAssets).toBeGreaterThan(body.counts.filteredAssets);
    expect(body.counts.filteredAssets).toBe(body.assets.length);
    expect(body.assets.length).toBeGreaterThan(0);
    expect(body.assets.every((asset) => asset.category === "runes")).toBe(true);
    expect(body.assets.some((asset) => asset.assetName === "Storm Rune")).toBe(true);
  });

  it("keeps market JSON exports aligned with selected unit and sort", async () => {
    const response = await marketApiGET(new NextRequest("https://pot.test/api/market?category=currency&unit=chaos&sort=spread"));
    const body = await response.json() as {
      ok: boolean;
      filters: { category: string | null; query: string | null; unit: string; sort: string };
      assets: { assetName: string }[];
    };
    const expected = sortMarketAssets(
      filterMarketAssets(summarizeMarketAssets(fixtureMarketState), { category: "currency" }),
      "spread",
      "chaos",
    );

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.ok).toBe(true);
    expect(body.filters).toEqual({ category: "currency", query: null, unit: "chaos", sort: "spread" });
    expect(body.assets.map((asset) => asset.assetName)).toEqual(expected.map((asset) => asset.assetName));
  });

  it("exports market assets as markdown when requested", async () => {
    const response = await marketApiGET(new NextRequest("https://pot.test/api/market?format=markdown&q=storm&unit=chaos&sort=spread"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"market-assets.md\"");
    expect(body).toContain("# Market Assets");
    expect(body).toContain("## Assets");
    expect(body).toContain("- query filter: storm");
    expect(body).toContain("- unit: chaos");
    expect(body).toContain("- sort: spread");
    expect(body).toContain("Storm Rune");
    expect(body).not.toMatch(/postgres:\/\//);
    expect(body).not.toContain("password");
  });

  it("exports market assets as CSV when requested", async () => {
    const response = await marketApiGET(new NextRequest("https://pot.test/api/market?format=%20CSV%20&category=currency&unit=chaos&sort=spread"));
    const body = await response.text();
    const [header, firstRow] = body.split("\n");
    const expectedFirst = sortMarketAssets(
      filterMarketAssets(summarizeMarketAssets(fixtureMarketState), { category: "currency" }),
      "spread",
      "chaos",
    )[0];

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"market-assets.csv\"");
    expect(body).toContain("asset_key,source_id,asset_id,asset_name");
    expect(header).toContain("selected_sort,selected_unit,selected_unit_price,selected_spread_percent,spread_low_source,spread_high_source");
    expect(firstRow).toContain(expectedFirst.assetName);
    expect(firstRow).toContain(",spread,chaos,");
    expect(body).not.toMatch(/postgres:\/\//);
    expect(body).not.toContain("password");
  });
});

describe("market asset API route", () => {
  it("returns asset research JSON by default", async () => {
    const asset = firstStormRune();
    const response = await assetApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}`),
      assetParams(asset.assetKey),
    );
    const body = await response.json() as { ok: boolean; asset: { assetName: string; quantSignals: unknown[] } };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.ok).toBe(true);
    expect(body.asset.assetName).toBe("Storm Rune");
    expect(body.asset.quantSignals.length).toBeGreaterThan(0);
  });

  it("exports asset research as markdown when requested", async () => {
    const asset = firstStormRune();
    const response = await assetApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}?format=md`),
      assetParams(asset.assetKey),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"storm-rune-research.md\"");
    expect(body).toContain("# Asset Research: Storm Rune");
    expect(body).toContain("## Source Comparison");
    expect(body).toContain("## Related Strategies");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });

  it("exports asset research as CSV when requested", async () => {
    const asset = firstStormRune();
    const response = await assetApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}?format=csv`),
      assetParams(asset.assetKey),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"storm-rune-research.csv\"");
    expect(body).toContain("asset_key,asset_name,category,latest_captured_at,row_type");
    expect(body).toContain("Storm Rune");
    expect(body).toContain("source_comparison");
    expect(body).toContain("source_spread");
    expect(body).toContain("quant_signal");
    expect(body).toContain("raw_source_ref");
    expect(body).not.toMatch(/postgres:\/\//);
    expect(body).not.toContain("password");
  });

  it("keeps missing asset Markdown requests in Markdown form", async () => {
    const response = await assetApiGET(
      new NextRequest("https://pot.test/api/market/missing?format=markdown"),
      assetParams("missing"),
    );
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"asset-research-not-found.md\"");
    expect(body).toContain("# Asset Research");
    expect(body).toContain("asset_not_found");
    expect(body).toContain("missing");
  });

  it("keeps missing asset CSV requests in CSV form", async () => {
    const response = await assetApiGET(
      new NextRequest("https://pot.test/api/market/missing?format=csv"),
      assetParams("missing"),
    );
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"asset-research-not-found.csv\"");
    expect(body).toContain("ok,error,asset_id,notes");
    expect(body).toContain("asset_not_found");
  });
});

describe("market asset history API route", () => {
  it("returns asset history JSON by default", async () => {
    const asset = firstStormRune();
    const response = await assetHistoryApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}/history`),
      assetParams(asset.assetKey),
    );
    const body = await response.json() as {
      ok: boolean;
      asset: { assetName: string };
      hourly: unknown[];
      dailyOhlc: unknown[];
      volume: unknown[];
    };

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.ok).toBe(true);
    expect(body.asset.assetName).toBe("Storm Rune");
    expect(body.hourly.length).toBeGreaterThan(0);
    expect(body.dailyOhlc.length).toBeGreaterThan(0);
    expect(body.volume.length).toBeGreaterThan(0);
  });

  it("exports asset history as markdown when requested", async () => {
    const asset = firstStormRune();
    const response = await assetHistoryApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}/history?format=markdown`),
      assetParams(asset.assetKey),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"storm-rune-history.md\"");
    expect(body).toContain("# Asset History: Storm Rune");
    expect(body).toContain("## Hourly Price");
    expect(body).toContain("## Daily OHLC");
    expect(body).not.toMatch(/postgres:\/\//);
    expect(body).not.toContain("password");
  });

  it("exports asset history as CSV when requested", async () => {
    const asset = firstStormRune();
    const response = await assetHistoryApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}/history?format=csv`),
      assetParams(asset.assetKey),
    );
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"storm-rune-history.csv\"");
    expect(body).toContain("asset_key,asset_name,category,row_type");
    expect(body).toContain("Storm Rune");
    expect(body).toContain("daily_ohlc");
    expect(body).not.toMatch(/postgres:\/\//);
    expect(body).not.toContain("password");
  });

  it("keeps missing asset history export requests in the requested format", async () => {
    const csvResponse = await assetHistoryApiGET(
      new NextRequest("https://pot.test/api/market/missing/history?format=csv"),
      assetParams("missing"),
    );
    const csv = await csvResponse.text();
    const markdownResponse = await assetHistoryApiGET(
      new NextRequest("https://pot.test/api/market/missing/history?format=markdown"),
      assetParams("missing"),
    );
    const markdown = await markdownResponse.text();

    expect(csvResponse.status).toBe(404);
    expect(csvResponse.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(csvResponse.headers.get("content-disposition")).toBe("attachment; filename=\"asset-history-not-found.csv\"");
    expect(csv).toContain("ok,error,asset_id,notes");
    expect(csv).toContain("asset_not_found");

    expect(markdownResponse.status).toBe(404);
    expect(markdownResponse.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(markdownResponse.headers.get("content-disposition")).toBe("attachment; filename=\"asset-history-not-found.md\"");
    expect(markdown).toContain("# Asset History");
    expect(markdown).toContain("asset_not_found");
  });

  it("handles malformed percent-encoded assetIds with 404 across detail and history routes without leaking raw newlines or unneutralized CSV formulas", async () => {
    const asset = firstStormRune();
    const validDetail = await assetApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}`),
      assetParams(asset.assetKey),
    );
    const validHistory = await assetHistoryApiGET(
      new NextRequest(`https://pot.test/api/market/${encodeURIComponent(asset.assetKey)}/history`),
      assetParams(asset.assetKey),
    );
    expect(validDetail.status).toBe(200);
    expect(validHistory.status).toBe(200);

    for (const badId of ["%E0%A4%A", "%ZZ", "=HYPERLINK(\"http://evil\")%ZZ"]) {
      const rawParams = { params: Promise.resolve({ assetId: badId }) };
      for (const [format, contentType] of [
        [null, "application/json"],
        ["markdown", "text/markdown"],
        ["csv", "text/csv"],
      ] as const) {
        const suffix = format ? `?format=${format}` : "";
        const detailRes = await assetApiGET(
          new NextRequest(`https://pot.test/api/market/bad${suffix}`),
          rawParams,
        );
        const historyRes = await assetHistoryApiGET(
          new NextRequest(`https://pot.test/api/market/bad/history${suffix}`),
          rawParams,
        );
        expect(detailRes.status).toBe(404);
        expect(historyRes.status).toBe(404);
        expect(detailRes.headers.get("content-type")).toContain(contentType);
        expect(historyRes.headers.get("content-type")).toContain(contentType);
        if (format === "csv" && badId.startsWith("=")) {
          expect(await detailRes.text()).toContain("'=HYPERLINK");
          expect(await historyRes.text()).toContain("'=HYPERLINK");
        }
      }
    }

    const newlineMd = await assetApiGET(
      new NextRequest("https://pot.test/api/market/bad?format=markdown"),
      { params: Promise.resolve({ assetId: "missing%0Ainjected" }) },
    );
    expect(newlineMd.status).toBe(404);
    expect(await newlineMd.text()).toContain("missing%0Ainjected");
  });
});
