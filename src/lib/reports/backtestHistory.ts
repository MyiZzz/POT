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
  runs: BacktestRunSummary[];
};

export async function buildBacktestRunHistoryReport(
  target: DatabaseTarget,
  limit: number,
): Promise<BacktestRunHistoryReport> {
  if (!hasDatabaseUrl(target)) {
    return {
      generatedAt: new Date().toISOString(),
      target,
      configured: false,
      skipped: true,
      reason: `${databaseEnvVarForTarget(target)} is not configured.`,
      limit,
      runs: [],
    };
  }
  return {
    generatedAt: new Date().toISOString(),
    target,
    configured: true,
    skipped: false,
    limit,
    runs: await readBacktestRunSummariesFromPostgres({ databaseTarget: target, limit }),
  };
}
