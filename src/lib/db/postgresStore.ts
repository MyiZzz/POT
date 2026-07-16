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
import { withPgClient, type DatabaseTarget } from "@/lib/db/client";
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
  rowsInserted: number;
  rowsUpdated: number;
  rowsSkipped: number;
};

function runIdFor(state: MarketState, mode: PersistMode): string {
  return `${mode}:${sourceIdFor(state) ?? "unknown"}:${state.league}:${state.realm}:${state.refreshedAt}`;
}

function sourceIdFor(state: MarketState): string | null {
  const sourceIds = state.sourceHealth.map((health) => health.sourceId).sort();
  return sourceIds.length ? sourceIds.join("+") : null;
}

type MutationRow = {
  inserted: boolean | string | number | null;
};

type MutationSummary = {
  processed: number;
  inserted: number;
  updated: number;
  skipped: number;
};

function emptyMutationSummary(): MutationSummary {
  return { processed: 0, inserted: 0, updated: 0, skipped: 0 };
}

function mergeMutationSummary(target: MutationSummary, next: MutationSummary): MutationSummary {
  target.processed += next.processed;
  target.inserted += next.inserted;
  target.updated += next.updated;
  target.skipped += next.skipped;
  return target;
}

function rowInsertedValue(value: MutationRow["inserted"]): boolean | null {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value === 1 ? true : value === 0 ? false : null;
  }
  if (typeof value === "string") {
    const normalized = value.toLowerCase();
    if (normalized === "true" || normalized === "t" || normalized === "1") {
      return true;
    }
    if (normalized === "false" || normalized === "f" || normalized === "0") {
      return false;
    }
  }
  return null;
}

function mutationSummaryFromResult(result: { rows: MutationRow[]; rowCount: number | null }): MutationSummary {
  const summary = emptyMutationSummary();
  if (result.rows.length === 0) {
    summary.processed = result.rowCount ?? 0;
    summary.skipped = result.rowCount === 0 ? 1 : 0;
    return summary;
  }
  summary.processed = result.rows.length;
  for (const row of result.rows) {
    const inserted = rowInsertedValue(row.inserted);
    if (inserted === true) {
      summary.inserted += 1;
    } else if (inserted === false) {
      summary.updated += 1;
    }
  }
  return summary;
}

function ingestionRunError(error: unknown): { name: string; message: string } {
  const name = error instanceof Error ? error.name : "Error";
  const rawMessage = error instanceof Error ? error.message : String(error);
  const redactedMessage = rawMessage.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  const message = /password|authentication|credential|secret|token/i.test(redactedMessage)
    ? "Postgres persistence failed. Check database credentials and permissions."
    : redactedMessage;
  return { name, message };
}

async function recordIngestionRunFailure(
  client: Queryable,
  state: MarketState,
  mode: PersistMode,
  runId: string,
  error: unknown,
): Promise<void> {
  try {
    await client.query(
      `
INSERT INTO ingestion_runs (
  run_id, mode, source_id, league, realm, started_at, finished_at, status, errors, notes
) VALUES ($1, $2, $3, $4, $5, $6, now(), 'failed', $7::jsonb, $8)
ON CONFLICT (run_id) DO UPDATE SET
  mode = EXCLUDED.mode,
  source_id = EXCLUDED.source_id,
  league = EXCLUDED.league,
  realm = EXCLUDED.realm,
  finished_at = now(),
  status = 'failed',
  errors = EXCLUDED.errors,
  notes = EXCLUDED.notes
`,
      [
        runId,
        mode,
        sourceIdFor(state),
        state.league,
        state.realm,
        state.refreshedAt,
        JSON.stringify([ingestionRunError(error)]),
        state.notes.join("; ") || null,
      ],
    );
  } catch {
    // Preserve the original ingestion failure if the failure audit row cannot be written.
  }
}

