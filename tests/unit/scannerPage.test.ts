import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadMarketStateMock } = vi.hoisted(() => ({
  loadMarketStateMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  loadMarketState: loadMarketStateMock,
}));

vi.mock("@/lib/simulation/dryRun", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/simulation/dryRun")>();

  return {
    ...actual,
    runScannerDryRun: vi.fn(actual.runScannerDryRun),
  };
});

import ScannerPage from "@/app/scanner/page";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { runScannerDryRun } from "@/lib/simulation/dryRun";

const runScannerDryRunMock = vi.mocked(runScannerDryRun);

describe("scanner page", () => {
  beforeEach(() => {
    loadMarketStateMock.mockReset();
    runScannerDryRunMock.mockClear();
    loadMarketStateMock.mockResolvedValue(fixtureMarketState);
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

  it("uses scanner filters to generate the dry-run candidate pool", async () => {
    const params = {
      family: "all",
      minRoiPct: "1",
      minLiquidityScore: "4",
      minSpreadPersistencePct: "25",
      maxSourceDisagreementPct: "40",
      top: "30",
      pool: "80",
    };
    await ScannerPage({
      searchParams: Promise.resolve(params),
    });

    expect(runScannerDryRunMock).toHaveBeenCalledWith(fixtureMarketState, params);
    expect(runScannerDryRunMock).toHaveReturnedWith(expect.objectContaining({
      top: 30,
      pool: 80,
      filters: expect.objectContaining({
        minRoiPct: 1,
        minLiquidityScore: 4,
        minSpreadPersistencePct: 25,
        maxSourceDisagreementPct: 40,
      }),
    }));
  }, 30_000);
});
