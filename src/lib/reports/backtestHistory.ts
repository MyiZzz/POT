import {
  databaseEnvVarForTarget,
  hasDatabaseUrl,
  readBacktestRunDetailFromPostgres,
  readBacktestRunSummariesFromPostgres,
  type BacktestRunDetail,
  type BacktestRunSummary,
  type BacktestRunTypeFilter,
  type DatabaseTarget,
} from "@/lib/db";

export type BacktestRunHistoryReport = {
  generatedAt: string;
  target: DatabaseTarget;
  configured: boolean;
  skipped: boolean;
  reason?: string;
  limit: number;
  runId?: string;
  runType?: BacktestRunTypeFilter;
  runs: BacktestRunSummary[];
};

export type BacktestRunDetailReport = {
  generatedAt: string;
  target: DatabaseTarget;
  configured: boolean;
  skipped: boolean;
  found: boolean;
  reason?: string;
  runId: string;
  tradeLimit: number;
  truncated: boolean;
  summary: BacktestRunSummary | null;
  trades: BacktestRunDetail["trades"];
};

export async function buildBacktestRunHistoryReport(
  target: DatabaseTarget,
  limit: number,
  runId?: string,
  runType?: BacktestRunTypeFilter,
): Promise<BacktestRunHistoryReport> {
  const selectedRunId = runId?.trim() || undefined;
  if (!hasDatabaseUrl(target)) {
    return {
      generatedAt: new Date().toISOString(),
      target,
      configured: false,
      skipped: true,
      reason: `${databaseEnvVarForTarget(target)} is not configured.`,
      limit,
      runId: selectedRunId,
      runType,
      runs: [],
    };
  }
  return {
    generatedAt: new Date().toISOString(),
    target,
    configured: true,
    skipped: false,
    limit,
    runId: selectedRunId,
    runType,
    runs: await readBacktestRunSummariesFromPostgres({ databaseTarget: target, limit, runId: selectedRunId, runType }),
  };
}

export async function buildBacktestRunDetailReport(
  target: DatabaseTarget,
  runId: string | undefined,
  tradeLimit: number,
): Promise<BacktestRunDetailReport> {
  const selectedRunId = runId?.trim() || "";
  const generatedAt = new Date().toISOString();
  if (!selectedRunId) {
    return {
      generatedAt,
      target,
      configured: hasDatabaseUrl(target),
      skipped: true,
      found: false,
      reason: "runId is required.",
      runId: selectedRunId,
      tradeLimit,
      truncated: false,
      summary: null,
      trades: [],
    };
  }
  if (!hasDatabaseUrl(target)) {
    return {
      generatedAt,
      target,
      configured: false,
      skipped: true,
      found: false,
      reason: `${databaseEnvVarForTarget(target)} is not configured.`,
      runId: selectedRunId,
      tradeLimit,
      truncated: false,
      summary: null,
      trades: [],
    };
  }

  const detail = await readBacktestRunDetailFromPostgres({
    databaseTarget: target,
    runId: selectedRunId,
    tradeLimit,
  });
  return {
    generatedAt,
    target,
    configured: true,
    skipped: false,
    found: detail.summary !== null,
    reason: detail.summary ? undefined : "Backtest run was not found.",
    runId: selectedRunId,
    tradeLimit: detail.tradeLimit,
    truncated: detail.truncated,
    summary: detail.summary,
    trades: detail.trades,
  };
}
