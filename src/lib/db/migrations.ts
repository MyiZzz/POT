import { createHash } from "node:crypto";
import { getDatabaseUrlSelection, withPgClient, type DatabaseTarget } from "@/lib/db/client";
import { MIGRATIONS, REQUIRED_TABLES, type Migration } from "@/lib/db/schema";
import {
  databaseSnapshotHashFromRows,
  type DatabaseExchangePairHashRow,
  type DatabaseMarketSnapshotHashRow,
} from "@/lib/db/snapshotHash";

export type Queryable = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
};

export type MigrationPlanEntry = {
  id: string;
  title: string;
  applied: boolean;
};

export type MigrationApplyResult = {
  applied: MigrationPlanEntry[];
  skipped: MigrationPlanEntry[];
};

export type MigrationDryRunEntry = {
  id: string;
  title: string;
  sqlSha256: string;
  statementCount: number;
  sql: string;
};

export type MigrationDryRunResult = {
  dryRun: true;
  target: DatabaseTarget;
  envVar: string;
  configured: boolean;
  maskedUrl: string | null;
  connectionRequired: false;
  appliedStateKnown: false;
  migrations: MigrationDryRunEntry[];
};

export type DatabaseIngestionRunOverview = {
  runId: string;
  mode: string;
  sourceId: string | null;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  rowsInserted: number;
  rowsUpdated: number;
  errorMessages: string[];
  notes: string | null;
};

export type DatabaseOverview = {
  tableCount: number;
  missingTables: string[];
  marketSnapshotRows: number | null;
  exchangePairRows: number | null;
  itemHistoryRows: number | null;
  dailyMarketStatRows: number | null;
  rawSampleRows: number | null;
  sourceHealthRows: number | null;
  strategyRunRows: number | null;
  strategyRows: number | null;
  quantSignalRunRows: number | null;
  quantSignalRows: number | null;
  backtestRunRows: number | null;
  backtestTradeRows: number | null;
  latestSnapshotHour: string | null;
  latestSnapshotHash: string | null;
  latestIngestionRun: DatabaseIngestionRunOverview | null;
};

export type DatabaseStatus = {
  target: DatabaseTarget;
  envVar: string;
  configured: boolean;
  maskedUrl: string | null;
  connected: boolean;
  migrations: MigrationPlanEntry[];
  overview: DatabaseOverview | null;
  errorMessage?: string;
};

async function ensureMigrationTable(client: Queryable): Promise<void> {
  await client.query(`
CREATE TABLE IF NOT EXISTS pot_schema_migrations (
  id text PRIMARY KEY,
  title text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
)`);
}

export async function getAppliedMigrationIds(client: Queryable): Promise<Set<string>> {
  await ensureMigrationTable(client);
  const result = await client.query<{ id: string }>("SELECT id FROM pot_schema_migrations");
  return new Set(result.rows.map((row) => row.id));
}

export function buildMigrationPlan(appliedIds: Set<string>, migrations: Migration[] = MIGRATIONS): MigrationPlanEntry[] {
  return migrations.map((migration) => ({
    id: migration.id,
    title: migration.title,
    applied: appliedIds.has(migration.id),
  }));
}

export function migrationSqlSha256(sql: string): string {
  return createHash("sha256").update(sql.trim()).digest("hex");
}

export function migrationStatementCount(sql: string): number {
  return sql
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean)
    .length;
}

type DatabaseIngestionRunRow = {
  run_id: string;
  mode: string;
  source_id: string | null;
  started_at: Date | string;
  finished_at: Date | string | null;
  status: string;
  rows_inserted: number | string | null;
  rows_updated: number | string | null;
  errors: unknown;
  notes: string | null;
};

