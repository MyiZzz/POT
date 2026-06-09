import { applyMigrationsWithClient, type Queryable } from "@/lib/db/migrations";
import {
  assetRowsFromMarketState,
  dailyMarketStatRowsFromState,
  exchangePairRowsFromState,
  itemHistoryRowsFromState,
  marketSnapshotRowsFromState,
  rawSampleRowsFromState,
  sourceHealthRowsFromState,
} from "@/lib/db/marketRows";
import { withPgClient } from "@/lib/db/client";
import type { MarketState } from "@/lib/types";

export type PersistMode = "cron" | "manual" | "backfill" | "sync" | "audit";

export type PersistMarketStateResult = {
  runId: string;
  assets: number;
  marketSnapshots: number;
  exchangePairs: number;
  itemHistory: number;
  dailyMarketStats: number;
  rawSamples: number;
  sourceHealth: number;
};

function runIdFor(state: MarketState, mode: PersistMode): string {
  return `${mode}:${state.sourceHealth.map((health) => health.sourceId).sort().join("+")}:${state.league}:${state.realm}:${state.refreshedAt}`;
}

async function upsertAssets(client: Queryable, state: MarketState): Promise<number> {
  const rows = assetRowsFromMarketState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO assets (
  canonical_asset_id, display_name, normalized_name, category, source_ids, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, jsonb_build_object($5::text, $6::text), $7, $8)
ON CONFLICT (canonical_asset_id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  normalized_name = EXCLUDED.normalized_name,
  category = EXCLUDED.category,
  source_ids = assets.source_ids || EXCLUDED.source_ids,
  first_seen_at = LEAST(assets.first_seen_at, EXCLUDED.first_seen_at),
  last_seen_at = GREATEST(assets.last_seen_at, EXCLUDED.last_seen_at)
`,
      [
        row.canonicalAssetId,
        row.displayName,
        row.normalizedName,
        row.category,
        row.sourceId,
        row.sourceAssetId,
        row.firstSeenAt,
        row.lastSeenAt,
      ],
    );
    await client.query(
      `
INSERT INTO asset_aliases (
  alias_id, canonical_asset_id, source_id, source_asset_id, alias_name, normalized_alias_name, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
ON CONFLICT (source_id, source_asset_id) DO UPDATE SET
  alias_name = EXCLUDED.alias_name,
  normalized_alias_name = EXCLUDED.normalized_alias_name,
  last_seen_at = GREATEST(asset_aliases.last_seen_at, EXCLUDED.last_seen_at)
`,
      [
        `${row.sourceId}:${row.sourceAssetId}`,
        row.canonicalAssetId,
        row.sourceId,
        row.sourceAssetId,
        row.displayName,
        row.normalizedName,
        row.firstSeenAt,
        row.lastSeenAt,
      ],
    );
  }
  return rows.length;
}

async function upsertMarketSnapshots(client: Queryable, state: MarketState): Promise<number> {
  const rows = marketSnapshotRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO market_snapshots_hourly (
  source_id, league, realm, asset_id, canonical_asset_id, snapshot_hour, captured_at,
  price_ex, price_div, price_chaos, volume, stock, demand, confidence, raw_json
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
ON CONFLICT (source_id, league, realm, asset_id, snapshot_hour) DO UPDATE SET
  captured_at = EXCLUDED.captured_at,
  price_ex = EXCLUDED.price_ex,
  price_div = EXCLUDED.price_div,
  price_chaos = EXCLUDED.price_chaos,
  volume = EXCLUDED.volume,
  stock = EXCLUDED.stock,
  demand = EXCLUDED.demand,
  confidence = EXCLUDED.confidence,
  raw_json = EXCLUDED.raw_json,
  updated_at = now()
`,
      [
        row.sourceId,
        row.league,
        row.realm,
        row.assetId,
        row.canonicalAssetId,
        row.snapshotHour,
        row.capturedAt,
        row.priceEx,
        row.priceDiv,
        row.priceChaos,
        row.volume,
        row.stock,
        row.demand,
        row.confidence,
        JSON.stringify(row.rawJson),
      ],
    );
  }
  return rows.length;
}

async function upsertExchangePairs(client: Queryable, state: MarketState): Promise<number> {
  const rows = exchangePairRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO exchange_pairs_hourly (
  source_id, league, realm, from_asset_id, to_asset_id, from_canonical_asset_id, to_canonical_asset_id,
  snapshot_hour, captured_at, rate, reverse_rate, volume, stock, gold_cost, confidence, raw_json
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)
ON CONFLICT (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour) DO UPDATE SET
  captured_at = EXCLUDED.captured_at,
  rate = EXCLUDED.rate,
  reverse_rate = EXCLUDED.reverse_rate,
  volume = EXCLUDED.volume,
  stock = EXCLUDED.stock,
  gold_cost = EXCLUDED.gold_cost,
  confidence = EXCLUDED.confidence,
  raw_json = EXCLUDED.raw_json,
  updated_at = now()
`,
      [
        row.sourceId,
        row.league,
        row.realm,
        row.fromAssetId,
        row.toAssetId,
        row.fromCanonicalAssetId,
        row.toCanonicalAssetId,
        row.snapshotHour,
        row.capturedAt,
        row.rate,
        row.reverseRate,
        row.volume,
        row.stock,
        row.goldCost,
        row.confidence,
        JSON.stringify(row.rawJson),
      ],
    );
  }
  return rows.length;
}

async function upsertItemHistory(client: Queryable, state: MarketState): Promise<number> {
  const rows = itemHistoryRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO item_history_hourly (
  source_id, league, realm, asset_id, canonical_asset_id, snapshot_hour, price_ex, quantity, raw_json
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
ON CONFLICT (source_id, league, realm, asset_id, snapshot_hour) DO UPDATE SET
  price_ex = EXCLUDED.price_ex,
  quantity = EXCLUDED.quantity,
  raw_json = EXCLUDED.raw_json,
  updated_at = now()
`,
      [
        row.sourceId,
        row.league,
        row.realm,
        row.assetId,
        row.canonicalAssetId,
        row.snapshotHour,
        row.priceEx,
        row.quantity,
        JSON.stringify(row.rawJson),
      ],
    );
  }
  return rows.length;
}

