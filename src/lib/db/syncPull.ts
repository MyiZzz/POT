import { auditLocalMarketState, type LocalMarketAudit } from "@/lib/db/audit";
import { databaseEnvVarForTarget, hasDatabaseUrl, type DatabaseTarget } from "@/lib/db/client";
import { pullMarketStateFromPostgres, type PullMarketStateOptions } from "@/lib/db/postgresPull";
import type { MarketState, Realm } from "@/lib/types";

export type SyncPullResult = {
  ok: boolean;
  source: DatabaseTarget;
  wrote: boolean;
  localBeforeAudit?: LocalMarketAudit;
  audit?: LocalMarketAudit;
  comparison?: SyncPullComparison;
  comparisonErrorMessage?: string;
  errorMessage?: string;
};

export type SyncPullComparisonStatus =
  | "in_sync"
  | "pulled_ahead"
  | "local_ahead"
  | "row_count_delta"
  | "snapshot_mismatch";

export type SyncPullRowDeltas = {
  marketSnapshots: number;
  exchangePairs: number;
  itemHistory: number;
  dailyMarketStats: number;
  rawSamples: number;
};

export type SyncPullComparison = {
  status: SyncPullComparisonStatus;
  localLatestSnapshotHour: string | null;
  pulledLatestSnapshotHour: string | null;
  latestSnapshotDeltaMinutes: number | null;
  localLatestSnapshotHash: string | null;
  pulledLatestSnapshotHash: string | null;
  latestSnapshotHashMatches: boolean | null;
  rowDeltas: SyncPullRowDeltas;
  notes: string[];
};

export type RunSyncPullOptions = {
  source: DatabaseTarget;
  write: boolean;
  league?: string;
  realm?: Realm;
  since?: string;
  until?: string;
  hasDatabaseUrlForSource?: (source: DatabaseTarget) => boolean;
  pullMarketState?: (options: PullMarketStateOptions) => Promise<MarketState>;
  loadLocalMarketState?: () => Promise<MarketState>;
  saveMarketState?: (state: MarketState) => Promise<void>;
};

function latestHour(audit: LocalMarketAudit): string | null {
  return audit.snapshotHours.length ? audit.snapshotHours[audit.snapshotHours.length - 1] : null;
}

function latestDeltaMinutes(pulled: string | null, local: string | null): number | null {
  if (!pulled || !local) {
    return null;
  }
  const delta = Date.parse(pulled) - Date.parse(local);
  return Number.isFinite(delta) ? Math.round(delta / 60_000) : null;
}

function hasRowDelta(deltas: SyncPullRowDeltas): boolean {
  return Object.values(deltas).some((delta) => delta !== 0);
}

export function compareSyncPullAudits(local: LocalMarketAudit, pulled: LocalMarketAudit): SyncPullComparison {
  const localLatestSnapshotHour = latestHour(local);
  const pulledLatestSnapshotHour = latestHour(pulled);
  const latestSnapshotDeltaMinutes = latestDeltaMinutes(pulledLatestSnapshotHour, localLatestSnapshotHour);
  const latestSnapshotHashMatches =
    local.latestSnapshotHash && pulled.latestSnapshotHash
      ? local.latestSnapshotHash === pulled.latestSnapshotHash
      : null;
  const rowDeltas = {
    marketSnapshots: pulled.marketSnapshots - local.marketSnapshots,
    exchangePairs: pulled.exchangePairs - local.exchangePairs,
    itemHistory: pulled.itemHistory - local.itemHistory,
    dailyMarketStats: pulled.dailyMarketStats - local.dailyMarketStats,
    rawSamples: pulled.rawSamples - local.rawSamples,
  };
  const notes = [
    latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes > 0
      ? "Pulled warehouse latest snapshot hour is newer than the local cache."
      : null,
    latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes < 0
      ? "Local cache latest snapshot hour is newer than the pulled warehouse state."
      : null,
    hasRowDelta(rowDeltas) ? "Pulled warehouse row counts differ from the local cache." : null,
    latestSnapshotHashMatches === false ? "Latest snapshot hashes differ." : null,
  ].filter((note): note is string => note !== null);
  const status: SyncPullComparisonStatus =
    latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes > 0
      ? "pulled_ahead"
      : latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes < 0
        ? "local_ahead"
        : hasRowDelta(rowDeltas)
          ? "row_count_delta"
          : latestSnapshotHashMatches === false
            ? "snapshot_mismatch"
            : "in_sync";

  return {
    status,
    localLatestSnapshotHour,
    pulledLatestSnapshotHour,
    latestSnapshotDeltaMinutes,
    localLatestSnapshotHash: local.latestSnapshotHash,
    pulledLatestSnapshotHash: pulled.latestSnapshotHash,
    latestSnapshotHashMatches,
    rowDeltas,
    notes: notes.length ? notes : ["Pulled warehouse audit matches the local cache audit."],
  };
}

export function syncPullErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const redactedMessage = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  if (/password|authentication|credential|secret|token/i.test(redactedMessage)) {
    return "Postgres pull failed. Check database credentials and permissions.";
  }
  return redactedMessage;
}

export async function runSyncPull(options: RunSyncPullOptions): Promise<SyncPullResult> {
  const sourceConfigured = options.hasDatabaseUrlForSource?.(options.source) ?? hasDatabaseUrl(options.source);
  if (!sourceConfigured) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: `${databaseEnvVarForTarget(options.source)} is not configured.`,
    };
  }

  try {
    const state = await (options.pullMarketState ?? pullMarketStateFromPostgres)({
      league: options.league,
      realm: options.realm,
      since: options.since,
      until: options.until,
      databaseTarget: options.source,
    });
    const audit = auditLocalMarketState(state);
    let localBeforeAudit: LocalMarketAudit | undefined;
    let comparison: SyncPullComparison | undefined;
    let comparisonErrorMessage: string | undefined;
    if (options.loadLocalMarketState) {
      try {
        localBeforeAudit = auditLocalMarketState(await options.loadLocalMarketState());
        comparison = compareSyncPullAudits(localBeforeAudit, audit);
      } catch (error) {
        comparisonErrorMessage = syncPullErrorMessage(error);
      }
    }
    if (options.write) {
      if (!options.saveMarketState) {
        return {
          ok: false,
          source: options.source,
          wrote: false,
          errorMessage: "sync pull --write requires a local cache writer.",
        };
      }
      await options.saveMarketState(state);
    }
    return {
      ok: true,
      source: options.source,
      wrote: options.write,
      localBeforeAudit,
      audit,
      comparison,
      comparisonErrorMessage,
    };
  } catch (error) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: syncPullErrorMessage(error),
    };
  }
}
