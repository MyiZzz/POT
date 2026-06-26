import { getDatabaseStatus, type DatabaseStatus } from "@/lib/db/migrations";
import type { DatabaseTarget } from "@/lib/db/client";
import {
  assetRowsFromMarketState,
  dailyMarketStatRowsFromState,
  exchangePairRowsFromState,
  itemHistoryRowsFromState,
  marketSnapshotRowsFromState,
  rawSampleRowsFromState,
} from "@/lib/db/marketRows";
import { latestSnapshotHashFromRows } from "@/lib/db/snapshotHash";
import type { MarketState, SourceHealth } from "@/lib/types";

export type LocalMarketAudit = {
  refreshedAt: string;
  league: string;
  realm: string;
  assets: number;
  marketSnapshots: number;
  exchangePairs: number;
  itemHistory: number;
  dailyMarketStats: number;
  rawSamples: number;
  sourceHealth: number;
  snapshotHours: string[];
  latestSnapshotHash: string | null;
  sourceStatuses: Record<string, string>;
  sourceHealthDetails: Pick<SourceHealth, "sourceId" | "status" | "endpoint" | "errorMessage" | "sampleItemCount">[];
  rawSampleSourceCounts: Record<string, number>;
};

export type DataAuditTargetResult = {
  database: DatabaseStatus;
  comparison: RemoteDataComparison;
};

export type DataAuditResult = {
  local: LocalMarketAudit;
  database?: DatabaseStatus;
  remoteComparison?: RemoteDataComparison;
  databaseTargets?: Partial<Record<DatabaseTarget, DataAuditTargetResult>>;
};

export type RemoteComparisonStatus =
  | "not_configured"
  | "unreachable"
  | "schema_incomplete"
  | "empty_remote"
  | "stale_remote"
  | "behind_local"
  | "remote_ahead"
  | "snapshot_mismatch"
  | "in_sync"
  | "unknown";

export type RemoteRowDeltas = {
  marketSnapshots: number | null;
  exchangePairs: number | null;
  itemHistory: number | null;
  dailyMarketStats: number | null;
  rawSamples: number | null;
  sourceHealth: number | null;
};

export type RemoteRowDeltaDirection = "matched" | "remote_has_more" | "local_has_more" | "unknown";

export type RemoteRowDeltaDirections = Record<keyof RemoteRowDeltas, RemoteRowDeltaDirection>;

export type RemoteDataComparison = {
  status: RemoteComparisonStatus;
  localLatestSnapshotHour: string | null;
  remoteLatestSnapshotHour: string | null;
  latestSnapshotDeltaMinutes: number | null;
  localLatestSnapshotHash: string | null;
  remoteLatestSnapshotHash: string | null;
  latestSnapshotHashMatches: boolean | null;
  rowDeltas: RemoteRowDeltas;
  rowDeltaDirections?: RemoteRowDeltaDirections;
  missingTables: string[];
  notes: string[];
  actionItems: string[];
};

export function auditLocalMarketState(state: MarketState): LocalMarketAudit {
  const marketRows = marketSnapshotRowsFromState(state);
  const exchangeRows = exchangePairRowsFromState(state);
  const rawSampleRows = rawSampleRowsFromState(state);
  const snapshotHours = [...new Set(marketRows.map((row) => row.snapshotHour))].sort();
  const latestSnapshotHour = snapshotHours.length ? snapshotHours[snapshotHours.length - 1] : null;
  return {
    refreshedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    assets: assetRowsFromMarketState(state).length,
    marketSnapshots: state.snapshots.length,
    exchangePairs: exchangeRows.length,
    itemHistory: itemHistoryRowsFromState(state).length,
    dailyMarketStats: dailyMarketStatRowsFromState(state).length,
    rawSamples: rawSampleRows.length,
    sourceHealth: state.sourceHealth.length,
    snapshotHours,
    latestSnapshotHash: latestSnapshotHashFromRows(marketRows, exchangeRows, latestSnapshotHour),
    sourceStatuses: Object.fromEntries(state.sourceHealth.map((health) => [health.sourceId, health.status])),
    sourceHealthDetails: state.sourceHealth.map((health) => ({
      sourceId: health.sourceId,
      status: health.status,
      endpoint: health.endpoint,
      errorMessage: health.errorMessage,
      sampleItemCount: health.sampleItemCount,
    })),
    rawSampleSourceCounts: Object.fromEntries(
      [...rawSampleRows.reduce((counts, sample) => {
        counts.set(sample.sourceId, (counts.get(sample.sourceId) ?? 0) + 1);
        return counts;
      }, new Map<string, number>())].sort(([left], [right]) => left.localeCompare(right)),
    ),
  };
}