async function upsertDailyMarketStats(client: Queryable, state: MarketState): Promise<number> {
  const rows = dailyMarketStatRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO daily_market_stats (
  source_id, league, realm, asset_id, canonical_asset_id, market_date,
  open_ex, high_ex, low_ex, close_ex, volume, raw_json
) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11, $12::jsonb)
ON CONFLICT (source_id, league, realm, asset_id, market_date) DO UPDATE SET
  open_ex = EXCLUDED.open_ex,
  high_ex = EXCLUDED.high_ex,
  low_ex = EXCLUDED.low_ex,
  close_ex = EXCLUDED.close_ex,
  volume = EXCLUDED.volume,
  raw_json = EXCLUDED.raw_json,
  updated_at = now()
`,
      [
        row.sourceId,
        row.league,
        row.realm,
        row.assetId,
        row.canonicalAssetId,
        row.marketDate,
        row.openEx,
        row.highEx,
        row.lowEx,
        row.closeEx,
        row.volume,
        JSON.stringify(row.rawJson),
      ],
    );
  }
  return rows.length;
}

async function upsertRawSamples(client: Queryable, state: MarketState): Promise<number> {
  const rows = rawSampleRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO raw_samples (sample_hash, source_id, captured_at, endpoint, status_code, excerpt)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (sample_hash) DO NOTHING
`,
      [row.sampleHash, row.sourceId, row.capturedAt, row.endpoint, row.statusCode ?? null, row.excerpt],
    );
  }
  return rows.length;
}

async function upsertSourceHealth(client: Queryable, state: MarketState): Promise<number> {
  const rows = sourceHealthRowsFromState(state);
  for (const row of rows) {
    await client.query(
      `
INSERT INTO source_health (
  source_id, checked_at, status, last_success_at, last_failure_at, freshness_minutes,
  rate_limit_policy, sample_item_count, endpoint, error_message, raw_json
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
ON CONFLICT (source_id, checked_at) DO UPDATE SET
  status = EXCLUDED.status,
  last_success_at = EXCLUDED.last_success_at,
  last_failure_at = EXCLUDED.last_failure_at,
  freshness_minutes = EXCLUDED.freshness_minutes,
  rate_limit_policy = EXCLUDED.rate_limit_policy,
  sample_item_count = EXCLUDED.sample_item_count,
  endpoint = EXCLUDED.endpoint,
  error_message = EXCLUDED.error_message,
  raw_json = EXCLUDED.raw_json
`,
      [
        row.sourceId,
        row.lastCheckedAt,
        row.status,
        row.lastSuccessAt ?? null,
        row.lastFailureAt ?? null,
        row.freshnessMinutes,
        row.rateLimitPolicy,
        row.sampleItemCount,
        row.endpoint ?? null,
        row.errorMessage ?? null,
        JSON.stringify(row.rawJson),
      ],
    );
  }
  return rows.length;
}

export async function persistMarketStateWithClient(
  client: Queryable,
  state: MarketState,
  mode: PersistMode,
): Promise<PersistMarketStateResult> {
  const runId = runIdFor(state, mode);
  await applyMigrationsWithClient(client);
  await client.query("BEGIN");
  try {
    await client.query(
      `
INSERT INTO ingestion_runs (run_id, mode, league, realm, started_at, status, notes)
VALUES ($1, $2, $3, $4, $5, 'running', $6)
ON CONFLICT (run_id) DO UPDATE SET
  started_at = EXCLUDED.started_at,
  finished_at = NULL,
  status = 'running',
  notes = EXCLUDED.notes
`,
      [runId, mode, state.league, state.realm, state.refreshedAt, state.notes.join("; ") || null],
    );

    const assets = await upsertAssets(client, state);
    const marketSnapshots = await upsertMarketSnapshots(client, state);
    const exchangePairs = await upsertExchangePairs(client, state);
    const itemHistory = await upsertItemHistory(client, state);
    const dailyMarketStats = await upsertDailyMarketStats(client, state);
    const rawSamples = await upsertRawSamples(client, state);
    const sourceHealth = await upsertSourceHealth(client, state);

    await client.query(
      `
UPDATE ingestion_runs
SET finished_at = now(),
    status = 'ok',
    rows_inserted = $2,
    rows_updated = $3
WHERE run_id = $1
`,
      [runId, assets + marketSnapshots + exchangePairs + itemHistory + dailyMarketStats + rawSamples + sourceHealth, 0],
    );
    await client.query("COMMIT");

    return { runId, assets, marketSnapshots, exchangePairs, itemHistory, dailyMarketStats, rawSamples, sourceHealth };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistMarketStateToPostgres(
  state: MarketState,
  mode: PersistMode = "manual",
): Promise<PersistMarketStateResult> {
  return withPgClient((client) => persistMarketStateWithClient(client, state, mode));
}
