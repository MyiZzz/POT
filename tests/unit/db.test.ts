import { DEFAULT_LEAGUE } from "@/lib/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { auditLocalMarketState, compareLocalToDatabase, compareLocalToDatabaseTargets } from "@/lib/db/audit";
import { databaseTargetFrom, getDatabaseUrlSelection, hasDatabaseUrl, maskDatabaseUrl, postgresPoolMax } from "@/lib/db/client";
import { buildHistoryBackfillFromState, historyBackfillMaxHours } from "@/lib/db/historyBackfill";
import {
  assetRowsFromMarketState,
  canonicalAssetId,
  dailyMarketStatRowsFromState,
  exchangePairRowsFromState,
  itemHistoryRowsFromState,
  marketSnapshotRowsFromState,
  rawSampleHash,
  rawSampleRowsFromState,
  snapshotHour,
  sourceHealthRowsFromState,
} from "@/lib/db/marketRows";
import { applyMigrationsWithClient, buildMigrationDryRun, buildMigrationPlan, migrationSqlSha256, migrationStatementCount, readDatabaseOverview, type DatabaseStatus, type Queryable } from "@/lib/db/migrations";
import { pullMarketStateWithClient } from "@/lib/db/postgresPull";
import { persistMarketStatesWithClient, persistMarketStateWithClient } from "@/lib/db/postgresStore";
import {
  persistBacktestWithClient,
  persistQuantBacktestWithClient,
  persistQuantSignalReportWithClient,
  persistStrategyScanWithClient,
  readBacktestRunDetailWithClient,
  readBacktestRunSummariesWithClient,
} from "@/lib/db/researchStore";
import { MIGRATIONS, REQUIRED_TABLES } from "@/lib/db/schema";
import { latestSnapshotHashFromRows } from "@/lib/db/snapshotHash";
import { compareSyncPullAudits, mergePulledMarketState, runSyncPull, syncPullErrorMessage } from "@/lib/db/syncPull";
import { fixtureMarketState, makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { buildCronReadiness, toPublicDatabaseStatus } from "@/lib/ingestion/status";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import type { MarketState } from "@/lib/types";

class RecordingClient implements Queryable {
  queries: string[] = [];
  params: unknown[][] = [];

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    this.params.push(params);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: [{ id: MIGRATIONS[0].id }] as T[], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }
}

class FailingBacktestTradeClient extends RecordingClient {
  override async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number | null }> {
    if (sql.includes("INSERT INTO backtest_trades")) {
      this.queries.push(sql);
      this.params.push(params);
      throw new Error("backtest trade insert failed");
    }
    return super.query<T>(sql, params);
  }
}

class MigrationRecordingClient implements Queryable {
  queries: Array<{ sql: string; params: unknown[] }> = [];

  constructor(
    private readonly appliedIds: string[] = [],
    private readonly failMigrationId?: string,
  ) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push({ sql, params });
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: this.appliedIds.map((id) => ({ id })) as T[], rowCount: this.appliedIds.length };
    }
    const failedMigration = this.failMigrationId ? MIGRATIONS.find((migration) => migration.id === this.failMigrationId) : undefined;
    if (failedMigration && sql === failedMigration.sql) {
      throw new Error(`migration ${failedMigration.id} failed`);
    }
    return { rows: [], rowCount: 1 };
  }
}

class StatefulMutationClient implements Queryable {
  queries: string[] = [];
  ingestionRunUpdates: { runId: string; rowsInserted: number; rowsUpdated: number }[] = [];
  private seen = new Set<string>();

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: [{ id: MIGRATIONS[0].id }] as T[], rowCount: 1 };
    }
    if (sql.includes("UPDATE ingestion_runs")) {
      this.ingestionRunUpdates.push({
        runId: String(params[0]),
        rowsInserted: Number(params[1]),
        rowsUpdated: Number(params[2]),
      });
      return { rows: [], rowCount: 1 };
    }
    if (!sql.includes("RETURNING")) {
      return { rows: [], rowCount: 1 };
    }

    const key = mutationKey(sql, params);
    const alreadySeen = this.seen.has(key);
    if (!alreadySeen) {
      this.seen.add(key);
    }
    if (alreadySeen && sql.includes("ON CONFLICT (sample_hash) DO NOTHING")) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [{ inserted: !alreadySeen }] as T[], rowCount: 1 };
  }
}

class FailingPersistenceClient implements Queryable {
  queries: Array<{ sql: string; params: unknown[] }> = [];
  failedIngestionRunParams: unknown[][] = [];
  private transaction = 0;

  constructor(private readonly failOnTransaction = 1) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push({ sql, params });
    if (sql === "BEGIN") {
      this.transaction += 1;
    }
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: MIGRATIONS.map((migration) => ({ id: migration.id })) as T[], rowCount: MIGRATIONS.length };
    }
    if (sql.includes("INSERT INTO ingestion_runs") && sql.includes("'failed'")) {
      this.failedIngestionRunParams.push(params);
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("INSERT INTO market_snapshots_hourly") && this.transaction === this.failOnTransaction) {
      throw new Error("market snapshot upsert failed for postgresql://user:secret@example.test/pot");
    }
    if (sql.includes("RETURNING")) {
      return { rows: [{ inserted: true }] as T[], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  }
}

