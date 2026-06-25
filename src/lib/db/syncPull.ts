import { auditLocalMarketState, type LocalMarketAudit } from "@/lib/db/audit";
import { databaseEnvVarForTarget, hasDatabaseUrl, type DatabaseTarget } from "@/lib/db/client";
import { snapshotHour } from "@/lib/db/marketRows";
import { pullMarketStateFromPostgres, type PullMarketStateOptions } from "@/lib/db/postgresPull";
import { buildRecipeRulesFromSnapshots } from "@/lib/strategies/recipeRules";
import type { ExchangeRateEdge, MarketSnapshot, MarketState, PricePoint, RawSample, Realm, SourceHealth } from "@/lib/types";

export type SyncPullWriteMode = "replace" | "merge";

export type SyncPullResult = {
  ok: boolean;
  source: DatabaseTarget;
  wrote: boolean;
  writeMode?: SyncPullWriteMode;
  localBeforeAudit?: LocalMarketAudit;
  audit?: LocalMarketAudit;
  mergedAudit?: LocalMarketAudit;
  comparison?: SyncPullComparison;
  comparisonErrorMessage?: string;
  errorMessage?: string;
  actionItems?: string[];
  commands?: string[];
};

export type SyncPullComparisonStatus =
  | "in_sync"
  | "pulled_ahead"
  | "local_ahead"
  | "row_count_delta"
  | "snapshot_mismatch";

export type SyncPullRecommendedAction = "none" | "merge" | "skip" | "investigate";

export type SyncPullRowDeltas = {
  marketSnapshots: number;
  exchangePairs: number;
  itemHistory: number;
  dailyMarketStats: number;
  rawSamples: number;
  sourceHealth: number;
};

export type SyncPullRowDeltaDirection = "matched" | "pulled_has_more" | "local_has_more";

export type SyncPullRowDeltaDirections = Record<keyof SyncPullRowDeltas, SyncPullRowDeltaDirection>;

export type SyncPullComparison = {
  status: SyncPullComparisonStatus;
  recommendedAction: SyncPullRecommendedAction;
  recommendedWriteMode: SyncPullWriteMode | null;
  recommendation: string;
  localLatestSnapshotHour: string | null;
  pulledLatestSnapshotHour: string | null;
  latestSnapshotDeltaMinutes: number | null;
  localLatestSnapshotHash: string | null;
  pulledLatestSnapshotHash: string | null;
  latestSnapshotHashMatches: boolean | null;
  rowDeltas: SyncPullRowDeltas;
  rowDeltaDirections: SyncPullRowDeltaDirections;
  notes: string[];
};

export type RunSyncPullOptions = {
  source: DatabaseTarget;
  write: boolean;
  forceWrite?: boolean;
  league?: string;
  realm?: Realm;
  since?: string;
  until?: string;
  rawSampleLimit?: number;
  hasDatabaseUrlForSource?: (source: DatabaseTarget) => boolean;
  pullMarketState?: (options: PullMarketStateOptions) => Promise<MarketState>;
  loadLocalMarketState?: () => Promise<MarketState>;
  mergeWithLocal?: boolean;
  saveMarketState?: (state: MarketState) => Promise<void>;
};

function sourceLocalFlag(source: DatabaseTarget): string {
  return source === "local" ? " --local" : "";
}

const LOCAL_SYNC_PULL_RUNTIME_COMMANDS = [
  "npm run db:local:config",
  "npm run db:local:up",
  "npm run db:local:ps",
] as const;

function syncPullRecoveryCommands(source: DatabaseTarget): string[] {
  const localFlag = sourceLocalFlag(source);
  const auditFlag = source === "local" ? " --local" : " --remote";
  return [
    ...(source === "local" ? LOCAL_SYNC_PULL_RUNTIME_COMMANDS : []),
    `npm run cli -- db preflight${localFlag}`,
    `npm run cli -- db status${localFlag}`,
    `npm run cli -- db migrate --dry-run${localFlag}`,
    `npm run cli -- data audit${auditFlag} --format markdown`,
    `npm run cli -- sync pull --from ${source} --format markdown`,
  ];
}

