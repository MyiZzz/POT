import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadMarketStateMock } = vi.hoisted(() => ({
  loadMarketStateMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  loadMarketState: loadMarketStateMock,
}));

import AssetDetailPage from "@/app/market/[assetId]/page";
import MarketPage from "@/app/market/page";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

describe("asset detail page", () => {
  beforeEach(() => {
    loadMarketStateMock.mockReset();
    loadMarketStateMock.mockResolvedValue(fixtureMarketState);
  });

  it("keeps the selected price unit when returning to the market category", async () => {
    const element = await AssetDetailPage({
      params: Promise.resolve({ assetId: "poe2scout:storm-rune" }),
      searchParams: Promise.resolve({ unit: "chaos" }),
    });
    const html = renderToStaticMarkup(element);

    expect(loadMarketStateMock).toHaveBeenCalledWith(true);
    expect(html).toContain("Storm Rune");
    expect(html).toContain("href=\"/market?category=runes&amp;unit=chaos\"");
  });

  it("renders asset detail history in the selected price unit", async () => {
    const element = await AssetDetailPage({
      params: Promise.resolve({ assetId: "poe2scout:storm-rune" }),
      searchParams: Promise.resolve({ unit: "chaos" }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Storm Rune (Chaos)");
    expect(html).toContain("Storm Rune Chaos price history");
    expect(html).toContain("Open (Chaos)");
    expect(html).toContain("Close (Chaos)");
    expect(html).toContain("0.3122");
  });

  it("shows fill and source evidence for related asset strategies", async () => {
    const element = await AssetDetailPage({
      params: Promise.resolve({ assetId: "poe2scout:storm-rune" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Related strategies");
    expect(html).toContain("<th>Fill</th>");
    expect(html).toContain("<th>Sources</th>");
    expect(html).toContain("68.8%");
    expect(html).toContain("poe2db, poe2scout");
  });

  it("renders market movers in the selected price unit", async () => {
    const element = await MarketPage({
      searchParams: Promise.resolve({ unit: "chaos" }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Chaos");
    expect(html).toContain("Storm Rune");
    expect(html).toContain("0.274 Chaos");
  });
});
