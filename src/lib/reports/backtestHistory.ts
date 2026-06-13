import {
  databaseEnvVarForTarget,
  hasDatabaseUrl,
  readBacktestRunSummariesFromPostgres,
  type BacktestRunSummary,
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
  runs: BacktestRunSummary[];
};

export async function buildBacktestRunHistoryReport(
  target: DatabaseTarget,
  limit: number,
  runId?: string,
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
    runs: await readBacktestRunSummariesFromPostgres({ databaseTarget: target, limit, runId: selectedRunId }),
  };
}
