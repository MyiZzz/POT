import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

import { GET } from "@/app/api/market/[assetId]/route";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { summarizeMarketAssets } from "@/lib/market/browser";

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

describe("market asset API route", () => {
  it("returns asset research JSON by default", async () => {
    const asset = firstStormRune();
    const response = await GET(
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
    const response = await GET(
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

  it("keeps missing assets as JSON 404 responses", async () => {
    const response = await GET(
      new NextRequest("https://pot.test/api/market/missing?format=markdown"),
      assetParams("missing"),
    );
    const body = await response.json() as { ok: boolean; error: string };

    expect(response.status).toBe(404);
    expect(body).toEqual({ ok: false, error: "Asset not found." });
  });
});
