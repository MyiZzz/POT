import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadLatestStrategiesMock, loadMarketStateMock } = vi.hoisted(() => ({
  loadLatestStrategiesMock: vi.fn(),
  loadMarketStateMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  loadLatestStrategies: loadLatestStrategiesMock,
  loadMarketState: loadMarketStateMock,
}));

import ScannerPage from "@/app/scanner/page";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

describe("scanner page", () => {
  beforeEach(() => {
    loadLatestStrategiesMock.mockReset();
    loadMarketStateMock.mockReset();
    loadMarketStateMock.mockResolvedValue(fixtureMarketState);
    loadLatestStrategiesMock.mockResolvedValue(null);
  });

  it("renders scanner strategy detail and filters without the dashboard data loader", async () => {
    const element = await ScannerPage({
      searchParams: Promise.resolve({
        family: "experimental",
        graphMaxEdges: "30",
        graphMaxOutgoing: "3",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(loadMarketStateMock).toHaveBeenCalledTimes(1);
    expect(loadLatestStrategiesMock).toHaveBeenCalledTimes(1);
    expect(html).toContain("Market Scanner");
    expect(html).toContain("<strong>1</strong><small>visible candidates</small>");
    expect(html).toContain("retained graph edges");
    expect(html).toContain("Manual playbook");
    expect(html).toContain("Top manual strategy candidates");
    expect(html).toContain("name=\"graphMaxEdges\"");
    expect(html).toContain("value=\"30\"");
    expect(html).toContain("name=\"graphMaxOutgoing\"");
    expect(html).toContain("value=\"3\"");
    expect(html).toContain("global maxEdges=30");
    expect(html).toContain("href=\"/scanner?detail=");
    expect(html).toContain("family=experimental");
    expect(html).toContain("graphMaxEdges=30");
    expect(html).toContain("graphMaxOutgoing=3");
    expect(html).toContain("#strategy-detail-panel");
    expect(html).toContain("FP proxy");
    expect(html).toContain("benchmark triangular");
    expect(html).toContain("Experimental candidates clear scanner-quality thresholds");
    expect(html).toContain("Promotion gate audit");
    expect(html).toContain("median ROI gate");
    expect(html).toContain("false-positive proxy");
  }, 30_000);
});
