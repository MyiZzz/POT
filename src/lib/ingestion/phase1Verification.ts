import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DataAuditResult, DatabaseTarget, MigrationDryRunResult, RemoteDataComparison } from "@/lib/db";
import { REQUIRED_TABLES } from "@/lib/db/schema";
import type { DeploymentEnvAudit } from "@/lib/ingestion/deploymentEnvAudit";
import type { IngestionDryRunSummary } from "@/lib/ingestion/dryRun";
import type { GithubActionsSchedulerAudit } from "@/lib/ingestion/githubActionsScheduler";
import { PHASE1_UNIT_COVERAGE_NOTES } from "@/lib/ingestion/phase1UnitSuite";
import type { ProductionSmokeReport } from "@/lib/ingestion/productionSmoke";
import { buildCacheFreshness, type PublicCacheFreshness, type PublicCronReadiness } from "@/lib/ingestion/status";
import { validateRefreshSecret } from "@/lib/refresh/auth";
import { marketStateAgeMinutes } from "@/lib/refresh/marketCache";
import type { SourceHealth } from "@/lib/types";

export type Phase1VerificationStatus = "pass" | "warning" | "blocked";
export type Phase1VerificationScope = "full" | "local";
export type Phase1ApiRouteMethod = "GET" | "POST";
export type Phase1ApiRouteFormat = "json" | "markdown" | "csv";

export type Phase1VerificationCheck = {
  id: string;
  label: string;
  status: Phase1VerificationStatus;
  summary: string;
  evidence: string[];
  actionItems: string[];
};

export type Phase1VerificationReport = {
  generatedAt: string;
  league: string;
  realm: string;
  scope: Phase1VerificationScope;
  ok: boolean;
  summary: {
    pass: number;
    warning: number;
    blocked: number;
  };
  checks: Phase1VerificationCheck[];
  sourceHealth: SourceHealth[];
  ingestionDryRun: IngestionDryRunSummary;
  migrationDryRuns: Record<DatabaseTarget, MigrationDryRunResult>;
  unitTestEvidence?: Phase1UnitTestEvidence;
  cacheRefresh?: Phase1CacheRefreshEvidence;
  checkpointDocs?: Phase1CheckpointDocsEvidence;
  backfillPreview?: Phase1BackfillPreviewEvidence;
  marketScope?: Phase1MarketScopeEvidence;
  assetCoverage?: Phase1AssetCoverageEvidence;
  sourceComparison?: Phase1SourceComparisonEvidence;
  localSetup?: Phase1LocalSetupEvidence;
  localRuntime?: Phase1LocalRuntimeEvidence;
  fileCacheTempFiles: Phase1FileCacheTempFileEvidence[];
  audit: DataAuditResult;
  cacheFreshness: PublicCacheFreshness;
  cron: PublicCronReadiness;
  productionSmoke?: ProductionSmokeReport;
  schedulerAudit?: GithubActionsSchedulerAudit;
  deploymentEnvAudit?: DeploymentEnvAudit;
  apiSurface: Phase1ApiSurfaceEvidence;
  notes: string[];
};

export type Phase1ApiRouteRequirement = {
  capability: string;
  path: string;
  routeFile: string;
  methods: Phase1ApiRouteMethod[];
  formats: Phase1ApiRouteFormat[];
  requiresProtection?: boolean;
};

export type Phase1ApiRouteEvidence = Phase1ApiRouteRequirement & {
  present: boolean;
  exportedMethods: Phase1ApiRouteMethod[];
  detectedFormats: Phase1ApiRouteFormat[];
  protected: boolean;
};

export type Phase1ApiSurfaceEvidence = {
  routes: Phase1ApiRouteEvidence[];
};

export type Phase1UnitTestEvidence = {
  command: string;
  exitCode: number | null;
  passed: boolean;
  summary: string[];
  testFiles?: string[];
  coverageNotes?: string[];
};

export type Phase1CacheRefreshEvidence = {
  refreshedAt: string;
  marketSnapshots: number;
  exchangePairs: number;
  rawSamples: number;
};

export type Phase1CheckpointDocsEvidence = {
  tags: string[];
  docs: string[];
  missingDocs: string[];
  errorMessage?: string;
};

export type Phase1BackfillPreviewEvidence = {
  from: string;
  to: string;
  maxHours: number;
  sourceStateRefreshedAt?: string;
  candidateHistoryPoints?: number;
  hours?: number;
  totalSnapshots?: number;
  postgresWritten: boolean;
  errorMessage?: string;
};

export type Phase1MarketScopeEvidence = {
  requiredCategories: string[];
  presentRequiredCategories: string[];
  missingRequiredCategories: string[];
  businessAreas?: Array<{
    area: string;
    categoryIds: string[];
    presentCategoryIds: string[];
    count: number;
  }>;
  totalCategories: number;
  categoryCounts: Array<{ category: string; count: number }>;
  marketSnapshots: number;
  exchangePairs: number;
  itemHistoryRows: number;
  dailyMarketStats: number;
  rawSamples: number;
};

export type Phase1AssetCoverageEvidence = {
  totalAssetRows: number;
  uniqueCanonicalAssetIds: number;
  sourceIds: string[];
  sourceAssetIdRows: number;
  displayNameRows: number;
  normalizedNameRows: number;
  categoryRows: number;
  subcategoryRows: number;
  iconUrlRows: number;
  metadataRows: number;
  firstSeenRows: number;
  lastSeenRows: number;
};

export type Phase1SourceComparisonEvidence = {
  primarySourceId: string;
  secondarySourceId: string;
  primarySnapshots: number;
  secondarySnapshots: number;
  overlappingAssets: number;
  sourceComparisonGroups: number;
  secondaryCategories: string[];
  secondaryHealthStatus: string;
  notes: string[];
};

export type Phase1LocalSetupEvidence = {
  composeFilePresent: boolean;
  composeServiceName: string | null;
  composeLocalhostPort: boolean;
  envExampleLocalUrl: boolean;
  scripts: {
    up: boolean;
    down: boolean;
    ps: boolean;
    config: boolean;
  };
  docs: {
    readme: boolean;
    deployment: boolean;
  };
};

export type Phase1LocalRuntimeStatus = "ready" | "missing_compose_file" | "missing_docker" | "missing_compose" | "invalid_compose_config";

export type Phase1LocalRuntimeEvidence = {
  status: Phase1LocalRuntimeStatus;
  composeFilePresent: boolean;
  dockerCliAvailable: boolean;
  dockerComposeAvailable: boolean;
  composeConfigValid: boolean | null;
  commands: {
    config: string;
    up: string;
    ps: string;
    down: string;
  };
};

export type Phase1FileCacheTempFileEvidence = {
  relativePath: string;
  bytes: number;
  modifiedAt: string;
};

export type Phase1VerificationInput = {
  scope?: Phase1VerificationScope;
  generatedAt: string;
  sourceHealth: SourceHealth[];
  ingestionDryRun: IngestionDryRunSummary;
  migrationDryRuns: Record<DatabaseTarget, MigrationDryRunResult>;
  unitTestEvidence?: Phase1UnitTestEvidence;
  cacheRefresh?: Phase1CacheRefreshEvidence;
  checkpointDocs?: Phase1CheckpointDocsEvidence;
  backfillPreview?: Phase1BackfillPreviewEvidence;
  marketScope?: Phase1MarketScopeEvidence;
  assetCoverage?: Phase1AssetCoverageEvidence;
  sourceComparison?: Phase1SourceComparisonEvidence;
  localSetup?: Phase1LocalSetupEvidence;
  localRuntime?: Phase1LocalRuntimeEvidence;
  fileCacheTempFiles?: Phase1FileCacheTempFileEvidence[];
  audit: DataAuditResult;
  cron: PublicCronReadiness;
  productionSmoke?: ProductionSmokeReport;
  schedulerAudit?: GithubActionsSchedulerAudit;
  deploymentEnvAudit?: DeploymentEnvAudit;
  apiSurface?: Phase1ApiSurfaceEvidence;
};

function check(status: Phase1VerificationStatus, value: Omit<Phase1VerificationCheck, "status">): Phase1VerificationCheck {
  return { status, ...value };
}

export const PHASE1_WEB_API_REQUIREMENTS: Phase1ApiRouteRequirement[] = [
  {
    capability: "source health",
    path: "/api/sources",
    routeFile: "src/app/api/sources/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "ingestion status",
    path: "/api/ingestion",
    routeFile: "src/app/api/ingestion/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "latest strategies",
    path: "/api/strategies",
    routeFile: "src/app/api/strategies/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "strategy detail",
    path: "/api/strategies/[id]",
    routeFile: "src/app/api/strategies/[id]/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "market assets",
    path: "/api/market",
    routeFile: "src/app/api/market/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "asset detail",
    path: "/api/market/[assetId]",
    routeFile: "src/app/api/market/[assetId]/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "asset history",
    path: "/api/market/[assetId]/history",
    routeFile: "src/app/api/market/[assetId]/history/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "quant signals",
    path: "/api/quant",
    routeFile: "src/app/api/quant/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "quant backtest",
    path: "/api/quant/backtest",
    routeFile: "src/app/api/quant/backtest/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "backtest summaries",
    path: "/api/backtest",
    routeFile: "src/app/api/backtest/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "persisted backtest summaries",
    path: "/api/backtest/history",
    routeFile: "src/app/api/backtest/history/route.ts",
    methods: ["GET"],
    formats: ["json", "markdown", "csv"],
  },
  {
    capability: "cron refresh",
    path: "/api/cron/refresh",
    routeFile: "src/app/api/cron/refresh/route.ts",
    methods: ["GET"],
    formats: ["json"],
    requiresProtection: true,
  },
  {
    capability: "manual refresh",
    path: "/api/refresh",
    routeFile: "src/app/api/refresh/route.ts",
    methods: ["POST"],
    formats: ["json"],
    requiresProtection: true,
  },
];

const API_ROUTE_METHODS: Phase1ApiRouteMethod[] = ["GET", "POST"];
const API_ROUTE_FORMATS: Phase1ApiRouteFormat[] = ["json", "markdown", "csv"];

function routeSource(rootDir: string, routeFile: string): string | null {
  const routePath = join(rootDir, ...routeFile.split("/"));
  if (!existsSync(routePath)) {
    return null;
  }
  return readFileSync(routePath, "utf8");
}

function detectedRouteMethods(source: string | null): Phase1ApiRouteMethod[] {
  if (!source) {
    return [];
  }
  return API_ROUTE_METHODS.filter((method) => source.includes(`export async function ${method}`));
}

function detectedRouteFormats(source: string | null): Phase1ApiRouteFormat[] {
  if (!source) {
    return [];
  }
  return API_ROUTE_FORMATS.filter((format) => {
    if (format === "json") {
      return source.includes("NextResponse.json");
    }
    if (format === "markdown") {
      return source.includes("text/markdown");
    }
    return source.includes("text/csv");
  });
}

function detectedRouteProtection(source: string | null): boolean {
  return Boolean(source?.includes("authorizeRefreshRequest("));
}

export function buildPhase1ApiSurfaceEvidence(rootDir = process.cwd()): Phase1ApiSurfaceEvidence {
  return {
    routes: PHASE1_WEB_API_REQUIREMENTS.map((requirement) => {
      const source = routeSource(rootDir, requirement.routeFile);
      return {
        ...requirement,
        present: source !== null,
        exportedMethods: detectedRouteMethods(source),
        detectedFormats: detectedRouteFormats(source),
        protected: detectedRouteProtection(source),
      };
    }),
  };
}

function sourceValidationCheck(sourceHealth: SourceHealth[]): Phase1VerificationCheck {
  const primarySourceId = "poe2scout";
  const primarySource = sourceHealth.find((source) => source.sourceId === primarySourceId);
  const down = sourceHealth.filter((source) => source.status === "down");
  if (sourceHealth.length === 0) {
    return check("blocked", {
      id: "source_validation",
      label: "Source validation",
      summary: "No source validation rows were returned.",
      evidence: [],
      actionItems: ["Run npm run cli -- sources validate and inspect adapter errors."],
    });
  }
  if (!primarySource) {
    return check("blocked", {
      id: "source_validation",
      label: "Source validation",
      summary: `Primary source validation row for ${primarySourceId} is missing.`,
      evidence: sourceHealth.map((source) => `${source.sourceId}: ${source.status}`),
      actionItems: [`Run npm run cli -- sources validate and inspect ${primarySourceId} adapter errors.`],
    });
  }
  if (primarySource.status === "down" || primarySource.status === "disabled") {
    return check("blocked", {
      id: "source_validation",
      label: "Source validation",
      summary: `Primary source ${primarySourceId} is ${primarySource.status}.`,
      evidence: sourceHealth.map((source) => `${source.sourceId}: ${source.status}`),
      actionItems: [`Inspect ${primarySourceId}: ${primarySource.errorMessage ?? "no error message"}`],
    });
  }
  if (primarySource.status === "degraded") {
    return check("warning", {
      id: "source_validation",
      label: "Source validation",
      summary: `Primary source ${primarySourceId} is degraded.`,
      evidence: sourceHealth.map((source) => `${source.sourceId}: ${source.status}`),
      actionItems: [`Inspect ${primarySourceId}: ${primarySource.errorMessage ?? "no error message"}`],
    });
  }
  return check(down.length ? "warning" : "pass", {
    id: "source_validation",
    label: "Source validation",
    summary: down.length ? `${down.length} source validation row(s) are down.` : "Source validation returned adapter health rows.",
    evidence: sourceHealth.map((source) => `${source.sourceId}: ${source.status}`),
    actionItems: down.map((source) => `Inspect ${source.sourceId}: ${source.errorMessage ?? "no error message"}`),
  });
}

function boundedDryRunNoteEvidence(notes: string[], label = "source note"): string[] {
  const trimmedNotes = notes.map((note) => note.trim()).filter(Boolean);
  if (!trimmedNotes.length) {
    return [`${label}s: none`];
  }
  return [
    ...trimmedNotes.slice(0, 5).map((note) => `${label}: ${note}`),
    ...(trimmedNotes.length > 5 ? [`${label}s truncated: ${trimmedNotes.length - 5} more`] : []),
  ];
}