function latestHour(local: LocalMarketAudit): string | null {
  return local.snapshotHours.length ? local.snapshotHours[local.snapshotHours.length - 1] : null;
}

function rowDelta(remote: number | null | undefined, local: number): number | null {
  return typeof remote === "number" ? remote - local : null;
}

function rowDeltaDirection(delta: number | null): RemoteRowDeltaDirection {
  if (delta === null) {
    return "unknown";
  }
  if (delta > 0) {
    return "remote_has_more";
  }
  if (delta < 0) {
    return "local_has_more";
  }
  return "matched";
}

function rowDeltaDirections(deltas: RemoteRowDeltas): RemoteRowDeltaDirections {
  return {
    marketSnapshots: rowDeltaDirection(deltas.marketSnapshots),
    exchangePairs: rowDeltaDirection(deltas.exchangePairs),
    itemHistory: rowDeltaDirection(deltas.itemHistory),
    dailyMarketStats: rowDeltaDirection(deltas.dailyMarketStats),
    rawSamples: rowDeltaDirection(deltas.rawSamples),
    sourceHealth: rowDeltaDirection(deltas.sourceHealth),
  };
}

function latestDeltaMinutes(remote: string | null, local: string | null): number | null {
  if (!remote || !local) {
    return null;
  }
  const delta = Date.parse(remote) - Date.parse(local);
  return Number.isFinite(delta) ? Math.round(delta / 60_000) : null;
}

function hasNegativeDelta(deltas: RemoteRowDeltas): boolean {
  return Object.values(deltas).some((delta) => typeof delta === "number" && delta < 0);
}

function hasPositiveMarketDelta(deltas: RemoteRowDeltas): boolean {
  return [
    deltas.marketSnapshots,
    deltas.exchangePairs,
    deltas.itemHistory,
    deltas.dailyMarketStats,
  ].some((delta) => typeof delta === "number" && delta > 0);
}

function warehouseLabel(database: DatabaseStatus): string {
  return database.target === "local" ? "local warehouse" : "remote warehouse";
}

function targetFlag(database: DatabaseStatus): string {
  return database.target === "local" ? " --local" : "";
}

function warehouseAuditActionItems(status: RemoteComparisonStatus, database: DatabaseStatus): string[] {
  const flag = targetFlag(database);
  const source = database.target;
  if (status === "not_configured") {
    if (database.target === "local") {
      return [
        "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
        "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
        "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
        "Run npm run cli -- db status --local after configuring the database URL.",
        "Run npm run cli -- db preflight --local before any local warehouse write.",
        "Run npm run cli -- db migrate --dry-run --local to inspect pending local schema changes.",
        "Run npm run cli -- data audit --local --format markdown to verify local row counts and latest snapshot hash.",
        "After preflight and dry-run migration review, run npm run cli -- data refresh --persist-postgres --local --format markdown to seed the local warehouse from the current cache.",
      ];
    }
    return [
      `Set ${database.envVar} for the ${warehouseLabel(database)}.`,
      `Run npm run cli -- db status${flag} after configuring the database URL.`,
    ];
  }
  if (status === "unreachable") {
    return [
      `Fix ${database.envVar} connectivity, credentials, or database allow-listing.`,
      `Rerun npm run cli -- db status${flag} before any warehouse write.`,
    ];
  }
  if (status === "schema_incomplete") {
    return [
      `Run npm run cli -- db migrate${flag} to apply missing POT warehouse tables.`,
      `Rerun npm run cli -- data audit --${source} after migrations finish.`,
    ];
  }
  if (status === "empty_remote") {
    return [
      `Run npm run cli -- data refresh --persist-postgres${flag} to seed the ${warehouseLabel(database)}.`,
      `Rerun npm run cli -- data audit --${source} and verify row counts, latest hour, and hash.`,
    ];
  }
  if (status === "stale_remote" || status === "behind_local") {
    return [
      `Run npm run cli -- data refresh --persist-postgres${flag} to push the latest local cache into the ${warehouseLabel(database)}.`,
      `Rerun npm run cli -- data audit --${source} and confirm the status moves to in_sync.`,
    ];
  }
  if (status === "remote_ahead") {
    return [
      `Run npm run cli -- sync pull --from ${source} --format markdown before writing local cache files.`,
      `If the pull recommendation is merge, run npm run cli -- sync pull --from ${source} --write --merge.`,
    ];
  }
  if (status === "snapshot_mismatch") {
    return [
      "Do not overwrite local cache automatically.",
      `Run npm run cli -- sync pull --from ${source} --format markdown and investigate the matching snapshot hour.`,
    ];
  }
  if (status === "in_sync") {
    return ["No warehouse repair action is required for this target."];
  }
  return [
    `Rerun npm run cli -- db status${flag} and npm run cli -- data audit --${source}.`,
    "Inspect database status errors before running migrations or writes.",
  ];
}

