import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadMarketStateMock, notFoundMock } = vi.hoisted(() => ({
  loadMarketStateMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/storage", () => ({
  loadMarketState: loadMarketStateMock,
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

import AssetDetailPage from "@/app/market/[assetId]/page";
import MarketPage from "@/app/market/page";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

describe("asset detail page", () => {
  beforeEach(() => {
    loadMarketStateMock.mockReset();
    notFoundMock.mockClear();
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
    expect(html).toContain("href=\"/market/poe2scout%3Astorm-rune?lang=zh-Hant&amp;category=runes&amp;unit=chaos\"");
  });

  it("preserves market filters on asset links and detail navigation", async () => {
    const marketElement = await MarketPage({
      searchParams: Promise.resolve({
        category: "runes",
        q: "storm",
        sort: "price",
        unit: "div",
      }),
    });
    const marketHtml = renderToStaticMarkup(marketElement);
    const filteredAssetHref = "/market/poe2scout%3Astorm-rune?category=runes&amp;q=storm&amp;unit=div&amp;sort=price";

    expect(marketHtml).toContain(filteredAssetHref);
    expect(marketHtml).toContain("href=\"/api/market?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=csv\"");
    expect(marketHtml).toContain("href=\"/api/market?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=markdown\"");
    expect(marketHtml).toContain("href=\"/market?lang=zh-Hant&amp;category=runes&amp;q=storm&amp;unit=div&amp;sort=price\"");

    const detailElement = await AssetDetailPage({
      params: Promise.resolve({ assetId: "poe2scout:storm-rune" }),
      searchParams: Promise.resolve({
        category: "runes",
        q: "storm",
        sort: "price",
        unit: "div",
      }),
    });
    const detailHtml = renderToStaticMarkup(detailElement);

    expect(detailHtml).toContain("href=\"/market?category=runes&amp;q=storm&amp;unit=div&amp;sort=price\"");
    expect(detailHtml).toContain("href=\"/api/market/poe2scout%3Astorm-rune?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=csv\"");
    expect(detailHtml).toContain("href=\"/api/market/poe2scout%3Astorm-rune?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=markdown\"");
    expect(detailHtml).toContain("href=\"/api/market/poe2scout%3Astorm-rune/history?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=csv\"");
    expect(detailHtml).toContain("href=\"/api/market/poe2scout%3Astorm-rune/history?category=runes&amp;q=storm&amp;unit=div&amp;sort=price&amp;format=markdown\"");
    expect(detailHtml).toContain("href=\"/market/poe2scout%3Astorm-rune?lang=zh-Hant&amp;category=runes&amp;q=storm&amp;unit=div&amp;sort=price\"");
    expect(detailHtml).toContain(filteredAssetHref);
    expect(detailHtml).toContain("href=\"/market/poe2scout%3Astorm-rune?category=runes&amp;q=storm&amp;sort=price\"");
    expect(detailHtml).toContain("href=\"/market/poe2scout%3Astorm-rune?category=runes&amp;q=storm&amp;unit=chaos&amp;sort=price\"");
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

  it("calls notFound() on malformed percent-encoded assetId instead of throwing URIError", async () => {
    await expect(
      AssetDetailPage({
        params: Promise.resolve({ assetId: "%E0%A4%A" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
    expect(loadMarketStateMock).not.toHaveBeenCalled();
  });
});
