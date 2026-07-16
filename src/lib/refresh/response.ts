import { NextResponse } from "next/server";
import type { RefreshMarketCacheResult } from "@/lib/refresh/marketCache";

type RefreshFailureOptions = {
  postgresRequired: boolean;
};

export function refreshSuccessResponse(result: RefreshMarketCacheResult, edgeCount?: number) {
  return NextResponse.json({
    ok: true,
    refreshed: result.refreshed,
    cacheStatus: result.cacheStatus,
    ageMinutes: result.ageMinutes,
    maxAgeMinutes: result.maxAgeMinutes,
    refreshedAt: result.state.refreshedAt,
    snapshotCount: result.state.snapshots.length,
    ...(edgeCount === undefined ? {} : { edgeCount }),
    strategyCount: result.strategies.length,
    persistence: result.persistence,
    manualOnly: true,
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function missingDatabaseEnv(message: string): "DATABASE_URL" | "POT_LOCAL_DATABASE_URL" | null {
  if (message === "DATABASE_URL is not configured.") {
    return "DATABASE_URL";
  }
  if (message === "POT_LOCAL_DATABASE_URL is not configured.") {
    return "POT_LOCAL_DATABASE_URL";
  }
  return null;
}

function sanitizedReason(error: unknown): string {
  const message = errorMessage(error);
  const missingEnv = missingDatabaseEnv(message);
  if (missingEnv) {
    return `${missingEnv} is not configured.`;
  }
  if (/password|credential|postgres(?:ql)?:\/\/|database url|connection string/i.test(message)) {
    return "Database refresh failed. Check database credentials, connectivity, and permissions.";
  }
  return "Refresh failed before the cache and warehouse state could be verified.";
}

function failureStatus(error: unknown): 502 | 503 {
  return missingDatabaseEnv(errorMessage(error)) ? 503 : 502;
}

export function refreshFailureResponse(error: unknown, options: RefreshFailureOptions) {
  const missingEnv = missingDatabaseEnv(errorMessage(error));
  return NextResponse.json({
    ok: false,
    error: missingEnv ? "Postgres persistence is not configured." : "Refresh failed.",
    reason: sanitizedReason(error),
    postgresRequired: options.postgresRequired,
    actionItems: missingEnv
      ? [
          `Set ${missingEnv} before running a required persistence refresh.`,
          "Run npm run cli -- db status after configuring the database URL.",
          "Run npm run cli -- db migrate before enabling required production ingestion.",
        ]
      : [
          "Inspect server logs for the refresh failure.",
          "Run npm run cli -- sources validate and npm run cli -- db status.",
        ],
    manualOnly: true,
  }, { status: failureStatus(error) });
}