async function upsertAssets(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = assetRowsFromMarketState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const assetResult = await client.query<MutationRow>(
      `
INSERT INTO assets (
  canonical_asset_id, display_name, normalized_name, category, subcategory, icon_url, metadata,
  source_ids, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, jsonb_build_object($8::text, $9::text), $10, $11)
ON CONFLICT (canonical_asset_id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  normalized_name = EXCLUDED.normalized_name,
  category = EXCLUDED.category,
  subcategory = COALESCE(EXCLUDED.subcategory, assets.subcategory),
  icon_url = COALESCE(EXCLUDED.icon_url, assets.icon_url),
  metadata = assets.metadata || EXCLUDED.metadata,
  source_ids = assets.source_ids || EXCLUDED.source_ids,
  first_seen_at = LEAST(assets.first_seen_at, EXCLUDED.first_seen_at),
  last_seen_at = GREATEST(assets.last_seen_at, EXCLUDED.last_seen_at)
RETURNING (xmax = 0) AS inserted
`,
      [
        row.canonicalAssetId,
        row.displayName,
        row.normalizedName,
        row.category,
        row.subcategory,
        row.iconUrl,
        JSON.stringify(row.metadata),
        row.sourceId,
        row.sourceAssetId,
        row.firstSeenAt,
        row.lastSeenAt,
      ],
    );
    mergeMutationSummary(summary, mutationSummaryFromResult(assetResult));
    const aliasResult = await client.query<MutationRow>(
      `
INSERT INTO asset_aliases (
  alias_id, canonical_asset_id, source_id, source_asset_id, alias_name, normalized_alias_name, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
ON CONFLICT (source_id, source_asset_id) DO UPDATE SET
  alias_name = EXCLUDED.alias_name,
  normalized_alias_name = EXCLUDED.normalized_alias_name,
  last_seen_at = GREATEST(asset_aliases.last_seen_at, EXCLUDED.last_seen_at)
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(aliasResult));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertMarketSnapshots(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = marketSnapshotRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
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
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertExchangePairs(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = exchangePairRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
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
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertItemHistory(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = itemHistoryRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
      `
INSERT INTO item_history_hourly (
  source_id, league, realm, asset_id, canonical_asset_id, snapshot_hour, price_ex, quantity, raw_json
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
ON CONFLICT (source_id, league, realm, asset_id, snapshot_hour) DO UPDATE SET
  price_ex = EXCLUDED.price_ex,
  quantity = EXCLUDED.quantity,
  raw_json = EXCLUDED.raw_json,
  updated_at = now()
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertDailyMarketStats(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = dailyMarketStatRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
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
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertRawSamples(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = rawSampleRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
      `
INSERT INTO raw_samples (sample_hash, source_id, captured_at, endpoint, status_code, excerpt)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (sample_hash) DO NOTHING
RETURNING true AS inserted
`,
      [row.sampleHash, row.sourceId, row.capturedAt, row.endpoint, row.statusCode ?? null, row.excerpt],
    );
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function upsertSourceHealth(client: Queryable, state: MarketState): Promise<MutationSummary> {
  const rows = sourceHealthRowsFromState(state);
  const summary = emptyMutationSummary();
  for (const row of rows) {
    const result = await client.query<MutationRow>(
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
RETURNING (xmax = 0) AS inserted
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
    mergeMutationSummary(summary, mutationSummaryFromResult(result));
  }
  summary.processed = rows.length;
  return summary;
}

async function persistMarketStateTransactionWithClient(
  client: Queryable,
  state: MarketState,
  mode: PersistMode,
): Promise<PersistMarketStateResult> {
  const runId = runIdFor(state, mode);
  await client.query("BEGIN");
  try {
    await client.query(
      `
INSERT INTO ingestion_runs (run_id, mode, source_id, league, realm, started_at, status, errors, notes)
VALUES ($1, $2, $3, $4, $5, $6, 'running', '[]'::jsonb, $7)
ON CONFLICT (run_id) DO UPDATE SET
  mode = EXCLUDED.mode,
  source_id = EXCLUDED.source_id,
  league = EXCLUDED.league,
  realm = EXCLUDED.realm,
  started_at = EXCLUDED.started_at,
  finished_at = NULL,
  status = 'running',
  errors = '[]'::jsonb,
  notes = EXCLUDED.notes
`,
      [runId, mode, sourceIdFor(state), state.league, state.realm, state.refreshedAt, state.notes.join("; ") || null],
    );

    const assets = await upsertAssets(client, state);
    const marketSnapshots = await upsertMarketSnapshots(client, state);
    const exchangePairs = await upsertExchangePairs(client, state);
    const itemHistory = await upsertItemHistory(client, state);
    const dailyMarketStats = await upsertDailyMarketStats(client, state);
    const rawSamples = await upsertRawSamples(client, state);
    const sourceHealth = await upsertSourceHealth(client, state);
    const rowsInserted = assets.inserted + marketSnapshots.inserted + exchangePairs.inserted + itemHistory.inserted +
      dailyMarketStats.inserted + rawSamples.inserted + sourceHealth.inserted;
    const rowsUpdated = assets.updated + marketSnapshots.updated + exchangePairs.updated + itemHistory.updated +
      dailyMarketStats.updated + sourceHealth.updated;
    const rowsSkipped = assets.skipped + marketSnapshots.skipped + exchangePairs.skipped + itemHistory.skipped +
      dailyMarketStats.skipped + rawSamples.skipped + sourceHealth.skipped;

    await client.query(
      `
UPDATE ingestion_runs
SET finished_at = now(),
    status = 'ok',
    rows_inserted = $2,
    rows_updated = $3,
    errors = '[]'::jsonb
WHERE run_id = $1
`,
      [runId, rowsInserted, rowsUpdated],
    );
    await client.query("COMMIT");

    return {
      runId,
      assets: assets.processed,
      marketSnapshots: marketSnapshots.processed,
      exchangePairs: exchangePairs.processed,
      itemHistory: itemHistory.processed,
      dailyMarketStats: dailyMarketStats.processed,
      rawSamples: rawSamples.processed,
      sourceHealth: sourceHealth.processed,
      rowsInserted,
      rowsUpdated,
      rowsSkipped,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Keep the original persistence error as the thrown failure.
    }
    await recordIngestionRunFailure(client, state, mode, runId, error);
    throw error;
  }
}

export async function persistMarketStatesWithClient(
  client: Queryable,
  states: readonly MarketState[],
  mode: PersistMode,
): Promise<PersistMarketStateResult[]> {
  if (states.length === 0) {
    return [];
  }
  await applyMigrationsWithClient(client);
  const results: PersistMarketStateResult[] = [];
  for (const state of states) {
    results.push(await persistMarketStateTransactionWithClient(client, state, mode));
  }
  return results;
}

export async function persistMarketStateWithClient(
  client: Queryable,
  state: MarketState,
  mode: PersistMode,
): Promise<PersistMarketStateResult> {
  const [result] = await persistMarketStatesWithClient(client, [state], mode);
  return result;
}

export async function persistMarketStateToPostgres(
  state: MarketState,
  mode: PersistMode = "manual",
  target: DatabaseTarget = "remote",
): Promise<PersistMarketStateResult> {
  return withPgClient((client) => persistMarketStateWithClient(client, state, mode), target);
}

export async function persistMarketStatesToPostgres(
  states: readonly MarketState[],
  mode: PersistMode,
  target: DatabaseTarget = "remote",
): Promise<PersistMarketStateResult[]> {
  if (states.length === 0) {
    return [];
  }
  return withPgClient((client) => persistMarketStatesWithClient(client, states, mode), target);
}
