import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IngestionStatus } from "@/lib/ingestion/status";
import type { DryRunResult } from "@/lib/simulation/dryRun";
import type { BacktestResult, MarketState, Strategy } from "@/lib/types";

const {
  buildDryRunEvidenceMock,
  buildQuantSignalReportMock,
  getIngestionStatusMock,
  loadLatestBacktestMock,
  loadLatestStrategiesMock,
  loadMarketStateMock,
  runBacktestMock,
  runDryRunMock,
  runQuantSignalBacktestMock,
} = vi.hoisted(() => ({
  buildDryRunEvidenceMock: vi.fn(),
  buildQuantSignalReportMock: vi.fn(),
  getIngestionStatusMock: vi.fn(),
  loadLatestBacktestMock: vi.fn(),
  loadLatestStrategiesMock: vi.fn(),
  loadMarketStateMock: vi.fn(),
  runBacktestMock: vi.fn(),
  runDryRunMock: vi.fn(),
  runQuantSignalBacktestMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  loadLatestBacktest: loadLatestBacktestMock,
  loadLatestStrategies: loadLatestStrategiesMock,
  loadMarketState: loadMarketStateMock,
}));

vi.mock("@/lib/ingestion/status", () => ({
  getIngestionStatus: getIngestionStatusMock,
}));

vi.mock("@/lib/simulation/dryRun", () => ({
  buildDryRunEvidence: buildDryRunEvidenceMock,
  runDryRun: runDryRunMock,
}));

vi.mock("@/lib/simulation/backtest", () => ({
  runBacktest: runBacktestMock,
}));

vi.mock("@/lib/quant/signals", () => ({
  buildQuantSignalReport: buildQuantSignalReportMock,
  QUANT_SIGNAL_FAMILIES: [
    "trend_momentum",
    "mean_reversion",
    "volume_expansion",
    "relative_strength",
    "volatility_breakout",
    "season_phase",
    "cross_source_disagreement",
  ],
}));

vi.mock("@/lib/quant/backtest", () => ({
  runQuantSignalBacktest: runQuantSignalBacktestMock,
}));

import { DASHBOARD_QUANT_ASSET_LIMIT, getDashboardData } from "@/lib/dashboard";

const state = {
  league: "Runes of Aldur",
  realm: "poe2",
  refreshedAt: "2026-06-13T08:00:00.000Z",
  exchangeEdges: [],
} as unknown as MarketState;

const cachedStrategy = {
  id: "cached",
  volumeMinEx: 100,
  roundingLossEx: 0,
  spreadPersistence: 0.7,
} as Strategy;

const fallbackStrategy = {
  id: "fallback",
  volumeMinEx: 100,
  roundingLossEx: 0,
  spreadPersistence: 0.7,
} as Strategy;

const latestBacktest = { trades: [], equityCurve: [] } as unknown as BacktestResult;
const fallbackBacktest = { trades: [], equityCurve: [] } as unknown as BacktestResult;
const ingestion = { ok: true } as IngestionStatus;
const quantReport = { signals: [] };
const quantBacktest = { trades: [] };

function dryRunResult(strategies: Strategy[]): DryRunResult {
  return {
    generatedAt: state.refreshedAt,
    strategies,
    graphAudit: {} as DryRunResult["graphAudit"],
    graphAuditGuide: {} as DryRunResult["graphAuditGuide"],
    notes: [],
    nextValidationTarget: "2026-06-13T09:00:00.000Z",
  };
}

describe("getDashboardData", () => {
  beforeEach(() => {
    buildDryRunEvidenceMock.mockReset();
    buildQuantSignalReportMock.mockReset();
    getIngestionStatusMock.mockReset();
    loadLatestBacktestMock.mockReset();
    loadLatestStrategiesMock.mockReset();
    loadMarketStateMock.mockReset();
    runBacktestMock.mockReset();
    runDryRunMock.mockReset();
    runQuantSignalBacktestMock.mockReset();

    loadMarketStateMock.mockResolvedValue(state);
    loadLatestBacktestMock.mockResolvedValue(latestBacktest);
    getIngestionStatusMock.mockResolvedValue(ingestion);
    buildQuantSignalReportMock.mockReturnValue(quantReport);
    runQuantSignalBacktestMock.mockReturnValue(quantBacktest);
    runBacktestMock.mockReturnValue(fallbackBacktest);
  });

  it("uses cached strategies for dashboard dry-run evidence without rescanning", async () => {
    const cachedStrategies = [cachedStrategy];
    const dryRun = dryRunResult(cachedStrategies);
    loadLatestStrategiesMock.mockResolvedValue(cachedStrategies);
    buildDryRunEvidenceMock.mockReturnValue(dryRun);

    const data = await getDashboardData();

    expect(runDryRunMock).not.toHaveBeenCalled();
    expect(buildDryRunEvidenceMock).toHaveBeenCalledWith(state, cachedStrategies);
    expect(runBacktestMock).not.toHaveBeenCalled();
    expect(buildQuantSignalReportMock).toHaveBeenCalledWith(state, expect.objectContaining({
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    }));
    expect(runQuantSignalBacktestMock).toHaveBeenCalledWith(expect.objectContaining({
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    }));
    expect(data.strategies).toBe(cachedStrategies);
    expect(data.dryRun).toBe(dryRun);
    expect(data.backtest).toBe(latestBacktest);
  });

  it("falls back to a full dry run for legacy cached strategies", async () => {
    const legacyStrategy = {
      ...cachedStrategy,
      volumeMinEx: Number.NaN,
    } as Strategy;
    const fallbackStrategies = [fallbackStrategy];
    const dryRun = dryRunResult(fallbackStrategies);
    loadLatestStrategiesMock.mockResolvedValue([legacyStrategy]);
    runDryRunMock.mockReturnValue(dryRun);

    const data = await getDashboardData();

    expect(buildDryRunEvidenceMock).not.toHaveBeenCalled();
    expect(runDryRunMock).toHaveBeenCalledWith(state, { top: 20, minRoi: 0.03, minLiquidity: 10 });
    expect(data.strategies).toBe(fallbackStrategies);
    expect(data.dryRun).toBe(dryRun);
  });
});
