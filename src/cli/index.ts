import { config as loadEnv } from "dotenv";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { assetHistoryMarkdown, assetHistoryNotFoundMarkdown, assetResearchMarkdown, assetResearchNotFoundMarkdown, backtestMarkdown, backtestReplayMarkdown, backtestRunDetailMarkdown, backtestRunHistoryMarkdown, ingestionStatusMarkdown, marketAssetsMarkdown, quantBacktestMarkdown, quantSignalMarkdown, routeGraphAuditMarkdown, sourceHealthMarkdown, strategiesMarkdown, strategyBenchmarkMarkdown, syncPullMarkdown } from "@/lib/reports/markdown";
import { buildBacktestRunDetailReport, buildBacktestRunHistoryReport, type BacktestRunDetailFilters } from "@/lib/reports/backtestHistory";
import { assetHistoryCsv, assetNotFoundCsv, assetResearchCsv, backtestReplayCsv, backtestRunDetailCsv, backtestRunHistoryCsv, ingestionStatusCsv, manualArbitrageReportCsv, marketAssetsCsv, routeGraphAuditCsv, sourceHealthCsv, strategiesCsv, syncPullCsv } from "@/lib/reports/csv";
import { strategyBenchmarkCsv } from "@/lib/reports/benchmarkCsv";
import { quantBacktestCsv, quantSignalCsv } from "@/lib/reports/quantCsv";
import {
  redactedCsvCell as csvCell,
  redactedCsvList as csvList,
} from "@/lib/reports/redactedCsv";
import {
  applyMigrations,
  assetRowsFromMarketState,
  auditMarketState,
  auditMarketStateTargets,
  buildHistoryBackfillFromState,
  buildMigrationDryRun,
  buildMigrationPlan,
  databaseEnvVarForTarget,
  databaseTargetFrom,
  getDatabaseStatus,
  hasDatabaseUrl,
  parseHistoryBackfillWindow,
  runSyncPull,
  persistBacktestToPostgres,
  persistQuantBacktestToPostgres,
  persistQuantSignalReportToPostgres,
  persistStrategyScanToPostgres,
  persistMarketStatesToPostgres,
  persistMarketStateToPostgres,
  type DataAuditResult,
  type DatabaseTarget,
  type DatabaseStatus,
  type MigrationDryRunResult,
  type HistoryBackfillBuildResult,
  type MigrationApplyResult,
  type PersistMarketStateResult,
  type PersistBacktestResult,
  type PersistQuantBacktestResult,
  type PersistQuantSignalReportResult,
  type PersistStrategyScanResult,
  type PersistMode,
  type BacktestRunTypeFilter,
} from "@/lib/db";
import { buildIngestionDryRunSummary, type IngestionDryRunSummary } from "@/lib/ingestion/dryRun";
import {
  buildPhase1VerificationReport,
  localRuntimeRecoveryActionItems,
  phase1VerificationCsv,
  phase1VerificationMarkdown,
  type Phase1AssetCoverageEvidence,
  type Phase1BackfillPreviewEvidence,
  type Phase1CheckpointDocsEvidence,
  type Phase1LocalRuntimeEvidence,
  type Phase1LocalSetupEvidence,
  type Phase1MarketScopeEvidence,
  type Phase1SourceComparisonEvidence,
  type Phase1UnitTestEvidence,
} from "@/lib/ingestion/phase1Verification";
import {
  buildGithubActionsSchedulerAudit,
  diagnoseGithubActionsFailureLog,
  githubActionsSchedulerCsv,
  githubActionsSchedulerMarkdown,
  parseGithubActionsRuns,
  parseGithubRepositoryFromRemoteUrl,
} from "@/lib/ingestion/githubActionsScheduler";
import {
  buildDeploymentEnvAudit,
  diagnoseDeploymentGithubWorkflowFailureLog,
  deploymentEnvAuditCsv,
  deploymentEnvAuditMarkdown,
  githubNamesFromJson,
  parseDeploymentGithubWorkflowRuns,
  runDeploymentEnvAudit,
  type DeploymentGithubDeployFailureDiagnosis,
  type DeploymentGithubWorkflowRun,
} from "@/lib/ingestion/deploymentEnvAudit";
import { PHASE1_UNIT_COVERAGE_NOTES, PHASE1_UNIT_TEST_FILES } from "@/lib/ingestion/phase1UnitSuite";
import { productionUrlFromSources } from "@/lib/ingestion/productionUrl";
import {
  productionCacheRefreshCsv,
  productionCacheRefreshMarkdown,
  productionSmokeCsv,
  productionSmokeMarkdown,
  runProductionCacheRefresh,
  runProductionSmoke,
} from "@/lib/ingestion/productionSmoke";
import { buildCronReadiness, GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH, INGESTION_CACHE_TARGET_MAX_AGE_MINUTES, getIngestionStatus } from "@/lib/ingestion/status";
import { backtestWindowError, runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { refreshMarketData, validateSources } from "@/lib/sources";
import { FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES, FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES } from "@/lib/sources/poe2scout";
import { buildStrategyBenchmarkEvidence } from "@/lib/strategies/benchmarkEvidence";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { filterMarketAssets, getMarketBrowserData } from "@/lib/market/browser";
import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
} from "@/lib/strategies/strategyFilters";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { filterQuantSignalReport, MAX_QUANT_VIEW_SOURCE_SIGNALS, parseQuantSignalFilters } from "@/lib/quant/view";
import { buildOnlineHourlyPlan, onlineHourlyPlanMarkdown, type OnlineAdvisorMode } from "@/lib/online/hourlyAdvisor";
import { fetchOfficialPoe2PatchEvents } from "@/lib/online/patchFetcher";
import {
  appendCalibrationReceipt,
  calibrationReportMarkdown,
  defaultCalibrationLedgerPath,
  readCalibrationReceipts,
  summarizeCalibrationReceipts,
} from "@/lib/online/calibrationLedger";
import type { GoldRegime } from "@/lib/online/goldScheduler";
import {
  loadLatestBacktest,
  loadMarketState,
  listFileCacheTempFiles,
  saveLatestBacktest,
  saveLatestStrategies,
  saveMarketState,
} from "@/lib/storage";
import { DEFAULT_LEAGUE, DEFAULT_REALM, type Realm } from "@/lib/types";
import type { SourceHealth } from "@/lib/types";

loadEnv({ path: ".env.local", override: false, quiet: true });
loadEnv({ path: ".env", override: false, quiet: true });

type Format = "markdown" | "json" | "csv";

type BacktestOptions = NonNullable<Parameters<typeof runBacktest>[0]>;
type BacktestCliParameters = Required<
  Pick<
    BacktestOptions,
    "capitalEx" | "scanTop" | "minRoi" | "minLiquidity" | "maxTradesPerWindow" | "maxTradesPerType"
  >
> &
  Pick<BacktestOptions, "from" | "to" | "league">;

type SkippedPersistAttempt = {
  skipped: true;
  target: DatabaseTarget;
  reason: string;
  actionItems: string[];
  commands: string[];
};

type PersistAttempt<T> = T | SkippedPersistAttempt;

type IngestionDryRunCliReport = IngestionDryRunSummary & {
  persistMode: DataRefreshPersistMode;
  persistRequested: boolean;
  persistTarget: DatabaseTarget;
  persistResult: SkippedPersistAttempt | null;
  actionItems: string[];
  commands: string[];
};

type IngestionRefreshCliReport = Omit<IngestionDryRunCliReport, "dryRun" | "localCacheWritten" | "postgresWritten" | "persistResult"> & {
  dryRun: false;
  localCacheWritten: true;
  postgresWritten: boolean;
  persistResult: PersistAttempt<PersistMarketStateResult> | null;
};

type DataRefreshPersistMode = Extract<PersistMode, "manual" | "cron">;

type SourceValidationCliReport = {
  generatedAt: string;
  ok: boolean;
  summary: Record<SourceHealth["status"], number>;
  sources: SourceHealth[];
  actionItems: string[];
  commands: string[];
};

const DEFAULT_BACKTEST_PARAMETERS: BacktestCliParameters = {
  capitalEx: 1000,
  scanTop: 50,
  minRoi: 0.02,
  minLiquidity: 10,
  maxTradesPerWindow: 5,
  maxTradesPerType: 1,
};

const CLI_USAGE_COMMANDS = [
  "npm run cli -- ingestion status [--format markdown|json|csv]",
  "npm run cli -- db status [--local|--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- db preflight [--local|--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- db migrate [--dry-run] [--local|--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- sources validate [--format markdown|json|csv]",
  'npm run cli -- data refresh [--dry-run] [--mode manual|cron] --league "Forbidden Rites" --realm poe2 [--format markdown|json|csv]',
  "npm run cli -- data refresh --persist-postgres [--mode manual|cron] [--local|--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- data backfill --from 2026-06-01 --to 2026-06-09 [--max-hours 744] [--persist-postgres] [--source poe2scout] [--format markdown|json|csv]",
  "npm run cli -- data audit [--remote] [--local] [--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- sync status [--remote] [--local] [--db-target remote|local] [--format markdown|json|csv]",
  "npm run cli -- sync pull --from remote|local [--write] [--merge|--force] [--since ISO] [--until ISO] [--raw-sample-limit 200] [--format markdown|json|csv]",
  "npm run cli -- scan --dry-run --top 20 [--pool 250] [--min-roi 0.05] [--min-liquidity 15] [--min-spread-persistence 0.5] [--max-source-disagreement 0.2] [--graph-max-edges 180] [--graph-max-outgoing 8] [--risk low|medium|high] [--type triangular] [--family baseline|experimental|all] [--source poe2scout] [--freshness 60m] [--persist-postgres] --format markdown|json|csv",
  "npm run cli -- benchmark strategies --top 250 [--graph-max-edges 180] [--graph-max-outgoing 8] [--min-persistence-windows 2] [--no-backtest-evidence] --format markdown|json|csv",
  "npm run cli -- quant scan --top 120 [--category runes] [--family trend_momentum] [--label watch] [--preset cross-source-persistence] [--persist-postgres] --format markdown|json|csv",
  "npm run cli -- quant backtest --top 80 --horizon-hours 1 [--category runes] [--family trend_momentum] [--label watch] [--preset cross-source-persistence] [--persist-postgres] --format markdown|json|csv",
  "npm run cli -- online plan [--capital-ex 1000] [--gold 150000] [--locked-gold 0] [--mode strict_tail_gate|guided] [--regime abundant|transition|tight] [--refresh] [--format markdown|json]",
  "npm run cli -- calibration report [--ledger path] [--format markdown|json]",
  "npm run cli -- calibration log --recipe <id> --est-gold <n> --actual-gold <n> --ordered-qty <n> --filled-qty <n> --est-roi <r> --actual-roi <r> [--pred-q10 <r>] [--settlement divine|chaos|exalted] [--est-sell-min <m>] [--actual-sell-min <m>] [--orphan] [--note <txt>] [--ledger path] [--format markdown|json]",
  "npm run cli -- calibration reforge --pool <id> --input <assetId> --output <assetId> [--batches 1] [--note <txt>] [--ledger path] [--format markdown|json]",
  "npm run cli -- events fetch [--count 10] [--ledger path] [--format markdown|json]",
  "npm run cli -- phase verify [--strict] [--local-only] [--include-unit-tests] [--include-scheduler] [--include-env] [--include-failure-log] [--refresh-cache] [--production-url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--expected-git-sha HEAD_SHA] [--vercel-evidence-json path] [--repo owner/name] [--proxy http://127.0.0.1:7890] [--retry-count 2] [--retry-delay-ms 750] [--concurrency 2] --format markdown|json|csv",
  "npm run cli -- deploy env [--url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--expected-git-sha HEAD_SHA] [--vercel-evidence-json path] [--repo owner/name] [--include-scheduler] [--include-failure-log] [--proxy http://127.0.0.1:7890] [--retry-count 2] [--retry-delay-ms 750] [--strict] --format markdown|json|csv",
  "npm run cli -- deploy scheduler [--repo owner/name] [--workflow refresh-market-cache.yml] [--max-age-minutes 60] [--include-failure-log] [--strict] --format markdown|json|csv",
  "npm run cli -- deploy smoke [--url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--proxy http://127.0.0.1:7890] [--refresh-cache] [--refresh-persist disabled|required] [--strict] [--require-phase-ready] [--retry-count 2] [--retry-delay-ms 750] [--concurrency 2] --format markdown|json|csv",
  "npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000 [--scan-top 50] [--min-roi 0.02] [--min-liquidity 10] [--max-trades 5] [--max-trades-per-type 1] [--persist-postgres] --format markdown|json|csv",
  "npm run cli -- report graph-audit [--refresh] [--graph-max-edges 180] [--graph-max-outgoing 8] --format markdown|json|csv",
  "npm run cli -- report market [--category runes] [--q divine] [--top 50] --format markdown|json|csv",
  "npm run cli -- report asset-research <assetKey> [--asset poe2scout:divine] --format markdown|json|csv",
  "npm run cli -- report asset-history <assetKey> [--asset poe2scout:divine] --format markdown|json|csv",
  "npm run cli -- report backtests [--limit 20] [--run-type backtest|quant-backtest] [--run-id id] [--include-trades --trade-limit 500] [--family trend_momentum] [--label Watch] [--preset season-demand] [--category runes] [--local|--db-target remote|local] --format markdown|json|csv",
  "npm run cli -- report --refresh --top 20 [--graph-max-edges 180] [--graph-max-outgoing 8] --format markdown|json|csv",
];

const CLI_USAGE_FOOTER = [
  "All commands are analysis-only. No game input, clicking, order placement, or trading is performed.",
  "Supported formats: Markdown and JSON for all major commands; CSV for source health, ingestion status, database status, database preflight, database migrations, data refreshes, data backfills, data audits, sync status, sync pulls, strategy scans, manual arbitrage reports, market asset reports, asset research reports, asset history reports, route graph audits, backtest replays, quant signals, quant backtests, persisted backtest reports, phase verification, deployment environment audits, GitHub Actions scheduler audits, and production smoke checks.",
];

const MAX_SYNC_PULL_RAW_SAMPLE_LIMIT = 1_000;
const MAX_GRAPH_EDGES = 500;
const MAX_GRAPH_OUTGOING = 50;

type BackfillPersistResult = PersistAttempt<{
  skipped: false;
  runs: number;
  assets: number;
  marketSnapshots: number;
  exchangePairs: number;
  itemHistory: number;
  dailyMarketStats: number;
  rawSamples: number;
  sourceHealth: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsSkipped: number;
}>;

type HistoryBackfillCliSummary = Omit<HistoryBackfillBuildResult, "states"> & {
  persistRequested: boolean;
  postgresWritten: boolean;
  persistResult: BackfillPersistResult | null;
  actionItems: string[];
  commands: string[];
};

const PHASE_VERIFY_FETCH_TIMEOUT_MS = 8_000;
const PHASE_VERIFY_FETCH_RETRIES = 0;
const PHASE_VERIFY_UNIT_TEST_TIMEOUT_MS = 360_000;

function argValue(args: string[], name: string, fallback?: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return args[index + 1] ?? fallback;
}

function decodeCliComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(name);
}

function unexpectedLeafAction(args: string[]): string | null {
  const action = args[1];
  return action && !action.startsWith("-") ? action : null;
}

function isHelpRequest(args: string[]): boolean {
  return args[0] === "help" || hasFlag(args, "--help") || hasFlag(args, "-h");
}

function helpGroupArg(args: string[]): string | undefined {
  if (args[0] === "help") {
    return args[1];
  }
  const group = args.find((arg) => !arg.startsWith("-"));
  return group === "help" ? undefined : group;
}

function usageCommandGroup(command: string): string | undefined {
  return command.match(/^npm run cli -- (\S+)/)?.[1];
}

function cliUsage(group?: string): string {
  const groupCommands = group
    ? CLI_USAGE_COMMANDS.filter((command) => usageCommandGroup(command) === group)
    : CLI_USAGE_COMMANDS;
  const commands = groupCommands.length ? groupCommands : CLI_USAGE_COMMANDS;
  return [
    group && groupCommands.length ? `Usage for ${group}:` : "Usage:",
    ...commands.map((command) => `  ${command}`),
    "",
    ...CLI_USAGE_FOOTER,
  ].join("\n");
}

function numberArg(args: string[], name: string, fallback: number): number {
  const value = Number(argValue(args, name));
  return Number.isFinite(value) ? value : fallback;
}

function positiveIntegerFlagArg(args: string[], name: string): { value?: number; error?: string } {
  const index = args.indexOf(name);
  if (index === -1) {
    return {};
  }
  const raw = args[index + 1];
  if (raw === undefined || raw.startsWith("--")) {
    return { error: `Invalid ${name}: missing value. Use a positive integer.` };
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    return { error: `Invalid ${name}: ${raw}. Use a positive integer.` };
  }
  return { value };
}

function graphCapArgs(args: string[]): { graphMaxEdges?: number; graphMaxOutgoing?: number; error?: string } {
  const graphMaxEdges = positiveIntegerFlagArg(args, "--graph-max-edges");
  if (graphMaxEdges.error) {
    return { error: graphMaxEdges.error };
  }
  if (graphMaxEdges.value !== undefined && graphMaxEdges.value > MAX_GRAPH_EDGES) {
    return { error: `Invalid --graph-max-edges: ${graphMaxEdges.value}. Use a positive integer up to ${MAX_GRAPH_EDGES}.` };
  }
  const graphMaxOutgoing = positiveIntegerFlagArg(args, "--graph-max-outgoing");
  if (graphMaxOutgoing.error) {
    return { error: graphMaxOutgoing.error };
  }
  if (graphMaxOutgoing.value !== undefined && graphMaxOutgoing.value > MAX_GRAPH_OUTGOING) {
    return { error: `Invalid --graph-max-outgoing: ${graphMaxOutgoing.value}. Use a positive integer up to ${MAX_GRAPH_OUTGOING}.` };
  }
  return {
    graphMaxEdges: graphMaxEdges.value,
    graphMaxOutgoing: graphMaxOutgoing.value,
  };
}