export function compareLocalToDatabase(local: LocalMarketAudit, database: DatabaseStatus): RemoteDataComparison {
  const localLatestSnapshotHour = latestHour(local);
  const warehouse = warehouseLabel(database);
  const emptyDeltas = {
    marketSnapshots: null,
    exchangePairs: null,
    itemHistory: null,
    dailyMarketStats: null,
    rawSamples: null,
    sourceHealth: null,
  };
  const unknownRowDeltaDirections = rowDeltaDirections(emptyDeltas);

  if (!database.configured) {
    return {
      status: "not_configured",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour: null,
      latestSnapshotDeltaMinutes: null,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: null,
      latestSnapshotHashMatches: null,
      rowDeltas: emptyDeltas,
      rowDeltaDirections: unknownRowDeltaDirections,
      missingTables: [],
      notes: [`${database.envVar} is not configured, so ${warehouse} audit cannot run.`],
      actionItems: warehouseAuditActionItems("not_configured", database),
    };
  }

  if (!database.connected) {
    return {
      status: "unreachable",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour: null,
      latestSnapshotDeltaMinutes: null,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: null,
      latestSnapshotHashMatches: null,
      rowDeltas: emptyDeltas,
      rowDeltaDirections: unknownRowDeltaDirections,
      missingTables: [],
      notes: [`${database.envVar} is configured, but the ${warehouse} is not reachable.`],
      actionItems: warehouseAuditActionItems("unreachable", database),
    };
  }

  if (!database.overview) {
    return {
      status: "unknown",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour: null,
      latestSnapshotDeltaMinutes: null,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: null,
      latestSnapshotHashMatches: null,
      rowDeltas: emptyDeltas,
      rowDeltaDirections: unknownRowDeltaDirections,
      missingTables: [],
      notes: [`${warehouse} overview is unavailable.`],
      actionItems: warehouseAuditActionItems("unknown", database),
    };
  }

  const overview = database.overview;
  const rowDeltas = {
    marketSnapshots: rowDelta(overview.marketSnapshotRows, local.marketSnapshots),
    exchangePairs: rowDelta(overview.exchangePairRows, local.exchangePairs),
    itemHistory: rowDelta(overview.itemHistoryRows, local.itemHistory),
    dailyMarketStats: rowDelta(overview.dailyMarketStatRows, local.dailyMarketStats),
    rawSamples: rowDelta(overview.rawSampleRows, local.rawSamples),
    sourceHealth: rowDelta(overview.sourceHealthRows, local.sourceHealth),
  };
  const directions = rowDeltaDirections(rowDeltas);
  const remoteLatestSnapshotHour = overview.latestSnapshotHour;
  const latestSnapshotDeltaMinutes = latestDeltaMinutes(remoteLatestSnapshotHour, localLatestSnapshotHour);
  const latestSnapshotHashMatches =
    local.latestSnapshotHash && overview.latestSnapshotHash
      ? local.latestSnapshotHash === overview.latestSnapshotHash
      : null;

  if (overview.missingTables.length > 0) {
    return {
      status: "schema_incomplete",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: overview.missingTables,
      notes: [`${warehouse} is reachable but required POT tables are missing.`],
      actionItems: warehouseAuditActionItems("schema_incomplete", database),
    };
  }

  if (!remoteLatestSnapshotHour && (overview.marketSnapshotRows ?? 0) === 0) {
    return {
      status: "empty_remote",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} has schema but no market snapshots yet.`],
      actionItems: warehouseAuditActionItems("empty_remote", database),
    };
  }

  if (latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes < 0) {
    return {
      status: "stale_remote",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} latest snapshot hour is older than the local cache.`],
      actionItems: warehouseAuditActionItems("stale_remote", database),
    };
  }

  const latestIngestionRun = overview.latestIngestionRun;
  if (latestIngestionRun && latestIngestionRun.status !== "ok") {
    return {
      status: "unknown",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} latest ingestion run ${latestIngestionRun.runId} ended with status ${latestIngestionRun.status}.`],
      actionItems: [
        `Inspect latest ${warehouse} ingestion run ${latestIngestionRun.runId} before treating audit as in sync.`,
        `Rerun npm run cli -- ingestion status --format markdown and npm run cli -- data audit --${database.target} --format markdown after the next successful ingestion.`,
      ],
    };
  }

  if (hasNegativeDelta(rowDeltas)) {
    return {
      status: "behind_local",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} has fewer rows than the local cache for at least one audited table.`],
      actionItems: warehouseAuditActionItems("behind_local", database),
    };
  }

  if ((latestSnapshotDeltaMinutes !== null && latestSnapshotDeltaMinutes > 0) || hasPositiveMarketDelta(rowDeltas)) {
    return {
      status: "remote_ahead",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} has newer or more historical data than the local cache.`],
      actionItems: warehouseAuditActionItems("remote_ahead", database),
    };
  }

  if (latestSnapshotHashMatches === false) {
    return {
      status: "snapshot_mismatch",
      localLatestSnapshotHour,
      remoteLatestSnapshotHour,
      latestSnapshotDeltaMinutes,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: overview.latestSnapshotHash,
      latestSnapshotHashMatches,
      rowDeltas,
      rowDeltaDirections: directions,
      missingTables: [],
      notes: [`${warehouse} row counts and latest snapshot hour match, but latest snapshot hash differs.`],
      actionItems: warehouseAuditActionItems("snapshot_mismatch", database),
    };
  }

  return {
    status: "in_sync",
    localLatestSnapshotHour,
    remoteLatestSnapshotHour,
    latestSnapshotDeltaMinutes,
    localLatestSnapshotHash: local.latestSnapshotHash,
    remoteLatestSnapshotHash: overview.latestSnapshotHash,
    latestSnapshotHashMatches,
    rowDeltas,
    rowDeltaDirections: directions,
    missingTables: [],
    notes: [`${warehouse} row counts, latest snapshot hour, and latest snapshot hash match the local cache audit.`],
    actionItems: warehouseAuditActionItems("in_sync", database),
  };
}

export function compareLocalToDatabaseTargets(
  local: LocalMarketAudit,
  databases: DatabaseStatus[],
): Partial<Record<DatabaseTarget, DataAuditTargetResult>> {
  return Object.fromEntries(databases.map((database) => [
    database.target,
    {
      database,
      comparison: compareLocalToDatabase(local, database),
    },
  ])) as Partial<Record<DatabaseTarget, DataAuditTargetResult>>;
}

export async function auditMarketState(
  state: MarketState,
  includeDatabase: boolean,
  target: DatabaseTarget = "remote",
): Promise<DataAuditResult> {
  const local = auditLocalMarketState(state);
  const database = includeDatabase ? await getDatabaseStatus(target) : undefined;
  return {
    local,
    database,
    remoteComparison: database ? compareLocalToDatabase(local, database) : undefined,
  };
}

export async function auditMarketStateTargets(
  state: MarketState,
  targets: DatabaseTarget[],
): Promise<DataAuditResult> {
  const local = auditLocalMarketState(state);
  const uniqueTargets = [...new Set(targets)];
  const databases = await Promise.all(uniqueTargets.map((target) => getDatabaseStatus(target)));
  const databaseTargets = compareLocalToDatabaseTargets(local, databases);
  const primaryDatabase = databases[0];
  return {
    local,
    database: primaryDatabase,
    remoteComparison: primaryDatabase ? databaseTargets[primaryDatabase.target]?.comparison : undefined,
    databaseTargets,
  };
}
