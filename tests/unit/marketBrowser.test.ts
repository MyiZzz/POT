import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildAssetResearch, dailyOhlcFromHistory } from "@/lib/market/assetResearch";
import { quantSignalDrilldownGroups } from "@/lib/quant/view";
import { assetResearchCsv, marketAssetsCsv } from "@/lib/reports/csv";
import { assetResearchMarkdown } from "@/lib/reports/markdown";
import {
  filterMarketAssets,
  findMarketAssetDetail,
  marketCategories,
  marketMovers,
  marketPriceQuotes,
  marketPriceUnitLabel,
  parseMarketPriceUnit,
  parseMarketSortKey,
  priceInUnit,
  sortMarketAssets,
  sourcePriceDelta,
  sourcePriceSpread,
  sourceSpreadInUnit,
  summarizeMarketAssets,
  type MarketAssetSummary,
} from "@/lib/market/browser";

function testAsset(
  name: string,
  prices: number[],
  quantities: number[],
  overrides: Partial<Pick<MarketAssetSummary, "priceDiv" | "priceChaos">> = {},
): MarketAssetSummary {
  const history = prices.map((priceEx, index) => ({
    time: `2026-06-01T0${index}:00:00Z`,
    priceEx,
    quantity: quantities[index],
  }));
  return {
    assetKey: `test:${name.toLowerCase().replace(/\s+/g, "-")}`,
    sourceId: "test",
    assetId: name.toLowerCase().replace(/\s+/g, "-"),
    assetName: name,
    category: "test",
    iconUrl: null,
    latestCapturedAt: history[history.length - 1].time,
    priceEx: prices[prices.length - 1],
    priceDiv: overrides.priceDiv ?? null,
    priceChaos: overrides.priceChaos ?? null,
    volume24h: quantities[quantities.length - 1],
    supply: quantities[quantities.length - 1],
    demand: null,
    confidence: 0.8,
    sourceCount: 1,
    sourceIds: ["test"],
    sourceSpreads: { ex: null, div: null, chaos: null },
    history,
  };
}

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

  it("neutralizes spreadsheet formulas in market csv text cells", () => {
    const asset: MarketAssetSummary = {
      ...testAsset("Formula Asset", [-1], [1]),
      assetKey: "fixture:=2+3",
      sourceId: "fixture",
      assetId: "=2+3",
      assetName: "=2+3",
      category: "+currency",
      confidence: 1,
      sourceIds: ["fixture"],
    };
    const csv = marketAssetsCsv([asset], { sort: "volume", unit: "ex" });
    const row = csv.split("\n")[1];

    expect(row).toContain(",'=2+3,'=2+3,'+currency,-1");
    expect(row).toContain(",ex,-1");
    expect(row).not.toContain(",=2+3,");
    expect(row).not.toContain(",+currency,");
    expect(row).not.toContain("'-1");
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

  it("keeps asset source comparisons to the latest snapshot per source", () => {
    const latestScoutSnapshot = fixtureMarketState.snapshots.find((snapshot) =>
      snapshot.assetName === "Storm Rune" && snapshot.sourceId === "poe2scout"
    );

    expect(latestScoutSnapshot).toBeDefined();
    const state = {
      ...fixtureMarketState,
      snapshots: [
        ...fixtureMarketState.snapshots,
        {
          ...latestScoutSnapshot!,
          capturedAt: "2026-06-07T09:00:00.000Z",
          priceEx: latestScoutSnapshot!.priceEx + 100,
        },
      ],
    };
    const stormRune = summarizeMarketAssets(state).find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const detail = findMarketAssetDetail(state, stormRune!.assetKey);
    const sourceIds = detail!.sourceComparisons.map((comparison) => comparison.sourceId);
    const scoutComparison = detail!.sourceComparisons.find((comparison) => comparison.sourceId === "poe2scout");

    expect(sourceIds).toEqual([...detail!.sourceIds].sort((a, b) => a.localeCompare(b)));
    expect(scoutComparison).toMatchObject({
      capturedAt: latestScoutSnapshot!.capturedAt,
      priceEx: latestScoutSnapshot!.priceEx,
    });
  });

  it("builds asset research with quant signals, volume history, and raw source refs", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const research = buildAssetResearch(fixtureMarketState, stormRune!.assetKey);

    expect(research).not.toBeNull();
    expect(research!.iconUrl).toBe("https://web.poecdn.com/fixture/storm-rune.png");
    expect(research!.quantSignals.length).toBe(7);
    expect(research!.volumeHistory.length).toBeGreaterThan(0);
    expect(research!.volumeHistory.every((point) => point.volume > 0)).toBe(true);
    expect(research!.dailyOhlcHistory.length).toBeGreaterThan(0);
    expect(research!.dailyOhlcHistory.every((point) => point.highEx >= point.lowEx)).toBe(true);
    expect(research!.dailyOhlcHistory.every((point) => point.openEx > 0 && point.closeEx > 0)).toBe(true);
    expect(research!.rawSourceRefs.length).toBeGreaterThan(0);
    expect(research!.rawSourceRefs.every((ref) => ref.sourceId === "poe2scout")).toBe(true);
  });

  it("builds per-asset quant drilldowns from asset research signals", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const research = buildAssetResearch(fixtureMarketState, stormRune!.assetKey);
    const groups = quantSignalDrilldownGroups(research!.quantSignals, 1);
    const titles = groups.map((group) => group.title);

    expect(titles).toEqual([
      "Trend / momentum",
      "Relative strength",
      "Mean reversion",
      "Volume expansion",
      "Volatility compression",
      "Season phase",
      "Cross-source persistence",
    ]);
    expect(groups.every((group) => group.rows.length === 1)).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "24h")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "7d")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "vs chaos")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "vs exalted")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "percentile")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "stable spike")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "power")).toBe(true);
    expect(groups.flatMap((group) => group.rows[0].metrics).some((metric) => metric.label === "trend")).toBe(true);
  });

  it("renders asset research as a portable markdown report", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const sourceResearch = buildAssetResearch(fixtureMarketState, stormRune!.assetKey);
    const research = {
      ...sourceResearch!,
      priceDiv: 2,
      priceChaos: 50,
      sourceComparisons: sourceResearch!.sourceComparisons.map((source) => ({
        ...source,
        priceDiv: 2,
        priceChaos: 50,
      })),
    };
    const markdown = assetResearchMarkdown(research!);

    expect(markdown).toContain("# Asset Research: Storm Rune");
    expect(markdown).toContain("## Source Comparison");
    expect(markdown).toContain("## Quant Signals");
    expect(markdown).toContain("## Raw Source References");
    expect(markdown).toContain("| poe2scout |");
    expect(markdown).toContain("- price Div: 2.000 Div");
    expect(markdown).toContain("- price Chaos: 50.000 Chaos");
    expect(markdown).not.toContain("- price Div: 2.000 Ex");
    expect(markdown).not.toContain("- price Chaos: 50.000 Ex");
    expect(markdown).toContain("Manual boundary");
  });

  it("renders asset research as a portable csv report", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const research = buildAssetResearch(fixtureMarketState, stormRune!.assetKey);
    const csv = assetResearchCsv(research!);
    const header = csv.split("\n")[0];

    expect(header).toContain("row_type");
    expect(header).toContain("source_price_ex");
    expect(header).toContain("spread_percent");
    expect(header).toContain("signal_family");
    expect(header).toContain("raw_excerpt");
    expect(csv).toContain("summary");
    expect(csv).toContain("source_comparison");
    expect(csv).toContain("source_spread");
    expect(csv).toContain("quant_signal");
    expect(csv).toContain("daily_ohlc");
    expect(csv).toContain("volume_point");
    expect(csv).toContain("related_strategy");
    expect(csv).toContain("raw_source_ref");
    expect(csv).toContain("Storm Rune");
    expect(csv).toContain("research-only");
    expect(csv).not.toMatch(/postgres:\/\//);
    expect(csv).not.toContain("password");
  });

  it("aggregates hourly asset history into daily OHLC bars", () => {
    const bars = dailyOhlcFromHistory([
      { time: "2026-06-01T03:00:00Z", priceEx: 12, quantity: 3 },
      { time: "2026-06-01T01:00:00Z", priceEx: 10, quantity: 2 },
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

  it("summarizes selected-unit source spread and per-source deltas", () => {
    const spread = sourcePriceSpread(
      [
        { sourceId: "poe2scout", priceEx: 1, priceDiv: 0.05, priceChaos: 10 },
        { sourceId: "poe_ninja", priceEx: 1.1, priceDiv: 0.055, priceChaos: 11 },
        { sourceId: "missing", priceEx: 1.2, priceDiv: null, priceChaos: null },
      ],
      "chaos",
    );

    expect(spread).toEqual({
      unit: "chaos",
      label: "Chaos",
      availableSources: 2,
      totalSources: 3,
      low: { sourceId: "poe2scout", value: 10 },
      high: { sourceId: "poe_ninja", value: 11 },
      delta: 1,
      percent: 0.1,
    });
    expect(sourcePriceDelta({ sourceId: "poe2scout", priceEx: 1, priceDiv: 0.05, priceChaos: 10 }, spread!)).toEqual({
      value: 10,
      delta: 0,
      percent: 0,
      isLow: true,
      isHigh: false,
    });
    expect(sourcePriceDelta({ sourceId: "poe_ninja", priceEx: 1.1, priceDiv: 0.055, priceChaos: 11 }, spread!)).toEqual({
      value: 11,
      delta: 1,
      percent: 0.1,
      isLow: false,
      isHigh: true,
    });
    expect(sourcePriceDelta({ sourceId: "missing", priceEx: 1.2, priceDiv: null, priceChaos: null }, spread!)).toBeNull();
    expect(sourcePriceSpread([{ sourceId: "one", priceEx: 1, priceDiv: null, priceChaos: null }], "div")).toBeNull();
  });

  it("adds source spread summaries to market assets", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = assets.find((asset) => asset.assetName === "Storm Rune");

    expect(stormRune).toBeDefined();
    const spread = sourceSpreadInUnit(stormRune!, "ex");

    expect(spread).not.toBeNull();
    expect(spread!.unit).toBe("ex");
    expect(spread!.availableSources).toBeGreaterThan(1);
    expect(spread!.high.value).toBeGreaterThanOrEqual(spread!.low.value);
    expect(spread!.percent).toBeGreaterThanOrEqual(0);
  });

  it("builds market movers from price history and quantity proxies", () => {
    const fixtureAssets = summarizeMarketAssets(fixtureMarketState);
    const stormRune = fixtureAssets.find((asset) => asset.assetName === "Storm Rune");
    const fixtureMovers = marketMovers(fixtureAssets, 5);
    const movers = marketMovers(
      [
        testAsset("Large Gainer", [1, 1.5], [10, 11]),
        testAsset("Small Gainer", [1, 1.1], [10, 15]),
        testAsset("Decliner", [2, 1], [20, 21]),
        testAsset("Volume Breakout", [1, 1.01], [5, 50]),
      ],
      2,
    );

    expect(movers.gainers.map((mover) => mover.assetName)).toEqual(["Large Gainer", "Small Gainer"]);
    expect(movers.decliners.map((mover) => mover.assetName)).toEqual(["Decliner"]);
    expect(movers.volumeExpansion.map((mover) => mover.assetName)).toEqual(["Volume Breakout", "Small Gainer"]);
    expect(movers.gainers[0].changePercent).toBeCloseTo(0.5);
    expect(movers.volumeExpansion[0].quantityChangePercent).toBeCloseTo(9);
    expect(fixtureMovers.gainers.find((mover) => mover.assetName === "Storm Rune")?.toPriceChaos).toBe(stormRune?.priceChaos);
  });

  it("sorts market assets by URL-selectable research dimensions", () => {
    const assets = summarizeMarketAssets(fixtureMarketState);
    const byPrice = sortMarketAssets(assets, "price");
    const byChaosPrice = sortMarketAssets([
      testAsset("High Ex No Chaos", [100], [10], { priceChaos: null }),
      testAsset("Low Ex High Chaos", [1], [10], { priceChaos: 300 }),
      testAsset("Mid Ex Low Chaos", [50], [10], { priceChaos: 20 }),
    ], "price", "chaos");
    const byName = sortMarketAssets(assets, "name");
    const byConfidence = sortMarketAssets(assets, "confidence");
    const bySpread = sortMarketAssets(assets, "spread", "ex");

    expect(parseMarketSortKey("price")).toBe("price");
    expect(parseMarketSortKey("spread")).toBe("spread");
    expect(parseMarketSortKey("unknown")).toBe("volume");
    expect(byPrice[0].priceEx).toBeGreaterThanOrEqual(byPrice[1].priceEx);
    expect(byChaosPrice.map((asset) => asset.assetName)).toEqual(["Low Ex High Chaos", "Mid Ex Low Chaos", "High Ex No Chaos"]);
    expect(byName[0].assetName.localeCompare(byName[1].assetName)).toBeLessThanOrEqual(0);
    expect(byConfidence[0].confidence).toBeGreaterThanOrEqual(byConfidence[1].confidence);
    expect(sourceSpreadInUnit(bySpread[0], "ex")?.percent ?? -1).toBeGreaterThanOrEqual(sourceSpreadInUnit(bySpread[1], "ex")?.percent ?? -1);
    expect(sortMarketAssets(assets, "updated")[0].latestCapturedAt).toBe(assets[0].latestCapturedAt);
  });
});