function ingestionDryRunCheck(dryRun: IngestionDryRunSummary): Phase1VerificationCheck {
  const hasPrimaryRawSamples = (dryRun.audit.rawSampleSourceCounts.poe2scout ?? 0) > 0;
  const ok =
    dryRun.dryRun &&
    !dryRun.localCacheWritten &&
    !dryRun.postgresWritten &&
    dryRun.audit.assets > 0 &&
    dryRun.audit.marketSnapshots > 0 &&
    dryRun.audit.exchangePairs > 0 &&
    dryRun.audit.rawSamples > 0 &&
    hasPrimaryRawSamples &&
    dryRun.audit.latestSnapshotHash !== null;

  return check(ok ? "pass" : "blocked", {
    id: "ingestion_dry_run",
    label: "Ingestion dry run",
    summary: ok ? "Dry run produced market, exchange, raw sample, and hash evidence without writing." : "Dry run evidence is incomplete.",
    evidence: [
      `assets: ${dryRun.audit.assets}`,
      `market snapshots: ${dryRun.audit.marketSnapshots}`,
      `exchange pairs: ${dryRun.audit.exchangePairs}`,
      `raw samples: ${dryRun.audit.rawSamples}`,
      `primary source raw samples: ${hasPrimaryRawSamples ? "yes" : "no"}`,
      `latest snapshot hash: ${dryRun.audit.latestSnapshotHash ?? "none"}`,
      `local cache written: ${dryRun.localCacheWritten ? "yes" : "no"}`,
      `Postgres written: ${dryRun.postgresWritten ? "yes" : "no"}`,
      ...(ok ? [] : boundedDryRunNoteEvidence(dryRun.notes, "dry-run note")),
    ],
    actionItems: ok
      ? []
      : hasPrimaryRawSamples
        ? ["Run npm run cli -- data refresh --dry-run --format json and inspect source notes."]
        : ["Run npm run cli -- data refresh --dry-run --format json and inspect POE2Scout raw sample output."],
  });
}

