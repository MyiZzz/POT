import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import {
  filterMarketAssets,
  findMarketAssetDetail,
  marketCategories,
  parseMarketPriceUnit,
  priceInUnit,
  summarizeMarketAssets,
} from "@/lib/market/browser";

describe("market browser", () => {
  it("summarizes snapshots into searchable market assets", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const categories = marketCategories(assets);
    const currency = filterMarketAssets(assets, { category: "currency", query: "orb" });

    expect(assets.length).toBeGreaterThan(0);
    expect(categories.some((category) => category.category === "currency")).toBe(true);
    expect(currency.length).toBeGreaterThan(0);
    expect(currency.every((asset) => asset.category === "currency")).toBe(true);
  });

  it("returns asset details with source comparisons and related strategies", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const detail = findMarketAssetDetail(fixtureMarketState, stormRune!.assetKey);

    expect(detail).not.toBeNull();
    expect(detail!.sourceComparisons.length).toBeGreaterThan(1);
    expect(detail!.history.length).toBeGreaterThan(0);
    expect(detail!.relatedStrategies.length).toBeGreaterThan(0);
  });

  it("switches market price units safely", () => {
    const asset = summarizeMarketAssets(fixtureMarketState)[0];

    expect(parseMarketPriceUnit("div")).toBe("div");
    expect(parseMarketPriceUnit("chaos")).toBe("chaos");
    expect(parseMarketPriceUnit("unknown")).toBe("ex");
    expect(priceInUnit(asset, "ex")).toBe(asset.priceEx);
    expect(priceInUnit(asset, "div")).toBe(asset.priceDiv);
    expect(priceInUnit(asset, "chaos")).toBe(asset.priceChaos);
  });
});