function syncPullConfigurationActionItems(source: DatabaseTarget): string[] {
  const envVar = databaseEnvVarForTarget(source);
  const label = source === "local" ? "local warehouse" : "remote warehouse";
  if (source === "local") {
    return [
      "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
      "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
      "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
      `Run npm run cli -- db preflight${sourceLocalFlag(source)} before retrying sync pull.`,
    ];
  }
  return [
    `Set ${envVar} for the ${label}.`,
    `Run npm run cli -- db preflight${sourceLocalFlag(source)} before retrying sync pull.`,
  ];
}

function syncPullFailureActionItems(source: DatabaseTarget): string[] {
  return [
    `Run npm run cli -- db preflight${sourceLocalFlag(source)} and inspect source reachability.`,
    `Run npm run cli -- db status${sourceLocalFlag(source)} before retrying sync pull.`,
  ];
}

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

function rowDeltaDirection(delta: number): SyncPullRowDeltaDirection {
  if (delta > 0) {
    return "pulled_has_more";
  }
  if (delta < 0) {
    return "local_has_more";
  }
  return "matched";
}

function syncPullRowDeltaDirections(deltas: SyncPullRowDeltas): SyncPullRowDeltaDirections {
  return {
    marketSnapshots: rowDeltaDirection(deltas.marketSnapshots),
    exchangePairs: rowDeltaDirection(deltas.exchangePairs),
    itemHistory: rowDeltaDirection(deltas.itemHistory),
    dailyMarketStats: rowDeltaDirection(deltas.dailyMarketStats),
    rawSamples: rowDeltaDirection(deltas.rawSamples),
    sourceHealth: rowDeltaDirection(deltas.sourceHealth),
  };
}

function syncPullRecommendation(status: SyncPullComparisonStatus): Pick<SyncPullComparison, "recommendedAction" | "recommendedWriteMode" | "recommendation"> {
  if (status === "pulled_ahead") {
    return {
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
      recommendation: "Use sync pull --write --merge to add newer warehouse windows while preserving local-only cache rows.",
    };
  }
  if (status === "local_ahead") {
    return {
      recommendedAction: "skip",
      recommendedWriteMode: null,
      recommendation: "Do not replace the local cache from this pull; verify cloud ingestion because the local cache is newer than the warehouse.",
    };
  }
  if (status === "row_count_delta") {
    return {
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
      recommendation: "Use sync pull --write --merge instead of replacement, then rerun data audit to verify row counts and hashes.",
    };
  }
  if (status === "snapshot_mismatch") {
    return {
      recommendedAction: "investigate",
      recommendedWriteMode: null,
      recommendation: "Do not write automatically; audit the matching snapshot hour before choosing a bounded merge or replacement.",
    };
  }
  return {
    recommendedAction: "none",
    recommendedWriteMode: null,
    recommendation: "No local cache write is recommended; pulled warehouse audit already matches the local cache.",
  };
}

