import { auditLocalMarketState, compareLocalToDatabase, type LocalMarketAudit, type RemoteDataComparison } from "@/lib/db/audit";
import { getDatabaseStatus, type DatabaseStatus } from "@/lib/db/migrations";
import { DEFAULT_REFRESH_COOLDOWN_MINUTES, marketStateAgeMinutes } from "@/lib/refresh/marketCache";
import { loadLatestBacktest, loadLatestStrategies, loadMarketState } from "@/lib/storage";
import type { BacktestResult, MarketState, Strategy } from "@/lib/types";

export const CRON_REFRESH_PATH = "/api/cron/refresh" as const;
export const CRON_REFRESH_TARGET_SCHEDULE: string = "0 * * * *";
export const CRON_REFRESH_SCHEDULE: string = "0 * * * *";
export const GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH: string = ".github/workflows/refresh-market-cache.yml";
export const GITHUB_ACTIONS_REFRESH_SCHEDULE: string = "7 * * * *";
export const INGESTION_CACHE_TARGET_MAX_AGE_MINUTES = DEFAULT_REFRESH_COOLDOWN_MINUTES;

export type PublicDatabaseStatus = {
  configured: boolean;
  connected: boolean;
  migrationsApplied: number;
  migrationsPending: number;
  overview: DatabaseStatus["overview"];
  errorMessage?: string;
};

export type PublicCronReadiness = {
  status?: "ready" | "blocked" | "skipped";
  route: typeof CRON_REFRESH_PATH;
  schedule: string;
  targetSchedule: string;
  scheduleMatchesTarget: boolean;
  fallbackScheduler: {
    provider: "github_actions";
    workflowPath: string;
    schedule: string;
    hourly: boolean;
    route: typeof CRON_REFRESH_PATH;
    persistRequired: boolean;
    requiredSecrets: ["CRON_SECRET", "REFRESH_URL"];
    notes: string[];
  };
  protected: boolean;
  secretConfigured: boolean;
  secretEnvVars: ["CRON_SECRET", "POE2ARB_REFRESH_SECRET"];
  databaseEnvVar: string;
  databaseConfigured: boolean;
  databaseConnected: boolean;
  migrationsPending: number;
  productionReady: boolean;
  missingRequirements: string[];
  actionItems: string[];
  notes: string[];
};

export type PublicCacheFreshness = {
  status: "fresh" | "stale" | "missing" | "unknown";
  targetMaxAgeMinutes: number;
  ageMinutes: number | null;
  staleByMinutes: number | null;
  summary: string;
  actionItems: string[];
};

export type PublicDeploymentStatus = {
  provider: "vercel" | "local";
  environment: string | null;
  url: string | null;
  commitSha: string | null;
  commitRef: string | null;
};

export type IngestionStatus = {
  ok: true;
  deployment: PublicDeploymentStatus;
  cache: {
    available: boolean;
    ageMinutes: number | null;
    freshness: PublicCacheFreshness;
    audit: LocalMarketAudit | null;
  };
  strategies: {
    latestCount: number;
  };
  backtest: {
    available: boolean;
    tradeCount: number;
  };
  database: PublicDatabaseStatus;
  databaseTargets: {
    remote: PublicDatabaseStatus;
    local: PublicDatabaseStatus;
  };
  cron: PublicCronReadiness;
  sync: RemoteDataComparison | null;
  syncTargets: {
    remote: RemoteDataComparison | null;
    local: RemoteDataComparison | null;
  };
  commands: string[];
  manualOnly: true;
};

type MaybePromise<T> = T | Promise<T>;

export type IngestionStatusInput = {
  cacheState?: MaybePromise<MarketState | null>;
  latestStrategies?: MaybePromise<Strategy[] | null>;
  latestBacktest?: MaybePromise<BacktestResult | null>;
  deploymentEnv?: Record<string, string | undefined>;
};

export function buildDeploymentStatus(env: Record<string, string | undefined> = process.env): PublicDeploymentStatus {
  return {
    provider: env.VERCEL === "1" ? "vercel" : "local",
    environment: env.VERCEL_ENV?.trim() || null,
    url: env.VERCEL_URL?.trim() || null,
    commitSha: env.VERCEL_GIT_COMMIT_SHA?.trim() || null,
    commitRef: env.VERCEL_GIT_COMMIT_REF?.trim() || null,
  };
}

export function toPublicDatabaseStatus(status: DatabaseStatus): PublicDatabaseStatus {
  return {
    configured: status.configured,
    connected: status.connected,
    migrationsApplied: status.migrations.filter((migration) => migration.applied).length,
    migrationsPending: status.migrations.filter((migration) => !migration.applied).length,
    overview: status.overview,
    errorMessage: status.errorMessage ? "Database status unavailable." : undefined,
  };
}