class WarehouseOverviewClient implements Queryable {
  async query<T = Record<string, unknown>>(sql: string): Promise<{ rows: T[]; rowCount: number | null }> {
    if (sql.includes("information_schema.tables")) {
      return {
        rows: REQUIRED_TABLES.map((table) => ({ table_name: table })) as T[],
        rowCount: REQUIRED_TABLES.length,
      };
    }
    if (sql.includes("SELECT count(*) FROM market_snapshots_hourly")) {
      return {
        rows: [{
          market_snapshot_rows: "12",
          exchange_pair_rows: "8",
          item_history_rows: "24",
          daily_market_stat_rows: "16",
          raw_sample_rows: "4",
          source_health_rows: "3",
          strategy_run_rows: "2",
          strategy_rows: "12",
          quant_signal_run_rows: "3",
          quant_signal_rows: "36",
          backtest_run_rows: "4",
          backtest_trade_rows: "48",
          latest_snapshot_hour: null,
        }] as T[],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM ingestion_runs")) {
      return {
        rows: [{
          run_id: "manual:poe2scout:Runes of Aldur:poe2:2026-06-12T18:00:00.000Z",
          mode: "manual",
          source_id: "poe2scout",
          started_at: "2026-06-12T18:00:00.000Z",
          finished_at: "2026-06-12T18:01:00.000Z",
          status: "failed",
          rows_inserted: "7",
          rows_updated: "2",
          errors: JSON.stringify([{ name: "Error", message: "market snapshot upsert failed" }]),
          notes: "fixture run",
        }] as T[],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  }
}

class BacktestRunHistoryClient implements Queryable {
  queries: string[] = [];
  params: unknown[][] = [];

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    this.params.push(params);
    if (sql.includes("FROM backtest_trades")) {
      return {
        rows: [
          {
            trade_index: "0",
            strategy_id: "strategy-alpha",
            opened_at: "2026-06-01T00:00:00.000Z",
            closed_at: "2026-06-01T01:00:00.000Z",
            net_roi: "0.12",
            payload: JSON.stringify({ strategyId: "strategy-alpha", note: "first trade" }),
          },
          {
            trade_index: "1",
            strategy_id: "strategy-beta",
            opened_at: "2026-06-01T02:00:00.000Z",
            closed_at: "2026-06-01T03:00:00.000Z",
            net_roi: "-0.03",
            payload: { strategyId: "strategy-beta" },
          },
        ] as T[],
        rowCount: 2,
      };
    }
    if (sql.includes("FROM backtest_runs r")) {
      return {
        rows: [
          {
            run_id: "backtest:Runes of Aldur:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:abc123",
            generated_at: "2026-06-07T00:00:00.000Z",
            league: "Runes of Aldur",
            realm: "poe2",
            from_time: "2026-06-01T00:00:00.000Z",
            to_time: "2026-06-07T00:00:00.000Z",
            payload: JSON.stringify({
              capitalEx: 500,
              totalNetRoi: 0.14,
              winRate: 0.75,
              maxDrawdown: -0.03,
              parameters: {
                capitalEx: 500,
                scanTop: 20,
                minRoi: 0.04,
                minLiquidity: 20,
                maxTradesPerWindow: 3,
                maxTradesPerType: 1,
              },
            }),
            trade_count: "6",
          },
          {
            run_id: "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z",
            generated_at: new Date("2026-06-07T01:00:00.000Z"),
            league: "Runes of Aldur",
            realm: "poe2",
            from_time: null,
            to_time: null,
            payload: {
              from: "2026-06-01T00:00:00.000Z",
              to: "2026-06-07T00:00:00.000Z",
              winRate: 0.6,
              maxDrawdown: -0.05,
            },
            trade_count: 4,
          },
        ] as T[],
        rowCount: 2,
      };
    }
    return { rows: [], rowCount: 0 };
  }
}

function mutationKey(sql: string, params: unknown[]): string {
  if (sql.includes("INSERT INTO assets")) {
    return `assets:${params[0]}`;
  }
  if (sql.includes("INSERT INTO asset_aliases")) {
    return `asset_aliases:${params[2]}:${params[3]}`;
  }
  if (sql.includes("INSERT INTO market_snapshots_hourly")) {
    return `market_snapshots_hourly:${params[0]}:${params[1]}:${params[2]}:${params[3]}:${params[5]}`;
  }
  if (sql.includes("INSERT INTO exchange_pairs_hourly")) {
    return `exchange_pairs_hourly:${params[0]}:${params[1]}:${params[2]}:${params[3]}:${params[4]}:${params[7]}`;
  }
  if (sql.includes("INSERT INTO item_history_hourly")) {
    return `item_history_hourly:${params[0]}:${params[1]}:${params[2]}:${params[3]}:${params[5]}`;
  }
  if (sql.includes("INSERT INTO daily_market_stats")) {
    return `daily_market_stats:${params[0]}:${params[1]}:${params[2]}:${params[3]}:${params[5]}`;
  }
  if (sql.includes("INSERT INTO raw_samples")) {
    return `raw_samples:${params[0]}`;
  }
  if (sql.includes("INSERT INTO source_health")) {
    return `source_health:${params[0]}:${params[1]}`;
  }
  return `unknown:${sql}:${params.join(":")}`;
}

class WarehouseReadClient implements Queryable {
  async query<T = Record<string, unknown>>(sql: string): Promise<{ rows: T[]; rowCount: number | null }> {
    const assets = new Map(assetRowsFromMarketState(fixtureMarketState).map((row) => [row.canonicalAssetId, row]));
    if (sql.includes("max(snapshot_hour)")) {
      return {
        rows: [{ latest_snapshot_hour: auditLocalMarketState(fixtureMarketState).snapshotHours[0] }] as T[],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM market_snapshots_hourly m")) {
      const rows = marketSnapshotRowsFromState(fixtureMarketState).map((row) => ({
        rawJson: { ...row.rawJson },
        source_id: row.sourceId,
        league: row.league,
        realm: row.realm,
        asset_id: row.assetId,
        asset_name: assets.get(row.canonicalAssetId)?.displayName ?? row.assetId,
        category: assets.get(row.canonicalAssetId)?.category ?? "unknown",
        subcategory: assets.get(row.canonicalAssetId)?.subcategory ?? null,
        icon_url: assets.get(row.canonicalAssetId)?.iconUrl ?? null,
        asset_metadata: assets.get(row.canonicalAssetId)?.metadata ?? {},
        captured_at: row.capturedAt,
        price_ex: String(row.priceEx),
        price_div: row.priceDiv,
        price_chaos: row.priceChaos,
        volume: row.volume,
        stock: row.stock,
        demand: row.demand,
        confidence: row.confidence,
        raw_json: row.rawJson,
      })).map(({ rawJson, ...row }) => {
        delete rawJson.history;
        return {
          ...row,
          raw_json: rawJson,
        };
      });
      return { rows: rows as T[], rowCount: rows.length };
    }
    if (sql.includes("FROM exchange_pairs_hourly e")) {
      const rows = exchangePairRowsFromState(fixtureMarketState).map((row) => ({
        source_id: row.sourceId,
        league: row.league,
        realm: row.realm,
        from_asset_id: row.fromAssetId,
        to_asset_id: row.toAssetId,
        from_asset_name: assets.get(row.fromCanonicalAssetId)?.displayName ?? row.fromAssetId,
        to_asset_name: assets.get(row.toCanonicalAssetId)?.displayName ?? row.toAssetId,
        from_category: assets.get(row.fromCanonicalAssetId)?.category ?? null,
        to_category: assets.get(row.toCanonicalAssetId)?.category ?? null,
        from_subcategory: assets.get(row.fromCanonicalAssetId)?.subcategory ?? null,
        to_subcategory: assets.get(row.toCanonicalAssetId)?.subcategory ?? null,
        from_icon_url: assets.get(row.fromCanonicalAssetId)?.iconUrl ?? null,
        to_icon_url: assets.get(row.toCanonicalAssetId)?.iconUrl ?? null,
        from_metadata: assets.get(row.fromCanonicalAssetId)?.metadata ?? {},
        to_metadata: assets.get(row.toCanonicalAssetId)?.metadata ?? {},
        captured_at: row.capturedAt,
        rate: row.rate,
        volume: row.volume,
        stock: row.stock,
        gold_cost: row.goldCost,
        confidence: row.confidence,
        raw_json: row.rawJson,
      }));
      return { rows: rows as T[], rowCount: rows.length };
    }
    if (sql.includes("FROM source_health")) {
      const rows = sourceHealthRowsFromState(fixtureMarketState).map((row) => ({
        source_id: row.sourceId,
        status: row.status,
        checked_at: row.lastCheckedAt,
        last_success_at: row.lastSuccessAt ?? null,
        last_failure_at: row.lastFailureAt ?? null,
        freshness_minutes: row.freshnessMinutes,
        rate_limit_policy: row.rateLimitPolicy,
        sample_item_count: row.sampleItemCount,
        endpoint: row.endpoint ?? null,
        error_message: row.errorMessage ?? null,
      }));
      return { rows: rows as T[], rowCount: rows.length };
    }
    if (sql.includes("FROM item_history_hourly")) {
      const rows = itemHistoryRowsFromState(fixtureMarketState).map((row) => ({
        source_id: row.sourceId,
        league: row.league,
        realm: row.realm,
        asset_id: row.assetId,
        snapshot_hour: row.snapshotHour,
        price_ex: row.priceEx,
        quantity: row.quantity,
        raw_json: row.rawJson,
      }));
      return { rows: rows as T[], rowCount: rows.length };
    }
    if (sql.includes("FROM raw_samples")) {
      const rows = rawSampleRowsFromState(fixtureMarketState).map((row) => ({
        source_id: row.sourceId,
        captured_at: row.capturedAt,
        endpoint: row.endpoint,
        status_code: row.statusCode ?? null,
        excerpt: row.excerpt,
      }));
      return { rows: rows as T[], rowCount: rows.length };
    }
    return { rows: [], rowCount: 0 };
  }
}

class StatefulStrategyScanClient implements Queryable {
  queries: string[] = [];
  strategies = new Set<string>();
  strategyRunIds = new Map<string, string>();
  edges = new Set<string>();
  playbooks = new Set<string>();

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: MIGRATIONS.map((migration) => ({ id: migration.id })) as T[], rowCount: MIGRATIONS.length };
    }
    if (sql.includes("DELETE FROM strategies")) {
      const runId = String(params[0]);
      const keep = new Set((params[2] as string[] | undefined) ?? []);
      let deleted = 0;
      for (const strategyId of [...this.strategies]) {
        const inRun = this.strategyRunIds.get(strategyId) === runId || strategyId.startsWith(`${runId}:`);
        if (inRun && !keep.has(strategyId)) {
          this.strategies.delete(strategyId);
          this.strategyRunIds.delete(strategyId);
          this.playbooks.delete(strategyId);
          for (const edgeId of [...this.edges]) {
            if (edgeId.startsWith(`${strategyId}:`)) {
              this.edges.delete(edgeId);
            }
          }
          deleted += 1;
        }
      }
      return { rows: [], rowCount: deleted };
    }
    if (sql.includes("INSERT INTO strategies")) {
      this.strategies.add(String(params[0]));
      this.strategyRunIds.set(String(params[0]), String(params[1]));
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("DELETE FROM strategy_edges WHERE strategy_id")) {
      const strategyId = String(params[0]);
      let deleted = 0;
      for (const edgeId of [...this.edges]) {
        if (edgeId.startsWith(`${strategyId}:`)) {
          this.edges.delete(edgeId);
          deleted += 1;
        }
      }
      return { rows: [], rowCount: deleted };
    }
    if (sql.includes("INSERT INTO strategy_edges")) {
      this.edges.add(`${String(params[0])}:${String(params[1])}`);
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("INSERT INTO strategy_playbooks")) {
      this.playbooks.add(String(params[0]));
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  }
}

class StatefulQuantSignalClient implements Queryable {
  queries: string[] = [];
  signals = new Set<string>();
  signalRunIds = new Map<string, string>();

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: MIGRATIONS.map((migration) => ({ id: migration.id })) as T[], rowCount: MIGRATIONS.length };
    }
    if (sql.includes("DELETE FROM quant_signals")) {
      const runId = String(params[0]);
      const keep = new Set((params[1] as string[] | undefined) ?? []);
      let deleted = 0;
      for (const signalId of [...this.signals]) {
        if (this.signalRunIds.get(signalId) === runId && !keep.has(signalId)) {
          this.signals.delete(signalId);
          this.signalRunIds.delete(signalId);
          deleted += 1;
        }
      }
      return { rows: [], rowCount: deleted };
    }
    if (sql.includes("INSERT INTO quant_signals")) {
      this.signals.add(String(params[0]));
      this.signalRunIds.set(String(params[0]), String(params[1]));
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  }
}

class StatefulBacktestTradeClient implements Queryable {
  queries: string[] = [];
  trades = new Set<string>();
  tradeRunIds = new Map<string, string>();
  tradeIndexes = new Map<string, number>();

  addTrade(runId: string, tradeIndex: number): void {
    const tradeKey = `${runId}:${tradeIndex}`;
    this.trades.add(tradeKey);
    this.tradeRunIds.set(tradeKey, runId);
    this.tradeIndexes.set(tradeKey, tradeIndex);
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: MIGRATIONS.map((migration) => ({ id: migration.id })) as T[], rowCount: MIGRATIONS.length };
    }
    if (sql.includes("DELETE FROM backtest_trades")) {
      const runId = String(params[0]);
      const minTradeIndex = Number(params[1]);
      let deleted = 0;
      for (const tradeKey of [...this.trades]) {
        if (this.tradeRunIds.get(tradeKey) === runId && (this.tradeIndexes.get(tradeKey) ?? -1) >= minTradeIndex) {
          this.trades.delete(tradeKey);
          this.tradeRunIds.delete(tradeKey);
          this.tradeIndexes.delete(tradeKey);
          deleted += 1;
        }
      }
      return { rows: [], rowCount: deleted };
    }
    if (sql.includes("INSERT INTO backtest_trades")) {
      this.addTrade(String(params[0]), Number(params[1]));
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  }
}

function databaseStatus(
  overrides: Partial<Omit<DatabaseStatus, "overview">> & {
    overview?: Partial<NonNullable<DatabaseStatus["overview"]>> | null;
  },
): DatabaseStatus {
  const localAudit = auditLocalMarketState(fixtureMarketState);
  const overview: NonNullable<DatabaseStatus["overview"]> = {
    tableCount: REQUIRED_TABLES.length,
    missingTables: [],
    marketSnapshotRows: fixtureMarketState.snapshots.length,
    exchangePairRows: fixtureMarketState.exchangeEdges.length,
    itemHistoryRows: itemHistoryRowsFromState(fixtureMarketState).length,
    dailyMarketStatRows: dailyMarketStatRowsFromState(fixtureMarketState).length,
    rawSampleRows: fixtureMarketState.rawSamples.length,
    sourceHealthRows: fixtureMarketState.sourceHealth.length,
    strategyRunRows: 0,
    strategyRows: 0,
    quantSignalRunRows: 0,
    quantSignalRows: 0,
    backtestRunRows: 0,
    backtestTradeRows: 0,
    latestSnapshotHour: localAudit.snapshotHours[0],
    latestSnapshotHash: localAudit.latestSnapshotHash,
    latestIngestionRun: null,
  };
  return {
    target: "remote",
    envVar: "DATABASE_URL",
    configured: true,
    maskedUrl: "masked-db-url",
    connected: true,
    migrations: buildMigrationPlan(new Set([MIGRATIONS[0].id])),
    ...overrides,
    overview: overrides.overview === null ? null : { ...overview, ...overrides.overview },
  };
}

function marketStateAt(state: MarketState, capturedAt: string): MarketState {
  return {
    ...state,
    refreshedAt: capturedAt,
    snapshots: state.snapshots.map((snapshot) => ({ ...snapshot, capturedAt })),
    exchangeEdges: state.exchangeEdges.map((edge) => ({ ...edge, capturedAt })),
  };
}

