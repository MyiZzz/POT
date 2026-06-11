import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildAssetResearch, dailyOhlcFromHistory } from "@/lib/market/assetResearch";
import {
  filterMarketAssets,
  findMarketAssetDetail,
  marketCategories,
  marketPriceQuotes,
  marketPriceUnitLabel,
  parseMarketPriceUnit,
  parseMarketSortKey,
  priceInUnit,
  sortMarketAssets,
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

  it("builds asset research with quant signals, volume history, and raw source refs", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const research = buildAssetResearch(fixtureMarketState, stormRune!.assetKey);

    expect(research).not.toBeNull();
    expect(research!.quantSignals.length).toBe(7);
    expect(research!.volumeHistory.length).toBeGreaterThan(0);
    expect(research!.volumeHistory.every((point) => point.volume > 0)).toBe(true);
    expect(research!.dailyOhlcHistory.length).toBeGreaterThan(0);
    expect(research!.dailyOhlcHistory.every((point) => point.highEx >= point.lowEx)).toBe(true);
    expect(research!.dailyOhlcHistory.every((point) => point.openEx > 0 && point.closeEx > 0)).toBe(true);
    expect(research!.rawSourceRefs.length).toBeGreaterThan(0);
    expect(research!.rawSourceRefs.every((ref) => ref.sourceId === "poe2scout")).toBe(true);
  });

  it("aggregates hourly asset history into daily OHLC bars", () => {
    const bars = dailyOhlcFromHistory([
      { time: "2026-06-01T01:00:00Z", priceEx: 10, quantity: 2 },
      { time: "2026-06-01T03:00:00Z", priceEx: 12, quantity: 3 },
      { time: "2026-06-01T04:00:00Z", priceEx: 8, quantity: 4 },
      { time: "2026-06-02T01:00:00Z", priceEx: 9, quantity: 5 },
    ]);

    expect(bars).toEqual([
      { day: "2026-06-01", openEx: 10, highEx: 12, lowEx: 8, closeEx: 8, volume: 9 },
      { day: "2026-06-02", openEx: 9, highEx: 9, lowEx: 9, closeEx: 9, volume: 5 },
    ]);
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

  it("exposes stable labels and quotes for asset price unit controls", () => {
    const asset = summarizeMarketAssets(fixtureMarketState)[0];

    expect(marketPriceUnitLabel("ex")).toBe("Exalted");
    expect(marketPriceUnitLabel("div")).toBe("Divine");
    expect(marketPriceUnitLabel("chaos")).toBe("Chaos");
    expect(marketPriceQuotes(asset)).toEqual([
      { unit: "ex", label: "Exalted", value: asset.priceEx },
      { unit: "div", label: "Divine", value: asset.priceDiv },
      { unit: "chaos", label: "Chaos", value: asset.priceChaos },
    ]);
  });

  it("sorts market assets by URL-selectable research dimensions", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const byPrice = sortMarketAssets(assets, "price");
    const byName = sortMarketAssets(assets, "name");
    const byConfidence = sortMarketAssets(assets, "confidence");

    expect(parseMarketSortKey("price")).toBe("price");
    expect(parseMarketSortKey("unknown")).toBe("volume");
    expect(byPrice[0].priceEx).toBeGreaterThanOrEqual(byPrice[1].priceEx);
    expect(byName[0].assetName.localeCompare(byName[1].assetName)).toBeLessThanOrEqual(0);
    expect(byConfidence[0].confidence).toBeGreaterThanOrEqual(byConfidence[1].confidence);
    expect(sortMarketAssets(assets, "updated")[0].latestCapturedAt).toBe(assets[0].latestCapturedAt);
  });
});