function migrationDryRunCheck(target: DatabaseTarget, result: MigrationDryRunResult): Phase1VerificationCheck {
  const ok = result.dryRun && !result.connectionRequired && result.migrations.length > 0;
  return check(ok ? "pass" : "blocked", {
    id: `${target}_migration_dry_run`,
    label: `${target === "remote" ? "Remote" : "Local"} migration dry run`,
    summary: ok ? `${result.migrations.length} migration(s) are available without requiring a connection.` : "Migration dry run plan is incomplete.",
    evidence: [
      `env var: ${result.envVar}`,
      `configured: ${result.configured ? "yes" : "no"}`,
      `connection required: ${result.connectionRequired ? "yes" : "no"}`,
      `migrations: ${result.migrations.map((migration) => migration.id).join(", ") || "none"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
      `migration statements: ${result.migrations.map((migration) => `${migration.id}:${migration.statementCount}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [`Run npm run cli -- db migrate --dry-run${target === "local" ? " --local" : ""}.`],
  });
}

function migrationSchemaContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const missingTables = REQUIRED_TABLES.filter((table) => !sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`));
  const hasHourlySnapshotKey = sql.includes("PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)");
  const hasHourlyPairKey = sql.includes("PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
  const ok = result.dryRun && missingTables.length === 0 && hasHourlySnapshotKey && hasHourlyPairKey;

  return check(ok ? "pass" : "blocked", {
    id: "migration_schema_contract",
    label: "Migration schema contract",
    summary: ok
      ? "Migration dry run covers the required Phase 1 warehouse tables and hourly idempotency keys."
      : "Migration dry run is missing required Phase 1 schema coverage.",
    evidence: [
      `required tables: ${REQUIRED_TABLES.length}`,
      `missing tables: ${missingTables.join(", ") || "none"}`,
      `hourly snapshot unique key: ${hasHourlySnapshotKey ? "yes" : "no"}`,
      `hourly exchange pair unique key: ${hasHourlyPairKey ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update src/lib/db/schema.ts so migrations create every required Phase 1 warehouse table.",
      "Preserve hourly snapshot and exchange-pair primary keys before enabling Postgres writes.",
    ],
  });
}

function migrationTableSql(sql: string, table: string): string {
  const start = sql.indexOf(`CREATE TABLE IF NOT EXISTS ${table}`);
  if (start === -1) {
    return "";
  }

  const tableSql = sql.slice(start);
  const end = tableSql.indexOf("\n);");
  return end === -1 ? tableSql : tableSql.slice(0, end + 3);
}

const MARKET_SNAPSHOT_FIELDS = [
  "source_id text NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "asset_id text NOT NULL",
  "canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "snapshot_hour timestamptz NOT NULL",
  "captured_at timestamptz NOT NULL",
  "price_ex numeric",
  "price_div numeric",
  "price_chaos numeric",
  "volume numeric",
  "stock numeric",
  "demand numeric",
  "confidence numeric NOT NULL",
  "raw_json jsonb NOT NULL DEFAULT '{}'::jsonb",
  "updated_at timestamptz NOT NULL DEFAULT now()",
  "PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)",
];

const EXCHANGE_PAIR_FIELDS = [
  "source_id text NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "from_asset_id text NOT NULL",
  "to_asset_id text NOT NULL",
  "from_canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "to_canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "snapshot_hour timestamptz NOT NULL",
  "captured_at timestamptz NOT NULL",
  "rate numeric NOT NULL",
  "reverse_rate numeric",
  "volume numeric",
  "stock numeric",
  "gold_cost numeric",
  "confidence numeric NOT NULL",
  "raw_json jsonb NOT NULL DEFAULT '{}'::jsonb",
  "updated_at timestamptz NOT NULL DEFAULT now()",
  "PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)",
];

function marketPersistenceContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const hasMarketSnapshotsTable = sql.includes("CREATE TABLE IF NOT EXISTS market_snapshots_hourly");
  const hasExchangePairsTable = sql.includes("CREATE TABLE IF NOT EXISTS exchange_pairs_hourly");
  const missingSnapshotFields = MARKET_SNAPSHOT_FIELDS.filter((field) => !sql.includes(field));
  const missingPairFields = EXCHANGE_PAIR_FIELDS.filter((field) => !sql.includes(field));
  const hasSnapshotPricingFields = sql.includes("price_ex numeric") &&
    sql.includes("price_div numeric") &&
    sql.includes("price_chaos numeric");
  const hasSnapshotLiquidityFields = sql.includes("volume numeric") &&
    sql.includes("stock numeric") &&
    sql.includes("demand numeric");
  const hasPairRateCostFields = sql.includes("rate numeric NOT NULL") &&
    sql.includes("reverse_rate numeric") &&
    sql.includes("gold_cost numeric");
  const hasConfidenceRawJsonFields = sql.includes("confidence numeric NOT NULL") &&
    sql.includes("raw_json jsonb NOT NULL DEFAULT '{}'::jsonb");
  const hasHourlyKeys = sql.includes("PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)") &&
    sql.includes("PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
  const ok = result.dryRun &&
    hasMarketSnapshotsTable &&
    hasExchangePairsTable &&
    missingSnapshotFields.length === 0 &&
    missingPairFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "market_persistence_contract",
    label: "Market persistence contract",
    summary: ok
      ? "Migration dry run covers hourly market snapshots, exchange pairs, pricing, liquidity, confidence, raw JSON, and idempotency keys."
      : "Migration dry run is missing hourly market snapshot or exchange-pair fields required for Phase 1 persistence.",
    evidence: [
      `market_snapshots_hourly table: ${hasMarketSnapshotsTable ? "yes" : "no"}`,
      `market snapshot fields: ${MARKET_SNAPSHOT_FIELDS.length}`,
      `missing snapshot fields: ${missingSnapshotFields.join(", ") || "none"}`,
      `exchange_pairs_hourly table: ${hasExchangePairsTable ? "yes" : "no"}`,
      `exchange pair fields: ${EXCHANGE_PAIR_FIELDS.length}`,
      `missing pair fields: ${missingPairFields.join(", ") || "none"}`,
      `snapshot pricing fields: ${hasSnapshotPricingFields ? "yes" : "no"}`,
      `snapshot liquidity fields: ${hasSnapshotLiquidityFields ? "yes" : "no"}`,
      `exchange rate/cost fields: ${hasPairRateCostFields ? "yes" : "no"}`,
      `confidence/raw json fields: ${hasConfidenceRawJsonFields ? "yes" : "no"}`,
      `hourly idempotency keys: ${hasHourlyKeys ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update market_snapshots_hourly and exchange_pairs_hourly migration coverage before treating Phase 1 market persistence as ready.",
      "Keep hourly price, liquidity, confidence, raw JSON, rate, reverse-rate, gold-cost, and idempotency key fields available for ingestion writes.",
    ],
  });
}

const ITEM_HISTORY_FIELDS = [
  "source_id text NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "asset_id text NOT NULL",
  "canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "snapshot_hour timestamptz NOT NULL",
  "price_ex numeric",
  "quantity numeric",
  "raw_json jsonb NOT NULL DEFAULT '{}'::jsonb",
  "updated_at timestamptz NOT NULL DEFAULT now()",
  "PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)",
];

const DAILY_MARKET_STAT_FIELDS = [
  "source_id text NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "asset_id text NOT NULL",
  "canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "market_date date NOT NULL",
  "open_ex numeric",
  "high_ex numeric",
  "low_ex numeric",
  "close_ex numeric",
  "volume numeric",
  "raw_json jsonb NOT NULL DEFAULT '{}'::jsonb",
  "updated_at timestamptz NOT NULL DEFAULT now()",
  "PRIMARY KEY (source_id, league, realm, asset_id, market_date)",
];

function historyPersistenceContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const itemHistorySql = migrationTableSql(sql, "item_history_hourly");
  const dailyStatsSql = migrationTableSql(sql, "daily_market_stats");
  const hasItemHistoryTable = itemHistorySql.length > 0;
  const hasDailyStatsTable = dailyStatsSql.length > 0;
  const missingItemHistoryFields = ITEM_HISTORY_FIELDS.filter((field) => !itemHistorySql.includes(field));
  const missingDailyStatFields = DAILY_MARKET_STAT_FIELDS.filter((field) => !dailyStatsSql.includes(field));
  const hasHistoryPriceQuantityFields = itemHistorySql.includes("price_ex numeric") &&
    itemHistorySql.includes("quantity numeric");
  const hasDailyOhlcFields = dailyStatsSql.includes("open_ex numeric") &&
    dailyStatsSql.includes("high_ex numeric") &&
    dailyStatsSql.includes("low_ex numeric") &&
    dailyStatsSql.includes("close_ex numeric");
  const hasRawJsonFields = itemHistorySql.includes("raw_json jsonb NOT NULL DEFAULT '{}'::jsonb") &&
    dailyStatsSql.includes("raw_json jsonb NOT NULL DEFAULT '{}'::jsonb");
  const hasDailyVolumeField = dailyStatsSql.includes("volume numeric");
  const hasHistoryKeys = itemHistorySql.includes("PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)") &&
    dailyStatsSql.includes("PRIMARY KEY (source_id, league, realm, asset_id, market_date)");
  const ok = result.dryRun &&
    hasItemHistoryTable &&
    hasDailyStatsTable &&
    missingItemHistoryFields.length === 0 &&
    missingDailyStatFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "history_persistence_contract",
    label: "History persistence contract",
    summary: ok
      ? "Migration dry run covers hourly item history, daily market stats, OHLC, volume, raw JSON, and idempotency keys."
      : "Migration dry run is missing item history or daily market stat fields required for Phase 1 historical persistence.",
    evidence: [
      `item_history_hourly table: ${hasItemHistoryTable ? "yes" : "no"}`,
      `item history fields: ${ITEM_HISTORY_FIELDS.length}`,
      `missing item history fields: ${missingItemHistoryFields.join(", ") || "none"}`,
      `daily_market_stats table: ${hasDailyStatsTable ? "yes" : "no"}`,
      `daily market stat fields: ${DAILY_MARKET_STAT_FIELDS.length}`,
      `missing daily stat fields: ${missingDailyStatFields.join(", ") || "none"}`,
      `history price/quantity fields: ${hasHistoryPriceQuantityFields ? "yes" : "no"}`,
      `daily OHLC fields: ${hasDailyOhlcFields ? "yes" : "no"}`,
      `daily volume field: ${hasDailyVolumeField ? "yes" : "no"}`,
      `raw JSON fields: ${hasRawJsonFields ? "yes" : "no"}`,
      `history idempotency keys: ${hasHistoryKeys ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update item_history_hourly and daily_market_stats migration coverage before treating Phase 1 historical persistence as ready.",
      "Keep hourly price, quantity, raw JSON, daily OHLC, volume, and idempotency key fields available for history ingestion writes.",
    ],
  });
}

const STRATEGY_RUN_FIELDS = [
  "run_id text PRIMARY KEY",
  "generated_at timestamptz NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "baseline_strategy_count integer NOT NULL DEFAULT 0",
  "experimental_strategy_count integer NOT NULL DEFAULT 0",
  "payload jsonb NOT NULL DEFAULT '{}'::jsonb",
];

const STRATEGY_FIELDS = [
  "strategy_id text PRIMARY KEY",
  "strategy_type text NOT NULL",
  "label text NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "generated_at timestamptz NOT NULL",
  "net_roi numeric NOT NULL",
  "risk_level text NOT NULL",
  "payload jsonb NOT NULL",
];

const STRATEGY_EDGE_FIELDS = [
  "strategy_id text NOT NULL REFERENCES strategies(strategy_id) ON DELETE CASCADE",
  "edge_index integer NOT NULL",
  "from_asset_id text",
  "to_asset_id text",
  "rate numeric",
  "payload jsonb NOT NULL DEFAULT '{}'::jsonb",
  "PRIMARY KEY (strategy_id, edge_index)",
];

const STRATEGY_PLAYBOOK_FIELDS = [
  "strategy_id text PRIMARY KEY REFERENCES strategies(strategy_id) ON DELETE CASCADE",
  "playbook jsonb NOT NULL",
  "abort_conditions jsonb NOT NULL DEFAULT '[]'::jsonb",
];

function strategyResearchContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const strategyRunsSql = migrationTableSql(sql, "strategy_runs");
  const strategiesSql = migrationTableSql(sql, "strategies");
  const strategyEdgesSql = migrationTableSql(sql, "strategy_edges");
  const strategyPlaybooksSql = migrationTableSql(sql, "strategy_playbooks");
  const hasStrategyRunsTable = strategyRunsSql.length > 0;
  const hasStrategiesTable = strategiesSql.length > 0;
  const hasStrategyEdgesTable = strategyEdgesSql.length > 0;
  const hasStrategyPlaybooksTable = strategyPlaybooksSql.length > 0;
  const missingStrategyRunFields = STRATEGY_RUN_FIELDS.filter((field) => !strategyRunsSql.includes(field));
  const missingStrategyFields = STRATEGY_FIELDS.filter((field) => !strategiesSql.includes(field));
  const missingStrategyEdgeFields = STRATEGY_EDGE_FIELDS.filter((field) => !strategyEdgesSql.includes(field));
  const missingStrategyPlaybookFields = STRATEGY_PLAYBOOK_FIELDS.filter((field) => !strategyPlaybooksSql.includes(field));
  const hasBaselineExperimentalCounts = strategyRunsSql.includes("baseline_strategy_count integer NOT NULL DEFAULT 0") &&
    strategyRunsSql.includes("experimental_strategy_count integer NOT NULL DEFAULT 0");
  const hasRankingFields = strategiesSql.includes("strategy_type text NOT NULL") &&
    strategiesSql.includes("net_roi numeric NOT NULL") &&
    strategiesSql.includes("risk_level text NOT NULL");
  const hasEdgePayloadFields = strategyEdgesSql.includes("from_asset_id text") &&
    strategyEdgesSql.includes("to_asset_id text") &&
    strategyEdgesSql.includes("rate numeric") &&
    strategyEdgesSql.includes("payload jsonb NOT NULL DEFAULT '{}'::jsonb");
  const hasPlaybookAbortFields = strategyPlaybooksSql.includes("playbook jsonb NOT NULL") &&
    strategyPlaybooksSql.includes("abort_conditions jsonb NOT NULL DEFAULT '[]'::jsonb");
  const hasRunMembershipMigration = sql.includes("ADD COLUMN IF NOT EXISTS run_id text") &&
    sql.includes("ON strategies (run_id)");
  const ok = result.dryRun &&
    hasStrategyRunsTable &&
    hasStrategiesTable &&
    hasStrategyEdgesTable &&
    hasStrategyPlaybooksTable &&
    missingStrategyRunFields.length === 0 &&
    missingStrategyFields.length === 0 &&
    missingStrategyEdgeFields.length === 0 &&
    missingStrategyPlaybookFields.length === 0 &&
    hasRunMembershipMigration;

  return check(ok ? "pass" : "blocked", {
    id: "strategy_research_contract",
    label: "Strategy research contract",
    summary: ok
      ? "Migration dry run covers strategy runs, ranked strategies, route edges, playbooks, abort conditions, and run membership."
      : "Migration dry run is missing strategy research fields required for Phase 2 strategy persistence.",
    evidence: [
      `strategy_runs table: ${hasStrategyRunsTable ? "yes" : "no"}`,
      `strategy run fields: ${STRATEGY_RUN_FIELDS.length}`,
      `missing strategy run fields: ${missingStrategyRunFields.join(", ") || "none"}`,
      `strategies table: ${hasStrategiesTable ? "yes" : "no"}`,
      `strategy fields: ${STRATEGY_FIELDS.length}`,
      `missing strategy fields: ${missingStrategyFields.join(", ") || "none"}`,
      `strategy_edges table: ${hasStrategyEdgesTable ? "yes" : "no"}`,
      `strategy edge fields: ${STRATEGY_EDGE_FIELDS.length}`,
      `missing strategy edge fields: ${missingStrategyEdgeFields.join(", ") || "none"}`,
      `strategy_playbooks table: ${hasStrategyPlaybooksTable ? "yes" : "no"}`,
      `strategy playbook fields: ${STRATEGY_PLAYBOOK_FIELDS.length}`,
      `missing strategy playbook fields: ${missingStrategyPlaybookFields.join(", ") || "none"}`,
      `baseline/experimental count fields: ${hasBaselineExperimentalCounts ? "yes" : "no"}`,
      `ranking fields: ${hasRankingFields ? "yes" : "no"}`,
      `edge payload fields: ${hasEdgePayloadFields ? "yes" : "no"}`,
      `playbook/abort fields: ${hasPlaybookAbortFields ? "yes" : "no"}`,
      `strategy run membership migration: ${hasRunMembershipMigration ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update strategy_runs, strategies, strategy_edges, and strategy_playbooks migration coverage before treating strategy persistence as ready.",
      "Keep strategy family, ROI, risk, route edge, playbook, abort-condition, baseline/experimental count, and run membership fields available for scanner and research writes.",
    ],
  });
}

const QUANT_SIGNAL_RUN_FIELDS = [
  "run_id text PRIMARY KEY",
  "generated_at timestamptz NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "payload jsonb NOT NULL DEFAULT '{}'::jsonb",
];

const QUANT_SIGNAL_FIELDS = [
  "signal_id text PRIMARY KEY",
  "run_id text NOT NULL REFERENCES quant_signal_runs(run_id) ON DELETE CASCADE",
  "canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "label text NOT NULL",
  "family text NOT NULL",
  "score numeric NOT NULL",
  "reasons jsonb NOT NULL DEFAULT '[]'::jsonb",
  "generated_at timestamptz NOT NULL",
];

const BACKTEST_RUN_FIELDS = [
  "run_id text PRIMARY KEY",
  "generated_at timestamptz NOT NULL",
  "league text NOT NULL",
  "realm text NOT NULL",
  "from_time timestamptz",
  "to_time timestamptz",
  "payload jsonb NOT NULL",
];

const BACKTEST_TRADE_FIELDS = [
  "run_id text NOT NULL REFERENCES backtest_runs(run_id) ON DELETE CASCADE",
  "trade_index integer NOT NULL",
  "strategy_id text NOT NULL",
  "opened_at timestamptz NOT NULL",
  "closed_at timestamptz NOT NULL",
  "net_roi numeric NOT NULL",
  "payload jsonb NOT NULL",
  "PRIMARY KEY (run_id, trade_index)",
];

function quantBacktestContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const quantSignalRunsSql = migrationTableSql(sql, "quant_signal_runs");
  const quantSignalsSql = migrationTableSql(sql, "quant_signals");
  const backtestRunsSql = migrationTableSql(sql, "backtest_runs");
  const backtestTradesSql = migrationTableSql(sql, "backtest_trades");
  const hasQuantSignalRunsTable = quantSignalRunsSql.length > 0;
  const hasQuantSignalsTable = quantSignalsSql.length > 0;
  const hasBacktestRunsTable = backtestRunsSql.length > 0;
  const hasBacktestTradesTable = backtestTradesSql.length > 0;
  const missingQuantSignalRunFields = QUANT_SIGNAL_RUN_FIELDS.filter((field) => !quantSignalRunsSql.includes(field));
  const missingQuantSignalFields = QUANT_SIGNAL_FIELDS.filter((field) => !quantSignalsSql.includes(field));
  const missingBacktestRunFields = BACKTEST_RUN_FIELDS.filter((field) => !backtestRunsSql.includes(field));
  const missingBacktestTradeFields = BACKTEST_TRADE_FIELDS.filter((field) => !backtestTradesSql.includes(field));
  const hasSignalLabelFamilyFields = quantSignalsSql.includes("label text NOT NULL") &&
    quantSignalsSql.includes("family text NOT NULL");
  const hasSignalExplainabilityFields = quantSignalsSql.includes("score numeric NOT NULL") &&
    quantSignalsSql.includes("reasons jsonb NOT NULL DEFAULT '[]'::jsonb");
  const hasSignalAssetLink = quantSignalsSql.includes("canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE");
  const hasBacktestWindowFields = backtestRunsSql.includes("from_time timestamptz") &&
    backtestRunsSql.includes("to_time timestamptz");
  const hasBacktestTradeOutcomeFields = backtestTradesSql.includes("opened_at timestamptz NOT NULL") &&
    backtestTradesSql.includes("closed_at timestamptz NOT NULL") &&
    backtestTradesSql.includes("net_roi numeric NOT NULL");
  const hasBacktestTradeKey = backtestTradesSql.includes("PRIMARY KEY (run_id, trade_index)");
  const ok = result.dryRun &&
    hasQuantSignalRunsTable &&
    hasQuantSignalsTable &&
    hasBacktestRunsTable &&
    hasBacktestTradesTable &&
    missingQuantSignalRunFields.length === 0 &&
    missingQuantSignalFields.length === 0 &&
    missingBacktestRunFields.length === 0 &&
    missingBacktestTradeFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "quant_backtest_contract",
    label: "Quant and backtest contract",
    summary: ok
      ? "Migration dry run covers quant signal runs, signals, backtest runs, trades, labels, explanations, windows, outcomes, and idempotency keys."
      : "Migration dry run is missing quant signal or backtest fields required for Phase 4 research persistence.",
    evidence: [
      `quant_signal_runs table: ${hasQuantSignalRunsTable ? "yes" : "no"}`,
      `quant signal run fields: ${QUANT_SIGNAL_RUN_FIELDS.length}`,
      `missing quant signal run fields: ${missingQuantSignalRunFields.join(", ") || "none"}`,
      `quant_signals table: ${hasQuantSignalsTable ? "yes" : "no"}`,
      `quant signal fields: ${QUANT_SIGNAL_FIELDS.length}`,
      `missing quant signal fields: ${missingQuantSignalFields.join(", ") || "none"}`,
      `backtest_runs table: ${hasBacktestRunsTable ? "yes" : "no"}`,
      `backtest run fields: ${BACKTEST_RUN_FIELDS.length}`,
      `missing backtest run fields: ${missingBacktestRunFields.join(", ") || "none"}`,
      `backtest_trades table: ${hasBacktestTradesTable ? "yes" : "no"}`,
      `backtest trade fields: ${BACKTEST_TRADE_FIELDS.length}`,
      `missing backtest trade fields: ${missingBacktestTradeFields.join(", ") || "none"}`,
      `signal label/family fields: ${hasSignalLabelFamilyFields ? "yes" : "no"}`,
      `signal explainability fields: ${hasSignalExplainabilityFields ? "yes" : "no"}`,
      `signal asset link: ${hasSignalAssetLink ? "yes" : "no"}`,
      `backtest window fields: ${hasBacktestWindowFields ? "yes" : "no"}`,
      `backtest trade outcome fields: ${hasBacktestTradeOutcomeFields ? "yes" : "no"}`,
      `backtest trade idempotency key: ${hasBacktestTradeKey ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update quant_signal_runs, quant_signals, backtest_runs, and backtest_trades migration coverage before treating quant or backtest persistence as ready.",
      "Keep signal label, family, score, reasons, asset link, backtest window, trade outcome, and idempotency key fields available for quant research writes.",
    ],
  });
}

const ASSET_IDENTITY_FIELDS = [
  "canonical_asset_id text PRIMARY KEY",
  "display_name text NOT NULL",
  "normalized_name text NOT NULL",
  "category text NOT NULL",
  "subcategory text",
  "icon_url text",
  "metadata jsonb NOT NULL DEFAULT '{}'::jsonb",
  "source_ids jsonb NOT NULL DEFAULT '{}'::jsonb",
  "first_seen_at timestamptz NOT NULL",
  "last_seen_at timestamptz NOT NULL",
];

const ASSET_ALIAS_FIELDS = [
  "alias_id text PRIMARY KEY",
  "canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE",
  "source_id text NOT NULL",
  "source_asset_id text NOT NULL",
  "alias_name text NOT NULL",
  "normalized_alias_name text NOT NULL",
  "first_seen_at timestamptz NOT NULL",
  "last_seen_at timestamptz NOT NULL",
  "UNIQUE (source_id, source_asset_id)",
];

function assetIdentityContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const hasAssetsTable = sql.includes("CREATE TABLE IF NOT EXISTS assets");
  const hasAssetAliasesTable = sql.includes("CREATE TABLE IF NOT EXISTS asset_aliases");
  const missingAssetFields = ASSET_IDENTITY_FIELDS.filter((field) => !sql.includes(field));
  const missingAliasFields = ASSET_ALIAS_FIELDS.filter((field) => !sql.includes(field));
  const hasMetadataFields = sql.includes("metadata jsonb NOT NULL DEFAULT '{}'::jsonb") &&
    sql.includes("source_ids jsonb NOT NULL DEFAULT '{}'::jsonb");
  const hasSeenWindowFields = sql.includes("first_seen_at timestamptz NOT NULL") &&
    sql.includes("last_seen_at timestamptz NOT NULL");
  const hasAliasUniqueness = sql.includes("UNIQUE (source_id, source_asset_id)");
  const ok = result.dryRun &&
    hasAssetsTable &&
    hasAssetAliasesTable &&
    missingAssetFields.length === 0 &&
    missingAliasFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "asset_identity_contract",
    label: "Asset identity contract",
    summary: ok
      ? "Migration dry run covers canonical asset identity, source aliases, metadata, icon, and first/last seen fields."
      : "Migration dry run is missing asset identity or alias fields required for Phase 1 market persistence.",
    evidence: [
      `assets table: ${hasAssetsTable ? "yes" : "no"}`,
      `asset identity fields: ${ASSET_IDENTITY_FIELDS.length}`,
      `missing asset fields: ${missingAssetFields.join(", ") || "none"}`,
      `asset_aliases table: ${hasAssetAliasesTable ? "yes" : "no"}`,
      `asset alias fields: ${ASSET_ALIAS_FIELDS.length}`,
      `missing alias fields: ${missingAliasFields.join(", ") || "none"}`,
      `metadata/source id fields: ${hasMetadataFields ? "yes" : "no"}`,
      `first/last seen fields: ${hasSeenWindowFields ? "yes" : "no"}`,
      `source alias uniqueness: ${hasAliasUniqueness ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update asset and asset_aliases migration coverage before treating Phase 1 asset persistence as ready.",
      "Keep canonical asset ids, source ids, display/normalized names, categories, icons, metadata, source aliases, and first/last seen fields available for market warehouse writes.",
    ],
  });
}

const INGESTION_RUN_AUDIT_FIELDS = [
  "run_id text PRIMARY KEY",
  "mode text NOT NULL",
  "source_id text",
  "league text NOT NULL",
  "realm text NOT NULL",
  "started_at timestamptz NOT NULL",
  "finished_at timestamptz",
  "status text NOT NULL",
  "rows_inserted integer NOT NULL DEFAULT 0",
  "rows_updated integer NOT NULL DEFAULT 0",
  "errors jsonb NOT NULL DEFAULT '[]'::jsonb",
  "notes text",
];

function ingestionRunAuditContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const hasTable = sql.includes("CREATE TABLE IF NOT EXISTS ingestion_runs");
  const missingFields = INGESTION_RUN_AUDIT_FIELDS.filter((field) => !sql.includes(field));
  const hasRowCountFields = sql.includes("rows_inserted integer NOT NULL DEFAULT 0") &&
    sql.includes("rows_updated integer NOT NULL DEFAULT 0");
  const hasErrorJson = sql.includes("errors jsonb NOT NULL DEFAULT '[]'::jsonb");
  const hasStatusLifecycle = sql.includes("started_at timestamptz NOT NULL") &&
    sql.includes("finished_at timestamptz") &&
    sql.includes("status text NOT NULL");
  const ok = result.dryRun && hasTable && missingFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "ingestion_run_audit_contract",
    label: "Ingestion run audit contract",
    summary: ok
      ? "Migration dry run covers ingestion run identity, status, row-count, error, and note fields."
      : "Migration dry run is missing ingestion run audit fields required for Phase 1 persistence evidence.",
    evidence: [
      `ingestion_runs table: ${hasTable ? "yes" : "no"}`,
      `required audit fields: ${INGESTION_RUN_AUDIT_FIELDS.length}`,
      `missing audit fields: ${missingFields.join(", ") || "none"}`,
      `status lifecycle fields: ${hasStatusLifecycle ? "yes" : "no"}`,
      `row count fields: ${hasRowCountFields ? "yes" : "no"}`,
      `error json field: ${hasErrorJson ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update ingestion_runs migration coverage before treating persisted ingestion audits as Phase 1 ready.",
      "Keep run_id, mode, source_id, status lifecycle, row count, errors, and notes fields available for cron/manual/backfill/sync writes.",
    ],
  });
}

const SOURCE_HEALTH_AUDIT_FIELDS = [
  "source_id text NOT NULL",
  "checked_at timestamptz NOT NULL",
  "status text NOT NULL",
  "last_success_at timestamptz",
  "last_failure_at timestamptz",
  "freshness_minutes integer",
  "rate_limit_policy text NOT NULL",
  "sample_item_count integer NOT NULL DEFAULT 0",
  "endpoint text",
  "error_message text",
  "raw_json jsonb NOT NULL DEFAULT '{}'::jsonb",
  "PRIMARY KEY (source_id, checked_at)",
];

const RAW_SAMPLE_AUDIT_FIELDS = [
  "sample_hash text PRIMARY KEY",
  "source_id text NOT NULL",
  "captured_at timestamptz NOT NULL",
  "endpoint text NOT NULL",
  "status_code integer",
  "excerpt text NOT NULL",
  "created_at timestamptz NOT NULL DEFAULT now()",
];

function sourceObservabilityContractCheck(result: MigrationDryRunResult): Phase1VerificationCheck {
  const sql = result.migrations.map((migration) => migration.sql).join("\n");
  const hasSourceHealthTable = sql.includes("CREATE TABLE IF NOT EXISTS source_health");
  const hasRawSamplesTable = sql.includes("CREATE TABLE IF NOT EXISTS raw_samples");
  const missingSourceHealthFields = SOURCE_HEALTH_AUDIT_FIELDS.filter((field) => !sql.includes(field));
  const missingRawSampleFields = RAW_SAMPLE_AUDIT_FIELDS.filter((field) => !sql.includes(field));
  const hasSourceHealthPrimaryKey = sql.includes("PRIMARY KEY (source_id, checked_at)");
  const hasRawSamplePrimaryKey = sql.includes("sample_hash text PRIMARY KEY");
  const hasDegradationFields = sql.includes("status text NOT NULL") &&
    sql.includes("error_message text") &&
    sql.includes("rate_limit_policy text NOT NULL") &&
    sql.includes("sample_item_count integer NOT NULL DEFAULT 0");
  const hasRawSamplePayloadFields = sql.includes("endpoint text NOT NULL") &&
    sql.includes("status_code integer") &&
    sql.includes("excerpt text NOT NULL");
  const ok = result.dryRun &&
    hasSourceHealthTable &&
    hasRawSamplesTable &&
    missingSourceHealthFields.length === 0 &&
    missingRawSampleFields.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "source_observability_contract",
    label: "Source observability contract",
    summary: ok
      ? "Migration dry run covers source health and raw sample audit fields for source degradation evidence."
      : "Migration dry run is missing source health or raw sample fields required for Phase 1 observability.",
    evidence: [
      `source_health table: ${hasSourceHealthTable ? "yes" : "no"}`,
      `source_health required fields: ${SOURCE_HEALTH_AUDIT_FIELDS.length}`,
      `source_health missing fields: ${missingSourceHealthFields.join(", ") || "none"}`,
      `source_health primary key: ${hasSourceHealthPrimaryKey ? "yes" : "no"}`,
      `source degradation fields: ${hasDegradationFields ? "yes" : "no"}`,
      `raw_samples table: ${hasRawSamplesTable ? "yes" : "no"}`,
      `raw_samples required fields: ${RAW_SAMPLE_AUDIT_FIELDS.length}`,
      `raw_samples missing fields: ${missingRawSampleFields.join(", ") || "none"}`,
      `raw_samples primary key: ${hasRawSamplePrimaryKey ? "yes" : "no"}`,
      `raw sample payload fields: ${hasRawSamplePayloadFields ? "yes" : "no"}`,
      `migration fingerprints: ${result.migrations.map((migration) => `${migration.id}:${migration.sqlSha256}`).join(", ") || "none"}`,
    ],
    actionItems: ok ? [] : [
      "Update source_health and raw_samples migration coverage before treating source observability as Phase 1 ready.",
      "Keep source status, rate limit, endpoint, error, raw JSON, sample hash, sample endpoint, status code, and excerpt fields available for source audits.",
    ],
  });
}

function formatSourceCounts(counts: Record<string, number>): string {
  const entries = Object.entries(counts);
  return entries.length ? entries.map(([sourceId, count]) => `${sourceId}:${count}`).join(", ") : "none";
}

function localAuditChecks(dryRun: IngestionDryRunSummary): Phase1VerificationCheck[] {
  const audit = dryRun.audit;
  const hasPhase1Rows = audit.marketSnapshots > 0 &&
    audit.exchangePairs > 0 &&
    audit.itemHistory > 0 &&
    audit.dailyMarketStats > 0 &&
    audit.sourceHealth > 0;
  const sourceIds = Object.keys(audit.sourceStatuses).sort();
  const missingRawSampleSources = sourceIds.filter((sourceId) => (audit.rawSampleSourceCounts[sourceId] ?? 0) === 0);
  const hasPrimaryRawSamples = (audit.rawSampleSourceCounts.poe2scout ?? 0) > 0;
  const rawSampleAuditOk = audit.rawSamples > 0 && hasPrimaryRawSamples;
  return [
    check(hasPhase1Rows ? "pass" : "blocked", {
      id: "row_count_audit",
      label: "Row count audit",
      summary: "Local dry-run audit reports row counts for Phase 1 tables.",
      evidence: [
        `market snapshots: ${audit.marketSnapshots}`,
        `exchange pairs: ${audit.exchangePairs}`,
        `item history rows: ${audit.itemHistory}`,
        `daily market stats: ${audit.dailyMarketStats}`,
        `source health rows: ${audit.sourceHealth}`,
      ],
      actionItems: hasPhase1Rows ? [] : ["Refresh source data and inspect adapter failures."],
    }),
    check(audit.snapshotHours.length > 0 && audit.latestSnapshotHash !== null ? "pass" : "blocked", {
      id: "latest_snapshot_audit",
      label: "Latest snapshot audit",
      summary: "Dry-run audit includes a latest snapshot hour and deterministic hash.",
      evidence: [
        `snapshot hours: ${audit.snapshotHours.join(", ") || "none"}`,
        `latest snapshot hash: ${audit.latestSnapshotHash ?? "none"}`,
      ],
      actionItems: audit.latestSnapshotHash ? [] : ["Inspect market snapshot and exchange pair rows for hashable latest-hour data."],
    }),
    check(rawSampleAuditOk ? "pass" : "blocked", {
      id: "raw_sample_audit",
      label: "Raw sample audit",
      summary: rawSampleAuditOk
        ? "Dry-run audit includes raw source samples with primary source coverage."
        : "Dry-run audit is missing raw sample evidence for the primary source.",
      evidence: [
        `raw samples: ${audit.rawSamples}`,
        `raw sample sources: ${formatSourceCounts(audit.rawSampleSourceCounts)}`,
        `primary source raw samples: ${hasPrimaryRawSamples ? "yes" : "no"}`,
        `sources without raw samples: ${missingRawSampleSources.join(", ") || "none"}`,
      ],
      actionItems: rawSampleAuditOk ? [] : ["Inspect SourceAdapter.refresh rawSamples output for poe2scout."],
    }),
  ];
}

function marketScopeCoverageCheck(scope?: Phase1MarketScopeEvidence): Phase1VerificationCheck[] {
  if (!scope) {
    return [];
  }
  const businessAreas = scope.businessAreas ?? [];
  const presentRequiredCategorySet = new Set(scope.presentRequiredCategories);
  const missingRequiredCategories = scope.requiredCategories.filter((category) => !presentRequiredCategorySet.has(category));
  const businessAreaCovered = (area: NonNullable<Phase1MarketScopeEvidence["businessAreas"]>[number]) =>
    area.count > 0 && (area.categoryIds.length === 0 || area.presentCategoryIds.length > 0);
  const coveredBusinessAreas = businessAreas.filter(businessAreaCovered);
  const missingBusinessAreas = businessAreas.filter((area) => !businessAreaCovered(area));
  const coreEvidenceOk =
    scope.marketSnapshots > 0 &&
    scope.exchangePairs > 0 &&
    scope.itemHistoryRows > 0 &&
    scope.dailyMarketStats > 0 &&
    scope.rawSamples > 0;
  const status: Phase1VerificationStatus = !coreEvidenceOk
    ? "blocked"
    : missingRequiredCategories.length || missingBusinessAreas.length
      ? "blocked"
      : "pass";
  const topCategories = scope.categoryCounts
    .slice(0, 10)
    .map((entry) => `${entry.category}:${entry.count}`)
    .join(", ");
  const observedCategories = scope.categoryCounts
    .map((entry) => entry.category)
    .sort()
    .join(", ");
  const missingCategoryActionItems = missingRequiredCategories.length
    ? [
        `Inspect missing POE2Scout categories: ${missingRequiredCategories.join(", ")}.`,
        "Run npm run cli -- data refresh --dry-run --format json and inspect marketScope.missingRequiredCategories plus source notes.",
        "Run npm run cli -- sources validate --format markdown to confirm POE2Scout category discovery is not degraded.",
        "If POE2Scout has retired or renamed a category, update the fallback category list with fixture evidence before treating it as covered.",
      ]
    : [];
  const missingBusinessAreaActionItems = missingBusinessAreas.length
    ? [
        `Inspect missing market business areas: ${missingBusinessAreas.map((area) => area.area).join(", ")}.`,
        "Review buildPhaseMarketScopeEvidence category mappings before treating Phase 1 full-market ingestion as complete.",
      ]
    : [];
  const businessAreaEvidence = businessAreas.map((area) => {
    const categoryText = area.categoryIds.length ? area.presentCategoryIds.join(", ") || "none" : "n/a";
    return `business area ${area.area}: ${businessAreaCovered(area) ? "yes" : "no"} (${categoryText}; rows: ${area.count})`;
  });

  return [
    check(status, {
      id: "market_scope_coverage",
      label: "Market scope coverage",
      summary: status === "pass"
        ? "Market ingestion covers the required POE2Scout category baseline plus exchange, history, daily stat, and raw sample evidence."
        : missingRequiredCategories.length || missingBusinessAreas.length
          ? "Market ingestion has broad exchange, history, daily stat, and raw sample evidence, but required baseline categories or business areas are missing."
          : "Market ingestion is missing required POE2Scout market coverage evidence.",
      evidence: [
        `required categories: ${scope.requiredCategories.length}`,
        `present required categories: ${scope.presentRequiredCategories.length}`,
        `missing required categories: ${missingRequiredCategories.join(", ") || "none"}`,
        `business areas covered: ${businessAreas.length ? `${coveredBusinessAreas.length}/${businessAreas.length}` : "not evaluated"}`,
        `missing business areas: ${missingBusinessAreas.map((area) => area.area).join(", ") || "none"}`,
        ...businessAreaEvidence,
        `total categories observed: ${scope.totalCategories}`,
        `top categories: ${topCategories || "none"}`,
        `observed categories: ${observedCategories || "none"}`,
        `market snapshots: ${scope.marketSnapshots}`,
        `exchange pairs: ${scope.exchangePairs}`,
        `item history rows: ${scope.itemHistoryRows}`,
        `daily market stats: ${scope.dailyMarketStats}`,
        `raw samples: ${scope.rawSamples}`,
      ],
      actionItems: status === "pass"
        ? []
        : missingRequiredCategories.length || missingBusinessAreas.length
          ? [...missingCategoryActionItems, ...missingBusinessAreaActionItems]
          : ["Run npm run cli -- data refresh --dry-run --format json and inspect POE2Scout category or history coverage."],
    }),
  ];
}

function percent(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }
  return Math.round((numerator / denominator) * 100);
}

function assetCoverageCheck(coverage?: Phase1AssetCoverageEvidence): Phase1VerificationCheck[] {
  if (!coverage) {
    return [];
  }
  const total = coverage.totalAssetRows;
  const hasPrimarySource = coverage.sourceIds.includes("poe2scout");
  const identityComplete =
    total > 0 &&
    hasPrimarySource &&
    coverage.uniqueCanonicalAssetIds === total &&
    coverage.sourceAssetIdRows === total &&
    coverage.displayNameRows === total &&
    coverage.normalizedNameRows === total &&
    coverage.categoryRows === total &&
    coverage.metadataRows === total &&
    coverage.firstSeenRows === total &&
    coverage.lastSeenRows === total;
  const iconPercent = percent(coverage.iconUrlRows, total);
  const subcategoryPercent = percent(coverage.subcategoryRows, total);
  const richMetadataComplete = iconPercent >= 90 && subcategoryPercent >= 75;
  const status: Phase1VerificationStatus = !identityComplete ? "blocked" : richMetadataComplete ? "pass" : "warning";

  return [
    check(status, {
      id: "asset_metadata_coverage",
      label: "Asset metadata coverage",
      summary: status === "pass"
        ? "Asset rows include canonical identity, source identity, icon, metadata, and first/last seen evidence."
        : status === "warning"
          ? "Asset identity and metadata are present, but rich icon or subcategory coverage is below target."
          : "Asset identity or metadata coverage is incomplete.",
      evidence: [
        `asset rows: ${total}`,
        `unique canonical asset ids: ${coverage.uniqueCanonicalAssetIds}`,
        `source ids: ${coverage.sourceIds.join(", ") || "none"}`,
        `source asset ids: ${coverage.sourceAssetIdRows}/${total}`,
        `display names: ${coverage.displayNameRows}/${total}`,
        `normalized names: ${coverage.normalizedNameRows}/${total}`,
        `categories: ${coverage.categoryRows}/${total}`,
        `subcategories: ${coverage.subcategoryRows}/${total} (${subcategoryPercent}%)`,
        `icon urls: ${coverage.iconUrlRows}/${total} (${iconPercent}%)`,
        `metadata rows: ${coverage.metadataRows}/${total}`,
        `first seen rows: ${coverage.firstSeenRows}/${total}`,
        `last seen rows: ${coverage.lastSeenRows}/${total}`,
      ],
      actionItems: status === "pass"
        ? []
        : identityComplete
          ? ["Inspect source adapters that do not provide icon URLs or subcategories and decide whether fallback metadata is acceptable."]
          : hasPrimarySource
            ? ["Fix asset row normalization so every persisted asset has canonical identity, source identity, category, metadata, and first/last seen timestamps."]
            : ["Restore POE2Scout asset rows before treating asset metadata coverage as Phase 1 ready."],
    }),
  ];
}

function sourceComparisonCoverageCheck(comparison?: Phase1SourceComparisonEvidence): Phase1VerificationCheck[] {
  if (!comparison) {
    return [];
  }
  const primaryAvailable = comparison.primarySourceId === "poe2scout" && comparison.primarySnapshots > 0;
  const hasComparisonRows = comparison.secondarySourceId === "poe_ninja" &&
    comparison.secondarySnapshots > 0 &&
    comparison.overlappingAssets > 0 &&
    comparison.sourceComparisonGroups > 0;
  const secondaryHealthy = comparison.secondaryHealthStatus === "ok";
  const status: Phase1VerificationStatus = !primaryAvailable ? "blocked" : hasComparisonRows && secondaryHealthy ? "pass" : "warning";

  return [
    check(status, {
      id: "secondary_source_comparison",
      label: "Secondary source comparison",
      summary: status === "pass"
        ? "Secondary market source produced overlapping asset evidence for cross-source comparison."
        : status === "warning"
          ? "Primary market ingestion remains usable, but secondary source comparison is degraded or has no overlapping rows."
          : "Primary market ingestion is unavailable, so secondary source comparison cannot be evaluated.",
      evidence: [
        `primary source: ${comparison.primarySourceId}`,
        `secondary source: ${comparison.secondarySourceId}`,
        `secondary health: ${comparison.secondaryHealthStatus}`,
        `primary snapshots: ${comparison.primarySnapshots}`,
        `secondary snapshots: ${comparison.secondarySnapshots}`,
        `overlapping assets: ${comparison.overlappingAssets}`,
        `source comparison groups: ${comparison.sourceComparisonGroups}`,
        `secondary categories: ${comparison.secondaryCategories.join(", ") || "none"}`,
        `notes: ${comparison.notes.join("; ") || "none"}`,
      ],
      actionItems: status === "pass"
        ? []
        : primaryAvailable
          ? [
              "Run npm run cli -- sources validate --format markdown and inspect poe.ninja health.",
              "Run npm run cli -- data refresh --dry-run --format json and inspect sourceComparison plus source notes.",
              "Keep poe.ninja degraded-safe; do not block POE2Scout ingestion on secondary source instability.",
            ]
          : ["Restore POE2Scout primary ingestion before relying on secondary comparison evidence."],
    }),
  ];
}

function activeCacheRefreshCheck(cacheRefresh: Phase1CacheRefreshEvidence | undefined, generatedAt: string): Phase1VerificationCheck[] {
  if (!cacheRefresh) {
    return [];
  }
  const generatedTime = new Date(generatedAt);
  const ageMinutes = marketStateAgeMinutes(
    { refreshedAt: cacheRefresh.refreshedAt },
    Number.isNaN(generatedTime.getTime()) ? new Date() : generatedTime,
  );
  const freshness = buildCacheFreshness(true, ageMinutes);
  const ok =
    freshness.status === "fresh" &&
    cacheRefresh.marketSnapshots > 0 &&
    cacheRefresh.exchangePairs > 0 &&
    cacheRefresh.rawSamples > 0;
  return [
    check(ok ? "pass" : "blocked", {
      id: "active_cache_refresh",
      label: "Active cache refresh",
      summary: ok
        ? "Active market cache was refreshed before warehouse audit evidence was collected."
        : "Active market cache refresh did not produce usable market evidence.",
      evidence: [
        `refreshed at: ${cacheRefresh.refreshedAt}`,
        `status: ${freshness.status}`,
        `age minutes: ${freshness.ageMinutes ?? "unknown"}`,
        `target max age minutes: ${freshness.targetMaxAgeMinutes}`,
        `market snapshots: ${cacheRefresh.marketSnapshots}`,
        `exchange pairs: ${cacheRefresh.exchangePairs}`,
        `raw samples: ${cacheRefresh.rawSamples}`,
        "Postgres written: no",
      ],
      actionItems: ok
        ? []
        : freshness.actionItems.length
          ? freshness.actionItems
          : ["Rerun npm run cli -- phase verify --refresh-cache --format markdown and inspect source refresh output."],
    }),
  ];
}

function localPostgresSetupCheck(setup?: Phase1LocalSetupEvidence): Phase1VerificationCheck[] {
  if (!setup) {
    return [];
  }
  const missing = [
    setup.composeFilePresent ? null : "docker-compose.local.yml",
    setup.composeServiceName ? null : "pot-postgres compose service",
    setup.composeLocalhostPort ? null : "127.0.0.1:55432 compose binding",
    setup.envExampleLocalUrl ? null : ".env.example POT_LOCAL_DATABASE_URL sample",
    setup.scripts.up ? null : "db:local:up script",
    setup.scripts.down ? null : "db:local:down script",
    setup.scripts.ps ? null : "db:local:ps script",
    setup.scripts.config ? null : "db:local:config script",
    setup.docs.readme ? null : "README local database instructions",
    setup.docs.deployment ? null : "deployment local database instructions",
  ].filter((item): item is string => item !== null);
  const status: Phase1VerificationStatus = missing.length ? "warning" : "pass";

  return [
    check(status, {
      id: "local_postgres_setup",
      label: "Local Postgres setup",
      summary: status === "pass"
        ? "Local Postgres compose, env sample, scripts, and docs are present."
        : "Local Postgres setup assets are incomplete.",
      evidence: [
        `compose file present: ${setup.composeFilePresent ? "yes" : "no"}`,
        `compose service: ${setup.composeServiceName ?? "missing"}`,
        `localhost port binding: ${setup.composeLocalhostPort ? "yes" : "no"}`,
        `env sample: ${setup.envExampleLocalUrl ? "yes" : "no"}`,
        `npm scripts: up ${setup.scripts.up ? "yes" : "no"}, down ${setup.scripts.down ? "yes" : "no"}, ps ${setup.scripts.ps ? "yes" : "no"}, config ${setup.scripts.config ? "yes" : "no"}`,
        `docs: README ${setup.docs.readme ? "yes" : "no"}, deployment ${setup.docs.deployment ? "yes" : "no"}`,
      ],
      actionItems: missing.length ? missing.map((item) => `Add or repair ${item}.`) : [],
    }),
  ];
}

export function localRuntimeRecoveryActionItems(runtime?: Phase1LocalRuntimeEvidence): string[] {
  if (!runtime || runtime.status === "ready") {
    return [];
  }
  if (runtime.status === "missing_compose_file") {
    return [
      "Restore docker-compose.local.yml before using the project local Postgres service.",
      `Run ${runtime.commands.config} to validate the restored compose file before starting Postgres.`,
    ];
  }
  if (runtime.status === "missing_docker") {
    return [
      "Install Docker Desktop or put docker on PATH before using the project local Postgres service.",
      `Run ${runtime.commands.config} after Docker is available to validate docker-compose.local.yml.`,
      `Start local Postgres with ${runtime.commands.up}, then verify it with ${runtime.commands.ps}.`,
      `Use ${runtime.commands.down} to stop the local service after verification.`,
    ];
  }
  if (runtime.status === "missing_compose") {
    return [
      "Install the Docker Compose plugin before using the project local Postgres service.",
      `Run ${runtime.commands.config} after installing the plugin to validate docker-compose.local.yml.`,
      `Start local Postgres with ${runtime.commands.up}, then verify it with ${runtime.commands.ps}.`,
    ];
  }
  return [
    `Run ${runtime.commands.config} and fix docker-compose.local.yml until it succeeds.`,
    `Do not run ${runtime.commands.up} until the compose config validates.`,
  ];
}

function yesNoSkipped(value: boolean | null): string {
  if (value === null) {
    return "skipped";
  }
  return value ? "yes" : "no";
}

function localRuntimeReadinessCheck(runtime?: Phase1LocalRuntimeEvidence): Phase1VerificationCheck[] {
  if (!runtime) {
    return [];
  }
  const status: Phase1VerificationStatus = runtime.status === "ready" ? "pass" : "warning";

  return [
    check(status, {
      id: "local_runtime_readiness",
      label: "Local runtime readiness",
      summary: status === "pass"
        ? "Local Docker/Compose runtime is ready for the project Postgres service."
        : "Local Docker/Compose runtime is not ready for the project Postgres service.",
      evidence: [
        `runtime status: ${runtime.status}`,
        `compose file present: ${runtime.composeFilePresent ? "yes" : "no"}`,
        `docker CLI available: ${runtime.dockerCliAvailable ? "yes" : "no"}`,
        `docker compose available: ${runtime.dockerComposeAvailable ? "yes" : "no"}`,
        `compose config valid: ${yesNoSkipped(runtime.composeConfigValid)}`,
        `commands: config ${runtime.commands.config}, up ${runtime.commands.up}, ps ${runtime.commands.ps}, down ${runtime.commands.down}`,
      ],
      actionItems: localRuntimeRecoveryActionItems(runtime),
    }),
  ];
}

function backfillPreviewCheck(backfill?: Phase1BackfillPreviewEvidence): Phase1VerificationCheck[] {
  if (!backfill) {
    return [];
  }
  const ok =
    !backfill.errorMessage &&
    Boolean(backfill.sourceStateRefreshedAt) &&
    (backfill.candidateHistoryPoints ?? 0) > 0 &&
    (backfill.hours ?? 0) > 0 &&
    (backfill.totalSnapshots ?? 0) > 0 &&
    !backfill.postgresWritten;

  return [
    check(ok ? "pass" : "blocked", {
      id: "backfill_preview",
      label: "Backfill preview",
      summary: ok
        ? "Bounded history backfill preview reconstructed hourly market snapshots without writing Postgres rows."
        : "Bounded history backfill preview did not produce usable historical snapshot evidence.",
      evidence: [
        `window: ${backfill.from} -> ${backfill.to}`,
        `max hours: ${backfill.maxHours}`,
        `source state refreshed at: ${backfill.sourceStateRefreshedAt ?? "unavailable"}`,
        `candidate history points: ${backfill.candidateHistoryPoints ?? "unavailable"}`,
        `backfill hours: ${backfill.hours ?? "unavailable"}`,
        `reconstructed market snapshots: ${backfill.totalSnapshots ?? "unavailable"}`,
        `Postgres written: ${backfill.postgresWritten ? "yes" : "no"}`,
        ...(backfill.errorMessage ? [`error: ${backfill.errorMessage}`] : []),
      ],
      actionItems: ok ? [] : [
        "Run npm run cli -- data backfill --from <UTC> --to <UTC> --max-hours 25 --format json and inspect cached history coverage.",
      ],
    }),
  ];
}

function cacheFreshnessFromAudit(audit: DataAuditResult, generatedAt: string): PublicCacheFreshness {
  const generatedTime = new Date(generatedAt);
  const ageMinutes = marketStateAgeMinutes(
    { refreshedAt: audit.local.refreshedAt },
    Number.isNaN(generatedTime.getTime()) ? new Date() : generatedTime,
  );
  return buildCacheFreshness(true, ageMinutes);
}

function localCacheFreshnessCheck(freshness: PublicCacheFreshness): Phase1VerificationCheck {
  const status = freshness.status === "fresh" ? "pass" : freshness.status === "missing" ? "blocked" : "warning";
  return check(status, {
    id: "local_cache_freshness",
    label: "Local cache freshness",
    summary: freshness.summary,
    evidence: [
      `status: ${freshness.status}`,
      `age minutes: ${freshness.ageMinutes ?? "unknown"}`,
      `target max age minutes: ${freshness.targetMaxAgeMinutes}`,
      `stale by minutes: ${freshness.staleByMinutes ?? "none"}`,
    ],
    actionItems: freshness.actionItems,
  });
}

function fileCacheTempFilesCheck(files: Phase1FileCacheTempFileEvidence[] = []): Phase1VerificationCheck {
  const staleFiles = files.filter((file) => file.relativePath.trim());
  return check(staleFiles.length ? "warning" : "pass", {
    id: "file_cache_temp_files",
    label: "File cache temp files",
    summary: staleFiles.length
      ? `${staleFiles.length} stale file cache temp file(s) were found.`
      : "No stale file cache temp files were found.",
    evidence: staleFiles.length
      ? staleFiles.map((file) => `${file.relativePath}; bytes: ${file.bytes}; modified at: ${file.modifiedAt}`)
      : ["data/.*.tmp: none"],
    actionItems: staleFiles.length
      ? ["After confirming no refresh is running, inspect and remove stale data/.*.tmp files."]
      : [],
  });
}

function comparisonFor(audit: DataAuditResult, target: DatabaseTarget): RemoteDataComparison | null {
  return audit.databaseTargets?.[target]?.comparison ?? null;
}

function rowDeltaEvidence(label: string, value: number | null, direction: string | undefined): string {
  return `${label}: ${value ?? "unavailable"} (${direction ?? "unknown"})`;
}

function syncAuditCheck(target: DatabaseTarget, comparison: RemoteDataComparison | null): Phase1VerificationCheck {
  if (!comparison) {
    return check("blocked", {
      id: `${target}_sync_audit`,
      label: `${target === "remote" ? "Remote" : "Local"} sync audit`,
      summary: "No sync comparison was produced.",
      evidence: [],
      actionItems: [`Run npm run cli -- data audit --${target} --format json.`],
    });
  }
  const blockedStatuses = new Set(["not_configured", "unreachable", "schema_incomplete", "empty_remote"]);
  const status = comparison.status === "in_sync" ? "pass" : blockedStatuses.has(comparison.status) ? "blocked" : "warning";
  return check(status, {
    id: `${target}_sync_audit`,
    label: `${target === "remote" ? "Remote" : "Local"} sync audit`,
    summary: `Sync comparison status is ${comparison.status}.`,
    evidence: [
      `local latest snapshot hour: ${comparison.localLatestSnapshotHour ?? "none"}`,
      `warehouse latest snapshot hour: ${comparison.remoteLatestSnapshotHour ?? "none"}`,
      `latest snapshot hash matches: ${
        comparison.latestSnapshotHashMatches === null ? "unavailable" : comparison.latestSnapshotHashMatches ? "yes" : "no"
      }`,
      rowDeltaEvidence("market snapshot row delta", comparison.rowDeltas.marketSnapshots, comparison.rowDeltaDirections?.marketSnapshots),
      rowDeltaEvidence("exchange pair row delta", comparison.rowDeltas.exchangePairs, comparison.rowDeltaDirections?.exchangePairs),
      rowDeltaEvidence("item history row delta", comparison.rowDeltas.itemHistory, comparison.rowDeltaDirections?.itemHistory),
      rowDeltaEvidence("daily market stats row delta", comparison.rowDeltas.dailyMarketStats, comparison.rowDeltaDirections?.dailyMarketStats),
      rowDeltaEvidence("raw sample row delta", comparison.rowDeltas.rawSamples, comparison.rowDeltaDirections?.rawSamples),
      rowDeltaEvidence("source health row delta", comparison.rowDeltas.sourceHealth, comparison.rowDeltaDirections?.sourceHealth),
      `missing tables: ${comparison.missingTables.join(", ") || "none"}`,
      `warehouse audit notes: ${comparison.notes.join("; ") || "none"}`,
    ],
    actionItems: comparison.actionItems,
  });
}

function degradedSourceHandlingCheck(dryRun: IngestionDryRunSummary): Phase1VerificationCheck {
  const statuses = Object.values(dryRun.audit.sourceStatuses);
  const degraded = statuses.filter((status) => status === "degraded" || status === "down" || status === "disabled").length;
  const ok = dryRun.audit.marketSnapshots > 0 && dryRun.audit.rawSamples > 0 && dryRun.audit.sourceHealth > 0 && statuses.length > 0;
  return check(ok ? "pass" : "blocked", {
    id: "degraded_source_handling",
    label: "Degraded source handling",
    summary: degraded
      ? `Dry run remained usable with ${degraded} degraded/down/disabled source status row(s).`
      : "Dry run remained usable; no degraded source status rows were present.",
    evidence: [
      `source health rows: ${dryRun.audit.sourceHealth}`,
      ...Object.entries(dryRun.audit.sourceStatuses).map(([sourceId, status]) => `${sourceId}: ${status}`),
      ...boundedDryRunNoteEvidence(dryRun.notes),
    ],
    actionItems: ok ? [] : ["Inspect dry-run notes, source health rows, and source validation output for source fallback failures."],
  });
}

function routeEvidence(apiSurface: Phase1ApiSurfaceEvidence, requirement: Phase1ApiRouteRequirement): Phase1ApiRouteEvidence {
  return apiSurface.routes.find((route) => route.path === requirement.path) ?? {
    ...requirement,
    present: false,
    exportedMethods: [],
    detectedFormats: [],
    protected: false,
  };
}

function missingRouteFeatures(route: Phase1ApiRouteEvidence): string[] {
  const missingMethods = route.methods.filter((method) => !route.exportedMethods.includes(method));
  const missingFormats = route.formats.filter((format) => !route.detectedFormats.includes(format));
  return [
    ...missingMethods.map((method) => `${method} method`),
    ...missingFormats.map((format) => `${format} output`),
    route.requiresProtection && !route.protected ? "refresh protection" : null,
  ].filter((item): item is string => item !== null);
}

function webApiSurfaceContractCheck(apiSurface: Phase1ApiSurfaceEvidence): Phase1VerificationCheck {
  const routes = PHASE1_WEB_API_REQUIREMENTS.map((requirement) => routeEvidence(apiSurface, requirement));
  const missingRoutes = routes.filter((route) => !route.present);
  const incompleteRoutes = routes.filter((route) => route.present && missingRouteFeatures(route).length > 0);
  const ok = missingRoutes.length === 0 && incompleteRoutes.length === 0;

  return check(ok ? "pass" : "blocked", {
    id: "web_api_surface_contract",
    label: "Web API surface contract",
    summary: ok
      ? "Web API routes cover source health, ingestion, strategies, market assets/history, quant signals, backtests, and protected refresh."
      : "Web API routes are missing required Phase 1 API coverage.",
    evidence: routes.map((route) => [
      `${route.capability}: ${route.path}`,
      `route file: ${route.present ? route.routeFile : "missing"}`,
      `methods: ${route.exportedMethods.join(", ") || "none"} / required ${route.methods.join(", ")}`,
      `formats: ${route.detectedFormats.join(", ") || "none"} / required ${route.formats.join(", ")}`,
      route.requiresProtection ? `protected: ${route.protected ? "yes" : "no"}` : "protected: not required",
    ].join("; ")),
    actionItems: ok ? [] : [
      ...missingRoutes.map((route) => `Add ${route.capability} route at ${route.routeFile}.`),
      ...incompleteRoutes.map((route) => `Update ${route.routeFile} for ${missingRouteFeatures(route).join(", ")}.`),
    ],
  });
}

function cronActionItemsFromRequirements(cron: PublicCronReadiness, missingRequirements: string[]): string[] {
  const items = [
    missingRequirements.includes("CRON_SECRET or POE2ARB_REFRESH_SECRET")
      ? "Set CRON_SECRET or POE2ARB_REFRESH_SECRET in the Vercel production environment."
      : null,
    missingRequirements.includes(cron.databaseEnvVar)
      ? `Set ${cron.databaseEnvVar} in the Vercel production environment.`
      : null,
    missingRequirements.includes("reachable database connection")
      ? `Fix ${cron.databaseEnvVar} connectivity, credentials, or database allow-listing.`
      : null,
    missingRequirements.includes("applied database migrations")
      ? "Run npm run cli -- db migrate after verifying the production database connection."
      : null,
    missingRequirements.includes("Vercel Pro plan for hourly cron") || missingRequirements.includes("hourly production scheduler")
      ? "Upgrade the Vercel project for hourly Vercel Cron or keep the GitHub Actions hourly refresh configured."
      : null,
  ].filter((item): item is string => item !== null);

  return items.length ? items : ["No cron readiness action is required."];
}

function cronWithProductionEvidence(cron: PublicCronReadiness, productionSmoke?: ProductionSmokeReport): PublicCronReadiness {
  const ingestion = productionSmoke?.ingestion;
  if (!ingestion) {
    return cron;
  }

  const missingRequirements = ingestion.cronProductionReady === true || ingestion.cronMissingRequirements.length
    ? ingestion.cronMissingRequirements
    : cron.missingRequirements;
  const protectedByProduction = ingestion.cronProtected ?? cron.protected;
  const databaseConfigured = ingestion.databaseConfigured ?? cron.databaseConfigured;
  const databaseConnected = ingestion.databaseConnected ?? cron.databaseConnected;
  const migrationsPending = ingestion.migrationsPending ?? cron.migrationsPending;

  return {
    ...cron,
    status: missingRequirements.length === 0 ? "ready" : "blocked",
    protected: protectedByProduction,
    secretConfigured: protectedByProduction,
    databaseConfigured,
    databaseConnected,
    migrationsPending,
    productionReady: missingRequirements.length === 0,
    missingRequirements,
    actionItems: cronActionItemsFromRequirements(cron, missingRequirements),
    notes: [
      `Production cron evidence came from ${productionSmoke.baseUrl}/api/ingestion.`,
      protectedByProduction
        ? "Production /api/ingestion reports cron refresh is secret-protected."
        : "Production /api/ingestion does not report cron refresh protection.",
      databaseConfigured
        ? "Production cron refresh can attempt Postgres persistence."
        : `${cron.databaseEnvVar} is required before production cron can persist authoritative hourly snapshots.`,
      databaseConnected && migrationsPending === 0
        ? "Production database schema is ready for hourly ingestion."
        : "Run db migrate after the production database is configured and reachable.",
      cron.scheduleMatchesTarget
        ? "Vercel cron schedule matches the hourly ingestion target."
        : cron.fallbackScheduler.hourly
          ? "GitHub Actions hourly fallback covers refresh cadence while Vercel Cron is off target."
          : "No hourly production scheduler is configured.",
    ],
  };
}

function localSkippedCronReadiness(cron: PublicCronReadiness): PublicCronReadiness {
  return {
    ...cron,
    status: "skipped",
    productionReady: false,
    missingRequirements: [],
    actionItems: [],
    notes: [
      "Production cron readiness is skipped for local-only phase verification.",
      "Run phase verify without --local-only before production or Vercel deployment verification.",
    ],
  };
}

function refreshEndpointProtectionCheck(): Phase1VerificationCheck {
  const missingSecret = validateRefreshSecret({ configuredSecret: "phase1-secret" });
  const bearerSecret = validateRefreshSecret({ configuredSecret: "phase1-secret", authorization: "Bearer phase1-secret" });
  const headerSecret = validateRefreshSecret({ configuredSecret: "phase1-secret", headerSecret: "phase1-secret" });
  const querySecret = validateRefreshSecret({ configuredSecret: "phase1-secret", querySecret: "phase1-secret" });
  const productionWithoutSecret = validateRefreshSecret({ vercelEnv: "production" });
  const ok =
    !missingSecret.ok &&
    missingSecret.status === 401 &&
    bearerSecret.ok &&
    headerSecret.ok &&
    querySecret.ok &&
    !productionWithoutSecret.ok &&
    productionWithoutSecret.status === 503;

  return check(ok ? "pass" : "blocked", {
    id: "refresh_endpoint_protection",
    label: "Refresh endpoint protection",
    summary: ok ? "Refresh secret policy protects cron and manual refresh entrypoints." : "Refresh secret policy is incomplete.",
    evidence: [
      "protected routes: /api/cron/refresh, /api/refresh",
      `configured secret without credential: ${missingSecret.ok ? "allowed" : missingSecret.status}`,
      `Bearer credential accepted: ${bearerSecret.ok ? "yes" : "no"}`,
      `x-refresh-secret credential accepted: ${headerSecret.ok ? "yes" : "no"}`,
      `query secret credential accepted: ${querySecret.ok ? "yes" : "no"}`,
      `production without configured secret: ${productionWithoutSecret.ok ? "allowed" : productionWithoutSecret.status}`,
    ],
    actionItems: ok ? [] : ["Fix refresh secret validation before deploying refresh endpoints."],
  });
}

function cronReadinessCheck(cron: PublicCronReadiness): Phase1VerificationCheck {
  return check(cron.productionReady ? "pass" : "blocked", {
    id: "cron_readiness",
    label: "Protected hourly cron readiness",
    summary: cron.productionReady ? "Protected hourly cron is production ready." : "Protected hourly cron still has missing requirements.",
    evidence: [
      `route: ${cron.route}`,
      `schedule: ${cron.schedule}`,
      `target schedule: ${cron.targetSchedule}`,
      `fallback schedule: ${cron.fallbackScheduler.schedule}`,
      `missing requirements: ${cron.missingRequirements.join(", ") || "none"}`,
    ],
    actionItems: cron.actionItems,
  });
}

function yesNoUnknown(value: boolean | null | undefined): string {
  return value === null || value === undefined ? "unknown" : value ? "yes" : "no";
}

function deploymentEvidenceRequiredCheck(input: Phase1VerificationInput): Phase1VerificationCheck {
  const missingEvidence = [
    input.productionSmoke ? null : "production deployment smoke",
    input.deploymentEnvAudit ? null : "deployment environment audit",
  ].filter((item): item is string => item !== null);

  return check(missingEvidence.length ? "blocked" : "pass", {
    id: "deployment_evidence_required",
    label: "Deployment evidence required",
    summary: missingEvidence.length
      ? "Full Phase 1 verification is missing required production deployment evidence."
      : "Full Phase 1 verification includes production smoke and deployment environment evidence.",
    evidence: [`missing evidence: ${missingEvidence.join(", ") || "none"}`],
    actionItems: missingEvidence.length
      ? ["Run phase verify with --production-url or POT_PRODUCTION_URL and --include-env before treating full Phase 1 as ready."]
      : [],
  });
}

function productionDeploymentSmokeCheck(productionSmoke?: ProductionSmokeReport): Phase1VerificationCheck[] {
  if (!productionSmoke) {
    return [];
  }
  const failedEndpoints = productionSmoke.endpoints.filter((endpoint) => !endpoint.ok);
  const failedEndpointEvidence = failedEndpoints.slice(0, 6).map((endpoint) => {
    const detail = endpoint.errorMessage
      ? `error: ${endpoint.errorMessage}`
      : endpoint.bodyPreview
        ? `body: ${endpoint.bodyPreview}`
        : `content-type: ${endpoint.contentType ?? "n/a"}`;
    return `failed endpoint: ${endpoint.method} ${endpoint.path} expected ${endpoint.expectedStatus}, actual ${endpoint.status ?? "error"}, ${detail}`;
  });
  const status: Phase1VerificationStatus = !productionSmoke.endpointOk
    ? "blocked"
    : productionSmoke.phase1Ready
      ? "pass"
      : "blocked";
  const productionActionItems = productionSmoke.ingestion?.actionItems ?? [];
  const blockerActionItems = productionSmoke.phase1Blockers.map((blocker) => `Resolve production blocker: ${blocker}`);
  return [
    check(status, {
      id: "production_deployment_smoke",
      label: "Production deployment smoke",
      summary: !productionSmoke.endpointOk
        ? "Production deployment smoke endpoints did not all respond with expected statuses."
        : productionSmoke.phase1Ready
          ? "Production deployment smoke endpoints responded with expected statuses and Phase 1 is production ready."
          : "Production deployment smoke endpoints responded with expected statuses, but Phase 1 still has production blockers.",
      evidence: [
        `url: ${productionSmoke.baseUrl}`,
        `endpoint ok: ${productionSmoke.endpointOk ? "yes" : "no"}`,
        `phase 1 ready: ${productionSmoke.phase1Ready ? "yes" : "no"}`,
        `cron protected: ${yesNoUnknown(productionSmoke.ingestion?.cronProtected)}`,
        `database configured: ${yesNoUnknown(productionSmoke.ingestion?.databaseConfigured)}`,
        `remote sync: ${productionSmoke.ingestion?.remoteSyncStatus ?? "unknown"}`,
        `phase 1 blockers: ${productionSmoke.phase1Blockers.join(", ") || "none"}`,
        ...(failedEndpoints.length ? [`failed endpoint count: ${failedEndpoints.length}`, ...failedEndpointEvidence] : []),
      ],
      actionItems: productionSmoke.endpointOk
        ? productionActionItems.length ? productionActionItems : blockerActionItems
        : ["Fix production endpoint smoke failures before relying on production ingestion evidence."],
    }),
  ];
}

function githubActionsSchedulerCheck(schedulerAudit?: GithubActionsSchedulerAudit): Phase1VerificationCheck[] {
  if (!schedulerAudit) {
    return [check("blocked", {
      id: "github_actions_scheduler",
      label: "GitHub Actions scheduler",
      summary: "Full Phase 1 verification is missing GitHub Actions scheduler evidence.",
      evidence: ["scheduler evidence: missing"],
      actionItems: ["Run phase verify with --include-scheduler before treating full Phase 1 as ready."],
    })];
  }
  const schedulerFresh = schedulerAudit.status === "fresh" &&
    schedulerAudit.latestSuccessfulRun !== null &&
    schedulerAudit.lastSuccessAgeMinutes !== null &&
    schedulerAudit.lastSuccessAgeMinutes <= schedulerAudit.targetMaxAgeMinutes;
  const status: Phase1VerificationStatus = schedulerFresh
    ? "pass"
    : schedulerAudit.status === "missing" || !schedulerAudit.latestSuccessfulRun
      ? "blocked"
      : "warning";
  const actionItems = schedulerFresh || schedulerAudit.actionItems.length
    ? schedulerAudit.actionItems
    : [
        "Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.",
        "Use gh run list -R owner/name --workflow refresh-market-cache.yml --limit 8 to inspect scheduler history.",
      ];

  return [
    check(status, {
      id: "github_actions_scheduler",
      label: "GitHub Actions scheduler",
      summary: schedulerFresh
        ? "GitHub Actions hourly refresh fallback has recent successful run evidence."
        : schedulerAudit.status === "missing"
          ? "GitHub Actions hourly refresh fallback has no successful run evidence."
          : "GitHub Actions hourly refresh fallback needs attention.",
      evidence: [
        `repo: ${schedulerAudit.repo ?? "unknown"}`,
        `workflow: ${schedulerAudit.workflow}`,
        `status: ${schedulerAudit.status}`,
        `target max age minutes: ${schedulerAudit.targetMaxAgeMinutes}`,
        `last success age minutes: ${schedulerAudit.lastSuccessAgeMinutes ?? "unknown"}`,
        `latest run id: ${schedulerAudit.latestRun?.databaseId ?? "none"}`,
        `latest run status: ${schedulerAudit.latestRun ? `${schedulerAudit.latestRun.status}/${schedulerAudit.latestRun.conclusion ?? "none"}` : "none"}`,
        `latest run url: ${schedulerAudit.latestRun?.url ?? "none"}`,
        `latest successful run id: ${schedulerAudit.latestSuccessfulRun?.databaseId ?? "none"}`,
        `latest successful run url: ${schedulerAudit.latestSuccessfulRun?.url ?? "none"}`,
        schedulerAudit.latestFailureDiagnosis ? `latest failure category: ${schedulerAudit.latestFailureDiagnosis.category}` : null,
        schedulerAudit.latestFailureDiagnosis ? `latest failure summary: ${schedulerAudit.latestFailureDiagnosis.summary}` : null,
        ...(schedulerAudit.latestFailureDiagnosis?.evidence.map((item, index) => `latest failure evidence ${index + 1}: ${item}`) ?? []),
        schedulerAudit.errorMessage ? `error: ${schedulerAudit.errorMessage}` : null,
      ].filter((item): item is string => item !== null),
      actionItems,
    }),
  ];
}

function deploymentEnvAuditCheck(envAudit?: DeploymentEnvAudit): Phase1VerificationCheck[] {
  if (!envAudit) {
    return [];
  }
  const status: Phase1VerificationStatus = envAudit.ok ? "pass" : "blocked";

  return [
    check(status, {
      id: "deployment_env_audit",
      label: "Deployment environment audit",
      summary: envAudit.ok
        ? "Deployment environment audit found the required production runtime and scheduler configuration."
        : "Deployment environment audit found missing production runtime or scheduler configuration.",
      evidence: [
        `url: ${envAudit.baseUrl}`,
        `blockers: ${envAudit.blockers.join(", ") || "none"}`,
        `vercel project linked: ${envAudit.vercel.project.linked ? "yes" : "no"}`,
        `vercel project id: ${envAudit.vercel.project.projectId ?? "none"}`,
        `vercel org id: ${envAudit.vercel.project.orgId ?? "none"}`,
        `vercel project name: ${envAudit.vercel.project.projectName ?? "none"}`,
        `vercel project missing requirements: ${envAudit.vercel.project.missingRequirements.join(", ") || "none"}`,
        `vercel cron route: ${envAudit.vercel.cron.route}`,
        `vercel cron configured: ${envAudit.vercel.cron.configured ? "yes" : "no"}`,
        `vercel cron schedule: ${envAudit.vercel.cron.schedule ?? "none"}`,
        `vercel cron target schedule: ${envAudit.vercel.cron.targetSchedule}`,
        `vercel cron schedule matches target: ${envAudit.vercel.cron.scheduleMatchesTarget ? "yes" : "no"}`,
        `vercel cron missing requirements: ${envAudit.vercel.cron.missingRequirements.join(", ") || "none"}`,
        `vercel project live: ${envAudit.vercel.deployment.projectLive === null ? "unverified" : envAudit.vercel.deployment.projectLive ? "yes" : "no"}`,
        `vercel latest deployment id: ${envAudit.vercel.deployment.latestDeploymentId ?? "unavailable"}`,
        `vercel latest deployment state: ${envAudit.vercel.deployment.latestDeploymentState ?? "unavailable"}`,
        `vercel latest deployment target: ${envAudit.vercel.deployment.latestDeploymentTarget ?? "unavailable"}`,
        `vercel latest deployment git sha: ${envAudit.vercel.deployment.latestDeploymentCommitSha ?? "unavailable"}`,
        `vercel latest deployment git ref: ${envAudit.vercel.deployment.latestDeploymentCommitRef ?? "unavailable"}`,
        `vercel latest deployment git sha in sync: ${
          envAudit.vercel.deployment.inSync === null ? "unverified" : envAudit.vercel.deployment.inSync ? "yes" : "no"
        }`,
        `vercel latest deployment missing requirements: ${envAudit.vercel.deployment.missingRequirements.join(", ") || "none"}`,
        `deployment expected git sha: ${envAudit.production.deployment.expectedCommitSha ?? "unverified"}`,
        `deployment observed git sha: ${envAudit.production.deployment.observedCommitSha ?? "unavailable"}`,
        `deployment observed git ref: ${envAudit.production.deployment.observedCommitRef ?? "unavailable"}`,
        `deployment git sha in sync: ${
          envAudit.production.deployment.inSync === null ? "unverified" : envAudit.production.deployment.inSync ? "yes" : "no"
        }`,
        `deployment missing requirements: ${envAudit.production.deployment.missingRequirements.join(", ") || "none"}`,
        `database configured: ${envAudit.production.database.configured === null ? "unknown" : envAudit.production.database.configured ? "yes" : "no"}`,
        `database connected: ${envAudit.production.database.connected === null ? "unknown" : envAudit.production.database.connected ? "yes" : "no"}`,
        `migrations pending: ${envAudit.production.database.migrationsPending ?? "unknown"}`,
        `cron protected: ${envAudit.production.cron.protected === null ? "unknown" : envAudit.production.cron.protected ? "yes" : "no"}`,
        `github repo: ${envAudit.github.repo ?? "unknown"}`,
        `github required secrets: ${envAudit.github.requiredSecrets.join(", ") || "none"}`,
        `github present secrets: ${envAudit.github.secrets.join(", ") || "none"}`,
        `github missing required secrets: ${envAudit.github.missingRequiredSecrets.join(", ") || "none"}`,
        `github required variables: ${envAudit.github.requiredVariables.join(", ") || "none"}`,
        `github present variables: ${envAudit.github.variables.join(", ") || "none"}`,
        `github missing required variables: ${envAudit.github.missingRequiredVariables.join(", ") || "none"}`,
        `github missing recommended variables: ${envAudit.github.missingRecommendedVariables.join(", ") || "none"}`,
        `github deploy workflow latest run id: ${envAudit.github.latestDeployRun?.databaseId ?? "none"}`,
        `github deploy workflow latest run status: ${envAudit.github.latestDeployRun ? `${envAudit.github.latestDeployRun.status}/${envAudit.github.latestDeployRun.conclusion ?? "none"}` : "none"}`,
        `github deploy workflow latest run head sha: ${envAudit.github.latestDeployRun?.headSha ?? "none"}`,
        `github deploy workflow latest run url: ${envAudit.github.latestDeployRun?.url ?? "none"}`,
        envAudit.github.latestDeployFailureDiagnosis ? `github deploy workflow failure category: ${envAudit.github.latestDeployFailureDiagnosis.category}` : null,
        envAudit.github.latestDeployFailureDiagnosis ? `github deploy workflow failure summary: ${envAudit.github.latestDeployFailureDiagnosis.summary}` : null,
        ...(envAudit.github.latestDeployFailureDiagnosis?.evidence.map((item, index) => `github deploy workflow failure evidence ${index + 1}: ${item}`) ?? []),
        envAudit.github.scheduler ? `github scheduler workflow: ${envAudit.github.scheduler.workflow}` : null,
        envAudit.github.scheduler ? `github scheduler status: ${envAudit.github.scheduler.status}` : null,
        envAudit.github.scheduler ? `github scheduler latest run id: ${envAudit.github.scheduler.latestRun?.databaseId ?? "none"}` : null,
        envAudit.github.scheduler ? `github scheduler latest run status: ${envAudit.github.scheduler.latestRun ? `${envAudit.github.scheduler.latestRun.status}/${envAudit.github.scheduler.latestRun.conclusion ?? "none"}` : "none"}` : null,
        envAudit.github.scheduler ? `github scheduler latest run url: ${envAudit.github.scheduler.latestRun?.url ?? "none"}` : null,
        envAudit.github.scheduler?.latestFailureDiagnosis ? `github scheduler failure category: ${envAudit.github.scheduler.latestFailureDiagnosis.category}` : null,
        envAudit.github.scheduler?.latestFailureDiagnosis ? `github scheduler failure summary: ${envAudit.github.scheduler.latestFailureDiagnosis.summary}` : null,
        ...(envAudit.github.scheduler?.latestFailureDiagnosis?.evidence.map((item, index) => `github scheduler failure evidence ${index + 1}: ${item}`) ?? []),
      ].filter((item): item is string => item !== null),
      actionItems: [
        ...envAudit.vercel.project.actionItems,
        ...envAudit.vercel.cron.actionItems,
        ...envAudit.vercel.deployment.actionItems,
        ...envAudit.production.actionItems,
        ...envAudit.github.actionItems,
      ],
    }),
  ];
}

function unitTestCommand(scope: Phase1VerificationScope): string {
  return scope === "local"
    ? "npm run cli -- phase verify --local-only --refresh-cache --format markdown"
    : "npm run cli -- phase verify --refresh-cache --include-unit-tests --format markdown";
}

function checkpointDocsCheck(evidence?: Phase1CheckpointDocsEvidence): Phase1VerificationCheck[] {
  if (!evidence) {
    return [];
  }
  if (evidence.errorMessage) {
    return [check("warning", {
      id: "checkpoint_docs_coverage",
      label: "Checkpoint document coverage",
      summary: "Checkpoint document coverage could not be verified.",
      evidence: [
        `phase tags: ${evidence.tags.length}`,
        `checkpoint docs total: ${evidence.docs.length}`,
        `missing docs: ${evidence.missingDocs.join(", ") || "unverified"}`,
        `error: ${evidence.errorMessage}`,
      ],
      actionItems: ["Rerun phase verify from a Git checkout so phase tags can be compared with docs/checkpoints/*.md."],
    })];
  }
  const missingDocPaths = evidence.missingDocs.map((tag) => `docs/checkpoints/${tag}.md`);
  const coveredTagCount = evidence.tags.length - evidence.missingDocs.length;
  return [check(evidence.missingDocs.length === 0 ? "pass" : "blocked", {
    id: "checkpoint_docs_coverage",
    label: "Checkpoint document coverage",
    summary: evidence.missingDocs.length === 0
      ? "Every phase tag has a matching checkpoint document."
      : "Some phase tags are missing checkpoint documents.",
    evidence: [
      `phase tags: ${evidence.tags.length}`,
      `covered phase tags: ${coveredTagCount}/${evidence.tags.length}`,
      `checkpoint docs total: ${evidence.docs.length}`,
      `missing docs: ${missingDocPaths.join(", ") || "none"}`,
      `recent tags: ${evidence.tags.slice(-8).join(", ") || "none"}`,
    ],
    actionItems: missingDocPaths.map((path) => `Add ${path} before checkpointing or pushing the tag.`),
  })];
}

function unitTestEvidenceCheck(scope: Phase1VerificationScope, evidence?: Phase1UnitTestEvidence): Phase1VerificationCheck {
  if (evidence) {
    const testFiles = evidence.testFiles ?? [];
    const coverageNotes = evidence.coverageNotes ?? [];
    return check(evidence.passed ? "pass" : "blocked", {
      id: "idempotent_upsert_test",
      label: "Bounded Phase 1 unit suite",
      summary: evidence.passed ? "Bounded Phase 1 unit tests passed." : "Bounded Phase 1 unit tests failed.",
      evidence: [
        `command: ${evidence.command}`,
        `exit code: ${evidence.exitCode ?? "unavailable"}`,
        `test files: ${testFiles.join(", ") || "unavailable"}`,
        ...evidence.summary,
        ...coverageNotes.map((note) => `coverage: ${note}`),
      ],
      actionItems: evidence.passed ? [] : ["Fix the failing bounded Phase 1 unit tests before checkpointing Phase 1 changes."],
    });
  }
  const summary = scope === "local"
    ? "This local report did not receive unit evidence; run local-only verification to execute the bounded unit suite automatically."
    : "This report did not execute the unit suite; run with --include-unit-tests to prove source, refresh, idempotent upsert, strategy, sync, and CLI coverage.";
  return check(scope === "local" ? "warning" : "blocked", {
    id: "idempotent_upsert_test",
    label: "Bounded Phase 1 unit suite",
    summary,
    evidence: PHASE1_UNIT_COVERAGE_NOTES,
    actionItems: [`Run ${unitTestCommand(scope)} before checkpointing ${scope === "local" ? "local " : ""}Phase 1 changes.`],
  });
}

export function buildPhase1VerificationReport(input: Phase1VerificationInput): Phase1VerificationReport {
  const scope = input.scope ?? "full";
  const cacheFreshness = cacheFreshnessFromAudit(input.audit, input.generatedAt);
  const productionCron = cronWithProductionEvidence(input.cron, input.productionSmoke);
  const cron = scope === "local" ? localSkippedCronReadiness(input.cron) : productionCron;
  const apiSurface = input.apiSurface ?? buildPhase1ApiSurfaceEvidence();
  const baseChecks = [
    sourceValidationCheck(input.sourceHealth),
    ingestionDryRunCheck(input.ingestionDryRun),
    migrationDryRunCheck("local", input.migrationDryRuns.local),
    migrationSchemaContractCheck(input.migrationDryRuns.local),
    marketPersistenceContractCheck(input.migrationDryRuns.local),
    historyPersistenceContractCheck(input.migrationDryRuns.local),
    strategyResearchContractCheck(input.migrationDryRuns.local),
    quantBacktestContractCheck(input.migrationDryRuns.local),
    assetIdentityContractCheck(input.migrationDryRuns.local),
    ingestionRunAuditContractCheck(input.migrationDryRuns.local),
    sourceObservabilityContractCheck(input.migrationDryRuns.local),
    ...localAuditChecks(input.ingestionDryRun),
    ...marketScopeCoverageCheck(input.marketScope),
    ...assetCoverageCheck(input.assetCoverage),
    ...sourceComparisonCoverageCheck(input.sourceComparison),
    ...activeCacheRefreshCheck(input.cacheRefresh, input.generatedAt),
    ...localPostgresSetupCheck(input.localSetup),
    ...localRuntimeReadinessCheck(input.localRuntime),
    ...backfillPreviewCheck(input.backfillPreview),
    ...checkpointDocsCheck(input.checkpointDocs),
    localCacheFreshnessCheck(cacheFreshness),
    fileCacheTempFilesCheck(input.fileCacheTempFiles),
    syncAuditCheck("local", comparisonFor(input.audit, "local")),
    degradedSourceHandlingCheck(input.ingestionDryRun),
    webApiSurfaceContractCheck(apiSurface),
    refreshEndpointProtectionCheck(),
    unitTestEvidenceCheck("local", input.unitTestEvidence),
  ];
  const checks = scope === "local" ? baseChecks : [
    sourceValidationCheck(input.sourceHealth),
    ingestionDryRunCheck(input.ingestionDryRun),
    migrationDryRunCheck("remote", input.migrationDryRuns.remote),
    migrationDryRunCheck("local", input.migrationDryRuns.local),
    migrationSchemaContractCheck(input.migrationDryRuns.remote),
    marketPersistenceContractCheck(input.migrationDryRuns.remote),
    historyPersistenceContractCheck(input.migrationDryRuns.remote),
    strategyResearchContractCheck(input.migrationDryRuns.remote),
    quantBacktestContractCheck(input.migrationDryRuns.remote),
    assetIdentityContractCheck(input.migrationDryRuns.remote),
    ingestionRunAuditContractCheck(input.migrationDryRuns.remote),
    sourceObservabilityContractCheck(input.migrationDryRuns.remote),
    ...localAuditChecks(input.ingestionDryRun),
    ...marketScopeCoverageCheck(input.marketScope),
    ...assetCoverageCheck(input.assetCoverage),
    ...sourceComparisonCoverageCheck(input.sourceComparison),
    ...activeCacheRefreshCheck(input.cacheRefresh, input.generatedAt),
    ...localPostgresSetupCheck(input.localSetup),
    ...localRuntimeReadinessCheck(input.localRuntime),
    ...backfillPreviewCheck(input.backfillPreview),
    ...checkpointDocsCheck(input.checkpointDocs),
    localCacheFreshnessCheck(cacheFreshness),
    fileCacheTempFilesCheck(input.fileCacheTempFiles),
    syncAuditCheck("remote", comparisonFor(input.audit, "remote")),
    syncAuditCheck("local", comparisonFor(input.audit, "local")),
    degradedSourceHandlingCheck(input.ingestionDryRun),
    webApiSurfaceContractCheck(apiSurface),
    refreshEndpointProtectionCheck(),
    deploymentEvidenceRequiredCheck(input),
    ...productionDeploymentSmokeCheck(input.productionSmoke),
    ...githubActionsSchedulerCheck(input.schedulerAudit),
    ...deploymentEnvAuditCheck(input.deploymentEnvAudit),
    cronReadinessCheck(cron),
    unitTestEvidenceCheck("full", input.unitTestEvidence),
  ];
  const summary = {
    pass: checks.filter((item) => item.status === "pass").length,
    warning: checks.filter((item) => item.status === "warning").length,
    blocked: checks.filter((item) => item.status === "blocked").length,
  };
  const cronReadinessNote = cron.productionReady
    ? "Protected hourly cron readiness is satisfied."
    : `Protected hourly cron readiness is blocked by: ${cron.missingRequirements.join(", ") || "unavailable production evidence"}.`;

  return {
    generatedAt: input.generatedAt,
    league: input.ingestionDryRun.league,
    realm: input.ingestionDryRun.realm,
    scope,
    ok: summary.blocked === 0,
    summary,
    checks,
    sourceHealth: input.sourceHealth,
    ingestionDryRun: input.ingestionDryRun,
    migrationDryRuns: input.migrationDryRuns,
    unitTestEvidence: input.unitTestEvidence,
    cacheRefresh: input.cacheRefresh,
    checkpointDocs: input.checkpointDocs,
    backfillPreview: input.backfillPreview,
    marketScope: input.marketScope,
    assetCoverage: input.assetCoverage,
    sourceComparison: input.sourceComparison,
    localSetup: input.localSetup,
    localRuntime: input.localRuntime,
    fileCacheTempFiles: input.fileCacheTempFiles ?? [],
    audit: input.audit,
    cacheFreshness,
    cron,
    productionSmoke: input.productionSmoke,
    schedulerAudit: input.schedulerAudit,
    deploymentEnvAudit: input.deploymentEnvAudit,
    apiSurface,
    notes: [
      input.cacheRefresh
        ? "This report refreshed active cache storage before audit; it still did not write Postgres rows."
        : "This report is read-only: it validates live/source state, dry-run ingestion, migration plans, and warehouse audits without writing cache or Postgres rows.",
      ...(scope === "local"
        ? [
            "This report is scoped to local/cache and local warehouse checks; remote warehouse, production deployment, scheduler, deployment environment, and protected cron readiness checks were skipped.",
            "Run phase verify without --local-only before production or Vercel deployment verification.",
          ]
        : [
            input.productionSmoke
              ? `Production deployment evidence was read from ${input.productionSmoke.baseUrl}.`
              : "Pass --production-url, POT_PRODUCTION_URL, or REFRESH_URL to include production deployment evidence.",
            input.schedulerAudit
              ? `GitHub Actions scheduler evidence was read for ${input.schedulerAudit.repo ?? "unknown repo"} ${input.schedulerAudit.workflow}.`
              : "Pass --include-scheduler to include GitHub Actions scheduler recency evidence.",
            input.deploymentEnvAudit
              ? `Deployment environment evidence was read from ${input.deploymentEnvAudit.baseUrl} and GitHub repository ${input.deploymentEnvAudit.github.repo ?? "unknown"}.`
              : "Pass --include-env to include Vercel/GitHub deployment environment configuration evidence; add --production-url, POT_PRODUCTION_URL, or REFRESH_URL to fetch production runtime evidence.",
            cronReadinessNote,
          ]),
    ],
  };
}

export function phase1VerificationMarkdown(report: Phase1VerificationReport): string {
  const checkLines = report.checks.flatMap((item) => [
    "",
    `## ${item.label}`,
    "",
    `- id: ${item.id}`,
    `- status: ${item.status}`,
    `- summary: ${item.summary}`,
    "",
    "### Evidence",
    ...(item.evidence.length ? item.evidence.map((entry) => `- ${entry}`) : ["- none"]),
    "",
    "### Action Items",
    ...(item.actionItems.length ? item.actionItems.map((entry) => `- ${entry}`) : ["- none"]),
  ]);

  return [
    "# Phase 1 Verification",
    "",
    `- generated at: ${report.generatedAt}`,
    `- league: ${report.league}`,
    `- realm: ${report.realm}`,
    `- scope: ${report.scope}`,
    `- ok: ${report.ok ? "yes" : "no"}`,
    `- passed: ${report.summary.pass}`,
    `- warnings: ${report.summary.warning}`,
    `- blocked: ${report.summary.blocked}`,
    "",
    "## Notes",
    ...report.notes.map((note) => `- ${note}`),
    ...checkLines,
  ].join("\n");
}