export function buildCacheFreshness(
  available: boolean,
  ageMinutes: number | null,
  targetMaxAgeMinutes = INGESTION_CACHE_TARGET_MAX_AGE_MINUTES,
): PublicCacheFreshness {
  if (!available) {
    return {
      status: "missing",
      targetMaxAgeMinutes,
      ageMinutes: null,
      staleByMinutes: null,
      summary: "No local market cache is available.",
      actionItems: [
        "Run npm run cli -- data refresh or npm run cli -- phase verify --refresh-cache to rebuild the local market cache.",
        "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
      ],
    };
  }

  if (ageMinutes === null) {
    return {
      status: "unknown",
      targetMaxAgeMinutes,
      ageMinutes: null,
      staleByMinutes: null,
      summary: "Market cache age could not be calculated from the stored refreshedAt timestamp.",
      actionItems: [
        "Run npm run cli -- data refresh to rebuild the local market cache with a valid timestamp.",
      ],
    };
  }

  if (ageMinutes < targetMaxAgeMinutes) {
    return {
      status: "fresh",
      targetMaxAgeMinutes,
      ageMinutes,
      staleByMinutes: null,
      summary: "Market cache is within the near-hourly freshness target.",
      actionItems: [],
    };
  }

  return {
    status: "stale",
    targetMaxAgeMinutes,
    ageMinutes,
    staleByMinutes: Math.max(0, ageMinutes - targetMaxAgeMinutes),
    summary: "Market cache exceeds the near-hourly freshness target.",
    actionItems: [
      "Run npm run cli -- data refresh or npm run cli -- phase verify --refresh-cache to rebuild the local market cache, or verify the protected cron/GitHub Actions refresh path.",
      "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
    ],
  };
}

export function cronSecretConfigured(): boolean {
  return Boolean(process.env.CRON_SECRET || process.env.POE2ARB_REFRESH_SECRET);
}

function scheduleIsHourly(schedule: string): boolean {
  return /^\S+\s+\*\s+\*\s+\*\s+\*$/.test(schedule);
}

function buildCronActionItems(options: {
  secretConfigured: boolean;
  database: DatabaseStatus;
  migrationsPending: number;
  hourlySchedulerReady: boolean;
}): string[] {
  const items = [
    options.secretConfigured ? null : "Set CRON_SECRET or POE2ARB_REFRESH_SECRET in the Vercel production environment.",
    options.database.configured ? null : `Set ${options.database.envVar} in the Vercel production environment.`,
    options.database.configured && !options.database.connected
      ? `Fix ${options.database.envVar} connectivity, credentials, or database allow-listing.`
      : null,
    options.database.connected && options.migrationsPending > 0
      ? "Run npm run cli -- db migrate after verifying the production database connection."
      : null,
    options.hourlySchedulerReady
      ? null
      : "Upgrade the Vercel project for hourly Vercel Cron or keep the GitHub Actions hourly refresh configured.",
  ].filter((item): item is string => item !== null);

  return items.length ? items : ["No cron readiness action is required."];
}

export function buildCronReadiness(database: DatabaseStatus): PublicCronReadiness {
  const secretConfigured = cronSecretConfigured();
  const migrationsPending = database.migrations.filter((migration) => !migration.applied).length;
  const scheduleMatchesTarget = CRON_REFRESH_SCHEDULE === CRON_REFRESH_TARGET_SCHEDULE;
  const fallbackHourly = scheduleIsHourly(GITHUB_ACTIONS_REFRESH_SCHEDULE);
  const hourlySchedulerReady = scheduleMatchesTarget || fallbackHourly;
  const missingRequirements = [
    secretConfigured ? null : "CRON_SECRET or POE2ARB_REFRESH_SECRET",
    database.configured ? null : database.envVar,
    database.configured && !database.connected ? "reachable database connection" : null,
    database.connected && migrationsPending > 0 ? "applied database migrations" : null,
    hourlySchedulerReady ? null : "hourly production scheduler",
  ].filter((item): item is string => item !== null);
  const notes = [
    secretConfigured
      ? "Cron refresh is secret-protected."
      : "Set CRON_SECRET in Vercel before enabling production cron refresh.",
    database.configured
      ? "Cron refresh can attempt Postgres persistence."
      : `${database.envVar} is required before cron can persist authoritative hourly snapshots.`,
    database.connected && migrationsPending === 0
      ? "Database schema is ready for hourly ingestion."
      : "Run db migrate after the database is configured and reachable.",
    scheduleMatchesTarget
      ? "Vercel cron schedule matches the hourly ingestion target."
      : fallbackHourly
        ? "GitHub Actions hourly fallback covers refresh cadence while Vercel Cron is off target."
        : "No hourly production scheduler is configured.",
  ];
  const actionItems = buildCronActionItems({
    secretConfigured,
    database,
    migrationsPending,
    hourlySchedulerReady,
  });

  return {
    status: missingRequirements.length === 0 ? "ready" : "blocked",
    route: CRON_REFRESH_PATH,
    schedule: CRON_REFRESH_SCHEDULE,
    targetSchedule: CRON_REFRESH_TARGET_SCHEDULE,
    scheduleMatchesTarget,
    fallbackScheduler: {
      provider: "github_actions",
      workflowPath: GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH,
      schedule: GITHUB_ACTIONS_REFRESH_SCHEDULE,
      hourly: scheduleIsHourly(GITHUB_ACTIONS_REFRESH_SCHEDULE),
      route: CRON_REFRESH_PATH,
      persistRequired: false,
      requiredSecrets: ["CRON_SECRET", "REFRESH_URL"],
      notes: [
        "GitHub Actions remains an hourly cache refresh fallback alongside Vercel Cron.",
        "The default fallback calls the protected cron route with persist=disabled so the UI cache can stay fresh before the warehouse is configured.",
        "Set the GitHub Actions variable REQUIRE_POSTGRES_REFRESH=true after DATABASE_URL is configured to fail the workflow unless persist=required succeeds.",
      ],
    },
    protected: secretConfigured,
    secretConfigured,
    secretEnvVars: ["CRON_SECRET", "POE2ARB_REFRESH_SECRET"],
    databaseEnvVar: database.envVar,
    databaseConfigured: database.configured,
    databaseConnected: database.connected,
    migrationsPending,
    productionReady: missingRequirements.length === 0,
    missingRequirements,
    actionItems,
    notes,
  };
}

