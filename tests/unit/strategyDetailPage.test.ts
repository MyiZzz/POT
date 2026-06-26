import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDashboardDataMock } = vi.hoisted(() => ({
  getDashboardDataMock: vi.fn(),
}));

vi.mock("@/lib/dashboard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dashboard")>();
  return {
    ...actual,
    getDashboardData: getDashboardDataMock,
  };
});

import StrategyPage from "@/app/strategies/[id]/page";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { runDryRun } from "@/lib/simulation/dryRun";

function htmlHref(href: string): string {
  return `href="${href.replaceAll("&", "&amp;")}"`;
}

describe("strategy detail page", () => {
  beforeEach(() => {
    getDashboardDataMock.mockReset();
  });

  it("preserves scanner filters on report exports, scanner return, and language links", async () => {
    const dryRun = runDryRun(fixtureMarketState, {
      top: 80,
      minRoi: 0.01,
      minLiquidity: 0,
      graphMaxEdges: 30,
      graphMaxOutgoing: 3,
    });
    const strategyId = dryRun.strategies[0].id;
    getDashboardDataMock.mockResolvedValueOnce({
      state: fixtureMarketState,
      strategies: dryRun.strategies,
    });
    const filters = {
      family: "all",
      minRoiPct: "1",
      top: "20",
      pool: "80",
      graphMaxEdges: "30",
      graphMaxOutgoing: "3",
      lang: "zh-Hant",
    };
    const filterQuery = new URLSearchParams(filters);
    const englishQuery = new URLSearchParams(filters);
    englishQuery.delete("lang");
    const scannerQuery = new URLSearchParams(filters);
    scannerQuery.set("detail", strategyId);

    const element = await StrategyPage({
      params: Promise.resolve({ id: strategyId }),
      searchParams: Promise.resolve(filters),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain(htmlHref(`/api/strategies/${encodeURIComponent(strategyId)}?${filterQuery.toString()}&format=csv`));
    expect(html).toContain(htmlHref(`/api/strategies/${encodeURIComponent(strategyId)}?${filterQuery.toString()}&format=markdown`));
    expect(html).toContain(htmlHref(`/scanner?${scannerQuery.toString()}#strategy-detail-panel`));
    expect(html).toContain(htmlHref(`/strategies/${encodeURIComponent(strategyId)}?${englishQuery.toString()}`));
  }, 30_000);

  it("keeps report and scanner links on missing strategy detail pages", async () => {
    getDashboardDataMock.mockResolvedValueOnce({
      state: fixtureMarketState,
      strategies: [],
    });
    const strategyId = "missing-strategy";
    const filters = {
      family: "baseline",
      top: "5",
    };
    const filterQuery = new URLSearchParams(filters);
    const scannerQuery = new URLSearchParams(filters);
    scannerQuery.set("detail", strategyId);

    const element = await StrategyPage({
      params: Promise.resolve({ id: strategyId }),
      searchParams: Promise.resolve(filters),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Strategy unavailable");
    expect(html).toContain(htmlHref(`/api/strategies/${strategyId}?${filterQuery.toString()}&format=csv`));
    expect(html).toContain(htmlHref(`/api/strategies/${strategyId}?${filterQuery.toString()}&format=markdown`));
    expect(html).toContain(htmlHref(`/scanner?${scannerQuery.toString()}#strategy-detail-panel`));
  }, 30_000);
});