function firstArgValue(args: string[], names: string[]): string | undefined {
  for (const name of names) {
    const value = argValue(args, name);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

function boundedNumberArg(
  args: string[],
  names: string[],
  fallback: number,
  min: number,
  max: number,
  integer = false,
): number {
  const value = Number(firstArgValue(args, names));
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const bounded = Math.min(max, Math.max(min, value));
  return integer ? Math.trunc(bounded) : bounded;
}

function topArg(args: string[], fallback: number): number {
  return Math.max(0, Math.floor(numberArg(args, "--top", fallback)));
}

function backtestParametersFromArgs(args: string[], league: string): BacktestCliParameters {
  return {
    from: argValue(args, "--from"),
    to: argValue(args, "--to"),
    league,
    capitalEx: boundedNumberArg(args, ["--capital-ex"], DEFAULT_BACKTEST_PARAMETERS.capitalEx, 1, 1_000_000),
    scanTop: boundedNumberArg(args, ["--scan-top", "--top"], DEFAULT_BACKTEST_PARAMETERS.scanTop, 1, 250, true),
    minRoi: boundedNumberArg(args, ["--min-roi"], DEFAULT_BACKTEST_PARAMETERS.minRoi, 0, 1),
    minLiquidity: boundedNumberArg(args, ["--min-liquidity"], DEFAULT_BACKTEST_PARAMETERS.minLiquidity, 0, 100),
    maxTradesPerWindow: boundedNumberArg(
      args,
      ["--max-trades"],
      DEFAULT_BACKTEST_PARAMETERS.maxTradesPerWindow,
      1,
      50,
      true,
    ),
    maxTradesPerType: boundedNumberArg(
      args,
      ["--max-trades-per-type"],
      DEFAULT_BACKTEST_PARAMETERS.maxTradesPerType,
      1,
      10,
      true,
    ),
  };
}

function scannerFilterParamsFromArgs(args: string[]): Record<string, string | undefined> {
  return {
    top: argValue(args, "--top"),
    pool: argValue(args, "--pool"),
    minRoi: argValue(args, "--min-roi"),
    minRoiPct: argValue(args, "--min-roi-pct"),
    minLiquidity: argValue(args, "--min-liquidity"),
    minLiquidityScore: argValue(args, "--min-liquidity-score"),
    minSpreadPersistence: argValue(args, "--min-spread-persistence"),
    minSpreadPersistencePct: argValue(args, "--min-spread-persistence-pct"),
    minPersistence: argValue(args, "--min-persistence"),
    minPersistencePct: argValue(args, "--min-persistence-pct"),
    maxSourceDisagreement: argValue(args, "--max-source-disagreement"),
    maxSourceDisagreementPct: argValue(args, "--max-source-disagreement-pct"),
    maxDisagreement: argValue(args, "--max-disagreement"),
    maxDisagreementPct: argValue(args, "--max-disagreement-pct"),
    risk: argValue(args, "--risk"),
    type: argValue(args, "--type"),
    family: argValue(args, "--family") ?? argValue(args, "--label"),
    source: argValue(args, "--source"),
    sourceId: argValue(args, "--source-id"),
    freshness: argValue(args, "--freshness"),
  };
}

function hasPostScanStrategyFilter(args: string[]): boolean {
  return [
    "--risk",
    "--type",
    "--family",
    "--label",
    "--source",
    "--source-id",
    "--freshness",
    "--min-spread-persistence",
    "--min-spread-persistence-pct",
    "--min-persistence",
    "--min-persistence-pct",
    "--max-source-disagreement",
    "--max-source-disagreement-pct",
    "--max-disagreement",
    "--max-disagreement-pct",
  ].some((name) => hasFlag(args, name));
}

function isFormat(value: string | undefined): value is Format {
  return value === "json" || value === "csv" || value === "markdown";
}

function invalidFormatArg(args: string[]): string | null {
  const index = args.indexOf("--format");
  if (index === -1) {
    return null;
  }
  const value = args[index + 1];
  return isFormat(value) ? null : value ?? "(missing)";
}

function isRealm(value: string | undefined): value is Realm {
  return value === DEFAULT_REALM;
}

function invalidRealmArg(args: string[]): string | null {
  const index = args.indexOf("--realm");
  if (index === -1) {
    return null;
  }
  const value = args[index + 1];
  return isRealm(value) ? null : `Unknown realm: ${value ?? "(missing)"}. Supported realms: ${DEFAULT_REALM}.`;
}

function isDatabaseTarget(value: string | undefined): value is DatabaseTarget {
  return value === "remote" || value === "local";
}

function unknownDatabaseTargetMessage(value: string): string {
  return `Unknown database target: ${value}. Use "remote" or "local".`;
}

function conflictingDatabaseTargetMessage(target: DatabaseTarget, flag: string): string {
  return `Conflicting database target flags: --db-target ${target} cannot be combined with ${flag}. Choose one target.`;
}

function invalidDatabaseTargetArg(args: string[]): string | null {
  const targetIndex = args.indexOf("--db-target");
  if (targetIndex !== -1) {
    const value = args[targetIndex + 1];
    if (!isDatabaseTarget(value)) {
      return unknownDatabaseTargetMessage(value ?? "(missing)");
    }
    if (value === "remote" && hasFlag(args, "--local")) {
      return conflictingDatabaseTargetMessage(value, "--local");
    }
    if (value === "local") {
      const remoteFlag = hasFlag(args, "--remote") ? "--remote" : hasFlag(args, "--db") ? "--db" : null;
      if (remoteFlag) {
        return conflictingDatabaseTargetMessage(value, remoteFlag);
      }
    }
  }
  if (args[0] === "sync" && args[1] === "pull") {
    const source = argValue(args, "--from");
    if (source !== undefined && !isDatabaseTarget(source)) {
      return unknownDatabaseTargetMessage(source);
    }
  }
  return null;
}

function isDataRefreshPersistMode(value: string | undefined): value is DataRefreshPersistMode {
  return value === "manual" || value === "cron";
}

function dataRefreshPersistModeArg(args: string[]): { value: DataRefreshPersistMode; error?: string } {
  const modeIndex = args.indexOf("--mode");
  const explicitMode = modeIndex === -1 ? undefined : args[modeIndex + 1];
  const cronFlag = hasFlag(args, "--cron");
  if (modeIndex !== -1 && (explicitMode === undefined || explicitMode.startsWith("--"))) {
    return { value: "manual", error: `Invalid data refresh --mode: ${explicitMode ?? "(missing)"}. Use manual or cron.` };
  }
  if (explicitMode !== undefined && !isDataRefreshPersistMode(explicitMode)) {
    return { value: "manual", error: `Invalid data refresh --mode: ${explicitMode}. Use manual or cron.` };
  }
  if (explicitMode && cronFlag && explicitMode !== "cron") {
    return { value: explicitMode, error: "Conflicting data refresh mode flags: --mode manual cannot be combined with --cron. Choose one mode." };
  }
  return { value: explicitMode ?? (cronFlag ? "cron" : "manual") };
}

function invalidDataRefreshModeArg(args: string[]): string | null {
  if (args[0] !== "data" || args[1] !== "refresh") {
    return null;
  }
  return dataRefreshPersistModeArg(args).error ?? null;
}

function formatArg(args: string[], fallback: Format = "markdown"): Format {
  const value = argValue(args, "--format", fallback);
  return isFormat(value) ? value : fallback;
}

function backtestRunTypeArg(args: string[]): { value?: BacktestRunTypeFilter; error?: string } {
  const value = argValue(args, "--run-type", argValue(args, "--type"))?.trim().toLowerCase();
  if (!value) {
    return {};
  }
  if (value !== "backtest" && value !== "quant-backtest") {
    return { error: `Invalid --run-type/--type: ${value}. Use backtest or quant-backtest.` };
  }
  return { value };
}

function backtestDetailFiltersArg(args: string[]): BacktestRunDetailFilters {
  return {
    family: argValue(args, "--family")?.trim() || undefined,
    label: argValue(args, "--label")?.trim() || undefined,
    preset: argValue(args, "--preset")?.trim() || undefined,
    category: argValue(args, "--category")?.trim() || undefined,
  };
}

async function withTemporaryEnv<T>(values: Record<string, string>, action: () => Promise<T>): Promise<T> {
  const previous = new Map<string, string | undefined>();
  Object.entries(values).forEach(([key, value]) => {
    previous.set(key, process.env[key]);
    process.env[key] = value;
  });

  try {
    return await action();
  } finally {
    previous.forEach((value, key) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    });
  }
}

function databaseTargetArg(args: string[]): DatabaseTarget {
  const targets = databaseTargetsArg(args);
  if (targets.length > 0) {
    return targets[0];
  }
  return databaseTargetFrom(argValue(args, "--db-target", "remote"));
}

function databaseTargetsArg(args: string[]): DatabaseTarget[] {
  const explicitTarget = argValue(args, "--db-target");
  if (explicitTarget !== undefined) {
    return [databaseTargetFrom(explicitTarget)];
  }
  const targets: DatabaseTarget[] = [];
  if (hasFlag(args, "--remote") || hasFlag(args, "--db")) {
    targets.push("remote");
  }
  if (hasFlag(args, "--local")) {
    targets.push("local");
  }
  return [...new Set(targets)];
}

function availableSourceIds(state: { sourceHealth: { sourceId: string }[]; snapshots: { sourceId: string }[] }): string[] {
  return [...new Set([
    ...state.sourceHealth.map((source) => source.sourceId),
    ...state.snapshots.map((snapshot) => snapshot.sourceId),
  ])].sort();
}

function positiveIntegerArg(args: string[], name: string): { value?: number; error?: string } {
  const raw = argValue(args, name);
  if (raw === undefined) {
    return {};
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    return { error: `Invalid ${name}: ${raw}. Use a positive integer.` };
  }
  return { value };
}

async function loadLocalMarketStateForAudit(): Promise<{ state?: Awaited<ReturnType<typeof loadMarketState>>; error?: string }> {
  try {
    return { state: await loadMarketState(false) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function print(value: string): void {
  process.stdout.write(`${value}\n`);
}

function parseCliJson(text: string): unknown {
  return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown;
}

function readLocalVercelConfig(): { vercelConfig?: unknown; vercelConfigErrorMessage?: string } {
  try {
    return { vercelConfig: parseCliJson(readFileSync("vercel.json", "utf8")) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { vercelConfigErrorMessage: `Unable to read vercel.json: ${message}` };
  }
}

function readLocalVercelProject(): { vercelProject?: unknown; vercelProjectErrorMessage?: string } {
  try {
    return { vercelProject: parseCliJson(readFileSync(".vercel/project.json", "utf8")) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { vercelProjectErrorMessage: `Unable to read .vercel/project.json: ${message}` };
  }
}

function readVercelDeploymentEvidence(args: string[]): {
  vercelDeploymentEvidence?: unknown;
  vercelDeploymentEvidenceErrorMessage?: string;
} {
  const evidencePath = argValue(args, "--vercel-evidence-json");
  if (!evidencePath) {
    return {};
  }
  try {
    return { vercelDeploymentEvidence: parseCliJson(readFileSync(evidencePath, "utf8")) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { vercelDeploymentEvidenceErrorMessage: `Unable to read Vercel evidence JSON from ${evidencePath}: ${message}` };
  }
}

function currentGitCommitSha(): string | undefined {
  const result = spawnSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    return undefined;
  }
  const sha = result.stdout.trim();
  return sha || undefined;
}

function expectedGitShaArg(args: string[]): string | undefined {
  return argValue(args, "--expected-git-sha") ?? currentGitCommitSha();
}

function refreshSecretFromEnv(): string {
  return process.env.CRON_SECRET ?? process.env.POE2ARB_REFRESH_SECRET ?? "";
}

function smokeRetryCountArg(args: string[]): number {
  return numberArg(args, "--retry-count", 2);
}

function smokeRetryDelayMsArg(args: string[]): number {
  return numberArg(args, "--retry-delay-ms", 750);
}

function refreshPersistArg(args: string[]): "disabled" | "required" {
  return argValue(args, "--refresh-persist") === "required" ? "required" : "disabled";
}

function smokeConcurrencyArg(args: string[]): number {
  return numberArg(args, "--concurrency", 2);
}

function defaultWorkflowName(): string {
  return GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH.split("/").at(-1) ?? GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH;
}

function inferGithubRepository(): string | null {
  if (process.env.GITHUB_REPOSITORY) {
    return process.env.GITHUB_REPOSITORY;
  }
  const result = spawnSync("git", ["config", "--get", "remote.origin.url"], {
    cwd: process.cwd(),
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    return null;
  }
  return parseGithubRepositoryFromRemoteUrl(result.stdout ?? "");
}

function runGithubActionsSchedulerAudit(args: string[]): ReturnType<typeof buildGithubActionsSchedulerAudit> {
  const repo = argValue(args, "--repo", inferGithubRepository() ?? undefined) ?? null;
  const workflow = argValue(args, "--workflow", defaultWorkflowName()) ?? defaultWorkflowName();
  const generatedAt = new Date().toISOString();
  const targetMaxAgeMinutes = numberArg(args, "--max-age-minutes", INGESTION_CACHE_TARGET_MAX_AGE_MINUTES);
  const limit = numberArg(args, "--limit", 8);

  if (!repo) {
    return buildGithubActionsSchedulerAudit({
      generatedAt,
      repo,
      workflow,
      targetMaxAgeMinutes,
      runs: [],
    });
  }

  const result = spawnSync("gh", [
    "run",
    "list",
    "-R",
    repo,
    "--workflow",
    workflow,
    "--limit",
    String(limit),
    "--json",
    "databaseId,status,conclusion,event,createdAt,updatedAt,url,headBranch,workflowName,displayTitle",
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    windowsHide: true,
  });

  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "gh run list failed").trim();
    return buildGithubActionsSchedulerAudit({
      generatedAt,
      repo,
      workflow,
      targetMaxAgeMinutes,
      runs: [],
      errorMessage: message,
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (error) {
    return buildGithubActionsSchedulerAudit({
      generatedAt,
      repo,
      workflow,
      targetMaxAgeMinutes,
      runs: [],
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }

  const runs = parseGithubActionsRuns(parsed);
  const latestRun = runs[0];
  const latestFailureDiagnosis = hasFlag(args, "--include-failure-log")
    && latestRun
    && latestRun.status === "completed"
    && latestRun.conclusion !== "success"
    && latestRun.databaseId
    ? (() => {
        const logResult = spawnSync("gh", [
          "run",
          "view",
          String(latestRun.databaseId),
          "-R",
          repo,
          "--log-failed",
        ], {
          cwd: process.cwd(),
          encoding: "utf8",
          windowsHide: true,
        });
        if (logResult.status !== 0) {
          return {
            category: "unknown" as const,
            summary: "The latest failed workflow log could not be read by gh run view --log-failed.",
            evidence: ["gh run view --log-failed exited non-zero."],
            actionItems: [`Run gh run view ${latestRun.databaseId} -R ${repo} --log-failed manually.`],
          };
        }
        return diagnoseGithubActionsFailureLog(`${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`);
      })()
    : null;

  return buildGithubActionsSchedulerAudit({
    generatedAt,
    repo,
    workflow,
    targetMaxAgeMinutes,
    runs,
    latestFailureDiagnosis,
  });
}

function runGithubDeployWorkflowEvidence(args: string[], repo: string | null): {
  githubLatestDeployRun: DeploymentGithubWorkflowRun | null;
  githubDeployFailureDiagnosis: DeploymentGithubDeployFailureDiagnosis | null;
} {
  if (!repo) {
    return { githubLatestDeployRun: null, githubDeployFailureDiagnosis: null };
  }
  const workflow = argValue(args, "--deploy-workflow", "deploy-vercel.yml") ?? "deploy-vercel.yml";
  const result = spawnSync("gh", [
    "run",
    "list",
    "-R",
    repo,
    "--workflow",
    workflow,
    "--limit",
    "1",
    "--json",
    "databaseId,status,conclusion,event,createdAt,updatedAt,url,headBranch,headSha,workflowName",
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    return { githubLatestDeployRun: null, githubDeployFailureDiagnosis: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return { githubLatestDeployRun: null, githubDeployFailureDiagnosis: null };
  }

  const latestDeployRun = parseDeploymentGithubWorkflowRuns(parsed)[0] ?? null;
  const deployFailureDiagnosis = hasFlag(args, "--include-failure-log")
    && latestDeployRun
    && latestDeployRun.status === "completed"
    && latestDeployRun.conclusion !== "success"
    && latestDeployRun.databaseId
    ? (() => {
        const logResult = spawnSync("gh", [
          "run",
          "view",
          String(latestDeployRun.databaseId),
          "-R",
          repo,
          "--log-failed",
        ], {
          cwd: process.cwd(),
          encoding: "utf8",
          windowsHide: true,
        });
        if (logResult.status !== 0) {
          return {
            category: "unknown" as const,
            summary: "The latest failed Deploy to Vercel workflow log could not be read by gh run view --log-failed.",
            evidence: ["gh run view --log-failed exited non-zero."],
            actionItems: [`Run gh run view ${latestDeployRun.databaseId} -R ${repo} --log-failed manually.`],
          };
        }
        return diagnoseDeploymentGithubWorkflowFailureLog(`${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`);
      })()
    : null;

  return { githubLatestDeployRun: latestDeployRun, githubDeployFailureDiagnosis: deployFailureDiagnosis };
}

function githubNameList(repo: string | null, kind: "secret" | "variable"): { names: string[]; errorMessage?: string } {
  if (!repo) {
    return { names: [], errorMessage: "GitHub repository could not be inferred. Pass --repo owner/name." };
  }
  const result = spawnSync("gh", [
    kind,
    "list",
    "-R",
    repo,
    "--json",
    kind === "secret" ? "name,updatedAt" : "name,value,updatedAt",
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    return { names: [], errorMessage: (result.stderr || result.stdout || `gh ${kind} list failed`).trim() };
  }
  try {
    return { names: githubNamesFromJson(JSON.parse(result.stdout)) };
  } catch (error) {
    return { names: [], errorMessage: error instanceof Error ? error.message : String(error) };
  }
}

function sourceValidationSummary(sources: SourceHealth[]): SourceValidationCliReport["summary"] {
  return {
    ok: sources.filter((item) => item.status === "ok").length,
    degraded: sources.filter((item) => item.status === "degraded").length,
    down: sources.filter((item) => item.status === "down").length,
    disabled: sources.filter((item) => item.status === "disabled").length,
  };
}

function sourceValidationActionItems(sources: SourceHealth[]): string[] {
  const problemSources = sources.filter((item) => item.status !== "ok");
  if (!problemSources.length) {
    return ["No source action is required."];
  }
  return problemSources.map((item) => {
    if (item.status === "disabled") {
      return `${item.sourceId} is disabled; leave it disabled unless credentials, access terms, and ingestion scope are approved.`;
    }
    const error = item.errorMessage ? `: ${item.errorMessage}` : ".";
    return `Review ${item.sourceId} ${item.status} source health${error}`;
  });
}

function sourceValidationCommands(): string[] {
  return [
    "npm run cli -- sources validate --format markdown",
    "npm run cli -- data refresh --dry-run --format markdown",
    "npm run cli -- ingestion status --format markdown",
  ];
}

function sourceValidationCliReport(sources: SourceHealth[]): SourceValidationCliReport {
  const summary = sourceValidationSummary(sources);
  return {
    generatedAt: new Date().toISOString(),
    ok: summary.down === 0,
    summary,
    sources,
    actionItems: sourceValidationActionItems(sources),
    commands: sourceValidationCommands(),
  };
}

type DatabaseStatusCliReport = DatabaseStatus & {
  actionItems: string[];
  commands: string[];
};

type DataAuditDatabaseTargets = NonNullable<DataAuditResult["databaseTargets"]>;
type DataAuditTargetCliReport = Omit<NonNullable<DataAuditDatabaseTargets[DatabaseTarget]>, "database"> & {
  database: DatabaseStatusCliReport;
};
type DataAuditCliReport = Omit<DataAuditResult, "database" | "databaseTargets"> & {
  database?: DatabaseStatusCliReport;
  target?: DatabaseTarget;
  comparison?: DataAuditResult["remoteComparison"];
  databaseTargets?: Partial<Record<DatabaseTarget, DataAuditTargetCliReport>>;
};

function databaseTargetCliFlag(target: DatabaseTarget): string {
  return target === "local" ? " --local" : "";
}

const LOCAL_DB_COMMANDS = {
  config: "npm run db:local:config",
  up: "npm run db:local:up",
  ps: "npm run db:local:ps",
  down: "npm run db:local:down",
} as const;

function localDbRuntimeActionItems(): string[] {
  return [
    "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
    "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
  ];
}

function localDbRuntimeCommands(target: DatabaseTarget): string[] {
  return target === "local"
    ? [LOCAL_DB_COMMANDS.config, LOCAL_DB_COMMANDS.up, LOCAL_DB_COMMANDS.ps]
    : [];
}

function dbStatusActionItems(status: DatabaseStatus): string[] {
  const localFlag = databaseTargetCliFlag(status.target);
  if (!status.configured) {
    if (status.target === "local") {
      return [
        "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
        ...localDbRuntimeActionItems(),
        `Run npm run cli -- db preflight${localFlag} before applying migrations or persisting data.`,
      ];
    }
    return [
      `Set ${status.envVar} for the ${status.target} warehouse.`,
      `Run npm run cli -- db preflight${localFlag} before applying migrations or persisting data.`,
    ];
  }
  if (!status.connected) {
    if (status.target === "local") {
      return [
        `Check ${status.envVar} connectivity and permissions for the ${status.target} warehouse.`,
        ...localDbRuntimeActionItems(),
        `Run npm run cli -- db preflight${localFlag} after updating the connection string or local service.`,
      ];
    }
    return [
      `Check ${status.envVar} connectivity and permissions for the ${status.target} warehouse.`,
      `Run npm run cli -- db preflight${localFlag} after updating the connection string.`,
    ];
  }
  if (status.migrations.some((migration) => !migration.applied)) {
    return [
      `Run npm run cli -- db migrate --dry-run${localFlag} and review the planned SQL before applying migrations.`,
      `Run npm run cli -- db migrate${localFlag} after the dry run matches the expected schema plan.`,
    ];
  }
  if (status.overview?.missingTables.length) {
    return [
      `Run npm run cli -- db migrate --dry-run${localFlag}; warehouse tables are missing from ${status.target}.`,
    ];
  }
  return [`No database status action is required for the ${status.target} warehouse.`];
}

function dbStatusCommands(status: DatabaseStatus): string[] {
  const localFlag = databaseTargetCliFlag(status.target);
  if (!status.configured) {
    return [
      ...localDbRuntimeCommands(status.target),
      `npm run cli -- db preflight${localFlag}`,
      `npm run cli -- db migrate --dry-run${localFlag}`,
      `npm run cli -- data audit --${status.target} --format markdown`,
    ];
  }
  if (!status.connected) {
    return [
      ...localDbRuntimeCommands(status.target),
      `npm run cli -- db preflight${localFlag}`,
      `npm run cli -- db status${localFlag} --format markdown`,
    ];
  }
  if (status.migrations.some((migration) => !migration.applied) || status.overview?.missingTables.length) {
    return [
      `npm run cli -- db migrate --dry-run${localFlag}`,
      `npm run cli -- db migrate${localFlag}`,
      `npm run cli -- db status${localFlag} --format markdown`,
    ];
  }
  return [
    `npm run cli -- data audit --${status.target} --format markdown`,
    `npm run cli -- sync status --${status.target} --format markdown`,
  ];
}

function databaseStatusReport(status: DatabaseStatus): DatabaseStatusCliReport {
  return {
    ...status,
    actionItems: dbStatusActionItems(status),
    commands: dbStatusCommands(status),
  };
}

function dbStatusMarkdown(status: DatabaseStatusCliReport): string {
  const migrationLines = status.migrations.map(
    (migration) => `- ${migration.applied ? "applied" : "pending"} ${migration.id}: ${migration.title}`,
  );
  const latestRun = status.overview?.latestIngestionRun;
  const overview = status.overview
    ? [
        "",
        "## Warehouse Overview",
        `- public tables: ${status.overview.tableCount}`,
        `- missing POT tables: ${status.overview.missingTables.length ? status.overview.missingTables.join(", ") : "none"}`,
        `- market snapshots: ${status.overview.marketSnapshotRows ?? "unavailable"}`,
        `- exchange pairs: ${status.overview.exchangePairRows ?? "unavailable"}`,
        `- item history rows: ${status.overview.itemHistoryRows ?? "unavailable"}`,
        `- daily market stats: ${status.overview.dailyMarketStatRows ?? "unavailable"}`,
        `- raw samples: ${status.overview.rawSampleRows ?? "unavailable"}`,
        `- source health rows: ${status.overview.sourceHealthRows ?? "unavailable"}`,
        `- latest snapshot hour: ${status.overview.latestSnapshotHour ?? "unavailable"}`,
        `- latest snapshot hash: ${status.overview.latestSnapshotHash ?? "unavailable"}`,
        `- latest ingestion run: ${latestRun?.runId ?? "unavailable"}`,
        latestRun ? `- latest ingestion status: ${latestRun.status}` : null,
        latestRun ? `- latest ingestion mode: ${latestRun.mode}` : null,
        latestRun ? `- latest ingestion source: ${latestRun.sourceId ?? "unknown"}` : null,
        latestRun ? `- latest ingestion started: ${latestRun.startedAt}` : null,
        latestRun ? `- latest ingestion finished: ${latestRun.finishedAt ?? "not finished"}` : null,
        latestRun ? `- latest ingestion rows inserted: ${latestRun.rowsInserted}` : null,
        latestRun ? `- latest ingestion rows updated: ${latestRun.rowsUpdated}` : null,
        latestRun ? `- latest ingestion errors: ${latestRun.errorMessages.length ? latestRun.errorMessages.join("; ") : "none"}` : null,
        "",
        "## Research Overview",
        `- strategy runs: ${status.overview.strategyRunRows ?? "unavailable"}`,
        `- strategies: ${status.overview.strategyRows ?? "unavailable"}`,
        `- quant signal runs: ${status.overview.quantSignalRunRows ?? "unavailable"}`,
        `- quant signals: ${status.overview.quantSignalRows ?? "unavailable"}`,
        `- backtest runs: ${status.overview.backtestRunRows ?? "unavailable"}`,
        `- backtest trades: ${status.overview.backtestTradeRows ?? "unavailable"}`,
      ]
    : [];

  return [
    "# Database Status",
    "",
    `- target: ${status.target}`,
    `- env var: ${status.envVar}`,
    `- configured: ${status.configured ? "yes" : "no"}`,
    `- connected: ${status.connected ? "yes" : "no"}`,
    `- database: ${status.maskedUrl ?? `${status.envVar} not set`}`,
    status.errorMessage ? `- error: ${status.errorMessage}` : null,
    "",
    "## Migrations",
    ...(migrationLines.length ? migrationLines : ["- none"]),
    "",
    "## Action Items",
    ...status.actionItems.map((item) => `- ${item}`),
    "",
    "## Next Commands",
    ...status.commands.map((command) => `- ${command}`),
    ...overview,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

function warehouseTitle(target: DatabaseTarget): string {
  return target === "local" ? "Local Warehouse" : "Remote Warehouse";
}

function comparisonMarkdownLines(label: string, comparison: NonNullable<DataAuditResult["remoteComparison"]>): string[] {
  const directions = comparison.rowDeltaDirections;
  return [
    "",
    `## Cache / ${label} Comparison`,
    `- status: ${comparison.status}`,
    `- local latest snapshot hour: ${comparison.localLatestSnapshotHour ?? "none"}`,
    `- warehouse latest snapshot hour: ${comparison.remoteLatestSnapshotHour ?? "none"}`,
    `- latest snapshot delta minutes: ${comparison.latestSnapshotDeltaMinutes ?? "unavailable"}`,
    `- local latest snapshot hash: ${comparison.localLatestSnapshotHash ?? "none"}`,
    `- warehouse latest snapshot hash: ${comparison.remoteLatestSnapshotHash ?? "none"}`,
    `- latest snapshot hash matches: ${comparison.latestSnapshotHashMatches === null ? "unavailable" : comparison.latestSnapshotHashMatches ? "yes" : "no"}`,
    `- market snapshot row delta: ${comparison.rowDeltas.marketSnapshots ?? "unavailable"} (${directions?.marketSnapshots ?? "unknown"})`,
    `- exchange pair row delta: ${comparison.rowDeltas.exchangePairs ?? "unavailable"} (${directions?.exchangePairs ?? "unknown"})`,
    `- item history row delta: ${comparison.rowDeltas.itemHistory ?? "unavailable"} (${directions?.itemHistory ?? "unknown"})`,
    `- daily market stats row delta: ${comparison.rowDeltas.dailyMarketStats ?? "unavailable"} (${directions?.dailyMarketStats ?? "unknown"})`,
    `- raw sample row delta: ${comparison.rowDeltas.rawSamples ?? "unavailable"} (${directions?.rawSamples ?? "unknown"})`,
    `- source health row delta: ${comparison.rowDeltas.sourceHealth ?? "unavailable"} (${directions?.sourceHealth ?? "unknown"})`,
    `- missing tables: ${comparison.missingTables.length ? comparison.missingTables.join(", ") : "none"}`,
    "",
    `## ${label} Comparison Notes`,
    ...(comparison.notes.length ? comparison.notes.map((note) => `- ${note}`) : ["- none"]),
    "",
    `## ${label} Action Items`,
    ...(comparison.actionItems.length ? comparison.actionItems.map((item) => `- ${item}`) : ["- none"]),
  ];
}

function migrationResultMarkdown(result: MigrationApplyResult): string {
  return [
    "# Database Migration Result",
    "",
    `- applied: ${result.applied.length}`,
    `- skipped: ${result.skipped.length}`,
    "",
    "## Applied",
    ...(result.applied.length ? result.applied.map((migration) => `- ${migration.id}: ${migration.title}`) : ["- none"]),
    "",
    "## Skipped",
    ...(result.skipped.length ? result.skipped.map((migration) => `- ${migration.id}: ${migration.title}`) : ["- none"]),
  ].join("\n");
}

function migrationResultCsv(result: MigrationApplyResult, target: DatabaseTarget): string {
  const rows: DataAuditCsvRow[] = [
    {
      rowType: "migration_result",
      target,
      section: "database",
      name: "applied",
      value: result.applied.length,
    },
    {
      rowType: "migration_result",
      target,
      section: "database",
      name: "skipped",
      value: result.skipped.length,
    },
    ...result.applied.map((migration) => ({
      rowType: "migration",
      target,
      section: "applied",
      name: migration.id,
      value: migration.title,
      status: "applied",
    })),
    ...result.skipped.map((migration) => ({
      rowType: "migration",
      target,
      section: "skipped",
      name: migration.id,
      value: migration.title,
      status: "skipped",
    })),
  ];
  return operationCsv(rows);
}

function migrationDryRunMarkdown(result: MigrationDryRunResult): string {
  const migrationSections = result.migrations.flatMap((migration) => [
    "",
    `## ${migration.id}`,
    "",
    `- title: ${migration.title}`,
    `- SQL SHA-256: ${migration.sqlSha256}`,
    `- statement count: ${migration.statementCount}`,
    "",
    "```sql",
    migration.sql,
    "```",
  ]);
  return [
    "# Database Migration Dry Run",
    "",
    `- dry run: ${result.dryRun ? "yes" : "no"}`,
    `- target: ${result.target}`,
    `- env var: ${result.envVar}`,
    `- configured: ${result.configured ? "yes" : "no"}`,
    `- database: ${result.maskedUrl ?? `${result.envVar} not set`}`,
    `- connection required: ${result.connectionRequired ? "yes" : "no"}`,
    `- applied state known: ${result.appliedStateKnown ? "yes" : "no"}`,
    `- migrations in local plan: ${result.migrations.length}`,
    ...migrationSections,
  ].join("\n");
}

function migrationDryRunCsv(result: MigrationDryRunResult): string {
  const rows: DataAuditCsvRow[] = [
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "dry_run",
      value: result.dryRun,
      status: "dry_run",
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "env_var",
      value: result.envVar,
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "configured",
      value: result.configured,
      status: result.configured ? "configured" : "not_configured",
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "database",
      value: result.maskedUrl ?? `${result.envVar} not set`,
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "connection_required",
      value: result.connectionRequired,
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "applied_state_known",
      value: result.appliedStateKnown,
    },
    {
      rowType: "migration_dry_run",
      target: result.target,
      section: "database",
      name: "migrations_planned",
      value: result.migrations.length,
    },
    ...result.migrations.flatMap((migration) => [
      {
        rowType: "migration",
        target: result.target,
        section: "migration_plan",
        name: migration.id,
        value: migration.title,
        status: "planned",
      },
      {
        rowType: "migration_metric",
        target: result.target,
        section: "migration_plan",
        name: `${migration.id}.sql_sha256`,
        value: migration.sqlSha256,
      },
      {
        rowType: "migration_metric",
        target: result.target,
        section: "migration_plan",
        name: `${migration.id}.statement_count`,
        value: migration.statementCount,
      },
    ]),
  ];
  return operationCsv(rows);
}

type DatabasePreflightStatus = "ready" | "not_configured" | "unreachable" | "migrations_pending";
type LocalRuntimePreflightStatus = Phase1LocalRuntimeEvidence["status"];
type LocalRuntimePreflight = Phase1LocalRuntimeEvidence;

type DatabasePreflight = {
  target: DatabaseTarget;
  envVar: string;
  status: DatabasePreflightStatus;
  configured: boolean;
  connected: boolean;
  migrationsPending: number;
  migrationsPlanned: number;
  localRuntime?: LocalRuntimePreflight;
  actionItems: string[];
  commands: string[];
  notes: string[];
};

const LOCAL_RUNTIME_CHECK_TIMEOUT_MS = 5_000;

function dbTargetFlag(target: DatabaseTarget): string {
  return target === "local" ? " --local" : "";
}

function dockerCheck(args: string[]): boolean {
  const result = spawnSync("docker", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: false,
    timeout: LOCAL_RUNTIME_CHECK_TIMEOUT_MS,
    windowsHide: true,
  });
  return !result.error && result.status === 0;
}

function detectLocalRuntimePreflight(): LocalRuntimePreflight {
  const composeFilePresent = existsSync("docker-compose.local.yml");
  const dockerCliAvailable = dockerCheck(["--version"]);
  const dockerComposeAvailable = dockerCliAvailable ? dockerCheck(["compose", "version"]) : false;
  const composeConfigValid = composeFilePresent && dockerComposeAvailable
    ? dockerCheck(["compose", "-f", "docker-compose.local.yml", "config"])
    : null;
  const runtimeStatus: LocalRuntimePreflightStatus = !composeFilePresent
    ? "missing_compose_file"
    : !dockerCliAvailable
      ? "missing_docker"
      : !dockerComposeAvailable
        ? "missing_compose"
        : composeConfigValid
          ? "ready"
          : "invalid_compose_config";

  return {
    status: runtimeStatus,
    composeFilePresent,
    dockerCliAvailable,
    dockerComposeAvailable,
    composeConfigValid,
    commands: LOCAL_DB_COMMANDS,
  };
}

function preflightYesNo(value: boolean | null): string {
  if (value === null) {
    return "skipped";
  }
  return value ? "yes" : "no";
}

function buildDatabasePreflight(status: DatabaseStatus, dryRun: MigrationDryRunResult, localRuntime?: LocalRuntimePreflight): DatabasePreflight {
  const migrationsPending = status.migrations.filter((migration) => !migration.applied).length;
  const flag = dbTargetFlag(status.target);
  const preflightStatus: DatabasePreflightStatus = !status.configured
    ? "not_configured"
    : !status.connected
      ? "unreachable"
      : migrationsPending > 0
        ? "migrations_pending"
        : "ready";
  const targetLabel = status.target === "local" ? "local research warehouse" : "remote authority warehouse";
  const localEnvSampleAction = status.target === "local"
    ? ["Copy the commented POT_LOCAL_DATABASE_URL sample from .env.example into .env.local when using docker-compose.local.yml."]
    : [];
  const databaseActionItems = !status.configured
    ? [
        `Set ${status.envVar} in .env.local for the ${targetLabel}.`,
        ...localEnvSampleAction,
        `Run npm run cli -- db status${flag} after configuring ${status.envVar}.`,
      ]
    : !status.connected
      ? [
          `Fix ${status.envVar} reachability for the ${targetLabel}.`,
          `Run npm run cli -- db status${flag} after the database is reachable.`,
        ]
      : migrationsPending > 0
        ? [`Run npm run cli -- db migrate${flag} to apply pending migrations.`]
        : [`Run npm run cli -- data refresh --persist-postgres${flag} to write the next verified snapshot.`];
  const runtimeCommands = status.target === "local"
    ? [LOCAL_DB_COMMANDS.config, LOCAL_DB_COMMANDS.up, LOCAL_DB_COMMANDS.ps]
    : [];
  const verifyCommand = status.target === "local"
    ? "npm run cli -- phase verify --local-only --refresh-cache"
    : "npm run cli -- phase verify --refresh-cache --include-unit-tests";
  const inspectionCommands = [
    `npm run cli -- db status${flag}`,
    `npm run cli -- db migrate --dry-run${flag}`,
    `npm run cli -- data audit${flag}`,
  ];
  const writeCommands = !status.configured || !status.connected
    ? []
    : migrationsPending > 0
      ? [
          `npm run cli -- db migrate${flag}`,
          `npm run cli -- data refresh --persist-postgres${flag}`,
        ]
      : [`npm run cli -- data refresh --persist-postgres${flag}`];

  return {
    target: status.target,
    envVar: status.envVar,
    status: preflightStatus,
    configured: status.configured,
    connected: status.connected,
    migrationsPending,
    migrationsPlanned: dryRun.migrations.length,
    localRuntime,
    actionItems: [
      ...databaseActionItems,
      ...localRuntimeRecoveryActionItems(localRuntime),
    ],
    commands: [
      ...runtimeCommands,
      ...inspectionCommands,
      ...writeCommands,
      verifyCommand,
    ],
    notes: [
      "This preflight does not apply migrations, refresh market data, write Postgres rows, or call Vercel.",
      `${status.envVar} is reported by name only; connection strings are masked by status commands and omitted here.`,
    ],
  };
}

function databasePreflightMarkdown(preflight: DatabasePreflight): string {
  const localRuntimeLines = preflight.localRuntime
    ? [
        "",
        "## Local Runtime",
        "",
        `- status: ${preflight.localRuntime.status}`,
        `- compose file: ${preflight.localRuntime.composeFilePresent ? "present" : "missing"}`,
        `- docker CLI: ${preflight.localRuntime.dockerCliAvailable ? "available" : "missing"}`,
        `- docker compose: ${preflight.localRuntime.dockerComposeAvailable ? "available" : "missing"}`,
        `- compose config valid: ${preflightYesNo(preflight.localRuntime.composeConfigValid)}`,
        `- config command: ${preflight.localRuntime.commands.config}`,
        `- up command: ${preflight.localRuntime.commands.up}`,
        `- ps command: ${preflight.localRuntime.commands.ps}`,
        `- down command: ${preflight.localRuntime.commands.down}`,
      ]
    : [];
  return [
    "# Database Preflight",
    "",
    `- target: ${preflight.target}`,
    `- env var: ${preflight.envVar}`,
    `- status: ${preflight.status}`,
    `- configured: ${preflight.configured ? "yes" : "no"}`,
    `- connected: ${preflight.connected ? "yes" : "no"}`,
    `- migrations pending: ${preflight.migrationsPending}`,
    `- migrations in local plan: ${preflight.migrationsPlanned}`,
    ...localRuntimeLines,
    "",
    "## Action Items",
    ...(preflight.actionItems.length ? preflight.actionItems.map((item) => `- ${item}`) : ["- none"]),
    "",
    "## Next Commands",
    ...preflight.commands.map((command) => `- ${command}`),
    "",
    "## Notes",
    ...preflight.notes.map((note) => `- ${note}`),
  ].join("\n");
}

function databasePreflightCsv(preflight: DatabasePreflight): string {
  const header = [
    "row_type",
    "target",
    "section",
    "name",
    "value",
    "status",
    "local_value",
    "warehouse_value",
    "direction",
    "action_items",
    "commands",
    "manual_boundary",
    "notes",
  ];
  const localRuntimeRows: DataAuditCsvRow[] = preflight.localRuntime
    ? [
        ["status", preflight.localRuntime.status],
        ["compose_file_present", preflight.localRuntime.composeFilePresent],
        ["docker_cli_available", preflight.localRuntime.dockerCliAvailable],
        ["docker_compose_available", preflight.localRuntime.dockerComposeAvailable],
        ["compose_config_valid", preflight.localRuntime.composeConfigValid ?? "skipped"],
        ["config_command", preflight.localRuntime.commands.config],
        ["up_command", preflight.localRuntime.commands.up],
        ["ps_command", preflight.localRuntime.commands.ps],
        ["down_command", preflight.localRuntime.commands.down],
      ].map(([name, value]) => ({
        rowType: "local_runtime",
        target: preflight.target,
        section: "local_runtime",
        name: String(name),
        value,
        status: name === "status" ? value : "",
      }))
    : [];
  const rows: DataAuditCsvRow[] = [
    {
      rowType: "preflight_status",
      target: preflight.target,
      section: "database",
      name: "status",
      value: preflight.status,
      status: preflight.status,
    },
    {
      rowType: "preflight_status",
      target: preflight.target,
      section: "database",
      name: "env_var",
      value: preflight.envVar,
    },
    {
      rowType: "preflight_status",
      target: preflight.target,
      section: "database",
      name: "configured",
      value: preflight.configured,
      status: preflight.configured ? "configured" : "not_configured",
    },
    {
      rowType: "preflight_status",
      target: preflight.target,
      section: "database",
      name: "connected",
      value: preflight.connected,
      status: preflight.connected ? "connected" : "not_connected",
    },
    {
      rowType: "preflight_metric",
      target: preflight.target,
      section: "database",
      name: "migrations_pending",
      value: preflight.migrationsPending,
      status: preflight.migrationsPending ? "pending" : "none",
    },
    {
      rowType: "preflight_metric",
      target: preflight.target,
      section: "database",
      name: "migrations_planned",
      value: preflight.migrationsPlanned,
    },
    ...localRuntimeRows,
    ...preflight.actionItems.map((item, index) => ({
      rowType: "action_item",
      target: preflight.target,
      section: "preflight",
      name: `action_${index + 1}`,
      value: item,
    })),
    ...preflight.commands.map((command, index) => ({
      rowType: "command",
      target: preflight.target,
      section: "preflight",
      name: `command_${index + 1}`,
      value: command,
    })),
    ...preflight.notes.map((note, index) => ({
      rowType: "note",
      target: preflight.target,
      section: "preflight",
      name: `note_${index + 1}`,
      value: note,
    })),
  ];
  return [header, ...rows.map(dataAuditCsvRow)].map((row) => row.map(csvCell).join(",")).join("\n");
}

function dataAuditMarkdown(result: DataAuditResult): string {
  const local = result.local;
  const sourceLines = local.sourceHealthDetails.length
    ? local.sourceHealthDetails.map((source) => {
        const evidence = [
          `samples: ${source.sampleItemCount}`,
          source.endpoint ? `endpoint: ${source.endpoint}` : null,
          source.errorMessage ? `error: ${source.errorMessage}` : null,
        ].filter((item): item is string => item !== null);
        return `- ${source.sourceId}: ${source.status}${evidence.length ? ` (${evidence.join("; ")})` : ""}`;
      })
    : Object.entries(local.sourceStatuses).map(([sourceId, status]) => `- ${sourceId}: ${status}`);
  const comparison = result.remoteComparison;
  const targetEntries = result.databaseTargets
    ? (["remote", "local"] as const)
        .flatMap((target) => result.databaseTargets?.[target] ? [[target, result.databaseTargets[target]] as const] : [])
    : [];
  const comparisonLines = targetEntries.length
    ? targetEntries.flatMap(([target, entry]) => comparisonMarkdownLines(warehouseTitle(target), entry.comparison))
    : comparison ? comparisonMarkdownLines("Warehouse", comparison) : [];
  const databaseLines = targetEntries.length
    ? targetEntries.flatMap(([, entry]) => ["", dbStatusMarkdown(databaseStatusReport(entry.database))])
    : result.database ? ["", dbStatusMarkdown(databaseStatusReport(result.database))] : [];
  return [
    "# Data Audit",
    "",
    "## Local Cache",
    `- refreshed at: ${local.refreshedAt}`,
    `- league: ${local.league}`,
    `- realm: ${local.realm}`,
    `- assets: ${local.assets}`,
    `- market snapshots: ${local.marketSnapshots}`,
    `- exchange pairs: ${local.exchangePairs}`,
    `- item history rows: ${local.itemHistory}`,
    `- daily market stats: ${local.dailyMarketStats}`,
    `- raw samples: ${local.rawSamples}`,
    `- source health rows: ${local.sourceHealth}`,
    `- snapshot hours: ${local.snapshotHours.length ? local.snapshotHours.join(", ") : "none"}`,
    `- latest snapshot hash: ${local.latestSnapshotHash ?? "none"}`,
    "",
    "## Source Status",
    ...(sourceLines.length ? sourceLines : ["- none"]),
    ...comparisonLines,
    ...databaseLines,
  ].join("\n");
}

type DataAuditCsvRow = {
  rowType: string;
  target: string;
  section: string;
  name: string;
  value?: unknown;
  status?: unknown;
  localValue?: unknown;
  warehouseValue?: unknown;
  direction?: unknown;
  actionItems?: string[];
  commands?: string[];
  notes?: string[] | string;
};

const DATA_AUDIT_MANUAL_BOUNDARY = "research-only; does not execute trades, clicks, orders, or game input";

function operationCsv(rows: DataAuditCsvRow[]): string {
  const header = [
    "row_type",
    "target",
    "section",
    "name",
    "value",
    "status",
    "local_value",
    "warehouse_value",
    "direction",
    "action_items",
    "commands",
    "manual_boundary",
    "notes",
  ];
  return [header, ...rows.map(dataAuditCsvRow)].map((row) => row.map(csvCell).join(",")).join("\n");
}

function dataAuditCsvRow(row: DataAuditCsvRow): unknown[] {
  const notes = Array.isArray(row.notes) ? csvList(row.notes) : row.notes ?? "";
  return [
    row.rowType,
    row.target,
    row.section,
    row.name,
    row.value ?? "",
    row.status ?? "",
    row.localValue ?? "",
    row.warehouseValue ?? "",
    row.direction ?? "",
    csvList(row.actionItems ?? []),
    csvList(row.commands ?? []),
    DATA_AUDIT_MANUAL_BOUNDARY,
    notes,
  ];
}

function dataAuditComparisonCsvRows(
  target: string,
  comparison: DataAuditResult["remoteComparison"] | undefined,
): DataAuditCsvRow[] {
  if (!comparison) {
    return [];
  }
  const directions = comparison.rowDeltaDirections;
  return [
    {
      rowType: "comparison",
      target,
      section: "warehouse",
      name: "status",
      status: comparison.status,
      localValue: comparison.localLatestSnapshotHour ?? "",
      warehouseValue: comparison.remoteLatestSnapshotHour ?? "",
      actionItems: comparison.actionItems,
      notes: comparison.notes,
    },
    {
      rowType: "comparison",
      target,
      section: "warehouse",
      name: "latest_snapshot_delta_minutes",
      value: comparison.latestSnapshotDeltaMinutes ?? "",
      status: comparison.status,
    },
    {
      rowType: "comparison",
      target,
      section: "warehouse",
      name: "latest_snapshot_hash_matches",
      value: comparison.latestSnapshotHashMatches ?? "",
      status: comparison.status,
      localValue: comparison.localLatestSnapshotHash ?? "",
      warehouseValue: comparison.remoteLatestSnapshotHash ?? "",
    },
    ...Object.entries(comparison.rowDeltas).map(([name, value]) => ({
      rowType: "row_delta",
      target,
      section: "warehouse",
      name,
      value: value ?? "",
      direction: directions[name as keyof typeof directions],
    })),
    ...comparison.missingTables.map((table) => ({
      rowType: "missing_table",
      target,
      section: "warehouse",
      name: table,
      status: "missing",
    })),
    ...comparison.actionItems.map((item, index) => ({
      rowType: "action_item",
      target,
      section: "warehouse",
      name: `action_${index + 1}`,
      value: item,
    })),
  ];
}

function dataAuditDatabaseCsvRows(target: string, database: DatabaseStatusCliReport): DataAuditCsvRow[] {
  const migrationsApplied = database.migrations.filter((migration) => migration.applied).length;
  const migrationsPending = database.migrations.length - migrationsApplied;
  const overview = database.overview;
  const overviewRows = overview
    ? [
        ["table_count", overview.tableCount],
        ["latest_snapshot_hour", overview.latestSnapshotHour ?? ""],
        ["latest_snapshot_hash", overview.latestSnapshotHash ?? ""],
        ["market_snapshot_rows", overview.marketSnapshotRows ?? ""],
        ["exchange_pair_rows", overview.exchangePairRows ?? ""],
        ["item_history_rows", overview.itemHistoryRows ?? ""],
        ["daily_market_stat_rows", overview.dailyMarketStatRows ?? ""],
        ["raw_sample_rows", overview.rawSampleRows ?? ""],
        ["source_health_rows", overview.sourceHealthRows ?? ""],
        ["strategy_run_rows", overview.strategyRunRows ?? ""],
        ["strategy_rows", overview.strategyRows ?? ""],
        ["quant_signal_run_rows", overview.quantSignalRunRows ?? ""],
        ["quant_signal_rows", overview.quantSignalRows ?? ""],
        ["backtest_run_rows", overview.backtestRunRows ?? ""],
        ["backtest_trade_rows", overview.backtestTradeRows ?? ""],
        ["latest_ingestion_run", overview.latestIngestionRun?.runId ?? ""],
        ["latest_ingestion_status", overview.latestIngestionRun?.status ?? ""],
      ].map(([name, value]) => ({
        rowType: "database_metric",
        target,
        section: "database",
        name: String(name),
        value,
      }))
    : [];
  return [
    {
      rowType: "database_status",
      target,
      section: "database",
      name: "configured",
      value: database.configured,
      status: database.configured ? "configured" : "not_configured",
    },
    {
      rowType: "database_status",
      target,
      section: "database",
      name: "connected",
      value: database.connected,
      status: database.connected ? "connected" : "not_connected",
      notes: database.errorMessage,
    },
    {
      rowType: "database_status",
      target,
      section: "database",
      name: "migrations_applied",
      value: migrationsApplied,
    },
    {
      rowType: "database_status",
      target,
      section: "database",
      name: "migrations_pending",
      value: migrationsPending,
      status: migrationsPending ? "pending" : "none",
    },
    ...overviewRows,
    ...(overview?.missingTables ?? []).map((table) => ({
      rowType: "database_missing_table",
      target,
      section: "database",
      name: table,
      status: "missing",
    })),
    ...database.actionItems.map((item, index) => ({
      rowType: "action_item",
      target,
      section: "database",
      name: `action_${index + 1}`,
      value: item,
    })),
    ...database.commands.map((command, index) => ({
      rowType: "command",
      target,
      section: "database",
      name: `command_${index + 1}`,
      value: command,
    })),
  ];
}

function dataAuditTargetCsvRows(report: DataAuditCliReport): DataAuditCsvRow[] {
  if (report.databaseTargets) {
    return (["remote", "local"] as const).flatMap((target) => {
      const entry = report.databaseTargets?.[target];
      return entry
        ? [
            ...dataAuditComparisonCsvRows(target, entry.comparison),
            ...dataAuditDatabaseCsvRows(target, entry.database),
          ]
        : [];
    });
  }
  const comparison = report.comparison ?? report.remoteComparison;
  const target = report.target ?? report.database?.target ?? "remote";
  return [
    ...dataAuditComparisonCsvRows(target, comparison),
    ...(report.database ? dataAuditDatabaseCsvRows(target, report.database) : []),
  ];
}

function dataAuditCsv(report: DataAuditCliReport): string {
  const local = report.local;
  const header = [
    "row_type",
    "target",
    "section",
    "name",
    "value",
    "status",
    "local_value",
    "warehouse_value",
    "direction",
    "action_items",
    "commands",
    "manual_boundary",
    "notes",
  ];
  const localMetricRows: DataAuditCsvRow[] = [
    ["refreshed_at", local.refreshedAt],
    ["league", local.league],
    ["realm", local.realm],
    ["assets", local.assets],
    ["market_snapshots", local.marketSnapshots],
    ["exchange_pairs", local.exchangePairs],
    ["item_history", local.itemHistory],
    ["daily_market_stats", local.dailyMarketStats],
    ["raw_samples", local.rawSamples],
    ["source_health", local.sourceHealth],
    ["snapshot_hours", csvList(local.snapshotHours)],
    ["latest_snapshot_hash", local.latestSnapshotHash ?? ""],
  ].map(([name, value]) => ({
    rowType: "local_metric",
    target: "local",
    section: "cache",
    name: String(name),
    value,
  }));
  const sourceRows = Object.entries(local.sourceStatuses).map(([sourceId, status]) => ({
    rowType: "source_status",
    target: "local",
    section: "source_health",
    name: sourceId,
    status,
  }));
  const sourceDetailRows = local.sourceHealthDetails.map((source) => ({
    rowType: "source_detail",
    target: "local",
    section: "source_health",
    name: source.sourceId,
    status: source.status,
    value: source.sampleItemCount,
    notes: [source.endpoint, source.errorMessage].filter((item): item is string => Boolean(item)),
  }));
  const rawSampleRows = Object.entries(local.rawSampleSourceCounts).map(([sourceId, count]) => ({
    rowType: "raw_sample_source",
    target: "local",
    section: "raw_samples",
    name: sourceId,
    value: count,
  }));
  const rows = [
    ...localMetricRows,
    ...sourceRows,
    ...sourceDetailRows,
    ...rawSampleRows,
    ...dataAuditTargetCsvRows(report),
  ];
  return [header, ...rows.map(dataAuditCsvRow)].map((row) => row.map(csvCell).join(",")).join("\n");
}

function dbStatusCsv(status: DatabaseStatusCliReport): string {
  const header = [
    "row_type",
    "target",
    "section",
    "name",
    "value",
    "status",
    "local_value",
    "warehouse_value",
    "direction",
    "action_items",
    "commands",
    "manual_boundary",
    "notes",
  ];
  const rows: DataAuditCsvRow[] = [
    {
      rowType: "database_status",
      target: status.target,
      section: "database",
      name: "env_var",
      value: status.envVar,
    },
    {
      rowType: "database_status",
      target: status.target,
      section: "database",
      name: "database",
      value: status.maskedUrl ?? `${status.envVar} not set`,
      status: status.configured ? "configured" : "not_configured",
    },
    ...dataAuditDatabaseCsvRows(status.target, status),
  ];
  return [header, ...rows.map(dataAuditCsvRow)].map((row) => row.map(csvCell).join(",")).join("\n");
}

function dataAuditCliReport(result: DataAuditResult, target?: DatabaseTarget): DataAuditCliReport {
  const baseResult: Omit<DataAuditResult, "database" | "databaseTargets"> = {
    local: result.local,
    ...(result.remoteComparison ? { remoteComparison: result.remoteComparison } : {}),
  };
  const databaseTargets: DataAuditCliReport["databaseTargets"] = result.databaseTargets
    ? {
        remote: result.databaseTargets.remote
          ? {
              ...result.databaseTargets.remote,
              database: databaseStatusReport(result.databaseTargets.remote.database),
            }
          : undefined,
        local: result.databaseTargets.local
          ? {
              ...result.databaseTargets.local,
              database: databaseStatusReport(result.databaseTargets.local.database),
            }
          : undefined,
      }
    : undefined;
  return {
    ...baseResult,
    database: result.database ? databaseStatusReport(result.database) : result.database,
    ...(target && !databaseTargets ? { target, comparison: result.remoteComparison } : {}),
    ...(databaseTargets ? { databaseTargets } : {}),
  };
}

function persistResultMarkdown(result: PersistAttempt<PersistMarketStateResult>): string {
  if ("skipped" in result) {
    return [
      "# Postgres Persist Result",
      "",
      ...skippedPersistMarkdownLines(result),
    ].join("\n");
  }
  return [
    "# Postgres Persist Result",
    "",
    `- run id: ${result.runId}`,
    `- assets: ${result.assets}`,
    `- market snapshots: ${result.marketSnapshots}`,
    `- exchange pairs: ${result.exchangePairs}`,
    `- item history rows: ${result.itemHistory}`,
    `- daily market stats: ${result.dailyMarketStats}`,
    `- raw samples: ${result.rawSamples}`,
    `- source health rows: ${result.sourceHealth}`,
    `- rows inserted: ${result.rowsInserted}`,
    `- rows updated: ${result.rowsUpdated}`,
    `- rows skipped: ${result.rowsSkipped}`,
  ].join("\n");
}

function dataRefreshPersistCommand(target: DatabaseTarget): string {
  return `npm run cli -- data refresh --persist-postgres${databaseTargetCliFlag(target)} --format markdown`;
}

function skippedDataRefreshPersist(target: DatabaseTarget): SkippedPersistAttempt {
  return skippedPersist(target);
}

function skippedDryRunPersist(target: DatabaseTarget): SkippedPersistAttempt {
  const localFlag = databaseTargetCliFlag(target);
  return {
    skipped: true,
    target,
    reason: "dry run does not write Postgres.",
    actionItems: [
      "Review this dry-run output before rerunning without --dry-run.",
      `Run npm run cli -- db preflight${localFlag} before enabling Postgres persistence.`,
    ],
    commands: [
      `npm run cli -- db preflight${localFlag}`,
      `npm run cli -- db migrate --dry-run${localFlag}`,
      `npm run cli -- data audit --${target} --format markdown`,
    ],
  };
}

function ingestionDryRunPersistResult(persistRequested: boolean, target: DatabaseTarget): SkippedPersistAttempt | null {
  if (!persistRequested) {
    return null;
  }
  if (hasDatabaseUrl(target)) {
    return skippedDryRunPersist(target);
  }
  return skippedDataRefreshPersist(target);
}

function ingestionDryRunActionItems(persistResult: SkippedPersistAttempt | null): string[] {
  if (persistResult) {
    return [
      ...persistResult.actionItems,
      "Rerun data refresh without --dry-run only after dry-run output and preflight are acceptable.",
    ];
  }
  return [
    "Review source counts and source status before writing cache or Postgres.",
    "Rerun with --persist-postgres only after database preflight and migration dry-run output are acceptable.",
  ];
}

function ingestionDryRunCommands(target: DatabaseTarget, persistResult: SkippedPersistAttempt | null): string[] {
  const localFlag = databaseTargetCliFlag(target);
  const commands = persistResult
    ? persistResult.commands
    : [
        "npm run cli -- sources validate --format markdown",
        `npm run cli -- db preflight${localFlag}`,
        `npm run cli -- db migrate --dry-run${localFlag}`,
        dataRefreshPersistCommand(target),
      ];
  return [...new Set(commands)];
}

function ingestionDryRunCliReport(
  result: IngestionDryRunSummary,
  mode: DataRefreshPersistMode,
  persistRequested: boolean,
  target: DatabaseTarget,
): IngestionDryRunCliReport {
  const persistResult = ingestionDryRunPersistResult(persistRequested, target);
  return {
    ...result,
    persistMode: mode,
    persistRequested,
    persistTarget: target,
    persistResult,
    actionItems: ingestionDryRunActionItems(persistResult),
    commands: ingestionDryRunCommands(target, persistResult),
  };
}

function ingestionRefreshActionItems(
  persistRequested: boolean,
  persistResult: PersistAttempt<PersistMarketStateResult> | null,
  target: DatabaseTarget,
): string[] {
  if (persistResult && "skipped" in persistResult) {
    return [
      ...persistResult.actionItems,
      "Local cache was refreshed; rerun Postgres persistence after preflight is acceptable.",
    ];
  }
  if (persistResult) {
    return [`Run npm run cli -- data audit --${target} --format markdown after the persisted refresh.`];
  }
  if (persistRequested) {
    return ["Local cache was refreshed, but no Postgres persistence result was produced."];
  }
  return [
    "Local cache was refreshed.",
    "Run data audit before enabling Postgres persistence.",
  ];
}

function ingestionRefreshCommands(
  persistRequested: boolean,
  persistResult: PersistAttempt<PersistMarketStateResult> | null,
  target: DatabaseTarget,
): string[] {
  if (persistResult && "skipped" in persistResult) {
    return persistResult.commands;
  }
  if (persistResult) {
    return [`npm run cli -- data audit --${target} --format markdown`];
  }
  const localFlag = databaseTargetCliFlag(target);
  return [
    "npm run cli -- data audit --format markdown",
    `npm run cli -- db preflight${localFlag}`,
    dataRefreshPersistCommand(target),
    ...(persistRequested ? [`npm run cli -- data audit --${target} --format markdown`] : []),
  ];
}

function ingestionRefreshCliReport(
  result: IngestionDryRunSummary,
  mode: DataRefreshPersistMode,
  persistRequested: boolean,
  target: DatabaseTarget,
  persistResult: PersistAttempt<PersistMarketStateResult> | null,
): IngestionRefreshCliReport {
  const postgresWritten = Boolean(persistResult && !("skipped" in persistResult));
  return {
    ...result,
    dryRun: false,
    localCacheWritten: true,
    postgresWritten,
    persistMode: mode,
    persistRequested,
    persistTarget: target,
    persistResult,
    actionItems: ingestionRefreshActionItems(persistRequested, persistResult, target),
    commands: [...new Set(ingestionRefreshCommands(persistRequested, persistResult, target))],
  };
}

type IngestionRefreshCsvReport = IngestionDryRunCliReport | IngestionRefreshCliReport;

function ingestionRefreshCsvRow(row: {
  rowType: string;
  section: string;
  name: string;
  value?: unknown;
  target?: unknown;
  status?: unknown;
  sourceId?: unknown;
  sourceStatus?: unknown;
  notes?: string[];
}): unknown[] {
  return [
    row.rowType,
    row.section,
    row.name,
    row.value ?? "",
    row.target ?? "",
    row.status ?? "",
    row.sourceId ?? "",
    row.sourceStatus ?? "",
    row.notes ? csvList(row.notes) : "",
    DATA_AUDIT_MANUAL_BOUNDARY,
  ];
}

function ingestionPersistCsvRows(result: IngestionRefreshCsvReport): unknown[][] {
  const persistResult = result.persistResult;
  if (!persistResult) {
    return [];
  }
  if ("skipped" in persistResult) {
    return [
      ingestionRefreshCsvRow({
        rowType: "persist",
        section: "postgres",
        name: "skipped",
        value: "yes",
        target: persistResult.target,
        status: "skipped",
      }),
      ingestionRefreshCsvRow({
        rowType: "persist",
        section: "postgres",
        name: "reason",
        value: persistResult.reason,
        target: persistResult.target,
        status: "skipped",
      }),
    ];
  }
  return [
    ["run_id", persistResult.runId],
    ["assets", persistResult.assets],
    ["market_snapshots", persistResult.marketSnapshots],
    ["exchange_pairs", persistResult.exchangePairs],
    ["item_history_rows", persistResult.itemHistory],
    ["daily_market_stats", persistResult.dailyMarketStats],
    ["raw_samples", persistResult.rawSamples],
    ["source_health_rows", persistResult.sourceHealth],
    ["rows_inserted", persistResult.rowsInserted],
    ["rows_updated", persistResult.rowsUpdated],
    ["rows_skipped", persistResult.rowsSkipped],
  ].map(([name, value]) =>
    ingestionRefreshCsvRow({
      rowType: "persist",
      section: "postgres",
      name: String(name),
      value,
      target: result.persistTarget,
      status: "written",
    }),
  );
}

function ingestionRefreshCsv(result: IngestionRefreshCsvReport): string {
  const header = [
    "row_type",
    "section",
    "name",
    "value",
    "target",
    "status",
    "source_id",
    "source_status",
    "notes",
    "manual_boundary",
  ];
  const snapshotHours = result.audit.snapshotHours;
  const summaryRows = [
    ["dry_run", result.dryRun ? "yes" : "no"],
    ["local_cache_written", result.localCacheWritten ? "yes" : "no"],
    ["postgres_written", result.postgresWritten ? "yes" : "no"],
    ["persist_mode", result.persistMode],
    ["persist_requested", result.persistRequested ? "yes" : "no"],
    ["persist_target", result.persistTarget],
    ["refreshed_at", result.refreshedAt],
    ["league", result.league],
    ["realm", result.realm],
    ["assets", result.audit.assets],
    ["market_snapshots", result.audit.marketSnapshots],
    ["exchange_pairs", result.audit.exchangePairs],
    ["item_history_rows", result.audit.itemHistory],
    ["daily_market_stats", result.audit.dailyMarketStats],
    ["raw_samples", result.audit.rawSamples],
    ["source_health_rows", result.audit.sourceHealth],
    ["snapshot_hours", snapshotHours.length ? csvList(snapshotHours) : "none"],
    ["latest_snapshot_hash", result.audit.latestSnapshotHash ?? "none"],
  ].map(([name, value]) =>
    ingestionRefreshCsvRow({
      rowType: "summary",
      section: "ingestion",
      name: String(name),
      value,
      target: result.persistTarget,
      status: result.dryRun ? "dry_run" : "refreshed",
    }),
  );
  const sourceRows = Object.entries(result.audit.sourceStatuses).map(([sourceId, status]) =>
    ingestionRefreshCsvRow({
      rowType: "source_status",
      section: "sources",
      name: sourceId,
      target: result.persistTarget,
      status,
      sourceId,
      sourceStatus: status,
    }),
  );
  const noteRows = result.notes.map((note, index) =>
    ingestionRefreshCsvRow({
      rowType: "note",
      section: "notes",
      name: `note_${index + 1}`,
      value: note,
      target: result.persistTarget,
    }),
  );
  const actionRows = result.actionItems.map((item, index) =>
    ingestionRefreshCsvRow({
      rowType: "action_item",
      section: "action_items",
      name: `item_${index + 1}`,
      value: item,
      target: result.persistTarget,
      status: result.persistRequested && !result.postgresWritten ? "required" : "info",
    }),
  );
  const commandRows = result.commands.map((command, index) =>
    ingestionRefreshCsvRow({
      rowType: "command",
      section: "next_commands",
      name: `command_${index + 1}`,
      value: command,
      target: result.persistTarget,
      status: result.persistRequested && !result.postgresWritten ? "required" : "info",
    }),
  );
  const rows = [
    header,
    ...summaryRows,
    ...sourceRows,
    ...noteRows,
    ...actionRows,
    ...commandRows,
    ...ingestionPersistCsvRows(result),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function ingestionDryRunMarkdown(result: IngestionDryRunCliReport): string {
  const sourceLines = Object.entries(result.audit.sourceStatuses).map(([sourceId, status]) => `- ${sourceId}: ${status}`);
  const persistLines = result.persistResult
    ? [
        "",
        "## Postgres Persist",
        "",
        "- skipped: yes",
        `- target: ${result.persistResult.target}`,
        `- reason: ${result.persistResult.reason}`,
      ]
    : [];
  return [
    "# Ingestion Dry Run",
    "",
    `- dry run: ${result.dryRun ? "yes" : "no"}`,
    `- local cache written: ${result.localCacheWritten ? "yes" : "no"}`,
    `- Postgres written: ${result.postgresWritten ? "yes" : "no"}`,
    `- persist mode: ${result.persistMode}`,
    `- persist requested: ${result.persistRequested ? "yes" : "no"}`,
    `- persist target: ${result.persistTarget}`,
    `- refreshed at: ${result.refreshedAt}`,
    `- league: ${result.league}`,
    `- realm: ${result.realm}`,
    `- assets: ${result.audit.assets}`,
    `- market snapshots: ${result.audit.marketSnapshots}`,
    `- exchange pairs: ${result.audit.exchangePairs}`,
    `- item history rows: ${result.audit.itemHistory}`,
    `- daily market stats: ${result.audit.dailyMarketStats}`,
    `- raw samples: ${result.audit.rawSamples}`,
    `- source health rows: ${result.audit.sourceHealth}`,
    `- snapshot hours: ${result.audit.snapshotHours.length ? result.audit.snapshotHours.join(", ") : "none"}`,
    `- latest snapshot hash: ${result.audit.latestSnapshotHash ?? "none"}`,
    "",
    "## Source Status",
    ...(sourceLines.length ? sourceLines : ["- none"]),
    "",
    "## Notes",
    ...(result.notes.length ? result.notes.map((note) => `- ${note}`) : ["- none"]),
    "",
    "## Action Items",
    ...result.actionItems.map((item) => `- ${item}`),
    "",
    "## Next Commands",
    ...result.commands.map((command) => `- ${command}`),
    ...persistLines,
  ].join("\n");
}

function dataBackfillCommand(result: HistoryBackfillBuildResult): string {
  return `npm run cli -- data backfill --from ${result.from} --to ${result.to} --max-hours ${result.maxHours} --format markdown`;
}

function dataBackfillPersistCommand(result: HistoryBackfillBuildResult, target: DatabaseTarget): string {
  const localFlag = target === "local" ? " --local" : "";
  return `npm run cli -- data backfill --from ${result.from} --to ${result.to} --max-hours ${result.maxHours} --persist-postgres${localFlag} --format markdown`;
}

function historyBackfillActionItems(
  result: HistoryBackfillBuildResult,
  persistResult: BackfillPersistResult | null,
  target: DatabaseTarget,
): string[] {
  if (persistResult?.skipped) {
    return [
      `Set ${databaseEnvVarForTarget(target)} before rerunning data backfill with --persist-postgres.`,
      `Run npm run cli -- db migrate --dry-run${target === "local" ? " --local" : ""} before applying a backfill persist.`,
    ];
  }
  if (persistResult && !persistResult.skipped) {
    return [
      `Run npm run cli -- data audit --${target} after the persisted backfill to compare warehouse row counts and latest snapshots.`,
    ];
  }
  return [
    "Review the reconstructed hours before persisting.",
    "Rerun with --persist-postgres only after the target database URL is configured and migration dry-run output is acceptable.",
  ];
}

function historyBackfillCommands(
  result: HistoryBackfillBuildResult,
  persistResult: BackfillPersistResult | null,
  target: DatabaseTarget,
): string[] {
  if (persistResult && !persistResult.skipped) {
    return [`npm run cli -- data audit --${target} --format markdown`];
  }
  if (persistResult?.skipped) {
    return [
      dataBackfillCommand(result),
      ...skippedPersistCommands(target),
    ];
  }
  const localFlag = target === "local" ? " --local" : "";
  return [
    dataBackfillCommand(result),
    `npm run cli -- db migrate --dry-run${localFlag}`,
    dataBackfillPersistCommand(result, target),
  ];
}

function historyBackfillSummary(
  result: HistoryBackfillBuildResult,
  persistResult: BackfillPersistResult | null,
  target: DatabaseTarget,
): HistoryBackfillCliSummary {
  return {
    generatedAt: result.generatedAt,
    from: result.from,
    to: result.to,
    league: result.league,
    realm: result.realm,
    sourceStateRefreshedAt: result.sourceStateRefreshedAt,
    maxHours: result.maxHours,
    candidateHistoryPoints: result.candidateHistoryPoints,
    totalSnapshots: result.totalSnapshots,
    hours: result.hours,
    notes: result.notes,
    persistRequested: persistResult !== null,
    postgresWritten: Boolean(persistResult && !persistResult.skipped),
    persistResult,
    actionItems: historyBackfillActionItems(result, persistResult, target),
    commands: historyBackfillCommands(result, persistResult, target),
  };
}

function historyBackfillCsvRow(row: {
  rowType: string;
  section: string;
  name: string;
  value?: unknown;
  snapshotHour?: string;
  snapshotCount?: unknown;
  assetCount?: unknown;
  sourceIds?: string[];
  volumeProxyEx?: unknown;
  target?: unknown;
  status?: unknown;
  notes?: string[];
}): unknown[] {
  return [
    row.rowType,
    row.section,
    row.name,
    row.value ?? "",
    row.snapshotHour ?? "",
    row.snapshotCount ?? "",
    row.assetCount ?? "",
    row.sourceIds ? csvList(row.sourceIds) : "",
    row.volumeProxyEx ?? "",
    row.target ?? "",
    row.status ?? "",
    row.notes ? csvList(row.notes) : "",
  ];
}

function historyBackfillPersistCsvRows(
  persistResult: BackfillPersistResult | null,
): ReturnType<typeof historyBackfillCsvRow>[] {
  if (!persistResult) {
    return [];
  }
  if (persistResult.skipped) {
    return [
      historyBackfillCsvRow({
        rowType: "persist",
        section: "postgres",
        name: "skipped",
        value: "yes",
        target: persistResult.target,
        status: "skipped",
      }),
      historyBackfillCsvRow({
        rowType: "persist",
        section: "postgres",
        name: "reason",
        value: persistResult.reason,
        target: persistResult.target,
        status: "skipped",
      }),
    ];
  }
  return [
    ["runs", persistResult.runs],
    ["assets", persistResult.assets],
    ["market_snapshots", persistResult.marketSnapshots],
    ["exchange_pairs", persistResult.exchangePairs],
    ["item_history_rows", persistResult.itemHistory],
    ["daily_market_stats", persistResult.dailyMarketStats],
    ["raw_samples", persistResult.rawSamples],
    ["source_health_rows", persistResult.sourceHealth],
    ["rows_inserted", persistResult.rowsInserted],
    ["rows_updated", persistResult.rowsUpdated],
    ["rows_skipped", persistResult.rowsSkipped],
  ].map(([name, value]) =>
    historyBackfillCsvRow({
      rowType: "persist",
      section: "postgres",
      name: String(name),
      value,
      status: "written",
    }),
  );
}

function historyBackfillCsv(
  result: HistoryBackfillBuildResult,
  persistResult: BackfillPersistResult | null,
  target: DatabaseTarget,
): string {
  const actionItems = historyBackfillActionItems(result, persistResult, target);
  const commands = historyBackfillCommands(result, persistResult, target);
  const header = [
    "row_type",
    "section",
    "name",
    "value",
    "snapshot_hour",
    "snapshot_count",
    "asset_count",
    "sources",
    "volume_proxy_ex",
    "target",
    "status",
    "notes",
  ];
  const summaryRows = [
    ["generated_at", result.generatedAt],
    ["source_state_refreshed_at", result.sourceStateRefreshedAt],
    ["from", result.from],
    ["to", result.to],
    ["league", result.league],
    ["realm", result.realm],
    ["max_hours", result.maxHours],
    ["candidate_history_points", result.candidateHistoryPoints],
    ["backfill_hours", result.hours.length],
    ["reconstructed_market_snapshots", result.totalSnapshots],
    ["persist_requested", persistResult ? "yes" : "no"],
    ["postgres_written", persistResult && !persistResult.skipped ? "yes" : "no"],
  ].map(([name, value]) =>
    historyBackfillCsvRow({
      rowType: "summary",
      section: name === "persist_requested" || name === "postgres_written" ? "persistence" : "window",
      name: String(name),
      value,
      target,
    }),
  );
  const hourRows = result.hours.length
    ? result.hours.map((hour) =>
        historyBackfillCsvRow({
          rowType: "hour",
          section: "backfill_hour",
          name: "snapshot",
          snapshotHour: hour.snapshotHour,
          snapshotCount: hour.snapshotCount,
          assetCount: hour.assetCount,
          sourceIds: hour.sourceIds,
          volumeProxyEx: hour.volumeProxyEx.toFixed(2),
        }),
      )
    : [
        historyBackfillCsvRow({
          rowType: "hour",
          section: "backfill_hour",
          name: "none",
          value: 0,
          snapshotHour: "none",
          snapshotCount: 0,
          assetCount: 0,
          sourceIds: ["none"],
          volumeProxyEx: "0.00",
        }),
      ];
  const noteRows = result.notes.map((note, index) =>
    historyBackfillCsvRow({ rowType: "note", section: "notes", name: `note_${index + 1}`, value: note }),
  );
  const actionRows = actionItems.map((item, index) =>
    historyBackfillCsvRow({ rowType: "action_item", section: "action_items", name: `item_${index + 1}`, value: item }),
  );
  const commandRows = commands.map((command, index) =>
    historyBackfillCsvRow({ rowType: "command", section: "next_commands", name: `command_${index + 1}`, value: command }),
  );
  const rows = [
    header,
    ...summaryRows,
    ...hourRows,
    ...noteRows,
    ...actionRows,
    ...commandRows,
    ...historyBackfillPersistCsvRows(persistResult),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function historyBackfillMarkdown(
  result: HistoryBackfillBuildResult,
  persistResult: BackfillPersistResult | null,
  target: DatabaseTarget,
): string {
  const hourRows = result.hours.map((hour) =>
    `| ${hour.snapshotHour} | ${hour.snapshotCount} | ${hour.assetCount} | ${hour.sourceIds.join(", ")} | ${hour.volumeProxyEx.toFixed(2)} |`,
  );
  const actionItems = historyBackfillActionItems(result, persistResult, target);
  const commands = historyBackfillCommands(result, persistResult, target);
  const persistLines = persistResult
    ? persistResult.skipped
      ? ["", "## Postgres Persist", "", "- skipped: yes", `- target: ${persistResult.target}`, `- reason: ${persistResult.reason}`]
      : [
          "",
          "## Postgres Persist",
          "",
          "- skipped: no",
          `- runs: ${persistResult.runs}`,
          `- assets: ${persistResult.assets}`,
          `- market snapshots: ${persistResult.marketSnapshots}`,
          `- exchange pairs: ${persistResult.exchangePairs}`,
          `- item history rows: ${persistResult.itemHistory}`,
          `- daily market stats: ${persistResult.dailyMarketStats}`,
          `- raw samples: ${persistResult.rawSamples}`,
          `- source health rows: ${persistResult.sourceHealth}`,
          `- rows inserted: ${persistResult.rowsInserted}`,
          `- rows updated: ${persistResult.rowsUpdated}`,
          `- rows skipped: ${persistResult.rowsSkipped}`,
        ]
    : [];
  return [
    "# Data Backfill",
    "",
    `- generated at: ${result.generatedAt}`,
    `- source state refreshed at: ${result.sourceStateRefreshedAt}`,
    `- window: ${result.from} -> ${result.to}`,
    `- league: ${result.league}`,
    `- realm: ${result.realm}`,
    `- max hours: ${result.maxHours}`,
    `- history points considered: ${result.candidateHistoryPoints}`,
    `- backfill hours: ${result.hours.length}`,
    `- reconstructed market snapshots: ${result.totalSnapshots}`,
    `- persist requested: ${persistResult ? "yes" : "no"}`,
    `- Postgres written: ${persistResult && !persistResult.skipped ? "yes" : "no"}`,
    "",
    "| snapshot hour | snapshots | assets | sources | volume proxy Ex |",
    "|---|---:|---:|---|---:|",
    ...(hourRows.length ? hourRows : ["| none | 0 | 0 | none | 0.00 |"]),
    "",
    "## Notes",
    ...result.notes.map((note) => `- ${note}`),
    "",
    "## Action Items",
    ...actionItems.map((item) => `- ${item}`),
    "",
    "## Next Commands",
    ...commands.map((command) => `- ${command}`),
    ...persistLines,
  ].join("\n");
}

function shouldPersistPostgres(args: string[]): boolean {
  return hasFlag(args, "--persist-postgres") || process.env.POE2ARB_STORAGE === "postgres";
}

function skippedPersistActionItems(target: DatabaseTarget): string[] {
  const localFlag = databaseTargetCliFlag(target);
  if (target === "local") {
    return [
      "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
      "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
      "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
      `Run npm run cli -- db preflight${localFlag} before retrying Postgres persistence.`,
    ];
  }
  return [
    `Set ${databaseEnvVarForTarget(target)} before rerunning with --persist-postgres.`,
    `Run npm run cli -- db preflight${localFlag} before retrying Postgres persistence.`,
  ];
}

function skippedPersistCommands(target: DatabaseTarget): string[] {
  const localFlag = databaseTargetCliFlag(target);
  const localRuntimeCommands = target === "local"
    ? [LOCAL_DB_COMMANDS.config, LOCAL_DB_COMMANDS.up, LOCAL_DB_COMMANDS.ps]
    : [];
  return [
    ...localRuntimeCommands,
    `npm run cli -- db preflight${localFlag}`,
    `npm run cli -- db migrate --dry-run${localFlag}`,
    `npm run cli -- data audit --${target} --format markdown`,
  ];
}

function skippedPersist(target: DatabaseTarget = "remote"): SkippedPersistAttempt {
  return {
    skipped: true,
    target,
    reason: `${databaseEnvVarForTarget(target)} is not configured.`,
    actionItems: skippedPersistActionItems(target),
    commands: skippedPersistCommands(target),
  };
}

async function persistBackfillStates(result: HistoryBackfillBuildResult, target: DatabaseTarget): Promise<BackfillPersistResult> {
  if (!hasDatabaseUrl(target)) {
    return skippedPersist(target);
  }
  const totals = {
    skipped: false as const,
    runs: 0,
    assets: 0,
    marketSnapshots: 0,
    exchangePairs: 0,
    itemHistory: 0,
    dailyMarketStats: 0,
    rawSamples: 0,
    sourceHealth: 0,
    rowsInserted: 0,
    rowsUpdated: 0,
    rowsSkipped: 0,
  };
  for (const persisted of await persistMarketStatesToPostgres(result.states, "backfill", target)) {
    totals.runs += 1;
    totals.assets += persisted.assets;
    totals.marketSnapshots += persisted.marketSnapshots;
    totals.exchangePairs += persisted.exchangePairs;
    totals.itemHistory += persisted.itemHistory;
    totals.dailyMarketStats += persisted.dailyMarketStats;
    totals.rawSamples += persisted.rawSamples;
    totals.sourceHealth += persisted.sourceHealth;
    totals.rowsInserted += persisted.rowsInserted;
    totals.rowsUpdated += persisted.rowsUpdated;
    totals.rowsSkipped += persisted.rowsSkipped;
  }
  return totals;
}

function persistAttemptMarkdown(
  label: string,
  result: PersistAttempt<PersistBacktestResult | PersistQuantSignalReportResult | PersistQuantBacktestResult>,
): string {
  if ("skipped" in result) {
    return [
      `# ${label} Persist`,
      "",
      ...skippedPersistMarkdownLines(result),
    ].join("\n");
  }
  const rows = "signals" in result ? result.signals : result.trades;
  const rowLabel = "signals" in result ? "signals" : "trades";
  return [
    `# ${label} Persist`,
    "",
    "- skipped: no",
    `- run id: ${result.runId}`,
    `- ${rowLabel}: ${rows}`,
  ].join("\n");
}

function skippedPersistMarkdownLines(result: SkippedPersistAttempt): string[] {
  return [
    "- skipped: yes",
    `- target: ${result.target}`,
    `- reason: ${result.reason}`,
    "",
    "## Action Items",
    ...result.actionItems.map((item) => `- ${item}`),
    "",
    "## Next Commands",
    ...result.commands.map((command) => `- ${command}`),
  ];
}

function runPhase1UnitTests(): Phase1UnitTestEvidence {
  const npmRunner = process.platform === "win32" ? "npm.cmd" : "npm";
  const args = [
    "test",
    "--",
    ...PHASE1_UNIT_TEST_FILES,
  ];
  const command = `${npmRunner} ${args.join(" ")}`;
  const env = {
    ...process.env,
    DATABASE_URL: "",
    POT_LOCAL_DATABASE_URL: "",
    BLOB_READ_WRITE_TOKEN: "",
    BLOB_STORE_ID: "",
    POE2ARB_STORAGE: "file",
  };
  const result = process.platform === "win32"
    ? spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", command], {
        cwd: process.cwd(),
        encoding: "utf8",
        env,
        shell: false,
        timeout: PHASE_VERIFY_UNIT_TEST_TIMEOUT_MS,
        windowsHide: true,
      })
    : spawnSync(npmRunner, args, {
        cwd: process.cwd(),
        encoding: "utf8",
        env,
        shell: false,
        timeout: PHASE_VERIFY_UNIT_TEST_TIMEOUT_MS,
      });
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  const summary = output
    .split(/\r?\n/)
    .filter((line) => /Test Files|Tests|failed|passed/i.test(line))
    .slice(-8);
  if (result.error) {
    summary.push(`process error: ${result.error.message}`);
  }
  if (result.signal) {
    summary.push(`signal: ${result.signal}`);
  }
  if (result.status === null) {
    summary.push(`timeout: ${PHASE_VERIFY_UNIT_TEST_TIMEOUT_MS}ms`);
  }
  return {
    command,
    exitCode: result.status,
    passed: result.status === 0,
    summary: summary.length ? summary : ["No test summary was captured."],
    testFiles: PHASE1_UNIT_TEST_FILES,
    coverageNotes: PHASE1_UNIT_COVERAGE_NOTES,
  };
}

function phaseBackfillWindow(generatedAt: string): { from: string; to: string; maxHours: number } {
  const generatedDate = new Date(generatedAt);
  const anchor = Number.isNaN(generatedDate.getTime()) ? new Date() : generatedDate;
  const to = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate()));
  const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString(), maxHours: 25 };
}

function buildPhaseBackfillPreview(
  state: Awaited<ReturnType<typeof loadMarketState>>,
  generatedAt: string,
): Phase1BackfillPreviewEvidence {
  const window = phaseBackfillWindow(generatedAt);
  try {
    const result = buildHistoryBackfillFromState(state, {
      from: window.from,
      to: window.to,
      league: state.league,
      realm: state.realm,
      maxHours: window.maxHours,
    });
    return {
      from: result.from,
      to: result.to,
      maxHours: window.maxHours,
      sourceStateRefreshedAt: result.sourceStateRefreshedAt,
      candidateHistoryPoints: result.candidateHistoryPoints,
      hours: result.hours.length,
      totalSnapshots: result.totalSnapshots,
      postgresWritten: false,
    };
  } catch (error) {
    return {
      ...window,
      postgresWritten: false,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

function buildPhaseMarketScopeEvidence(
  state: Awaited<ReturnType<typeof loadMarketState>>,
  audit: DataAuditResult["local"],
): Phase1MarketScopeEvidence {
  const categoryCounts = new Map<string, number>();
  for (const snapshot of state.snapshots) {
    categoryCounts.set(snapshot.category, (categoryCounts.get(snapshot.category) ?? 0) + 1);
  }
  const sortedCategoryCounts = [...categoryCounts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
  const requiredCategories = [
    ...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES,
    ...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES,
  ].sort();
  const presentRequiredCategories = requiredCategories.filter((category) => categoryCounts.has(category));
  const businessArea = (
    area: string,
    categoryIds: string[],
    count = categoryIds.reduce((total, category) => total + (categoryCounts.get(category) ?? 0), 0),
  ): NonNullable<Phase1MarketScopeEvidence["businessAreas"]>[number] => ({
    area,
    categoryIds,
    presentCategoryIds: categoryIds.filter((category) => categoryCounts.has(category)),
    count,
  });
  return {
    requiredCategories,
    presentRequiredCategories,
    missingRequiredCategories: requiredCategories.filter((category) => !categoryCounts.has(category)),
    businessAreas: [
      businessArea("currency categories", ["currency"]),
      businessArea("exchange pairs", [], audit.exchangePairs),
      businessArea("unique items", [...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES]),
      businessArea("gems", ["uncutgems", "lineagesupportgems"]),
      businessArea("stackable categories", [...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES]),
      businessArea("crafting currencies", ["currency", "essences", "runes", "vaal", "incursion", "breach"]),
      businessArea("omens", ["ritual"]),
      businessArea("runes", ["runes"]),
      businessArea("essences", ["essences"]),
      businessArea("fragments", ["fragments"]),
      businessArea("catalysts", ["breach"]),
      businessArea("breach-related assets", ["breach"]),
      businessArea("item history endpoints", [], audit.itemHistory),
      businessArea("daily stats", [], audit.dailyMarketStats),
    ],
    totalCategories: categoryCounts.size,
    categoryCounts: sortedCategoryCounts,
    marketSnapshots: audit.marketSnapshots,
    exchangePairs: audit.exchangePairs,
    itemHistoryRows: audit.itemHistory,
    dailyMarketStats: audit.dailyMarketStats,
    rawSamples: audit.rawSamples,
  };
}

function buildPhaseAssetCoverageEvidence(state: Awaited<ReturnType<typeof loadMarketState>>): Phase1AssetCoverageEvidence {
  const rows = assetRowsFromMarketState(state);
  const metadataRows = rows.filter((row) => row.metadata && Object.keys(row.metadata).length > 0).length;
  return {
    totalAssetRows: rows.length,
    uniqueCanonicalAssetIds: new Set(rows.map((row) => row.canonicalAssetId)).size,
    sourceIds: [...new Set(rows.map((row) => row.sourceId))].sort(),
    sourceAssetIdRows: rows.filter((row) => Boolean(row.sourceAssetId)).length,
    displayNameRows: rows.filter((row) => Boolean(row.displayName)).length,
    normalizedNameRows: rows.filter((row) => Boolean(row.normalizedName)).length,
    categoryRows: rows.filter((row) => Boolean(row.category)).length,
    subcategoryRows: rows.filter((row) => Boolean(row.subcategory)).length,
    iconUrlRows: rows.filter((row) => Boolean(row.iconUrl)).length,
    metadataRows,
    firstSeenRows: rows.filter((row) => Boolean(row.firstSeenAt)).length,
    lastSeenRows: rows.filter((row) => Boolean(row.lastSeenAt)).length,
  };
}

function sourceComparisonKey(value: { assetName: string; category: string }): string {
  return `${value.assetName.trim().toLowerCase().replace(/\s+/g, " ")}:${value.category}`;
}

function buildPhaseSourceComparisonEvidence(
  state: Awaited<ReturnType<typeof loadMarketState>>,
  primarySourceId = "poe2scout",
  secondarySourceId = "poe_ninja",
): Phase1SourceComparisonEvidence {
  const primarySnapshots = state.snapshots.filter((snapshot) => snapshot.sourceId === primarySourceId);
  const secondarySnapshots = state.snapshots.filter((snapshot) => snapshot.sourceId === secondarySourceId);
  const primaryKeys = new Set(primarySnapshots.map(sourceComparisonKey));
  const overlappingKeys = new Set(
    secondarySnapshots
      .map(sourceComparisonKey)
      .filter((key) => primaryKeys.has(key)),
  );
  const secondaryHealth = state.sourceHealth.find((health) => health.sourceId === secondarySourceId);

  return {
    primarySourceId,
    secondarySourceId,
    primarySnapshots: primarySnapshots.length,
    secondarySnapshots: secondarySnapshots.length,
    overlappingAssets: overlappingKeys.size,
    sourceComparisonGroups: overlappingKeys.size,
    secondaryCategories: [...new Set(secondarySnapshots.map((snapshot) => snapshot.category))].sort(),
    secondaryHealthStatus: secondaryHealth?.status ?? "missing",
    notes: secondaryHealth?.errorMessage ? [secondaryHealth.errorMessage] : [],
  };
}

function readRepoText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function packageScripts(): Record<string, string> {
  try {
    const parsed = JSON.parse(readRepoText("package.json")) as { scripts?: Record<string, string> };
    return parsed.scripts ?? {};
  } catch {
    return {};
  }
}

function buildPhaseLocalSetupEvidence(): Phase1LocalSetupEvidence {
  const compose = readRepoText("docker-compose.local.yml");
  const envExample = readRepoText(".env.example");
  const readme = readRepoText("README.md");
  const hasDeploymentDoc = existsSync("docs/deployment.md");
  const deployment = hasDeploymentDoc ? readRepoText("docs/deployment.md") : "";
  const scripts = packageScripts();

  return {
    composeFilePresent: existsSync("docker-compose.local.yml"),
    composeServiceName: compose.includes("pot-postgres:") ? "pot-postgres" : null,
    composeLocalhostPort: compose.includes("127.0.0.1:55432:5432"),
    envExampleLocalUrl: envExample.includes("# POT_LOCAL_DATABASE_URL=postgresql://pot:pot_local_dev@127.0.0.1:55432/pot"),
    scripts: {
      up: scripts["db:local:up"] === "docker compose -f docker-compose.local.yml up -d pot-postgres",
      down: scripts["db:local:down"] === "docker compose -f docker-compose.local.yml down",
      ps: scripts["db:local:ps"] === "docker compose -f docker-compose.local.yml ps",
      config: scripts["db:local:config"] === "docker compose -f docker-compose.local.yml config",
    },
    docs: {
      readme: readme.includes("npm run db:local:up") && readme.includes("127.0.0.1:55432"),
      ...(hasDeploymentDoc
        ? { deployment: deployment.includes("npm run db:local:up") && deployment.includes("127.0.0.1:55432") }
        : {}),
    },
  };
}

function buildPhaseCheckpointDocsEvidence(): Phase1CheckpointDocsEvidence {
  const docs = existsSync("docs/checkpoints")
    ? readdirSync("docs/checkpoints")
      .filter((name) => name.endsWith(".md"))
      .map((name) => name.slice(0, -3))
      .sort()
    : [];
  const result = spawnSync("git", ["tag", "--list", "phase-*", "--sort=creatordate"], {
    cwd: process.cwd(),
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    return {
      tags: [],
      docs,
      missingDocs: [],
      errorMessage: (result.stderr || result.stdout || "git tag --list failed").trim(),
    };
  }
  const tags = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((tag) => /^phase-\d-/.test(tag));
  const docNames = new Set(docs);
  return {
    tags,
    docs,
    missingDocs: tags.filter((tag) => !docNames.has(tag) && !docNames.has(canonicalCheckpointTag(tag))),
  };
}

function canonicalCheckpointTag(tag: string): string {
  return tag.replace(/-(?:prod|local)(?:-v\d+)?$/, "");
}

function strategyPersistMarkdown(result: PersistAttempt<PersistStrategyScanResult>): string {
  if ("skipped" in result) {
    return [
      "# Strategy Scan Persist",
      "",
      ...skippedPersistMarkdownLines(result),
    ].join("\n");
  }
  return [
    "# Strategy Scan Persist",
    "",
    "- skipped: no",
    `- run id: ${result.runId}`,
    `- strategies: ${result.strategies}`,
    `- edges: ${result.edges}`,
    `- playbooks: ${result.playbooks}`,
    `- pruned strategies: ${result.prunedStrategies}`,
  ].join("\n");
}

async function run(): Promise<void> {
  const args = process.argv.slice(2);
  if (isHelpRequest(args)) {
    print(cliUsage(helpGroupArg(args)));
    return;
  }
  const invalidFormat = invalidFormatArg(args);
  if (invalidFormat) {
    print(`Unknown format: ${invalidFormat}.\nSupported formats: markdown, json, csv.`);
    process.exitCode = 1;
    return;
  }
  const invalidRealm = invalidRealmArg(args);
  if (invalidRealm) {
    print(invalidRealm);
    process.exitCode = 1;
    return;
  }
  const invalidDatabaseTarget = invalidDatabaseTargetArg(args);
  if (invalidDatabaseTarget) {
    print(invalidDatabaseTarget);
    process.exitCode = 1;
    return;
  }
  const invalidDataRefreshMode = invalidDataRefreshModeArg(args);
  if (invalidDataRefreshMode) {
    print(invalidDataRefreshMode);
    process.exitCode = 1;
    return;
  }
  const group = args[0];
  const action = args[1];
  const league = argValue(args, "--league", DEFAULT_LEAGUE) ?? DEFAULT_LEAGUE;
  const realm = (argValue(args, "--realm", DEFAULT_REALM) ?? DEFAULT_REALM) as Realm;
  const format = formatArg(args);
  const databaseTarget = databaseTargetArg(args);

  if (group === "ingestion" && action === "status") {
    const status = await getIngestionStatus();
    print(format === "json" ? JSON.stringify(status, null, 2) : format === "csv" ? ingestionStatusCsv(status) : ingestionStatusMarkdown(status));
    return;
  }

  if (group === "db" && action === "status") {
    const status = await getDatabaseStatus(databaseTarget);
    const report = databaseStatusReport(status);
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? dbStatusCsv(report) : dbStatusMarkdown(report));
    return;
  }

  if (group === "db" && action === "migrate") {
    if (hasFlag(args, "--dry-run")) {
      const result = buildMigrationDryRun(databaseTarget);
      print(format === "json" ? JSON.stringify(result, null, 2) : format === "csv" ? migrationDryRunCsv(result) : migrationDryRunMarkdown(result));
      return;
    }
    const result = await applyMigrations(databaseTarget);
    print(format === "json" ? JSON.stringify(result, null, 2) : format === "csv" ? migrationResultCsv(result, databaseTarget) : migrationResultMarkdown(result));
    return;
  }

  if (group === "db" && action === "preflight") {
    const status = await getDatabaseStatus(databaseTarget);
    const dryRun = buildMigrationDryRun(databaseTarget);
    const localRuntime = databaseTarget === "local" ? detectLocalRuntimePreflight() : undefined;
    const preflight = buildDatabasePreflight(status, dryRun, localRuntime);
    print(format === "json" ? JSON.stringify(preflight, null, 2) : format === "csv" ? databasePreflightCsv(preflight) : databasePreflightMarkdown(preflight));
    return;
  }

  if (group === "sources" && action === "validate") {
    const health = await validateSources(league, realm);
    print(format === "json" ? JSON.stringify(sourceValidationCliReport(health), null, 2) : format === "csv" ? sourceHealthCsv(health) : sourceHealthMarkdown(health));
    return;
  }

  if (group === "data" && action === "refresh") {
    const persistMode = dataRefreshPersistModeArg(args).value;
    const state = await refreshMarketData({ league, realm });
    if (hasFlag(args, "--dry-run")) {
      const dryRun = ingestionDryRunCliReport(buildIngestionDryRunSummary(state), persistMode, shouldPersistPostgres(args), databaseTarget);
      print(format === "json" ? JSON.stringify(dryRun, null, 2) : format === "csv" ? ingestionRefreshCsv(dryRun) : ingestionDryRunMarkdown(dryRun));
      return;
    }
    await saveMarketState(state);
    const refreshSummary = buildIngestionDryRunSummary(state);
    let persistResult: PersistAttempt<PersistMarketStateResult> | null = null;
    const persistRequested = shouldPersistPostgres(args);
    if (persistRequested) {
      persistResult = hasDatabaseUrl(databaseTarget)
        ? await persistMarketStateToPostgres(state, persistMode, databaseTarget)
        : skippedDataRefreshPersist(databaseTarget);
    }
    const refreshReport = ingestionRefreshCliReport(refreshSummary, persistMode, persistRequested, databaseTarget, persistResult);
    if (format === "json") {
      print(JSON.stringify(refreshReport, null, 2));
    } else if (format === "csv") {
      print(ingestionRefreshCsv(refreshReport));
    } else {
      if (persistResult) {
        print(persistResultMarkdown(persistResult));
        print("");
      }
      print(["# Data Refresh", "", `- persist mode: ${persistMode}`, ""].join("\n"));
      print(sourceHealthMarkdown(state.sourceHealth));
      print(`\nSaved ${state.snapshots.length} market snapshots, ${state.exchangeEdges.length} exchange edges, and ${state.rawSamples.length} raw samples.`);
    }
    return;
  }

  if (
    (group === "data" && action === "audit") ||
    (group === "sync" && action === "status")
  ) {
    const cache = await loadLocalMarketStateForAudit();
    if (!cache.state) {
      print(cache.error ?? "No market state exists. Run data refresh first.");
      process.exitCode = 1;
      return;
    }
    const state = cache.state;
    const comparisonTargets = databaseTargetsArg(args);
    const result = comparisonTargets.length > 1
      ? await auditMarketStateTargets(state, comparisonTargets)
      : await auditMarketState(state, comparisonTargets.length > 0 || group === "sync", databaseTarget);
    const reportTarget = comparisonTargets.length > 1 ? undefined : databaseTarget;
    const report = dataAuditCliReport(result, reportTarget);
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? dataAuditCsv(report) : dataAuditMarkdown(result));
    return;
  }

  if (group === "data" && action === "backfill") {
    const from = argValue(args, "--from");
    const to = argValue(args, "--to");
    if (!from || !to) {
      print([
        "data backfill requires --from and --to.",
        "",
        cliUsage("data"),
        "",
        "Examples:",
        "  npm run cli -- data backfill --from 2026-06-13 --to 2026-06-14 --format markdown",
        "  npm run cli -- data backfill --from 2026-06-13 --to 2026-06-14 --persist-postgres --local --format markdown",
      ].join("\n"));
      process.exitCode = 1;
      return;
    }
    let backfillWindow: { from: string; to: string };
    try {
      backfillWindow = parseHistoryBackfillWindow({ from, to });
    } catch (error) {
      print(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
      return;
    }
    const maxHours = positiveIntegerArg(args, "--max-hours");
    if (maxHours.error) {
      print(maxHours.error);
      process.exitCode = 1;
      return;
    }
    const state = await loadMarketState(true);
    const sourceId = argValue(args, "--source");
    if (sourceId) {
      const sources = availableSourceIds(state);
      if (!sources.includes(sourceId)) {
        print(`Unknown source: ${sourceId}. Available sources: ${sources.join(", ")}.`);
        process.exitCode = 1;
        return;
      }
    }
    const result = buildHistoryBackfillFromState(state, {
      from: backfillWindow.from,
      to: backfillWindow.to,
      league,
      realm,
      sourceId,
      maxHours: maxHours.value,
    });
    const persistResult = shouldPersistPostgres(args) ? await persistBackfillStates(result, databaseTarget) : null;
    print(format === "json" ? JSON.stringify(historyBackfillSummary(result, persistResult, databaseTarget), null, 2) : format === "csv" ? historyBackfillCsv(result, persistResult, databaseTarget) : historyBackfillMarkdown(result, persistResult, databaseTarget));
    return;
  }

  if (group === "sync" && action === "pull") {
    const source = argValue(args, "--from");
    const sourceTarget = databaseTargetFrom(source);
    const write = hasFlag(args, "--write");
    const mergeWithLocal = hasFlag(args, "--merge");
    const forceWrite = hasFlag(args, "--force");
    const rawSampleLimit = positiveIntegerFlagArg(args, "--raw-sample-limit");
    if (!source) {
      print("sync pull requires --from remote or --from local.");
      process.exitCode = 1;
      return;
    }
    if (rawSampleLimit.error) {
      print(rawSampleLimit.error);
      process.exitCode = 1;
      return;
    }
    if (rawSampleLimit.value !== undefined && rawSampleLimit.value > MAX_SYNC_PULL_RAW_SAMPLE_LIMIT) {
      print(`Invalid --raw-sample-limit: ${rawSampleLimit.value}. Use a positive integer up to ${MAX_SYNC_PULL_RAW_SAMPLE_LIMIT}.`);
      process.exitCode = 1;
      return;
    }
    const result = await runSyncPull({
      source: sourceTarget,
      write,
      league,
      realm,
      since: argValue(args, "--since"),
      until: argValue(args, "--until"),
      rawSampleLimit: rawSampleLimit.value,
      loadLocalMarketState: () => loadMarketState(false),
      mergeWithLocal,
      forceWrite,
      saveMarketState,
    });
    print(format === "json" ? JSON.stringify(result, null, 2) : format === "csv" ? syncPullCsv(result) : syncPullMarkdown(result));
    if (!result.ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (group === "scan") {
    const unknownAction = unexpectedLeafAction(args);
    if (unknownAction) {
      print(`Unknown scan command: ${unknownAction}.\n\n${cliUsage("scan")}`);
      process.exitCode = 1;
      return;
    }
    const graphCaps = graphCapArgs(args);
    if (graphCaps.error) {
      print(graphCaps.error);
      process.exitCode = 1;
      return;
    }
    const state = await loadMarketState(true);
    const scannerParams = scannerFilterParamsFromArgs(args);
    const filters = scannerStrategyFiltersFromParams(scannerParams, {
      ...defaultScannerStrategyFilters,
      minRoiPct: Math.max(0, numberArg(args, "--min-roi", 0.05) * 100),
      minLiquidityScore: Math.max(0, numberArg(args, "--min-liquidity", 15)),
      minSpreadPersistencePct: Math.max(0, numberArg(args, "--min-spread-persistence", 0) * 100),
      maxSourceDisagreementPct: Math.min(100, Math.max(0, numberArg(args, "--max-source-disagreement", 1) * 100)),
    });
    const top = scannerStrategyLimitFromParams(scannerParams, Math.max(1, topArg(args, 20)));
    const pool = Math.max(top, scannerStrategyPoolFromParams(scannerParams, hasPostScanStrategyFilter(args) ? 250 : top));
    const sourceResult = runDryRun(state, {
      league,
      realm,
      top: pool,
      minRoi: filters.minRoiPct / 100,
      minLiquidity: filters.minLiquidityScore,
      minSpreadPersistence: filters.minSpreadPersistencePct / 100,
      maxSourceDisagreement: filters.maxSourceDisagreementPct / 100,
      graphMaxEdges: graphCaps.graphMaxEdges,
      graphMaxOutgoing: graphCaps.graphMaxOutgoing,
    });
    const filteredStrategies = filterStrategiesForScanner(sourceResult.strategies, filters).slice(0, top);
    const result = { ...sourceResult, strategies: filteredStrategies };
    const strategyScanMetadata = {
      filters,
      candidateCount: sourceResult.strategies.length,
      filteredCount: filteredStrategies.length,
      top,
      pool,
    };
    await saveLatestStrategies(result.strategies);
    const persistResult: PersistAttempt<PersistStrategyScanResult> | null = shouldPersistPostgres(args)
      ? hasDatabaseUrl(databaseTarget) ? await persistStrategyScanToPostgres(result, { league, realm, databaseTarget }) : skippedPersist(databaseTarget)
      : null;
    if (format === "json") {
      print(JSON.stringify(persistResult ? { ...result, ...strategyScanMetadata, persistResult } : { ...result, ...strategyScanMetadata }, null, 2));
    } else if (format === "csv") {
      print(strategiesCsv(result.strategies));
    } else {
      print([
        "# Strategy Scan",
        "",
        `- candidate count: ${strategyScanMetadata.candidateCount}`,
        `- filtered count: ${strategyScanMetadata.filteredCount}`,
        `- top: ${strategyScanMetadata.top}`,
        `- pool: ${strategyScanMetadata.pool}`,
        `- filters: min ROI ${filters.minRoiPct}%, min liquidity ${filters.minLiquidityScore}, min spread persistence ${filters.minSpreadPersistencePct}%, max source disagreement ${filters.maxSourceDisagreementPct}%, risk ${filters.risk}, type ${filters.type}, family ${filters.family}, source ${filters.sourceId}, freshness ${filters.freshness}`,
        "",
      ].join("\n"));
      print(strategiesMarkdown(result.strategies));
      print(`\n${routeGraphAuditMarkdown(result.graphAudit, result.graphAuditGuide)}`);
      print(`\nDry-run notes:\n${result.notes.map((note) => `- ${note}`).join("\n")}`);
      print(`\nNext validation target: ${result.nextValidationTarget}`);
      if (persistResult) {
        print("");
        print(strategyPersistMarkdown(persistResult));
      }
    }
    return;
  }

  if (group === "backtest") {
    const unknownAction = unexpectedLeafAction(args);
    if (unknownAction) {
      print(`Unknown backtest command: ${unknownAction}.\n\n${cliUsage("backtest")}`);
      process.exitCode = 1;
      return;
    }
    const parameters = backtestParametersFromArgs(args, league);
    const windowError = backtestWindowError(parameters, { from: "--from", to: "--to" });
    if (windowError) {
      print(windowError);
      process.exitCode = 1;
      return;
    }
    const result = runBacktest(parameters);
    await saveLatestBacktest(result);
    const persistResult: PersistAttempt<PersistBacktestResult> | null = shouldPersistPostgres(args)
      ? hasDatabaseUrl(databaseTarget)
        ? await persistBacktestToPostgres(result, { databaseTarget, parameters })
        : skippedPersist(databaseTarget)
      : null;
    const output = {
      ...result,
      parameters: { ...parameters, from: result.from, to: result.to, league: result.league },
      ...(persistResult ? { persistResult } : {}),
    };
    if (format === "json") {
      print(JSON.stringify(output, null, 2));
    } else if (format === "csv") {
      print(backtestReplayCsv(result, parameters));
    } else {
      print(backtestReplayMarkdown(result, parameters));
      if (persistResult) {
        print("");
        print(persistAttemptMarkdown("Backtest", persistResult));
      }
    }
    return;
  }

  if (group === "benchmark" && action === "strategies") {
    const graphCaps = graphCapArgs(args);
    if (graphCaps.error) {
      print(graphCaps.error);
      process.exitCode = 1;
      return;
    }
    const state = await loadMarketState(true);
    const report = buildStrategyBenchmarkEvidence(state, {
      top: numberArg(args, "--top", 250),
      minRoi: numberArg(args, "--min-roi", 0.02),
      minLiquidity: numberArg(args, "--min-liquidity", 10),
      includeBacktest: !hasFlag(args, "--no-backtest-evidence"),
      backtestCapitalEx: numberArg(args, "--capital-ex", 1000),
      backtestScanTop: numberArg(args, "--backtest-scan-top", 50),
      backtestMaxTradesPerWindow: numberArg(args, "--backtest-max-trades", 5),
      backtestMaxTradesPerType: numberArg(args, "--backtest-max-per-type", 1),
      minimumPersistenceWindows: numberArg(args, "--min-persistence-windows", 2),
      graphMaxEdges: graphCaps.graphMaxEdges,
      graphMaxOutgoing: graphCaps.graphMaxOutgoing,
    });
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? strategyBenchmarkCsv(report) : strategyBenchmarkMarkdown(report));
    return;
  }

  if (group === "quant" && action === "scan") {
    const state = await loadMarketState(true);
    const top = topArg(args, 120);
    const filters = {
      ...parseQuantSignalFilters({
        category: argValue(args, "--category"),
        family: argValue(args, "--family"),
        label: argValue(args, "--label"),
        preset: argValue(args, "--preset"),
        top: String(top),
      }),
      top,
    };
    const sourceReport = buildQuantSignalReport(state, {
      top: MAX_QUANT_VIEW_SOURCE_SIGNALS,
      category: filters.category,
      label: filters.label,
    });
    const report = filterQuantSignalReport(sourceReport, filters);
    const exportContext = {
      category: filters.category ?? null,
      family: filters.family ?? null,
      label: filters.label ?? null,
      ...(filters.preset ? { preset: filters.preset } : {}),
      top: filters.top,
    };
    const persistResult: PersistAttempt<PersistQuantSignalReportResult> | null = shouldPersistPostgres(args)
      ? hasDatabaseUrl(databaseTarget) ? await persistQuantSignalReportToPostgres(report, { databaseTarget, filters: exportContext }) : skippedPersist(databaseTarget)
      : null;
    if (format === "json") {
      print(JSON.stringify(persistResult ? { report, persistResult } : report, null, 2));
    } else if (format === "csv") {
      print(quantSignalCsv(report, exportContext));
    } else {
      print(quantSignalMarkdown(report, exportContext));
      if (persistResult) {
        print("");
        print(persistAttemptMarkdown("Quant Signal", persistResult));
      }
    }
    return;
  }

  if (group === "quant" && action === "backtest") {
    const horizonHours = positiveIntegerArg(args, "--horizon-hours");
    if (horizonHours.error) {
      print(horizonHours.error);
      process.exitCode = 1;
      return;
    }
    const maxWindowsArg = positiveIntegerArg(args, "--max-windows");
    if (maxWindowsArg.error) {
      print(maxWindowsArg.error);
      process.exitCode = 1;
      return;
    }
    const state = await loadMarketState(true);
    const top = topArg(args, 80);
    const maxWindows = Math.min(120, Math.max(2, maxWindowsArg.value ?? 12));
    const filters = parseQuantSignalFilters({
      category: argValue(args, "--category"),
      family: argValue(args, "--family"),
      label: argValue(args, "--label"),
      preset: argValue(args, "--preset"),
      top: String(top),
    });
    const report = runQuantSignalBacktest({
      state,
      top,
      horizonHours: horizonHours.value ?? 1,
      maxWindows,
      category: filters.category,
      family: filters.family,
      label: filters.label,
    });
    const exportContext = {
      category: filters.category ?? null,
      family: filters.family ?? null,
      label: filters.label ?? null,
      ...(filters.preset ? { preset: filters.preset } : {}),
      top,
      horizonHours: report.horizonHours,
      maxWindows,
    };
    const persistResult: PersistAttempt<PersistQuantBacktestResult> | null = shouldPersistPostgres(args)
      ? hasDatabaseUrl(databaseTarget) ? await persistQuantBacktestToPostgres(report, { databaseTarget, parameters: exportContext }) : skippedPersist(databaseTarget)
      : null;
    if (format === "json") {
      print(JSON.stringify(persistResult ? { report, persistResult } : report, null, 2));
    } else if (format === "csv") {
      print(quantBacktestCsv(report, exportContext));
    } else {
      print(quantBacktestMarkdown(report, exportContext));
      if (persistResult) {
        print("");
        print(persistAttemptMarkdown("Quant Backtest", persistResult));
      }
    }
    return;
  }

  if (group === "phase" && action === "verify") {
    const localOnly = hasFlag(args, "--local-only");
    const productionUrl = localOnly ? undefined : productionUrlFromSources(argValue(args, "--production-url"));
    const refreshCache = hasFlag(args, "--refresh-cache");
    const requiredCache = refreshCache ? undefined : await loadLocalMarketStateForAudit();
    if (requiredCache && !requiredCache.state) {
      print(requiredCache.error ?? "No market state exists. Run data refresh first.");
      process.exitCode = 1;
      return;
    }
    const unitTestEvidence = localOnly || hasFlag(args, "--include-unit-tests") ? runPhase1UnitTests() : undefined;
    const schedulerAudit = !localOnly && hasFlag(args, "--include-scheduler") ? runGithubActionsSchedulerAudit(args) : undefined;
    const includeEnvAudit = !localOnly && hasFlag(args, "--include-env");
    const repo = argValue(args, "--repo", inferGithubRepository() ?? undefined) ?? null;
    const envAuditSecrets = includeEnvAudit ? githubNameList(repo, "secret") : null;
    const envAuditVariables = includeEnvAudit ? githubNameList(repo, "variable") : null;
    const localVercelProject = includeEnvAudit ? readLocalVercelProject() : {};
    const localVercelConfig = includeEnvAudit ? readLocalVercelConfig() : {};
    const vercelDeploymentEvidence = includeEnvAudit ? readVercelDeploymentEvidence(args) : {};
    const githubDeployWorkflowEvidence = includeEnvAudit ? runGithubDeployWorkflowEvidence(args, repo) : {};
    const generatedAt = new Date().toISOString();
    const envAuditExpectedGitSha = includeEnvAudit ? expectedGitShaArg(args) : undefined;
    const deploymentEnvAudit = includeEnvAudit
      ? productionUrl
        ? await runDeploymentEnvAudit({
          baseUrl: productionUrl,
          githubRepo: repo,
          githubSecrets: envAuditSecrets?.names ?? [],
          githubVariables: envAuditVariables?.names ?? [],
          githubErrorMessage: envAuditSecrets?.errorMessage ?? envAuditVariables?.errorMessage,
          ...localVercelProject,
          ...localVercelConfig,
          ...vercelDeploymentEvidence,
          ...githubDeployWorkflowEvidence,
          githubSchedulerAudit: schedulerAudit ?? null,
          proxyUrl: argValue(args, "--proxy"),
          timeoutMs: numberArg(args, "--timeout-ms", 20_000),
          retryCount: smokeRetryCountArg(args),
          retryDelayMs: smokeRetryDelayMsArg(args),
          expectedGitSha: envAuditExpectedGitSha,
        })
        : buildDeploymentEnvAudit({
          generatedAt,
          baseUrl: "not configured",
          ingestionPayload: null,
          githubRepo: repo,
          githubSecrets: envAuditSecrets?.names ?? [],
          githubVariables: envAuditVariables?.names ?? [],
          githubErrorMessage: envAuditSecrets?.errorMessage ?? envAuditVariables?.errorMessage,
          productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
          ...localVercelProject,
          ...localVercelConfig,
          ...vercelDeploymentEvidence,
          ...githubDeployWorkflowEvidence,
          githubSchedulerAudit: schedulerAudit ?? null,
          expectedGitSha: envAuditExpectedGitSha,
        })
      : undefined;
    const report = await withTemporaryEnv({
      POE2ARB_FETCH_TIMEOUT_MS: String(PHASE_VERIFY_FETCH_TIMEOUT_MS),
      POE2ARB_FETCH_RETRIES: String(PHASE_VERIFY_FETCH_RETRIES),
    }, async () => {
      const [sourceHealth, dryRunState, remoteDatabase] = await Promise.all([
        validateSources(league, realm),
        refreshMarketData({ league, realm }),
        localOnly
          ? Promise.resolve({
              target: "remote" as const,
              envVar: "DATABASE_URL",
              configured: false,
              maskedUrl: null,
              connected: false,
              migrations: buildMigrationPlan(new Set()),
              overview: null,
            })
          : getDatabaseStatus("remote"),
      ]);
      if (refreshCache) {
        await saveMarketState(dryRunState);
      }
      const cachedState = refreshCache ? dryRunState : requiredCache?.state;
      if (!cachedState) {
        throw new Error("Missing required market cache after phase verify preflight.");
      }
      const fileCacheTempFiles = await listFileCacheTempFiles();
      const ingestionDryRun = buildIngestionDryRunSummary(dryRunState);
      const audit = await auditMarketStateTargets(cachedState, localOnly ? ["local"] : ["remote", "local"]);
      return buildPhase1VerificationReport({
        scope: localOnly ? "local" : "full",
        generatedAt,
        sourceHealth,
        ingestionDryRun,
        migrationDryRuns: {
          remote: buildMigrationDryRun("remote"),
          local: buildMigrationDryRun("local"),
        },
        unitTestEvidence,
        cacheRefresh: refreshCache
          ? {
              refreshedAt: dryRunState.refreshedAt,
              marketSnapshots: dryRunState.snapshots.length,
              exchangePairs: dryRunState.exchangeEdges.length,
              rawSamples: dryRunState.rawSamples.length,
            }
          : undefined,
        checkpointDocs: buildPhaseCheckpointDocsEvidence(),
        backfillPreview: buildPhaseBackfillPreview(cachedState, generatedAt),
        marketScope: buildPhaseMarketScopeEvidence(cachedState, audit.local),
        assetCoverage: buildPhaseAssetCoverageEvidence(cachedState),
        sourceComparison: buildPhaseSourceComparisonEvidence(cachedState),
        localSetup: buildPhaseLocalSetupEvidence(),
        localRuntime: detectLocalRuntimePreflight(),
        fileCacheTempFiles,
        audit,
        cron: buildCronReadiness(remoteDatabase),
        schedulerAudit,
        deploymentEnvAudit,
        productionSmoke: productionUrl
          ? await runProductionSmoke({
              baseUrl: productionUrl,
              timeoutMs: numberArg(args, "--timeout-ms", 20_000),
              proxyUrl: argValue(args, "--proxy"),
              retryCount: smokeRetryCountArg(args),
              retryDelayMs: smokeRetryDelayMsArg(args),
              concurrency: smokeConcurrencyArg(args),
            })
          : undefined,
      });
    });
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? phase1VerificationCsv(report) : phase1VerificationMarkdown(report));
    if (hasFlag(args, "--strict") && !report.ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (group === "deploy" && action === "scheduler") {
    const report = runGithubActionsSchedulerAudit(args);
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? githubActionsSchedulerCsv(report) : githubActionsSchedulerMarkdown(report));
    if (hasFlag(args, "--strict") && !report.ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (group === "deploy" && action === "env") {
    const baseUrl = productionUrlFromSources(argValue(args, "--url"));
    const repo = argValue(args, "--repo", inferGithubRepository() ?? undefined) ?? null;
    const secrets = githubNameList(repo, "secret");
    const variables = githubNameList(repo, "variable");
    const localVercelProject = readLocalVercelProject();
    const localVercelConfig = readLocalVercelConfig();
    const vercelDeploymentEvidence = readVercelDeploymentEvidence(args);
    const githubDeployWorkflowEvidence = runGithubDeployWorkflowEvidence(args, repo);
    const githubSchedulerAudit = hasFlag(args, "--include-scheduler") ? runGithubActionsSchedulerAudit(args) : null;
    const sharedAuditInput = {
      githubRepo: repo,
      githubSecrets: secrets.names,
      githubVariables: variables.names,
      githubErrorMessage: secrets.errorMessage ?? variables.errorMessage,
      ...localVercelProject,
      ...localVercelConfig,
      ...vercelDeploymentEvidence,
      ...githubDeployWorkflowEvidence,
      githubSchedulerAudit,
      expectedGitSha: expectedGitShaArg(args),
    };
    const report = baseUrl
      ? await runDeploymentEnvAudit({
        baseUrl,
        ...sharedAuditInput,
        proxyUrl: argValue(args, "--proxy"),
        timeoutMs: numberArg(args, "--timeout-ms", 20_000),
        retryCount: smokeRetryCountArg(args),
        retryDelayMs: smokeRetryDelayMsArg(args),
      })
      : buildDeploymentEnvAudit({
        generatedAt: new Date().toISOString(),
        baseUrl: "not configured",
        ingestionPayload: null,
        productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
        ...sharedAuditInput,
      });
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? deploymentEnvAuditCsv(report) : deploymentEnvAuditMarkdown(report));
    if (hasFlag(args, "--strict") && !report.ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (group === "deploy" && action === "smoke") {
    const baseUrl = productionUrlFromSources(argValue(args, "--url"));
    if (!baseUrl) {
      print("deploy smoke requires --url, POT_PRODUCTION_URL, or REFRESH_URL.");
      process.exitCode = 1;
      return;
    }
    const cacheRefresh = hasFlag(args, "--refresh-cache")
      ? await runProductionCacheRefresh({
        baseUrl,
        secret: refreshSecretFromEnv(),
        persist: refreshPersistArg(args),
        timeoutMs: numberArg(args, "--timeout-ms", 20_000),
        proxyUrl: argValue(args, "--proxy"),
      })
      : null;
    if (cacheRefresh && !cacheRefresh.ok) {
      print(format === "json" ? JSON.stringify({ cacheRefresh }, null, 2) : format === "csv" ? productionCacheRefreshCsv(cacheRefresh) : productionCacheRefreshMarkdown(cacheRefresh));
      process.exitCode = 1;
      return;
    }
    const report = await runProductionSmoke({
      baseUrl,
      timeoutMs: numberArg(args, "--timeout-ms", 20_000),
      proxyUrl: argValue(args, "--proxy"),
      retryCount: smokeRetryCountArg(args),
      retryDelayMs: smokeRetryDelayMsArg(args),
      concurrency: smokeConcurrencyArg(args),
    });
    print(format === "json"
      ? JSON.stringify(cacheRefresh ? { cacheRefresh, smoke: report } : report, null, 2)
      : format === "csv"
        ? [
          cacheRefresh ? productionCacheRefreshCsv(cacheRefresh) : null,
          productionSmokeCsv(report, !cacheRefresh),
        ].filter((line): line is string => line !== null).join("\n")
      : [
        cacheRefresh ? productionCacheRefreshMarkdown(cacheRefresh) : null,
        cacheRefresh ? "" : null,
        productionSmokeMarkdown(report),
      ].filter((line): line is string => line !== null).join("\n"));
    if (hasFlag(args, "--strict") && !report.ok) {
      process.exitCode = 1;
    }
    if (hasFlag(args, "--require-phase-ready") && !report.phase1Ready) {
      process.exitCode = 1;
    }
    return;
  }

  if (group === "report" && (action === "backtests" || action === "backtest-runs")) {
    const limit = boundedNumberArg(args, ["--limit", "--top"], 20, 1, 100, true);
    const runId = argValue(args, "--run-id", argValue(args, "--runId"));
    const runType = backtestRunTypeArg(args);
    if (runType.error) {
      print(runType.error);
      process.exitCode = 1;
      return;
    }
    if (hasFlag(args, "--include-trades") || hasFlag(args, "--detail")) {
      const tradeLimit = boundedNumberArg(args, ["--trade-limit", "--max-trades"], 500, 1, 1000, true);
      const report = await buildBacktestRunDetailReport(databaseTarget, runId, tradeLimit, backtestDetailFiltersArg(args));
      print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? backtestRunDetailCsv(report) : backtestRunDetailMarkdown(report));
      return;
    }
    const report = await buildBacktestRunHistoryReport(databaseTarget, limit, runId, runType.value);
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? backtestRunHistoryCsv(report) : backtestRunHistoryMarkdown(report));
    return;
  }

  if (group === "report" && action === "market") {
    const { assets, categories, state } = await getMarketBrowserData();
    const category = argValue(args, "--category");
    const query = argValue(args, "--q", argValue(args, "--query"));
    const top = boundedNumberArg(args, ["--top", "--limit"], 50, 1, 500, true);
    const filteredAssets = filterMarketAssets(assets, { category, query });
    const returnedAssets = filteredAssets.slice(0, top);
    const report = {
      ok: true,
      refreshedAt: state.refreshedAt,
      league: state.league,
      realm: state.realm,
      filters: {
        category: category ?? null,
        query: query ?? null,
        top,
      },
      counts: {
        totalAssets: assets.length,
        filteredAssets: filteredAssets.length,
        returnedAssets: returnedAssets.length,
        categories: categories.length,
      },
      categories,
      assets: returnedAssets,
    };
    print(format === "json"
      ? JSON.stringify(report, null, 2)
      : format === "csv"
        ? marketAssetsCsv(returnedAssets)
        : marketAssetsMarkdown({
          refreshedAt: state.refreshedAt,
          league: state.league,
          realm: state.realm,
          categories,
          assets: returnedAssets,
          filters: { category, query },
        }));
    return;
  }

  if (group === "report" && action === "asset-research") {
    const rawAssetKey = argValue(args, "--asset", argValue(args, "--asset-id", args[2]));
    if (!rawAssetKey) {
      print(`report asset-research requires <assetKey> or --asset.\n\n${cliUsage("report")}`);
      process.exitCode = 1;
      return;
    }
    const { state } = await getMarketBrowserData();
    const assetKey = decodeCliComponent(rawAssetKey);
    const asset = buildAssetResearch(state, assetKey);
    if (!asset) {
      print(format === "json"
        ? JSON.stringify({ ok: false, error: "Asset not found.", assetKey }, null, 2)
        : format === "csv"
          ? assetNotFoundCsv(assetKey)
          : assetResearchNotFoundMarkdown(assetKey));
      process.exitCode = 1;
      return;
    }
    print(format === "json"
      ? JSON.stringify({ ok: true, asset }, null, 2)
      : format === "csv"
        ? assetResearchCsv(asset)
        : assetResearchMarkdown(asset));
    return;
  }

  if (group === "report" && (action === "asset-history" || action === "market-history")) {
    const rawAssetKey = argValue(args, "--asset", argValue(args, "--asset-id", args[2]));
    if (!rawAssetKey) {
      print(`report asset-history requires <assetKey> or --asset.\n\n${cliUsage("report")}`);
      process.exitCode = 1;
      return;
    }
    const { state } = await getMarketBrowserData();
    const assetKey = decodeCliComponent(rawAssetKey);
    const asset = buildAssetResearch(state, assetKey);
    if (!asset) {
      print(format === "json"
        ? JSON.stringify({ ok: false, error: "Asset not found.", assetKey }, null, 2)
        : format === "csv"
          ? assetNotFoundCsv(assetKey)
          : assetHistoryNotFoundMarkdown(assetKey));
      process.exitCode = 1;
      return;
    }
    print(format === "json"
      ? JSON.stringify({
        ok: true,
        asset: {
          assetKey: asset.assetKey,
          assetName: asset.assetName,
          category: asset.category,
          latestCapturedAt: asset.latestCapturedAt,
        },
        hourly: asset.history,
        dailyOhlc: asset.dailyOhlcHistory,
        volume: asset.volumeHistory,
      }, null, 2)
      : format === "csv"
        ? assetHistoryCsv(asset)
        : assetHistoryMarkdown(asset));
    return;
  }

  if (group === "report" && action === "graph-audit") {
    const graphCaps = graphCapArgs(args);
    if (graphCaps.error) {
      print(graphCaps.error);
      process.exitCode = 1;
      return;
    }
    let state = await loadMarketState(true);
    if (hasFlag(args, "--refresh")) {
      state = await refreshMarketData({ league, realm });
      await saveMarketState(state);
    }
    const dryRun = runDryRun(state, {
      league,
      realm,
      graphMaxEdges: graphCaps.graphMaxEdges,
      graphMaxOutgoing: graphCaps.graphMaxOutgoing,
    });
    const report = {
      generatedAt: dryRun.generatedAt,
      league: state.league,
      realm: state.realm,
      graphAudit: dryRun.graphAudit,
      graphAuditGuide: dryRun.graphAuditGuide,
      notes: dryRun.notes,
    };
    print(format === "json" ? JSON.stringify(report, null, 2) : format === "csv" ? routeGraphAuditCsv(dryRun.graphAudit, dryRun.graphAuditGuide) : routeGraphAuditMarkdown(dryRun.graphAudit, dryRun.graphAuditGuide));
    return;
  }

  const unknownReportAction = group === "report" ? unexpectedLeafAction(args) : null;
  if (unknownReportAction) {
    print(`Unknown report command: ${unknownReportAction}.\n\n${cliUsage("report")}`);
    process.exitCode = 1;
    return;
  }

  if (group === "report") {
    const graphCaps = graphCapArgs(args);
    if (graphCaps.error) {
      print(graphCaps.error);
      process.exitCode = 1;
      return;
    }
    let state = await loadMarketState(true);
    if (hasFlag(args, "--refresh")) {
      state = await refreshMarketData({ league, realm });
      await saveMarketState(state);
    }
    const dryRun = runDryRun(state, {
      league,
      realm,
      top: numberArg(args, "--top", 20),
      minRoi: numberArg(args, "--min-roi", 0.05),
      graphMaxEdges: graphCaps.graphMaxEdges,
      graphMaxOutgoing: graphCaps.graphMaxOutgoing,
    });
    await saveLatestStrategies(dryRun.strategies);
    const latestBacktest = (await loadLatestBacktest()) ?? runBacktest({ league, capitalEx: numberArg(args, "--capital-ex", 1000) });
    if (format === "json") {
      print(JSON.stringify({ sourceHealth: state.sourceHealth, dryRun, strategies: dryRun.strategies, backtest: latestBacktest }, null, 2));
    } else if (format === "csv") {
      print(manualArbitrageReportCsv({
        generatedAt: dryRun.generatedAt,
        sourceHealth: state.sourceHealth,
        graphAudit: dryRun.graphAudit,
        graphAuditGuide: dryRun.graphAuditGuide,
        strategies: dryRun.strategies,
        backtest: latestBacktest,
      }));
    } else {
      print([
        "# PoE2 Manual Arbitrage Dry Run",
        "",
        sourceHealthMarkdown(state.sourceHealth),
        "",
        routeGraphAuditMarkdown(dryRun.graphAudit, dryRun.graphAuditGuide),
        "",
        strategiesMarkdown(dryRun.strategies),
        "",
        backtestMarkdown(latestBacktest),
      ].join("\n"));
    }
    return;
  }

  if (group === "online" && action === "plan") {
    let state = await loadMarketState(true);
    if (hasFlag(args, "--refresh")) {
      state = await refreshMarketData({ league, realm });
      await saveMarketState(state);
    }
    const modeRaw = argValue(args, "--mode", "strict_tail_gate");
    const mode: OnlineAdvisorMode = modeRaw === "guided" ? "guided" : "strict_tail_gate";
    const regimeRaw = argValue(args, "--regime", "transition");
    const prevRegime: GoldRegime =
      regimeRaw === "abundant" || regimeRaw === "tight" || regimeRaw === "transition" ? regimeRaw : "transition";
    const ledgerPath = argValue(args, "--ledger");

    const plan = buildOnlineHourlyPlan(state, {
      capitalEx: numberArg(args, "--capital-ex", 1000),
      goldBalance: numberArg(args, "--gold", 150_000),
      lockedGold: numberArg(args, "--locked-gold", 0),
      reserveExitGold: numberArg(args, "--reserve-gold", 25_000),
      bufferGold: numberArg(args, "--buffer-gold", 15_000),
      hourlyGoldIncome: numberArg(args, "--hourly-gold-income", 50_000 / 24),
      prevRegime,
      mode,
      maxOrders: Math.max(1, Math.floor(numberArg(args, "--max-orders", 6))),
      ...(ledgerPath ? { calibrationLedgerPath: ledgerPath } : {}),
    });
    print(format === "json" ? JSON.stringify({ ok: true, ...plan }, null, 2) : onlineHourlyPlanMarkdown(plan));
    return;
  }

  if (group === "calibration" && action === "report") {
    const ledgerPath = argValue(args, "--ledger") ?? defaultCalibrationLedgerPath();
    const receipts = readCalibrationReceipts(ledgerPath);
    const summary = summarizeCalibrationReceipts(receipts, ledgerPath);
    print(format === "json" ? JSON.stringify({ ok: true, summary, recentReceipts: receipts.slice(-20) }, null, 2) : calibrationReportMarkdown(summary));
    return;
  }

  if (group === "calibration" && action === "log") {
    const ledgerPath = argValue(args, "--ledger") ?? defaultCalibrationLedgerPath();
    const recipeId = argValue(args, "--recipe");
    if (!recipeId) {
      print("Missing required flag: --recipe <recipeId>");
      process.exitCode = 1;
      return;
    }
    const settleRaw = (argValue(args, "--settlement", "divine") ?? "divine").toLowerCase();
    const settlementAssetId = settleRaw === "chaos" || settleRaw === "exalted" ? settleRaw : "divine";
    const receipt = appendCalibrationReceipt(
      {
        kind: "trade",
        recordedAtUtc: new Date().toISOString(),
        league,
        recipeId,
        settlementAssetId,
        estimatedGold: numberArg(args, "--est-gold", 0),
        actualGold: numberArg(args, "--actual-gold", 0),
        orderedInputQty: numberArg(args, "--ordered-qty", 0),
        filledInputQty: numberArg(args, "--filled-qty", 0),
        expectedSellMinutes: numberArg(args, "--est-sell-min", 60),
        actualSellMinutes: numberArg(args, "--actual-sell-min", 60),
        predictedQ50Roi: numberArg(args, "--est-roi", 0),
        predictedQ10Roi: numberArg(args, "--pred-q10", -0.05),
        realizedNetRoi: numberArg(args, "--actual-roi", 0),
        hadOrphanLeg: hasFlag(args, "--orphan"),
        ...(argValue(args, "--note") ? { note: argValue(args, "--note") } : {}),
      },
      ledgerPath,
    );
    const summary = summarizeCalibrationReceipts(readCalibrationReceipts(ledgerPath), ledgerPath);
    print(format === "json" ? JSON.stringify({ ok: true, receipt, summary }, null, 2) : calibrationReportMarkdown(summary));
    return;
  }

  if (group === "calibration" && action === "reforge") {
    const ledgerPath = argValue(args, "--ledger") ?? defaultCalibrationLedgerPath();
    const poolId = argValue(args, "--pool");
    const inputAssetId = argValue(args, "--input");
    const outputAssetId = argValue(args, "--output");
    if (!poolId || !inputAssetId || !outputAssetId) {
      print("Missing required flags: --pool <id> --input <assetId> --output <assetId>");
      process.exitCode = 1;
      return;
    }
    const receipt = appendCalibrationReceipt(
      {
        kind: "reforge_drop",
        recordedAtUtc: new Date().toISOString(),
        league,
        poolId,
        inputAssetId,
        outputAssetId,
        batches: Math.max(1, Math.floor(numberArg(args, "--batches", 1))),
        ...(argValue(args, "--note") ? { note: argValue(args, "--note") } : {}),
      },
      ledgerPath,
    );
    const summary = summarizeCalibrationReceipts(readCalibrationReceipts(ledgerPath), ledgerPath);
    print(format === "json" ? JSON.stringify({ ok: true, receipt, summary }, null, 2) : calibrationReportMarkdown(summary));
    return;
  }

  if (group === "events" && action === "fetch") {
    const ledgerPath = argValue(args, "--ledger");
    const count = Math.max(1, Math.min(20, Math.floor(numberArg(args, "--count", 10))));
    const result = await fetchOfficialPoe2PatchEvents({
      count,
      ...(ledgerPath ? { ledgerPath } : {}),
    });
    if (format === "json") {
      print(JSON.stringify(result, null, 2));
    } else {
      const lines = [
        "# Method #21 Official PoE2 Patch/News Fetch",
        "",
        `- Status: ${result.ok ? "OK" : `FAILED (${result.errorMessage ?? "unknown"})`}`,
        `- Fetched: ${result.fetchedCount} | Newly Recorded: ${result.newlyRecordedCount} | Deduplicated: ${result.deduplicatedCount}`,
        `- Active #24 Rule-Change Freeze Alerts (24h): ${result.summary.activeFreezeAlerts.length}`,
        "",
        ...result.events.map(
          (ev) =>
            `- **[${ev.direction}]** ${ev.title}${ev.triggerHardFreeze ? " (**FREEZE**)" : ""}${ev.impactedRecipeIds.length ? ` -> \`${ev.impactedRecipeIds.join(", ")}\`` : ""}`,
        ),
      ];
      print(lines.join("\n"));
    }
    if (!result.ok) process.exitCode = 1;
    return;
  }

  print(`Unknown command.\n\n${cliUsage()}`);
  process.exitCode = 1;
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