const PHASE1_VERIFICATION_MANUAL_BOUNDARY = "research-only; does not execute trades, clicks, orders, or game input";

function phase1VerificationCsvText(value: unknown): string {
  const text = String(value ?? "");
  const withoutUrls = text.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  return withoutUrls.replace(/((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi, "$1[redacted]");
}

function phase1VerificationCsvCell(value: unknown): string {
  const text = phase1VerificationCsvText(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function phase1VerificationCsvList(values: string[]): string {
  return values.map(phase1VerificationCsvText).join("; ");
}

export function phase1VerificationCsv(report: Phase1VerificationReport): string {
  const header = [
    "row_type",
    "id",
    "label",
    "status",
    "summary",
    "evidence",
    "action_items",
    "generated_at",
    "league",
    "realm",
    "scope",
    "ok",
    "pass",
    "warning",
    "blocked",
    "notes",
    "manual_boundary",
  ];
  const common = [
    report.generatedAt,
    report.league,
    report.realm,
    report.scope,
    report.ok ? "yes" : "no",
    report.summary.pass,
    report.summary.warning,
    report.summary.blocked,
  ];
  const summaryRow = [
    "summary",
    "phase_1_verification",
    "Phase 1 Verification",
    report.ok ? "pass" : "blocked",
    `pass=${report.summary.pass}; warning=${report.summary.warning}; blocked=${report.summary.blocked}`,
    "",
    "",
    ...common,
    phase1VerificationCsvList(report.notes),
    PHASE1_VERIFICATION_MANUAL_BOUNDARY,
  ];
  const noteRows = report.notes.map((note, index) => [
    "note",
    `note_${index + 1}`,
    "Notes",
    "",
    note,
    "",
    "",
    ...common,
    "",
    PHASE1_VERIFICATION_MANUAL_BOUNDARY,
  ]);
  const checkRows = report.checks.map((item) => [
    "check",
    item.id,
    item.label,
    item.status,
    item.summary,
    phase1VerificationCsvList(item.evidence),
    phase1VerificationCsvList(item.actionItems),
    ...common,
    "",
    PHASE1_VERIFICATION_MANUAL_BOUNDARY,
  ]);
  return [header, summaryRow, ...noteRows, ...checkRows]
    .map((row) => row.map(phase1VerificationCsvCell).join(","))
    .join("\n");
}