function latestStrategyCount(strategies: Strategy[] | null): number {
  return strategies?.length ?? 0;
}

function backtestTradeCount(backtest: BacktestResult | null): number {
  return backtest?.trades.length ?? 0;
}

function databaseTargetFlag(target: DatabaseStatus["target"]): string {
  return target === "local" ? " --local" : "";
}

function databaseStatusCommands(status: DatabaseStatus): string[] {
  const flag = databaseTargetFlag(status.target);
  if (!status.configured || !status.connected || status.migrations.some((migration) => !migration.applied)) {
    return [
      `npm run cli -- db preflight${flag}`,
      `npm run cli -- db migrate --dry-run${flag}`,
      `npm run cli -- data audit --${status.target} --format markdown`,
    ];
  }
  return [`npm run cli -- data audit --${status.target} --format markdown`];
}

function ingestionStatusCommands(input: {
  freshness: PublicCacheFreshness;
  remoteDatabase: DatabaseStatus;
  localDatabase: DatabaseStatus;
  remoteSync: RemoteDataComparison | null;
  localSync: RemoteDataComparison | null;
}): string[] {
  const commands = [
    "npm run cli -- ingestion status --format markdown",
    "npm run cli -- sources validate --format markdown",
    "npm run cli -- data refresh --dry-run --format markdown",
    ...databaseStatusCommands(input.remoteDatabase),
    ...databaseStatusCommands(input.localDatabase),
  ];
  if (input.freshness.status !== "fresh") {
    commands.push("npm run cli -- data refresh --format markdown");
  }
  if (input.remoteSync && input.remoteSync.status !== "in_sync") {
    commands.push("npm run cli -- data audit --remote --format markdown");
  }
  if (input.localSync && input.localSync.status !== "in_sync") {
    commands.push("npm run cli -- data audit --local --format markdown");
  }
  return [...new Set(commands)];
}

async function loadCacheState(): Promise<MarketState | null> {
  try {
    return await loadMarketState(false);
  } catch {
    return null;
  }
}

function resolveIngestionInput<T>(value: MaybePromise<T> | undefined, load: () => Promise<T>): Promise<T> {
  return value === undefined ? load() : Promise.resolve(value);
}

export async function getIngestionStatus(input: IngestionStatusInput = {}): Promise<IngestionStatus> {
  const [state, strategies, backtest, remoteDatabase, localDatabase] = await Promise.all([
    resolveIngestionInput(input.cacheState, loadCacheState),
    resolveIngestionInput(input.latestStrategies, loadLatestStrategies),
    resolveIngestionInput(input.latestBacktest, loadLatestBacktest),
    getDatabaseStatus("remote"),
    getDatabaseStatus("local"),
  ]);
  const cacheAudit = state ? auditLocalMarketState(state) : null;
  const cacheAgeMinutes = state ? marketStateAgeMinutes(state) : null;
  const cacheFreshness = buildCacheFreshness(state !== null, cacheAgeMinutes);
  const remoteSync = cacheAudit ? compareLocalToDatabase(cacheAudit, remoteDatabase) : null;
  const localSync = cacheAudit ? compareLocalToDatabase(cacheAudit, localDatabase) : null;

  return {
    ok: true,
    deployment: buildDeploymentStatus(input.deploymentEnv),
    cache: {
      available: state !== null,
      ageMinutes: cacheAgeMinutes,
      freshness: cacheFreshness,
      audit: cacheAudit,
    },
    strategies: {
      latestCount: latestStrategyCount(strategies),
    },
    backtest: {
      available: backtest !== null,
      tradeCount: backtestTradeCount(backtest),
    },
    database: toPublicDatabaseStatus(remoteDatabase),
    databaseTargets: {
      remote: toPublicDatabaseStatus(remoteDatabase),
      local: toPublicDatabaseStatus(localDatabase),
    },
    cron: buildCronReadiness(remoteDatabase),
    sync: remoteSync,
    syncTargets: {
      remote: remoteSync,
      local: localSync,
    },
    commands: ingestionStatusCommands({
      freshness: cacheFreshness,
      remoteDatabase,
      localDatabase,
      remoteSync,
      localSync,
    }),
    manualOnly: true,
  };
}