describe("Postgres warehouse foundation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("selects remote and local Postgres URLs explicitly without exposing credentials", () => {
    const remoteUrl = new URL("postgresql://remote.example.test:5432/pot");
    remoteUrl.username = "remote_user";
    remoteUrl.password = "remote_password";
    const localUrl = new URL("postgresql://localhost:5432/pot_local");
    localUrl.username = "local_user";
    localUrl.password = "local_password";
    vi.stubEnv("DATABASE_URL", remoteUrl.toString());
    vi.stubEnv("POT_LOCAL_DATABASE_URL", localUrl.toString());

    expect(databaseTargetFrom(undefined)).toBe("remote");
    expect(databaseTargetFrom("remote")).toBe("remote");
    expect(databaseTargetFrom("local")).toBe("local");
    expect(() => databaseTargetFrom("prod")).toThrow("Unknown database target");
    expect(hasDatabaseUrl("remote")).toBe(true);
    expect(hasDatabaseUrl("local")).toBe(true);
    expect(getDatabaseUrlSelection("remote")).toMatchObject({
      target: "remote",
      envVar: "DATABASE_URL",
      maskedUrl: "postgresql://****:****@remote.example.test:5432/pot",
    });
    expect(getDatabaseUrlSelection("local")).toMatchObject({
      target: "local",
      envVar: "POT_LOCAL_DATABASE_URL",
      maskedUrl: "postgresql://****:****@localhost:5432/pot_local",
    });
    expect(maskDatabaseUrl("not-a-url://user:secret@example")).not.toContain("secret");
  });

  it("bounds the Postgres pool size environment override", () => {
    vi.stubEnv("POT_PG_POOL_MAX", undefined);
    expect(postgresPoolMax()).toBe(3);
    vi.stubEnv("POT_PG_POOL_MAX", "4");
    expect(postgresPoolMax()).toBe(4);
    expect(postgresPoolMax("5.9")).toBe(5);
    expect(postgresPoolMax("0")).toBe(3);
    expect(postgresPoolMax("bad")).toBe(3);
    expect(postgresPoolMax("999")).toBe(10);
  });

  it("builds a no-connection migration dry run for the selected target", () => {
    vi.stubEnv("POT_LOCAL_DATABASE_URL", undefined);
    const result = buildMigrationDryRun("local");

    expect(result).toMatchObject({
      dryRun: true,
      target: "local",
      envVar: "POT_LOCAL_DATABASE_URL",
      configured: false,
      maskedUrl: null,
      connectionRequired: false,
      appliedStateKnown: false,
    });
    expect(result.migrations).toHaveLength(MIGRATIONS.length);
    expect(result.migrations[0]).toMatchObject({
      id: MIGRATIONS[0].id,
      title: MIGRATIONS[0].title,
      sqlSha256: migrationSqlSha256(MIGRATIONS[0].sql),
      statementCount: migrationStatementCount(MIGRATIONS[0].sql),
    });
    expect(result.migrations[0].sqlSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.migrations[0].statementCount).toBeGreaterThan(0);
    expect(result.migrations[0].sql).toContain("CREATE TABLE IF NOT EXISTS assets");
    expect(result.migrations[0].sql).toContain("CREATE TABLE IF NOT EXISTS market_snapshots_hourly");
  });

  it("defines the required Phase 1 warehouse tables in migrations", () => {
    const sql = MIGRATIONS.map((migration) => migration.sql).join("\n");

    for (const table of REQUIRED_TABLES) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(sql).toContain("PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)");
    expect(sql).toContain("PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
    expect(sql).toContain("ALTER TABLE strategies");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS run_id text");
  });

  it("reads latest ingestion run evidence from database overview", async () => {
    const overview = await readDatabaseOverview(new WarehouseOverviewClient());

    expect(overview).toMatchObject({
      marketSnapshotRows: 12,
      exchangePairRows: 8,
      itemHistoryRows: 24,
      dailyMarketStatRows: 16,
      rawSampleRows: 4,
      sourceHealthRows: 3,
      strategyRunRows: 2,
      strategyRows: 12,
      quantSignalRunRows: 3,
      quantSignalRows: 36,
      backtestRunRows: 4,
      backtestTradeRows: 48,
      latestIngestionRun: {
        runId: "manual:poe2scout:Runes of Aldur:poe2:2026-06-12T18:00:00.000Z",
        mode: "manual",
        sourceId: "poe2scout",
        startedAt: "2026-06-12T18:00:00.000Z",
        finishedAt: "2026-06-12T18:01:00.000Z",
        status: "failed",
        rowsInserted: 7,
        rowsUpdated: 2,
        errorMessages: ["market snapshot upsert failed"],
        notes: "fixture run",
      },
    });
  });

  it("reads persisted backtest run summaries from warehouse rows", async () => {
    const client = new BacktestRunHistoryClient();
    const summaries = await readBacktestRunSummariesWithClient(client, { limit: 2 });
    const sql = client.queries.join("\n");

    expect(client.params[0]).toEqual([2, null, null, DEFAULT_LEAGUE]);
    expect(client.queries[0]).toContain("AND r.league = $4");
    expect(sql).toContain("FROM backtest_runs r");
    expect(sql).toContain("LEFT JOIN backtest_trades t ON t.run_id = r.run_id");
    expect(sql).toContain("AND ($2::text IS NULL OR r.run_id = $2)");
    expect(sql).toContain("AND ($3::text IS NULL OR r.run_id LIKE $3)");
    expect(sql).toContain("ORDER BY r.generated_at DESC, r.run_id DESC");
    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toMatchObject({
      runType: "backtest",
      league: "Runes of Aldur",
      realm: "poe2",
      from: "2026-06-01T00:00:00.000Z",
      to: "2026-06-07T00:00:00.000Z",
      capitalEx: 500,
      totalNetRoi: 0.14,
      winRate: 0.75,
      maxDrawdown: -0.03,
      tradeCount: 6,
      parameters: {
        capitalEx: 500,
        scanTop: 20,
        minRoi: 0.04,
        minLiquidity: 20,
        maxTradesPerWindow: 3,
        maxTradesPerType: 1,
      },
    });
    expect(summaries[1]).toMatchObject({
      runType: "quant-backtest",
      from: "2026-06-01T00:00:00.000Z",
      to: "2026-06-07T00:00:00.000Z",
      capitalEx: null,
      winRate: 0.6,
      tradeCount: 4,
    });
  });

  it("filters persisted backtest run summaries by run id at the warehouse query", async () => {
    const client = new BacktestRunHistoryClient();
    const runId = "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z";
    await readBacktestRunSummariesWithClient(client, { limit: 5, runId });
    const sql = client.queries.join("\n");

    expect(client.params[0]).toEqual([5, runId, null, DEFAULT_LEAGUE]);
    expect(sql).toContain("AND ($2::text IS NULL OR r.run_id = $2)");
    expect(sql).toContain("AND ($3::text IS NULL OR r.run_id LIKE $3)");
    expect(sql).toContain("LIMIT $1");
  });

  it("filters persisted backtest run summaries by quant run type at the warehouse query", async () => {
    const client = new BacktestRunHistoryClient();
    await readBacktestRunSummariesWithClient(client, { limit: 6, runType: "quant-backtest" });
    const sql = client.queries.join("\n");

    expect(client.params[0]).toEqual([6, null, "quant-backtest:%", DEFAULT_LEAGUE]);
    expect(sql).toContain("AND ($3::text IS NULL OR r.run_id LIKE $3)");
  });

  it("reads persisted backtest run detail with bounded trade payloads", async () => {
    const client = new BacktestRunHistoryClient();
    const runId = "backtest:Runes of Aldur:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:abc123";
    const detail = await readBacktestRunDetailWithClient(client, { runId, tradeLimit: 1 });
    const sql = client.queries.join("\n");

    expect(client.params[0]).toEqual([1, runId, null, DEFAULT_LEAGUE]);
    expect(client.params[1]).toEqual([runId, 2, null, null, null]);
    expect(sql).toContain("FROM backtest_trades");
    expect(sql).toContain("payload->>'family'");
    expect(sql).toContain("payload->>'label'");
    expect(sql).toContain("payload->>'category'");
    expect(sql).toContain("ORDER BY trade_index ASC");
    expect(detail.summary).toMatchObject({ runId, runType: "backtest", tradeCount: 6 });
    expect(detail.trades).toHaveLength(1);
    expect(detail.trades[0]).toMatchObject({
      tradeIndex: 0,
      strategyId: "strategy-alpha",
      openedAt: "2026-06-01T00:00:00.000Z",
      closedAt: "2026-06-01T01:00:00.000Z",
      netRoi: 0.12,
      payload: { strategyId: "strategy-alpha", note: "first trade" },
    });
    expect(detail.tradeLimit).toBe(1);
    expect(detail.truncated).toBe(true);
  });

  it("pushes persisted quant backtest detail filters into the warehouse query before limiting trades", async () => {
    const client = new BacktestRunHistoryClient();
    const runId = "quant-backtest:Runes of Aldur:poe2:2026-06-01T00:00:00.000Z:2026-06-07T00:00:00.000Z:1:2026-06-07T01:00:00.000Z";
    await readBacktestRunDetailWithClient(client, {
      runId,
      tradeLimit: 2,
      filters: {
        family: "trend-momentum",
        label: "Watch",
        category: "Currency",
      },
    });
    const sql = client.queries.join("\n");

    expect(client.params[1]).toEqual([runId, 3, "trend_momentum", "watch", "currency"]);
    expect(sql).toContain("AND ($3::text IS NULL OR");
    expect(sql).toContain("AND ($4::text IS NULL OR");
    expect(sql).toContain("AND ($5::text IS NULL OR");
    expect(sql.indexOf("payload->>'family'")).toBeLessThan(sql.indexOf("LIMIT $2"));
  });

  it("marks unapplied and applied migrations deterministically", () => {
    expect(buildMigrationPlan(new Set()).every((migration) => !migration.applied)).toBe(true);
    expect(buildMigrationPlan(new Set([MIGRATIONS[0].id]))[0]).toMatchObject({
      id: MIGRATIONS[0].id,
      applied: true,
    });
  });

  it("applies only pending migrations and records migration rows transactionally", async () => {
    const client = new MigrationRecordingClient([MIGRATIONS[0].id]);
    const result = await applyMigrationsWithClient(client);
    const sqls = client.queries.map((query) => query.sql);
    const migrationIndex = sqls.indexOf(MIGRATIONS[1].sql);
    const beginIndex = sqls.indexOf("BEGIN");
    const insertIndex = sqls.findIndex((sql) => sql.includes("INSERT INTO pot_schema_migrations (id, title)"));
    const commitIndex = sqls.indexOf("COMMIT");

    expect(result.skipped).toEqual([{
      id: MIGRATIONS[0].id,
      title: MIGRATIONS[0].title,
      applied: true,
    }]);
    expect(result.applied).toEqual([{
      id: MIGRATIONS[1].id,
      title: MIGRATIONS[1].title,
      applied: true,
    }]);
    expect(sqls.filter((sql) => sql.includes("CREATE TABLE IF NOT EXISTS pot_schema_migrations"))).toHaveLength(1);
    expect(sqls).not.toContain(MIGRATIONS[0].sql);
    expect(beginIndex).toBeGreaterThanOrEqual(0);
    expect(migrationIndex).toBeGreaterThan(beginIndex);
    expect(insertIndex).toBeGreaterThan(migrationIndex);
    expect(commitIndex).toBeGreaterThan(insertIndex);
    expect(client.queries[insertIndex].params).toEqual([MIGRATIONS[1].id, MIGRATIONS[1].title]);
  });

  it("rolls back a failed migration before reporting the error", async () => {
    const client = new MigrationRecordingClient([], MIGRATIONS[0].id);

    await expect(applyMigrationsWithClient(client)).rejects.toThrow(`migration ${MIGRATIONS[0].id} failed`);

    const sqls = client.queries.map((query) => query.sql);
    expect(sqls).toContain("BEGIN");
    expect(sqls).toContain("ROLLBACK");
    expect(sqls).not.toContain("COMMIT");
    expect(sqls.some((sql) => sql.includes("INSERT INTO pot_schema_migrations (id, title)"))).toBe(false);
  });

  it("normalizes snapshot timestamps to idempotent hourly keys", () => {
    expect(snapshotHour("2026-06-09T03:47:51.123Z")).toBe("2026-06-09T03:00:00.000Z");
    expect(() => snapshotHour("not-a-date")).toThrow("Invalid snapshot timestamp");
  });

  it("builds stable canonical asset ids and de-duplicates assets", () => {
    const rows = assetRowsFromMarketState(fixtureMarketState);
    const ids = rows.map((row) => row.canonicalAssetId);
    const stormRune = rows.find((row) => row.sourceAssetId === "storm-rune" && row.sourceId === "poe2scout");

    expect(canonicalAssetId("POE2 Scout", "Divine Orb")).toBe("poe2-scout:divine-orb");
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(rows.every((row) => row.normalizedName === row.normalizedName.toLowerCase())).toBe(true);
    expect(stormRune?.iconUrl).toBe("https://web.poecdn.com/fixture/storm-rune.png");
    expect(stormRune?.metadata).toHaveProperty("poe2scout");
    expect(stormRune?.metadata.poe2scout).toMatchObject({
      sourceAssetId: "storm-rune",
      baseType: "Storm Rune",
      maxStackSize: 10,
    });
  });

  it("turns market snapshots into Postgres-compatible hourly rows", () => {
    const rows = marketSnapshotRowsFromState(fixtureMarketState);
    const first = rows[0];

    expect(rows.length).toBe(fixtureMarketState.snapshots.length);
    expect(first.snapshotHour.endsWith(":00:00.000Z")).toBe(true);
    expect(first.canonicalAssetId).toContain(":");
    expect(first.rawJson).toHaveProperty("sourcePriceFields");
    expect(first.rawJson).toHaveProperty("iconUrl");
    expect(first.rawJson).toHaveProperty("metadata");
  });

  it("turns cached source history into item history and daily market stat rows", () => {
    const itemRows = itemHistoryRowsFromState(fixtureMarketState);
    const dailyRows = dailyMarketStatRowsFromState(fixtureMarketState);
    const stormRuneDaily = dailyRows.find((row) => row.assetId === "storm-rune");
    const baseSnapshot = fixtureMarketState.snapshots.find((snapshot) => snapshot.history?.length);
    const stringQuantityState = {
      ...fixtureMarketState,
      snapshots: [{
        ...baseSnapshot!,
        assetId: "string-quantity-fixture",
        history: [
          { time: "2026-06-09T00:10:00.000Z", priceEx: 1, quantity: "32" },
          { time: "2026-06-09T01:10:00.000Z", priceEx: 2, quantity: "8" },
        ],
      }],
    } as unknown as MarketState;
    const stringQuantityDaily = dailyMarketStatRowsFromState(stringQuantityState)[0];

    expect(itemRows.length).toBeGreaterThan(fixtureMarketState.snapshots.length);
    expect(itemRows.every((row) => row.snapshotHour.endsWith(":00:00.000Z"))).toBe(true);
    expect(itemRows.every((row) => row.priceEx > 0)).toBe(true);
    expect(dailyRows.length).toBeGreaterThan(0);
    expect(stormRuneDaily).toBeDefined();
    expect(stormRuneDaily!.highEx).toBeGreaterThanOrEqual(stormRuneDaily!.lowEx);
    expect(stormRuneDaily!.openEx).toBeGreaterThan(0);
    expect(stormRuneDaily!.closeEx).toBeGreaterThan(0);
    expect(stringQuantityDaily.volume).toBe(40);
  });

  it("hashes raw samples by traceable source fields", () => {
    const sample = fixtureMarketState.rawSamples[0];
    const sameHash = rawSampleHash({ ...sample });
    const changedHash = rawSampleHash({ ...sample, endpoint: `${sample.endpoint}?changed=1` });

    expect(rawSampleHash(sample)).toBe(sameHash);
    expect(rawSampleHash(sample)).not.toBe(changedHash);
  });

  it("audits local cache row counts without a database connection", () => {
    const audit = auditLocalMarketState(fixtureMarketState);

    expect(audit.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(audit.exchangePairs).toBe(fixtureMarketState.exchangeEdges.length);
    expect(audit.itemHistory).toBe(itemHistoryRowsFromState(fixtureMarketState).length);
    expect(audit.dailyMarketStats).toBe(dailyMarketStatRowsFromState(fixtureMarketState).length);
    expect(audit.rawSamples).toBe(fixtureMarketState.rawSamples.length);
    expect(audit.rawSampleSourceCounts).toEqual({
      poe2db: 1,
      poe2scout: 1,
    });
    expect(Object.keys(audit.sourceStatuses).length).toBe(fixtureMarketState.sourceHealth.length);
    expect(audit.sourceHealthDetails).toContainEqual({
      sourceId: "poe_ninja",
      status: "degraded",
      endpoint: "fixture:poe_ninja",
      errorMessage: "Fixture mirrors current endpoint failures and keeps scanner non-blocking.",
      sampleItemCount: 6,
    });
    expect(audit.latestSnapshotHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("hashes the latest snapshot content deterministically", () => {
    const baseline = auditLocalMarketState(fixtureMarketState);
    const reordered = auditLocalMarketState({
      ...fixtureMarketState,
      snapshots: [...fixtureMarketState.snapshots].reverse(),
      exchangeEdges: [...fixtureMarketState.exchangeEdges].reverse(),
    });
    const changedPrice = auditLocalMarketState({
      ...fixtureMarketState,
      snapshots: fixtureMarketState.snapshots.map((snapshot, index) =>
        index === 0 ? { ...snapshot, priceEx: snapshot.priceEx + 1 } : snapshot,
      ),
    });

    expect(reordered.latestSnapshotHash).toBe(baseline.latestSnapshotHash);
    expect(changedPrice.latestSnapshotHash).not.toBe(baseline.latestSnapshotHash);
  });

  it("preserves snapshot hash bytes for escaped identifiers and duplicate rows", () => {
    const marketRows = marketSnapshotRowsFromState(fixtureMarketState).map((row) => ({ ...row, league: "Runes of Aldur" }));
    const exchangeRows = exchangePairRowsFromState(fixtureMarketState).map((row) => ({ ...row, league: "Runes of Aldur" }));
    const snapshotHour = marketRows[0].snapshotHour;
    const first = { ...marketRows[0], assetId: "rune\"\\雪", canonicalAssetId: "canon,one", snapshotHour, priceDiv: null, demand: null };
    const second = { ...marketRows[1], assetId: "@formula", canonicalAssetId: "canon\ntwo", snapshotHour, priceChaos: null };
    const edge = {
      ...exchangeRows[0],
      fromAssetId: first.assetId,
      toAssetId: second.assetId,
      fromCanonicalAssetId: first.canonicalAssetId,
      toCanonicalAssetId: second.canonicalAssetId,
      snapshotHour,
      goldCost: null,
    };

    const expected = "0139c002b4f104a51c90dd1aabaf85f69c6969d052214fe523a753dd5bb6ecfb";
    expect(latestSnapshotHashFromRows([first, { ...first }, second], [edge], snapshotHour)).toBe(expected);
    expect(latestSnapshotHashFromRows([second, { ...first }, first], [edge], snapshotHour)).toBe(expected);
  });

  it("classifies local and remote audit posture without exposing database details", () => {
    const local = auditLocalMarketState(fixtureMarketState);
    const localLatest = local.snapshotHours[local.snapshotHours.length - 1];
    const notConfigured = compareLocalToDatabase(local, databaseStatus({
      configured: false,
      maskedUrl: null,
      connected: false,
      overview: null,
    }));
    const localNotConfigured = compareLocalToDatabase(local, databaseStatus({
      target: "local",
      envVar: "POT_LOCAL_DATABASE_URL",
      configured: false,
      maskedUrl: null,
      connected: false,
      overview: null,
    }));
    const schemaIncomplete = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: 1,
        missingTables: ["assets"],
        marketSnapshotRows: null,
        exchangePairRows: null,
        itemHistoryRows: null,
        dailyMarketStatRows: null,
        rawSampleRows: null,
        sourceHealthRows: null,
        latestSnapshotHour: null,
        latestSnapshotHash: null,
        latestIngestionRun: null,
      },
    }));
    const behindLocal = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots - 1,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: localLatest,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: null,
      },
    }));
    const mismatch = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: localLatest,
        latestSnapshotHash: "different",
        latestIngestionRun: null,
      },
    }));
    const inSync = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: localLatest,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: null,
      },
    }));
    const inSyncWithHistoricalAuditRows = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples + 29,
        sourceHealthRows: local.sourceHealth + 3,
        latestSnapshotHour: localLatest,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: null,
      },
    }));
    const failedIngestion = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: localLatest,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: {
          runId: "manual:poe2scout:2026-06-12T18:00:00.000Z",
          mode: "manual",
          sourceId: "poe2scout",
          startedAt: "2026-06-12T18:00:00.000Z",
          finishedAt: "2026-06-12T18:01:00.000Z",
          status: "failed",
          rowsInserted: 0,
          rowsUpdated: 0,
          errorMessages: ["sentinel ingestion failure detail"],
          notes: null,
        },
      },
    }));

    expect(notConfigured).toMatchObject({
      status: "not_configured",
      rowDeltaDirections: {
        marketSnapshots: "unknown",
        exchangePairs: "unknown",
        itemHistory: "unknown",
        dailyMarketStats: "unknown",
        rawSamples: "unknown",
        sourceHealth: "unknown",
      },
      actionItems: expect.arrayContaining([expect.stringContaining("Set DATABASE_URL")]),
    });
    expect(localNotConfigured).toMatchObject({
      status: "not_configured",
      actionItems: expect.arrayContaining([
        "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
        "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
        "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
        "Run npm run cli -- db status --local after configuring the database URL.",
        "Run npm run cli -- db preflight --local before any local warehouse write.",
        "Run npm run cli -- db migrate --dry-run --local to inspect pending local schema changes.",
        "Run npm run cli -- data audit --local --format markdown to verify local row counts and latest snapshot hash.",
        "After preflight and dry-run migration review, run npm run cli -- data refresh --persist-postgres --local --format markdown to seed the local warehouse from the current cache.",
      ]),
    });
    expect(schemaIncomplete).toMatchObject({
      status: "schema_incomplete",
      actionItems: expect.arrayContaining([expect.stringContaining("db migrate")]),
    });
    expect(behindLocal).toMatchObject({
      status: "behind_local",
      rowDeltas: {
        marketSnapshots: -1,
      },
      rowDeltaDirections: {
        marketSnapshots: "local_has_more",
        exchangePairs: "matched",
      },
      actionItems: expect.arrayContaining([expect.stringContaining("data refresh --persist-postgres")]),
    });
    expect(mismatch).toMatchObject({
      status: "snapshot_mismatch",
      latestSnapshotHashMatches: false,
      actionItems: expect.arrayContaining([expect.stringContaining("Do not overwrite local cache automatically")]),
    });
    expect(inSync).toMatchObject({
      status: "in_sync",
      localLatestSnapshotHour: localLatest,
      remoteLatestSnapshotHour: localLatest,
      latestSnapshotDeltaMinutes: 0,
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: local.latestSnapshotHash,
      latestSnapshotHashMatches: true,
      rowDeltaDirections: {
        marketSnapshots: "matched",
        exchangePairs: "matched",
        itemHistory: "matched",
        dailyMarketStats: "matched",
        rawSamples: "matched",
        sourceHealth: "matched",
      },
      actionItems: ["No warehouse repair action is required for this target."],
    });
    expect(inSyncWithHistoricalAuditRows).toMatchObject({
      status: "in_sync",
      latestSnapshotHashMatches: true,
      rowDeltaDirections: {
        marketSnapshots: "matched",
        exchangePairs: "matched",
        itemHistory: "matched",
        dailyMarketStats: "matched",
        rawSamples: "remote_has_more",
        sourceHealth: "remote_has_more",
      },
      actionItems: ["No warehouse repair action is required for this target."],
    });
    expect(failedIngestion).toMatchObject({
      status: "unknown",
      latestSnapshotHashMatches: true,
      rowDeltaDirections: {
        marketSnapshots: "matched",
        exchangePairs: "matched",
      },
      notes: [expect.stringContaining("ended with status failed")],
      actionItems: expect.arrayContaining([
        expect.stringContaining("Inspect latest remote warehouse ingestion run"),
        expect.stringContaining("ingestion status"),
      ]),
    });
    expect(JSON.stringify(failedIngestion)).not.toContain("sentinel ingestion failure detail");
  });

  it("classifies unreachable, empty, stale, ahead, and unknown warehouse audit states", () => {
    const local = auditLocalMarketState(fixtureMarketState);
    const localLatest = local.snapshotHours[local.snapshotHours.length - 1];
    const olderThanLocal = new Date(Date.parse(localLatest) - 60 * 60 * 1000).toISOString();
    const newerThanLocal = new Date(Date.parse(localLatest) + 60 * 60 * 1000).toISOString();
    const unreachable = compareLocalToDatabase(local, databaseStatus({
      connected: false,
      overview: null,
    }));
    const emptyRemote = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: 0,
        exchangePairRows: 0,
        itemHistoryRows: 0,
        dailyMarketStatRows: 0,
        rawSampleRows: 0,
        sourceHealthRows: 0,
        latestSnapshotHour: null,
        latestSnapshotHash: null,
        latestIngestionRun: null,
      },
    }));
    const remoteAhead = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples + 1,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: newerThanLocal,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: null,
      },
    }));
    const failedRemoteAhead = compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples + 1,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: newerThanLocal,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: {
          runId: "cron:poe2scout:2026-06-12T19:00:00.000Z",
          mode: "cron",
          sourceId: "poe2scout",
          startedAt: "2026-06-12T19:00:00.000Z",
          finishedAt: "2026-06-12T19:01:00.000Z",
          status: "failed",
          rowsInserted: 0,
          rowsUpdated: 0,
          errorMessages: ["network timeout"],
          notes: null,
        },
      },
    }));
    const unknown = compareLocalToDatabase(local, databaseStatus({
      overview: null,
    }));

    expect(unreachable).toMatchObject({
      status: "unreachable",
      actionItems: expect.arrayContaining([expect.stringContaining("connectivity")]),
    });
    expect(emptyRemote).toMatchObject({
      status: "empty_remote",
      actionItems: expect.arrayContaining([expect.stringContaining("data refresh --persist-postgres")]),
    });
    expect(compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        itemHistoryRows: local.itemHistory,
        dailyMarketStatRows: local.dailyMarketStats,
        rawSampleRows: local.rawSamples,
        sourceHealthRows: local.sourceHealth,
        latestSnapshotHour: olderThanLocal,
        latestSnapshotHash: local.latestSnapshotHash,
        latestIngestionRun: null,
      },
    }))).toMatchObject({
      status: "stale_remote",
      latestSnapshotDeltaMinutes: -60,
    });
    expect(remoteAhead).toMatchObject({
      status: "remote_ahead",
      latestSnapshotDeltaMinutes: 60,
      rowDeltas: {
        rawSamples: 1,
      },
      rowDeltaDirections: {
        rawSamples: "remote_has_more",
        sourceHealth: "matched",
      },
      actionItems: expect.arrayContaining([expect.stringContaining("sync pull --from remote --format markdown")]),
    });
    expect(failedRemoteAhead).toMatchObject({
      status: "unknown",
      latestSnapshotDeltaMinutes: 60,
      rowDeltaDirections: {
        rawSamples: "remote_has_more",
      },
      notes: [expect.stringContaining("ended with status failed")],
      actionItems: expect.arrayContaining([expect.stringContaining("Inspect latest remote warehouse ingestion run")]),
    });
    expect(unknown).toMatchObject({
      status: "unknown",
      actionItems: expect.arrayContaining([expect.stringContaining("db status")]),
    });
  });

  it("builds independent local and remote audit comparisons for one CLI audit result", () => {
    const local = auditLocalMarketState(fixtureMarketState);
    const localLatest = local.snapshotHours[local.snapshotHours.length - 1];
    const targets = compareLocalToDatabaseTargets(local, [
      databaseStatus({
        configured: false,
        maskedUrl: null,
        connected: false,
        overview: null,
      }),
      databaseStatus({
        target: "local",
        envVar: "POT_LOCAL_DATABASE_URL",
        configured: true,
        maskedUrl: "masked-local-db-url",
        connected: true,
        overview: {
          tableCount: REQUIRED_TABLES.length,
          missingTables: [],
          marketSnapshotRows: local.marketSnapshots,
          exchangePairRows: local.exchangePairs,
          itemHistoryRows: local.itemHistory,
          dailyMarketStatRows: local.dailyMarketStats,
          rawSampleRows: local.rawSamples,
          sourceHealthRows: local.sourceHealth,
          latestSnapshotHour: localLatest,
          latestSnapshotHash: local.latestSnapshotHash,
          latestIngestionRun: null,
        },
      }),
    ]);

    expect(targets.remote?.database.envVar).toBe("DATABASE_URL");
    expect(targets.remote?.comparison.status).toBe("not_configured");
    expect(targets.local?.database.envVar).toBe("POT_LOCAL_DATABASE_URL");
    expect(targets.local?.comparison).toMatchObject({
      status: "in_sync",
      localLatestSnapshotHash: local.latestSnapshotHash,
      remoteLatestSnapshotHash: local.latestSnapshotHash,
      latestSnapshotHashMatches: true,
      actionItems: ["No warehouse repair action is required for this target."],
    });
  });

  it("uses deterministic upsert statements for repeated market state persistence", async () => {
    const firstClient = new RecordingClient();
    const secondClient = new RecordingClient();

    const first = await persistMarketStateWithClient(firstClient, fixtureMarketState, "manual");
    const second = await persistMarketStateWithClient(secondClient, fixtureMarketState, "manual");
    const firstSql = firstClient.queries.join("\n");

    expect(second).toEqual(first);
    expect(first.runId).toContain(fixtureMarketState.refreshedAt);
    expect(first.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(first.exchangePairs).toBe(fixtureMarketState.exchangeEdges.length);
    expect(first.itemHistory).toBe(itemHistoryRowsFromState(fixtureMarketState).length);
    expect(first.dailyMarketStats).toBe(dailyMarketStatRowsFromState(fixtureMarketState).length);
    expect(firstSql).toContain("ON CONFLICT (source_id, league, realm, asset_id, snapshot_hour)");
    expect(firstSql).toContain("ON CONFLICT (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
    expect(firstSql).toContain("icon_url");
    expect(firstSql).toContain("metadata = assets.metadata || EXCLUDED.metadata");
    expect(firstSql).toContain("INSERT INTO item_history_hourly");
    expect(firstSql).toContain("INSERT INTO daily_market_stats");
    expect(firstSql).toContain("ON CONFLICT (sample_hash) DO NOTHING");
  });

  it("records inserted, updated, and skipped row counts for repeated market ingestion", async () => {
    const client = new StatefulMutationClient();
    const first = await persistMarketStateWithClient(client, fixtureMarketState, "manual");
    const second = await persistMarketStateWithClient(client, fixtureMarketState, "manual");
    const assetAliasOperations = assetRowsFromMarketState(fixtureMarketState).length * 2;
    const upsertedRowsWithoutRawSamples = assetAliasOperations +
      fixtureMarketState.snapshots.length +
      fixtureMarketState.exchangeEdges.length +
      itemHistoryRowsFromState(fixtureMarketState).length +
      dailyMarketStatRowsFromState(fixtureMarketState).length +
      fixtureMarketState.sourceHealth.length;
    const rawSamples = rawSampleRowsFromState(fixtureMarketState).length;
    const firstUpdate = client.ingestionRunUpdates[0];
    const secondUpdate = client.ingestionRunUpdates[1];

    expect(first.rowsInserted).toBe(upsertedRowsWithoutRawSamples + rawSamples);
    expect(first.rowsUpdated).toBe(0);
    expect(first.rowsSkipped).toBe(0);
    expect(second.rowsInserted).toBe(0);
    expect(second.rowsUpdated).toBe(upsertedRowsWithoutRawSamples);
    expect(second.rowsSkipped).toBe(rawSamples);
    expect(firstUpdate).toMatchObject({
      runId: first.runId,
      rowsInserted: first.rowsInserted,
      rowsUpdated: first.rowsUpdated,
    });
    expect(secondUpdate).toMatchObject({
      runId: second.runId,
      rowsInserted: second.rowsInserted,
      rowsUpdated: second.rowsUpdated,
    });
  });

  it("records failed ingestion runs after rolling back failed persistence", async () => {
    const client = new FailingPersistenceClient();

    await expect(persistMarketStateWithClient(client, fixtureMarketState, "manual")).rejects.toThrow(
      "market snapshot upsert failed",
    );

    const rollbackIndex = client.queries.findIndex((query) => query.sql === "ROLLBACK");
    const failedRunIndex = client.queries.findIndex((query) =>
      query.sql.includes("INSERT INTO ingestion_runs") && query.sql.includes("'failed'"),
    );
    const failedRunParams = client.failedIngestionRunParams[0];
    const errors = JSON.parse(String(failedRunParams[6])) as Array<{ name: string; message: string }>;

    expect(rollbackIndex).toBeGreaterThan(-1);
    expect(failedRunIndex).toBeGreaterThan(rollbackIndex);
    expect(failedRunParams[0]).toContain(fixtureMarketState.refreshedAt);
    expect(failedRunParams[1]).toBe("manual");
    expect(failedRunParams[2]).toContain("poe2scout");
    expect(errors).toEqual([
      {
        name: "Error",
        message: "market snapshot upsert failed for [redacted database url]",
      },
    ]);
    expect(JSON.stringify(errors)).not.toContain("secret");
    expect(JSON.stringify(errors)).not.toContain("postgresql://");
  });

  it("shares one migration preflight while preserving ordered per-state backfill transactions", async () => {
    const emptyClient = new RecordingClient();
    expect(await persistMarketStatesWithClient(emptyClient, [], "backfill")).toEqual([]);
    expect(emptyClient.queries).toEqual([]);

    const client = new FailingPersistenceClient(2);
    const states = [0, 1, 2].map((hours) => ({
      ...fixtureMarketState,
      refreshedAt: new Date(Date.parse(fixtureMarketState.refreshedAt) + hours * 60 * 60 * 1000).toISOString(),
    }));

    await expect(persistMarketStatesWithClient(client, states, "backfill")).rejects.toThrow(
      "market snapshot upsert failed",
    );

    const sqls = client.queries.map((query) => query.sql);
    expect(sqls.filter((sql) => sql.includes("CREATE TABLE IF NOT EXISTS pot_schema_migrations"))).toHaveLength(1);
    expect(sqls.filter((sql) => sql.includes("SELECT id FROM pot_schema_migrations"))).toHaveLength(1);
    expect(sqls.filter((sql) => ["BEGIN", "COMMIT", "ROLLBACK"].includes(sql))).toEqual([
      "BEGIN",
      "COMMIT",
      "BEGIN",
      "ROLLBACK",
    ]);
    expect(client.failedIngestionRunParams[0]?.[0]).toContain(states[1].refreshedAt);
    expect(JSON.stringify(client.queries.map((query) => query.params))).not.toContain(states[2].refreshedAt);
  });

  it("pulls a rebuildable market state from Postgres warehouse rows", async () => {
    const state = await pullMarketStateWithClient(new WarehouseReadClient());
    const stormRune = state.snapshots.find((snapshot) => snapshot.assetName === "Storm Rune");
    const fixtureStormRune = fixtureMarketState.snapshots.find((snapshot) => snapshot.assetName === "Storm Rune");

    expect(state.refreshedAt).toBe(fixtureMarketState.refreshedAt);
    expect(state.snapshots.length).toBe(fixtureMarketState.snapshots.length);
    expect(state.exchangeEdges.length).toBe(fixtureMarketState.exchangeEdges.length);
    expect(state.rawSamples.length).toBe(fixtureMarketState.rawSamples.length);
    expect(state.sourceHealth.length).toBe(fixtureMarketState.sourceHealth.length);
    expect(itemHistoryRowsFromState(state).length).toBe(itemHistoryRowsFromState(fixtureMarketState).length);
    expect(state.recipes.length).toBeGreaterThan(0);
    expect(stormRune?.iconUrl).toBe("https://web.poecdn.com/fixture/storm-rune.png");
    expect(stormRune?.metadata).toMatchObject({
      sourceAssetId: "storm-rune",
      baseType: "Storm Rune",
    });
    expect(stormRune?.history?.length).toBeGreaterThan(0);
    expect(stormRune?.history).toEqual(fixtureStormRune?.history);
    expect(state.notes.join(" ")).toContain("Pulled from Postgres warehouse");
  });

  it("bounds explicit Postgres pull windows", async () => {
    const client = new RecordingClient();

    await expect(pullMarketStateWithClient(client, {
      since: "2026-01-01T00:00:00Z",
      until: "2026-02-01T00:00:00Z",
    })).rejects.toThrow("above the safety limit of 744");
    expect(client.queries).toHaveLength(0);
  });

  it("returns a structured sync pull failure when the source database is not configured", async () => {
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => false,
    });

    expect(result).toMatchObject({
      ok: false,
      source: "remote",
      wrote: false,
      errorMessage: "DATABASE_URL is not configured.",
    });
    expect(result.actionItems).toEqual([
      "Set DATABASE_URL for the remote warehouse.",
      "Run npm run cli -- db preflight before retrying sync pull.",
    ]);
    expect(result.commands).toEqual(expect.arrayContaining([
      "npm run cli -- db preflight",
      "npm run cli -- sync pull --from remote --format markdown",
    ]));
    expect(JSON.stringify(result)).not.toContain("postgres://");
    expect(JSON.stringify(result)).not.toContain("password");
  });

  it("returns a structured sync pull failure when the warehouse has no market snapshots", async () => {
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => {
        throw new Error("Remote warehouse returned no market snapshots for Runes of Aldur/poe2.");
      },
    });

    expect(result).toMatchObject({
      ok: false,
      source: "remote",
      wrote: false,
      errorMessage: "Remote warehouse returned no market snapshots for Runes of Aldur/poe2.",
    });
  });

  it("audits and writes a successful sync pull result without hiding the source target", async () => {
    let savedState: typeof fixtureMarketState | null = null;
    const result = await runSyncPull({
      source: "local",
      write: true,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      since: "2026-06-09T00:00:00.000Z",
      until: "2026-06-09T23:00:00.000Z",
      hasDatabaseUrlForSource: (source) => source === "local",
      pullMarketState: async (options) => {
        expect(options).toMatchObject({
          databaseTarget: "local",
          league: fixtureMarketState.league,
          realm: fixtureMarketState.realm,
          since: "2026-06-09T00:00:00.000Z",
          until: "2026-06-09T23:00:00.000Z",
        });
        return fixtureMarketState;
      },
      loadLocalMarketState: async () => fixtureMarketState,
      saveMarketState: async (state) => {
        savedState = state;
      },
    });

    expect(savedState).toBe(fixtureMarketState);
    expect(result).toMatchObject({
      ok: true,
      source: "local",
      wrote: true,
      audit: {
        assets: assetRowsFromMarketState(fixtureMarketState).length,
        marketSnapshots: fixtureMarketState.snapshots.length,
        latestSnapshotHash: auditLocalMarketState(fixtureMarketState).latestSnapshotHash,
      },
    });
    expect(result.localBeforeAudit?.latestSnapshotHash).toBe(auditLocalMarketState(fixtureMarketState).latestSnapshotHash);
    expect(result.comparison).toMatchObject({
      status: "in_sync",
      recommendedAction: "none",
      recommendedWriteMode: null,
      latestSnapshotDeltaMinutes: 0,
      latestSnapshotHashMatches: true,
      rowDeltas: {
        marketSnapshots: 0,
        exchangePairs: 0,
        itemHistory: 0,
        dailyMarketStats: 0,
        rawSamples: 0,
        sourceHealth: 0,
      },
    });
  });

  it("merges pulled warehouse windows into the local cache without duplicating existing snapshot hours", () => {
    const localAudit = auditLocalMarketState(fixtureMarketState);
    const localLatest = localAudit.snapshotHours[localAudit.snapshotHours.length - 1];
    const nextHour = new Date(Date.parse(localLatest) + 60 * 60 * 1000).toISOString();
    const pulledNextWindow = marketStateAt(fixtureMarketState, nextHour);
    const merged = mergePulledMarketState(fixtureMarketState, pulledNextWindow);
    const mergedAudit = auditLocalMarketState(merged);

    expect(merged.refreshedAt).toBe(nextHour);
    expect(merged.snapshots.length).toBe(fixtureMarketState.snapshots.length + pulledNextWindow.snapshots.length);
    expect(merged.exchangeEdges.length).toBe(fixtureMarketState.exchangeEdges.length + pulledNextWindow.exchangeEdges.length);
    expect(mergedAudit.snapshotHours).toEqual([localLatest, nextHour]);
    expect(merged.notes.join(" ")).toContain("Merged sync pull");

    const sameWindow = mergePulledMarketState(fixtureMarketState, {
      ...fixtureMarketState,
      snapshots: fixtureMarketState.snapshots.map((snapshot) => ({
        ...snapshot,
        confidence: 0.99,
      })),
    });
    expect(sameWindow.snapshots.length).toBe(fixtureMarketState.snapshots.length);
    expect(sameWindow.snapshots.every((snapshot) => snapshot.confidence === 0.99)).toBe(true);
  });

  it("writes a merged sync pull cache when requested", async () => {
    const localAudit = auditLocalMarketState(fixtureMarketState);
    const localLatest = localAudit.snapshotHours[localAudit.snapshotHours.length - 1];
    const nextHour = new Date(Date.parse(localLatest) + 60 * 60 * 1000).toISOString();
    const pulledNextWindow = marketStateAt(fixtureMarketState, nextHour);
    let savedState: MarketState | null = null;

    const result = await runSyncPull({
      source: "remote",
      write: true,
      mergeWithLocal: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => pulledNextWindow,
      loadLocalMarketState: async () => fixtureMarketState,
      saveMarketState: async (state) => {
        savedState = state;
      },
    });

    expect(savedState).not.toBeNull();
    expect(savedState!.snapshots.length).toBe(fixtureMarketState.snapshots.length + pulledNextWindow.snapshots.length);
    expect(result).toMatchObject({
      ok: true,
      wrote: true,
      writeMode: "merge",
      comparison: {
        status: "pulled_ahead",
        recommendedAction: "merge",
        recommendedWriteMode: "merge",
        latestSnapshotDeltaMinutes: 60,
      },
      mergedAudit: {
        marketSnapshots: savedState!.snapshots.length,
        latestSnapshotHash: auditLocalMarketState(savedState!).latestSnapshotHash,
      },
    });
  });

  it("refuses unsafe sync pull replacement unless forced", async () => {
    const localAudit = auditLocalMarketState(fixtureMarketState);
    const localLatest = localAudit.snapshotHours[localAudit.snapshotHours.length - 1];
    const nextHour = new Date(Date.parse(localLatest) + 60 * 60 * 1000).toISOString();
    const previousHour = new Date(Date.parse(localLatest) - 60 * 60 * 1000).toISOString();
    const pulledNextWindow = marketStateAt(fixtureMarketState, nextHour);
    const pulledOlderWindow = marketStateAt(fixtureMarketState, previousHour);
    let savedState: MarketState | null = null;

    const refusedMerge = await runSyncPull({
      source: "remote",
      write: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => pulledNextWindow,
      loadLocalMarketState: async () => fixtureMarketState,
      saveMarketState: async (state) => {
        savedState = state;
      },
    });

    expect(savedState).toBeNull();
    expect(refusedMerge).toMatchObject({
      ok: false,
      wrote: false,
      comparison: {
        status: "pulled_ahead",
        recommendedAction: "merge",
        recommendedWriteMode: "merge",
      },
    });
    expect(refusedMerge.errorMessage).toContain("comparison recommends merge");
    expect(refusedMerge.errorMessage).toContain("--merge");

    const refused = await runSyncPull({
      source: "remote",
      write: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => pulledOlderWindow,
      loadLocalMarketState: async () => fixtureMarketState,
      saveMarketState: async (state) => {
        savedState = state;
      },
    });

    expect(savedState).toBeNull();
    expect(refused).toMatchObject({
      ok: false,
      wrote: false,
      comparison: {
        status: "local_ahead",
        recommendedAction: "skip",
        recommendedWriteMode: null,
      },
    });
    expect(refused.errorMessage).toContain("comparison recommends skip");
    expect(refused.errorMessage).toContain("--force");

    const forced = await runSyncPull({
      source: "remote",
      write: true,
      forceWrite: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => pulledOlderWindow,
      loadLocalMarketState: async () => fixtureMarketState,
      saveMarketState: async (state) => {
        savedState = state;
      },
    });

    expect(forced).toMatchObject({
      ok: true,
      wrote: true,
      writeMode: "replace",
      comparison: {
        status: "local_ahead",
      },
    });
    expect(savedState).toBe(pulledOlderWindow);
  });

  it("compares a pulled warehouse audit against the current local cache before writing", async () => {
    const localAudit = auditLocalMarketState(fixtureMarketState);
    const localLatest = localAudit.snapshotHours[localAudit.snapshotHours.length - 1];
    const pulledHour = new Date(Date.parse(localLatest) + 60 * 60 * 1000).toISOString();
    const pulledState = marketStateAt(fixtureMarketState, pulledHour);
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => pulledState,
      loadLocalMarketState: async () => fixtureMarketState,
    });

    expect(result.ok).toBe(true);
    expect(result.localBeforeAudit).toMatchObject({
      latestSnapshotHash: localAudit.latestSnapshotHash,
    });
    expect(result.comparison).toMatchObject({
      status: "pulled_ahead",
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
      localLatestSnapshotHour: localLatest,
      pulledLatestSnapshotHour: pulledHour,
      latestSnapshotDeltaMinutes: 60,
      rowDeltas: {
        marketSnapshots: 0,
        exchangePairs: 0,
        itemHistory: 0,
        dailyMarketStats: 0,
        rawSamples: 0,
        sourceHealth: 0,
      },
    });
    expect(result.comparison?.notes.join(" ")).toContain("newer than the local cache");
  });

  it("continues a successful sync pull when the local comparison cache is unavailable", async () => {
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => fixtureMarketState,
      loadLocalMarketState: async () => {
        throw new Error("No market state exists. Run data refresh first.");
      },
    });

    expect(result).toMatchObject({
      ok: true,
      source: "remote",
      wrote: false,
      comparisonErrorMessage: "No market state exists. Run data refresh first.",
    });
    expect(result.localBeforeAudit).toBeUndefined();
    expect(result.comparison).toBeUndefined();
    expect(result.audit?.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
  });

  it("classifies sync pull row count and hash deltas when snapshot hours match", () => {
    const localAudit = auditLocalMarketState(fixtureMarketState);
    const rowDelta = compareSyncPullAudits(localAudit, {
      ...localAudit,
      marketSnapshots: localAudit.marketSnapshots + 1,
    });
    const hashDelta = compareSyncPullAudits(localAudit, {
      ...localAudit,
      latestSnapshotHash: "different",
    });
    const localLatest = localAudit.snapshotHours[localAudit.snapshotHours.length - 1];
    const previousHour = new Date(Date.parse(localLatest) - 60 * 60 * 1000).toISOString();
    const localAhead = compareSyncPullAudits(localAudit, {
      ...localAudit,
      snapshotHours: [previousHour],
    });

    expect(rowDelta).toMatchObject({
      status: "row_count_delta",
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
      rowDeltas: {
        marketSnapshots: 1,
        exchangePairs: 0,
        itemHistory: 0,
        dailyMarketStats: 0,
        rawSamples: 0,
        sourceHealth: 0,
      },
    });
    expect(hashDelta).toMatchObject({
      status: "snapshot_mismatch",
      recommendedAction: "investigate",
      recommendedWriteMode: null,
      latestSnapshotHashMatches: false,
    });
    expect(localAhead).toMatchObject({
      status: "local_ahead",
      recommendedAction: "skip",
      recommendedWriteMode: null,
      latestSnapshotDeltaMinutes: -60,
    });
  });

  it("redacts credential-shaped sync pull errors", () => {
    expect(syncPullErrorMessage(new Error("password authentication failed for user pot"))).toBe(
      "Postgres pull failed. Check database credentials and permissions.",
    );
    expect(syncPullErrorMessage(new Error("failed to connect postgresql://user:secret@db.example.test/pot"))).toBe(
      "failed to connect [redacted database url]",
    );
  });

  it("builds warehouse backfill states from cached asset history", () => {
    const historyPoint = fixtureMarketState.snapshots.find((snapshot) => snapshot.history?.length)?.history?.[0];
    expect(historyPoint).toBeDefined();

    const result = buildHistoryBackfillFromState(fixtureMarketState, {
      from: historyPoint!.time,
      to: historyPoint!.time,
      sourceId: "poe2scout",
    });
    const backfillState = result.states[0];
    const rows = marketSnapshotRowsFromState(backfillState);

    expect(result.candidateHistoryPoints).toBeGreaterThan(0);
    expect(result.hours).toHaveLength(1);
    expect(result.totalSnapshots).toBe(backfillState.snapshots.length);
    expect(backfillState.exchangeEdges).toHaveLength(0);
    expect(backfillState.rawSamples).toHaveLength(0);
    expect(backfillState.snapshots.every((snapshot) => snapshot.history?.length === 1)).toBe(true);
    expect(rows.every((row) => row.snapshotHour === backfillState.refreshedAt)).toBe(true);
    expect(result.notes.join(" ")).toContain("Exchange pair history is not reconstructed");
  });

  it("bounds history backfill max hour limits", () => {
    expect(historyBackfillMaxHours(undefined)).toBe(744);
    expect(historyBackfillMaxHours(Number.NaN)).toBe(744);
    expect(historyBackfillMaxHours(0)).toBe(1);
    expect(historyBackfillMaxHours(25.9)).toBe(25);
    expect(historyBackfillMaxHours(999_999)).toBe(744);

    const snapshot = fixtureMarketState.snapshots.find((item) => item.history?.length);
    expect(snapshot).toBeDefined();
    const oversizedState: MarketState = {
      ...fixtureMarketState,
      snapshots: [{
        ...snapshot!,
        history: Array.from({ length: 745 }, (_, index) => ({
          time: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
          priceEx: 1 + index / 1000,
          quantity: 1,
        })),
      }],
    };

    expect(() => buildHistoryBackfillFromState(oversizedState, {
      from: "2026-01-01T00:00:00Z",
      to: "2026-02-01T00:00:00Z",
      maxHours: 999_999,
    })).toThrow("above the safety limit of 744");
  });

  it("rejects unsafe or invalid history backfill windows", () => {
    expect(() => buildHistoryBackfillFromState(fixtureMarketState, {
      from: "not-a-date",
      to: "2026-06-08T00:00:00Z",
    })).toThrow("Invalid --from");
    expect(() => buildHistoryBackfillFromState(fixtureMarketState, {
      from: "2026-06-09T00:00:00Z",
      to: "2026-06-08T00:00:00Z",
    })).toThrow("--from must be before or equal to --to");
  });

  it("persists quant signal runs into research warehouse tables", async () => {
    const client = new RecordingClient();
    const report = buildQuantSignalReport(fixtureMarketState, { top: 12 });
    const filters = {
      category: "currency",
      family: "trend_momentum",
      label: "Watch",
      top: 12,
    };
    const result = await persistQuantSignalReportWithClient(client, report, { filters });
    const sql = client.queries.join("\n");
    const runInsertIndex = client.queries.findIndex((query) => query.includes("INSERT INTO quant_signal_runs"));
    const payload = JSON.parse(String(client.params[runInsertIndex][4])) as { filters: typeof filters };

    expect(result.signals).toBe(report.signals.length);
    expect(result.runId).toContain("quant:");
    expect(sql).toContain("INSERT INTO quant_signal_runs");
    expect(sql).toContain("INSERT INTO quant_signals");
    expect(sql).toContain("INSERT INTO assets");
    expect(sql).toContain("ON CONFLICT (signal_id) DO UPDATE");
    expect(payload.filters).toEqual(filters);
  });

  it("prunes stale quant signal rows when a run is rewritten with fewer signals", async () => {
    const client = new StatefulQuantSignalClient();
    const fullReport = buildQuantSignalReport(fixtureMarketState, { top: 12 });
    const reducedReport = {
      ...fullReport,
      signals: fullReport.signals.slice(0, 3),
    };

    const first = await persistQuantSignalReportWithClient(client, fullReport);
    const second = await persistQuantSignalReportWithClient(client, reducedReport);
    const third = await persistQuantSignalReportWithClient(client, reducedReport);

    expect(first.prunedSignals).toBe(0);
    expect(second.prunedSignals).toBe(fullReport.signals.length - reducedReport.signals.length);
    expect(third.prunedSignals).toBe(0);
    expect(client.signals.size).toBe(reducedReport.signals.length);
    expect(client.queries.join("\n")).toContain("DELETE FROM quant_signals");
  });

  it("persists strategy scans into research warehouse tables", async () => {
    const client = new RecordingClient();
    const scan = runDryRun(fixtureMarketState, { top: 12, minRoi: 0.03, minLiquidity: 10 });
    const result = await persistStrategyScanWithClient(client, scan);
    const sql = client.queries.join("\n");

    expect(result.runId).toContain("strategy-scan:");
    expect(result.strategies).toBe(scan.strategies.length);
    expect(result.edges).toBe(scan.strategies.reduce((sum, strategy) => sum + strategy.steps.length, 0));
    expect(result.playbooks).toBe(scan.strategies.length);
    expect(sql).toContain("INSERT INTO strategy_runs");
    expect(sql).toContain("INSERT INTO strategies");
    expect(sql).toContain("run_id");
    expect(sql).toContain("DELETE FROM strategies");
    expect(sql).toContain("INSERT INTO strategy_edges");
    expect(sql).toContain("INSERT INTO strategy_playbooks");
    expect(sql).toContain("DELETE FROM strategy_edges WHERE strategy_id = $1");
    expect(sql).toContain("ON CONFLICT (strategy_id, edge_index) DO UPDATE");
  });

  it("prunes stale strategy rows when a scan run is rewritten with fewer candidates", async () => {
    const client = new StatefulStrategyScanClient();
    const fullScan = runDryRun(fixtureMarketState, { top: 12, minRoi: 0.03, minLiquidity: 10 });
    const reducedScan = {
      ...fullScan,
      strategies: fullScan.strategies.slice(0, 3),
    };

    const first = await persistStrategyScanWithClient(client, fullScan);
    const second = await persistStrategyScanWithClient(client, reducedScan);
    const third = await persistStrategyScanWithClient(client, reducedScan);

    expect(first.prunedStrategies).toBe(0);
    expect(second.prunedStrategies).toBe(fullScan.strategies.length - reducedScan.strategies.length);
    expect(third.prunedStrategies).toBe(0);
    expect(client.strategies.size).toBe(reducedScan.strategies.length);
    expect(client.playbooks.size).toBe(reducedScan.strategies.length);
    expect(client.edges.size).toBe(reducedScan.strategies.reduce((sum, strategy) => sum + strategy.steps.length, 0));
  });

  it("persists quant backtest runs and trades into research warehouse tables", async () => {
    const client = new RecordingClient();
    const report = runQuantSignalBacktest({ state: fixtureMarketState, top: 12, maxWindows: 5 });
    const parameters = {
      category: "currency",
      family: "trend_momentum",
      label: "Watch",
      top: 12,
      horizonHours: report.horizonHours,
      maxWindows: 5,
    };
    const result = await persistQuantBacktestWithClient(client, report, { parameters });
    const sql = client.queries.join("\n");
    const runInsertIndex = client.queries.findIndex((query) => query.includes("INSERT INTO backtest_runs"));
    const payload = JSON.parse(String(client.params[runInsertIndex][6])) as { parameters: typeof parameters };

    expect(report.trades.length).toBeGreaterThan(0);
    expect(result.trades).toBe(report.trades.length);
    expect(result.runId).toContain("quant-backtest:");
    expect(sql).toContain("INSERT INTO backtest_runs");
    expect(sql).toContain("INSERT INTO backtest_trades");
    expect(sql).toContain("ON CONFLICT (run_id, trade_index) DO UPDATE");
    expect(payload.parameters).toEqual(parameters);
  });

  it("prunes stale quant backtest trades when a run is rewritten with fewer trades", async () => {
    const client = new StatefulBacktestTradeClient();
    const fullReport = runQuantSignalBacktest({ state: fixtureMarketState, top: 12, maxWindows: 5 });
    const reducedReport = {
      ...fullReport,
      trades: fullReport.trades.slice(0, Math.max(0, fullReport.trades.length - 1)),
    };

    expect(fullReport.trades.length).toBeGreaterThan(reducedReport.trades.length);

    const first = await persistQuantBacktestWithClient(client, fullReport);
    const second = await persistQuantBacktestWithClient(client, reducedReport);
    const third = await persistQuantBacktestWithClient(client, reducedReport);

    expect(first.prunedTrades).toBe(0);
    expect(second.prunedTrades).toBe(fullReport.trades.length - reducedReport.trades.length);
    expect(third.prunedTrades).toBe(0);
    expect(client.trades.size).toBe(reducedReport.trades.length);
    expect(client.queries.join("\n")).toContain("DELETE FROM backtest_trades");
  });

  it("persists fixture backtest runs and trades with replay parameters", async () => {
    const client = new RecordingClient();
    const parameters = {
      capitalEx: 500,
      scanTop: 20,
      minRoi: 0.04,
      minLiquidity: 20,
      maxTradesPerWindow: 3,
      maxTradesPerType: 1,
    };
    const report = runBacktest({ ...parameters, states: makeHistoricalFixtureStates() });
    const result = await persistBacktestWithClient(client, report, { parameters });
    const sql = client.queries.join("\n");
    const runInsertIndex = client.queries.findIndex((query) => query.includes("INSERT INTO backtest_runs"));
    const payload = JSON.parse(String(client.params[runInsertIndex][6])) as { parameters: typeof parameters };

    expect(report.trades.length).toBeGreaterThan(0);
    expect(result.trades).toBe(report.trades.length);
    expect(result.runId).toContain("backtest:");
    expect(sql).toContain("INSERT INTO backtest_runs");
    expect(sql).toContain("INSERT INTO backtest_trades");
    expect(sql).toContain("ON CONFLICT (run_id, trade_index) DO UPDATE");
    expect(payload.parameters).toMatchObject(parameters);
  });

  it("rolls back failed backtest trade persistence", async () => {
    const client = new FailingBacktestTradeClient();

    await expect(persistBacktestWithClient(client, runBacktest({ states: makeHistoricalFixtureStates() }))).rejects.toThrow("backtest trade insert failed");

    const transaction = client.queries.slice(client.queries.lastIndexOf("BEGIN"));
    expect(transaction.at(-1)).toBe("ROLLBACK");
    expect(transaction).not.toContain("COMMIT");
  });

  it("prunes stale fixture backtest trade details for the same run id", async () => {
    const client = new StatefulBacktestTradeClient();
    const parameters = {
      capitalEx: 500,
      scanTop: 20,
      minRoi: 0.04,
      minLiquidity: 20,
      maxTradesPerWindow: 3,
      maxTradesPerType: 1,
    };
    const report = runBacktest({ ...parameters, states: makeHistoricalFixtureStates() });

    const first = await persistBacktestWithClient(client, report, { parameters });
    client.addTrade(first.runId, report.trades.length + 2);
    const second = await persistBacktestWithClient(client, report, { parameters });

    expect(first.prunedTrades).toBe(0);
    expect(second.runId).toBe(first.runId);
    expect(second.prunedTrades).toBe(1);
    expect(client.trades.size).toBe(report.trades.length);
    expect(client.queries.join("\n")).toContain("DELETE FROM backtest_trades");
  });

  it("redacts database details from public ingestion status", () => {
    const status = toPublicDatabaseStatus({
      target: "remote",
      envVar: "DATABASE_URL",
      configured: true,
      maskedUrl: "masked-db-url",
      connected: false,
      migrations: [
        { id: "a", title: "applied", applied: true },
        { id: "b", title: "pending", applied: false },
      ],
      overview: null,
      errorMessage: "password authentication failed for user pot",
    });

    expect(status).toEqual({
      configured: true,
      connected: false,
      migrationsApplied: 1,
      migrationsPending: 1,
      overview: null,
      errorMessage: "Database status unavailable.",
    });
    expect(JSON.stringify(status)).not.toContain("password");
    expect(JSON.stringify(status)).not.toContain("db.example.test");
  });

  it("reports missing production cron requirements without exposing secrets", () => {
    vi.stubEnv("CRON_SECRET", undefined);
    vi.stubEnv("POE2ARB_REFRESH_SECRET", undefined);

    const readiness = buildCronReadiness(databaseStatus({
      configured: false,
      maskedUrl: null,
      connected: false,
      overview: null,
    }));

    expect(readiness).toMatchObject({
      route: "/api/cron/refresh",
      protected: false,
      secretConfigured: false,
      databaseEnvVar: "DATABASE_URL",
      databaseConfigured: false,
      productionReady: false,
    });
    expect(readiness.missingRequirements).toContain("CRON_SECRET or POE2ARB_REFRESH_SECRET");
    expect(readiness.missingRequirements).toContain("DATABASE_URL");
    expect(readiness.actionItems).toEqual(expect.arrayContaining([
      "Set CRON_SECRET or POE2ARB_REFRESH_SECRET in the Vercel production environment.",
      "Set DATABASE_URL in the Vercel production environment.",
    ]));
    expect(readiness.notes.join(" ")).toContain("Set CRON_SECRET");
  });

  it("treats hourly Vercel Cron as scheduler readiness while preserving the manual GitHub Actions fallback", () => {
    vi.stubEnv("CRON_SECRET", "test-refresh-value");
    const ready = buildCronReadiness(databaseStatus({
      migrations: buildMigrationPlan(new Set(MIGRATIONS.map((migration) => migration.id))),
    }));
    const pending = buildCronReadiness(databaseStatus({
      migrations: buildMigrationPlan(new Set()),
    }));

    expect(ready).toMatchObject({
      protected: true,
      secretConfigured: true,
      databaseConfigured: true,
      databaseConnected: true,
      migrationsPending: 0,
      scheduleMatchesTarget: true,
      productionReady: true,
    });
    expect(ready.missingRequirements).toEqual([]);
    expect(ready.actionItems).toEqual(["No cron readiness action is required."]);
    expect(ready.notes.join(" ")).toContain("Vercel cron schedule matches the hourly ingestion target.");
    expect(ready.fallbackScheduler).toMatchObject({
      schedule: "manual",
      hourly: false,
    });
    expect(JSON.stringify(ready)).not.toContain("test-refresh-value");
    expect(pending.productionReady).toBe(false);
    expect(pending.missingRequirements).toContain("applied database migrations");
    expect(pending.actionItems).toEqual(expect.arrayContaining([
      "Run npm run cli -- db migrate after verifying the production database connection.",
    ]));
  });
});