function unsafeReplaceMessage(comparison: SyncPullComparison | undefined): string | null {
  if (!comparison || comparison.recommendedAction === "none") {
    return null;
  }
  if (comparison.recommendedWriteMode === "merge") {
    return `sync pull --write would replace the local cache while comparison recommends merge. ${comparison.recommendation} Re-run with --merge to preserve local-only rows, or --force to replace intentionally.`;
  }
  return `sync pull --write would replace the local cache while comparison recommends ${comparison.recommendedAction}. ${comparison.recommendation} Re-run with --force only after auditing the local and pulled warehouse state.`;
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
    sourceHealth: pulled.sourceHealth - local.sourceHealth,
  };
  const rowDeltaDirections = syncPullRowDeltaDirections(rowDeltas);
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
        : latestSnapshotHashMatches === false
          ? "snapshot_mismatch"
          : hasRowDelta(rowDeltas)
            ? "row_count_delta"
            : "in_sync";
  const recommendation = syncPullRecommendation(status);

  return {
    status,
    ...recommendation,
    localLatestSnapshotHour,
    pulledLatestSnapshotHour,
    latestSnapshotDeltaMinutes,
    localLatestSnapshotHash: local.latestSnapshotHash,
    pulledLatestSnapshotHash: pulled.latestSnapshotHash,
    latestSnapshotHashMatches,
    rowDeltas,
    rowDeltaDirections,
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

function compareIsoDesc(a: string, b: string): number {
  return Date.parse(b) - Date.parse(a);
}

function maxIso(a: string, b: string): string {
  return compareIsoDesc(a, b) <= 0 ? a : b;
}

function snapshotKey(snapshot: MarketSnapshot): string {
  return [
    snapshot.sourceId,
    snapshot.league,
    snapshot.realm,
    snapshot.assetId,
    snapshotHour(snapshot.capturedAt),
  ].join(":");
}

function exchangeKey(edge: ExchangeRateEdge): string {
  return [
    edge.sourceId,
    edge.league,
    edge.realm,
    edge.fromAssetId,
    edge.toAssetId,
    snapshotHour(edge.capturedAt),
  ].join(":");
}

function rawSampleKey(sample: RawSample): string {
  return [sample.sourceId, sample.capturedAt, sample.endpoint, sample.excerpt].join(":");
}

function sourceHealthNewer(a: SourceHealth, b: SourceHealth): SourceHealth {
  return Date.parse(a.lastCheckedAt) >= Date.parse(b.lastCheckedAt) ? a : b;
}

function mergeHistory(existing: PricePoint[] | undefined, pulled: PricePoint[] | undefined): PricePoint[] | undefined {
  const rows = new Map<string, PricePoint>();
  for (const point of existing ?? []) {
    rows.set(point.time, point);
  }
  for (const point of pulled ?? []) {
    rows.set(point.time, point);
  }
  const merged = [...rows.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  return merged.length ? merged : undefined;
}

function sortSnapshots(snapshots: MarketSnapshot[]): MarketSnapshot[] {
  return snapshots.sort((a, b) =>
    Date.parse(a.capturedAt) - Date.parse(b.capturedAt) ||
    a.sourceId.localeCompare(b.sourceId) ||
    a.assetName.localeCompare(b.assetName),
  );
}

function sortExchangeEdges(edges: ExchangeRateEdge[]): ExchangeRateEdge[] {
  return edges.sort((a, b) =>
    Date.parse(a.capturedAt) - Date.parse(b.capturedAt) ||
    a.sourceId.localeCompare(b.sourceId) ||
    a.fromAssetName.localeCompare(b.fromAssetName) ||
    a.toAssetName.localeCompare(b.toAssetName),
  );
}

export function mergePulledMarketState(local: MarketState, pulled: MarketState): MarketState {
  const snapshots = new Map<string, MarketSnapshot>();
  for (const snapshot of local.snapshots) {
    snapshots.set(snapshotKey(snapshot), snapshot);
  }
  for (const snapshot of pulled.snapshots) {
    const existing = snapshots.get(snapshotKey(snapshot));
    snapshots.set(snapshotKey(snapshot), {
      ...existing,
      ...snapshot,
      history: mergeHistory(existing?.history, snapshot.history),
    });
  }

  const exchangeEdges = new Map<string, ExchangeRateEdge>();
  for (const edge of local.exchangeEdges) {
    exchangeEdges.set(exchangeKey(edge), edge);
  }
  for (const edge of pulled.exchangeEdges) {
    exchangeEdges.set(exchangeKey(edge), edge);
  }

  const rawSamples = new Map<string, RawSample>();
  for (const sample of local.rawSamples) {
    rawSamples.set(rawSampleKey(sample), sample);
  }
  for (const sample of pulled.rawSamples) {
    rawSamples.set(rawSampleKey(sample), sample);
  }

  const sourceHealth = new Map<string, SourceHealth>();
  for (const health of local.sourceHealth) {
    sourceHealth.set(health.sourceId, health);
  }
  for (const health of pulled.sourceHealth) {
    sourceHealth.set(health.sourceId, sourceHealth.has(health.sourceId)
      ? sourceHealthNewer(health, sourceHealth.get(health.sourceId)!)
      : health);
  }

  const mergedSnapshots = sortSnapshots([...snapshots.values()]);
  const mergedExchangeEdges = sortExchangeEdges([...exchangeEdges.values()]);
  return {
    refreshedAt: maxIso(local.refreshedAt, pulled.refreshedAt),
    league: pulled.league,
    realm: pulled.realm,
    sourceHealth: [...sourceHealth.values()].sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    snapshots: mergedSnapshots,
    exchangeEdges: mergedExchangeEdges,
    recipes: buildRecipeRulesFromSnapshots(mergedSnapshots, [...local.recipes, ...pulled.recipes]),
    rawSamples: [...rawSamples.values()].sort((a, b) => compareIsoDesc(a.capturedAt, b.capturedAt)),
    notes: [
      ...new Set([
        ...local.notes,
        ...pulled.notes,
        `Merged sync pull from ${pulled.refreshedAt} into local cache ${local.refreshedAt}.`,
      ]),
    ],
  };
}

export async function runSyncPull(options: RunSyncPullOptions): Promise<SyncPullResult> {
  const sourceConfigured = options.hasDatabaseUrlForSource?.(options.source) ?? hasDatabaseUrl(options.source);
  const saveMarketState = options.saveMarketState;
  if (!sourceConfigured) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: `${databaseEnvVarForTarget(options.source)} is not configured.`,
      actionItems: syncPullConfigurationActionItems(options.source),
      commands: syncPullRecoveryCommands(options.source),
    };
  }
  if (options.write && !saveMarketState) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: "sync pull --write requires a local cache writer.",
    };
  }
  if (options.write && options.mergeWithLocal && !options.loadLocalMarketState) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: "sync pull --write --merge requires a local cache reader before it can preserve local-only rows.",
    };
  }
  if (options.write && !options.loadLocalMarketState && !options.forceWrite) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: "sync pull --write requires a local cache reader for write safety. Re-run with --force only after confirming replacement is intentional.",
    };
  }

  try {
    const state = await (options.pullMarketState ?? pullMarketStateFromPostgres)({
      league: options.league,
      realm: options.realm,
      since: options.since,
      until: options.until,
      rawSampleLimit: options.rawSampleLimit,
      databaseTarget: options.source,
    });
    const audit = auditLocalMarketState(state);
    let localBeforeState: MarketState | undefined;
    let localBeforeAudit: LocalMarketAudit | undefined;
    let comparison: SyncPullComparison | undefined;
    let comparisonErrorMessage: string | undefined;
    if (options.loadLocalMarketState) {
      try {
        localBeforeState = await options.loadLocalMarketState();
        localBeforeAudit = auditLocalMarketState(localBeforeState);
        comparison = compareSyncPullAudits(localBeforeAudit, audit);
      } catch (error) {
        comparisonErrorMessage = syncPullErrorMessage(error);
      }
    }
    if (options.write) {
      if (options.mergeWithLocal && !localBeforeState) {
        return {
          ok: false,
          source: options.source,
          wrote: false,
          localBeforeAudit,
          audit,
          comparison,
          comparisonErrorMessage,
          errorMessage: `sync pull --write --merge could not read the local cache: ${comparisonErrorMessage ?? "local cache reader did not return state."} Re-run without --merge to inspect the pull, or restore the local cache before merging.`,
        };
      }
      if (comparisonErrorMessage && !options.forceWrite) {
        return {
          ok: false,
          source: options.source,
          wrote: false,
          localBeforeAudit,
          audit,
          comparison,
          comparisonErrorMessage,
          errorMessage: `sync pull --write could not compare pulled data to the local cache: ${comparisonErrorMessage} Re-run without --write to inspect the pull, or use --force only after confirming replacement is intentional.`,
        };
      }
      const unsafeReplace = !options.mergeWithLocal && !options.forceWrite
        ? unsafeReplaceMessage(comparison)
        : null;
      if (unsafeReplace) {
        return {
          ok: false,
          source: options.source,
          wrote: false,
          localBeforeAudit,
          audit,
          comparison,
          comparisonErrorMessage,
          errorMessage: unsafeReplace,
        };
      }
      const stateToSave = options.mergeWithLocal && localBeforeState
        ? mergePulledMarketState(localBeforeState, state)
        : state;
      await saveMarketState!(stateToSave);
      const mergedAudit = options.mergeWithLocal ? auditLocalMarketState(stateToSave) : undefined;
      return {
        ok: true,
        source: options.source,
        wrote: true,
        writeMode: options.mergeWithLocal ? "merge" : "replace",
        localBeforeAudit,
        audit,
        mergedAudit,
        comparison,
        comparisonErrorMessage,
      };
    }
    return {
      ok: true,
      source: options.source,
      wrote: false,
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
      actionItems: syncPullFailureActionItems(options.source),
      commands: syncPullRecoveryCommands(options.source),
    };
  }
}