function isoOrNull(value: Date | string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function numericCount(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseErrorMessages(value: unknown): string[] {
  const parsed = typeof value === "string"
    ? (() => {
        try {
          return JSON.parse(value) as unknown;
        } catch {
          return value;
        }
      })()
    : value;
  const entries = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  return entries.flatMap((entry) => {
    if (typeof entry === "string") {
      return [entry];
    }
    if (entry && typeof entry === "object" && "message" in entry) {
      const message = (entry as { message?: unknown }).message;
      return typeof message === "string" && message ? [message] : [];
    }
    return [];
  });
}

function ingestionRunOverviewFromRow(row: DatabaseIngestionRunRow | undefined): DatabaseIngestionRunOverview | null {
  if (!row) {
    return null;
  }
  return {
    runId: row.run_id,
    mode: row.mode,
    sourceId: row.source_id,
    startedAt: new Date(row.started_at).toISOString(),
    finishedAt: isoOrNull(row.finished_at),
    status: row.status,
    rowsInserted: numericCount(row.rows_inserted),
    rowsUpdated: numericCount(row.rows_updated),
    errorMessages: parseErrorMessages(row.errors),
    notes: row.notes,
  };
}

export async function applyMigrationsWithClient(client: Queryable): Promise<MigrationApplyResult> {
  await ensureMigrationTable(client);
  const appliedIds = await getAppliedMigrationIds(client);
  const applied: MigrationPlanEntry[] = [];
  const skipped: MigrationPlanEntry[] = [];

  for (const migration of MIGRATIONS) {
    const entry = {
      id: migration.id,
      title: migration.title,
      applied: appliedIds.has(migration.id),
    };
    if (entry.applied) {
      skipped.push(entry);
      continue;
    }
    await client.query("BEGIN");
    try {
      await client.query(migration.sql);
      await client.query("INSERT INTO pot_schema_migrations (id, title) VALUES ($1, $2)", [migration.id, migration.title]);
      await client.query("COMMIT");
      applied.push({ ...entry, applied: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  return { applied, skipped };
}

export async function applyMigrations(target: DatabaseTarget = "remote"): Promise<MigrationApplyResult> {
  return withPgClient((client) => applyMigrationsWithClient(client), target);
}

export function buildMigrationDryRun(target: DatabaseTarget = "remote"): MigrationDryRunResult {
  const selection = getDatabaseUrlSelection(target);
  return {
    dryRun: true,
    target,
    envVar: selection.envVar,
    configured: selection.url !== null,
    maskedUrl: selection.maskedUrl,
    connectionRequired: false,
    appliedStateKnown: false,
    migrations: MIGRATIONS.map((migration) => ({
      id: migration.id,
      title: migration.title,
      sqlSha256: migrationSqlSha256(migration.sql),
      statementCount: migrationStatementCount(migration.sql),
      sql: migration.sql.trim(),
    })),
  };
}

export async function readDatabaseOverview(client: Queryable): Promise<DatabaseOverview> {
  const tableResult = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
  );
  const existingTables = new Set(tableResult.rows.map((row) => row.table_name));
  const missingTables = REQUIRED_TABLES.filter((table) => !existingTables.has(table));

  if (missingTables.length > 0) {
    return {
      tableCount: existingTables.size,
      missingTables,
      marketSnapshotRows: null,
      exchangePairRows: null,
      itemHistoryRows: null,
      dailyMarketStatRows: null,
      rawSampleRows: null,
      sourceHealthRows: null,
      strategyRunRows: null,
      strategyRows: null,
      quantSignalRunRows: null,
      quantSignalRows: null,
      backtestRunRows: null,
      backtestTradeRows: null,
      latestSnapshotHour: null,
      latestSnapshotHash: null,
      latestIngestionRun: null,
    };
  }

  const counts = await client.query<{
    market_snapshot_rows: string;
    exchange_pair_rows: string;
    item_history_rows: string;
    daily_market_stat_rows: string;
    raw_sample_rows: string;
    source_health_rows: string;
    strategy_run_rows: string;
    strategy_rows: string;
    quant_signal_run_rows: string;
    quant_signal_rows: string;
    backtest_run_rows: string;
    backtest_trade_rows: string;
    latest_snapshot_hour: Date | string | null;
  }>(`
SELECT
  (SELECT count(*) FROM market_snapshots_hourly) AS market_snapshot_rows,
  (SELECT count(*) FROM exchange_pairs_hourly) AS exchange_pair_rows,
  (SELECT count(*) FROM item_history_hourly) AS item_history_rows,
  (SELECT count(*) FROM daily_market_stats) AS daily_market_stat_rows,
  (SELECT count(*) FROM raw_samples) AS raw_sample_rows,
  (SELECT count(*) FROM source_health) AS source_health_rows,
  (SELECT count(*) FROM strategy_runs) AS strategy_run_rows,
  (SELECT count(*) FROM strategies) AS strategy_rows,
  (SELECT count(*) FROM quant_signal_runs) AS quant_signal_run_rows,
  (SELECT count(*) FROM quant_signals) AS quant_signal_rows,
  (SELECT count(*) FROM backtest_runs) AS backtest_run_rows,
  (SELECT count(*) FROM backtest_trades) AS backtest_trade_rows,
  (SELECT max(snapshot_hour) FROM market_snapshots_hourly) AS latest_snapshot_hour
`);
  const row = counts.rows[0];
  const latestRunResult = await client.query<DatabaseIngestionRunRow>(`
SELECT
  run_id,
  mode,
  source_id,
  started_at,
  finished_at,
  status,
  rows_inserted,
  rows_updated,
  errors,
  notes
FROM ingestion_runs
ORDER BY COALESCE(finished_at, started_at) DESC
LIMIT 1
`);

  const latestSnapshotHour = row?.latest_snapshot_hour ? new Date(row.latest_snapshot_hour).toISOString() : null;
  let latestSnapshotHash: string | null = null;

  if (latestSnapshotHour) {
    const [marketHashRows, exchangeHashRows] = await Promise.all([
      client.query<DatabaseMarketSnapshotHashRow>(`
SELECT
  source_id,
  league,
  realm,
  asset_id,
  canonical_asset_id,
  snapshot_hour,
  captured_at,
  price_ex,
  price_div,
  price_chaos,
  volume,
  stock,
  demand,
  confidence
FROM market_snapshots_hourly
WHERE snapshot_hour = $1
`, [latestSnapshotHour]),
      client.query<DatabaseExchangePairHashRow>(`
SELECT
  source_id,
  league,
  realm,
  from_asset_id,
  to_asset_id,
  from_canonical_asset_id,
  to_canonical_asset_id,
  snapshot_hour,
  captured_at,
  rate,
  reverse_rate,
  volume,
  stock,
  gold_cost,
  confidence
FROM exchange_pairs_hourly
WHERE snapshot_hour = $1
`, [latestSnapshotHour]),
    ]);
    latestSnapshotHash = databaseSnapshotHashFromRows(marketHashRows.rows, exchangeHashRows.rows);
  }

  return {
    tableCount: existingTables.size,
    missingTables,
    marketSnapshotRows: Number(row?.market_snapshot_rows ?? 0),
    exchangePairRows: Number(row?.exchange_pair_rows ?? 0),
    itemHistoryRows: Number(row?.item_history_rows ?? 0),
    dailyMarketStatRows: Number(row?.daily_market_stat_rows ?? 0),
    rawSampleRows: Number(row?.raw_sample_rows ?? 0),
    sourceHealthRows: Number(row?.source_health_rows ?? 0),
    strategyRunRows: Number(row?.strategy_run_rows ?? 0),
    strategyRows: Number(row?.strategy_rows ?? 0),
    quantSignalRunRows: Number(row?.quant_signal_run_rows ?? 0),
    quantSignalRows: Number(row?.quant_signal_rows ?? 0),
    backtestRunRows: Number(row?.backtest_run_rows ?? 0),
    backtestTradeRows: Number(row?.backtest_trade_rows ?? 0),
    latestSnapshotHour,
    latestSnapshotHash,
    latestIngestionRun: ingestionRunOverviewFromRow(latestRunResult.rows[0]),
  };
}

export async function getDatabaseStatus(target: DatabaseTarget = "remote"): Promise<DatabaseStatus> {
  const selection = getDatabaseUrlSelection(target);
  if (!selection.url) {
    return {
      target,
      envVar: selection.envVar,
      configured: false,
      maskedUrl: null,
      connected: false,
      migrations: buildMigrationPlan(new Set()),
      overview: null,
    };
  }

  try {
    return await withPgClient(async (client) => {
      const appliedIds = await getAppliedMigrationIds(client);
      const overview = await readDatabaseOverview(client);
      return {
        target,
        envVar: selection.envVar,
        configured: true,
        maskedUrl: selection.maskedUrl,
        connected: true,
        migrations: buildMigrationPlan(appliedIds),
        overview,
      };
    }, target);
  } catch (error) {
    return {
      target,
      envVar: selection.envVar,
      configured: true,
      maskedUrl: selection.maskedUrl,
      connected: false,
      migrations: buildMigrationPlan(new Set()),
      overview: null,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}
