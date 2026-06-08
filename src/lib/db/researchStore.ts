import { withPgClient } from "@/lib/db/client";
import { canonicalAssetId, normalizeAssetName } from "@/lib/db/marketRows";
import { applyMigrationsWithClient, type Queryable } from "@/lib/db/migrations";
import type { QuantSignalBacktestReport } from "@/lib/quant/backtest";
import type { QuantSignal, QuantSignalReport } from "@/lib/quant/signals";

export type PersistQuantSignalReportResult = {
  runId: string;
  signals: number;
};

export type PersistQuantBacktestResult = {
  runId: string;
  trades: number;
};

function quantSignalRunId(report: QuantSignalReport): string {
  return `quant:${report.league}:${report.realm}:${report.generatedAt}`;
}

function quantBacktestRunId(report: QuantSignalBacktestReport): string {
  return `quant-backtest:${report.league}:${report.realm}:${report.from}:${report.to}:${report.horizonHours}:${report.generatedAt}`;
}

function splitAssetKey(assetKey: string): { sourceId: string; assetId: string } {
  const index = assetKey.indexOf(":");
  if (index === -1) {
    return { sourceId: "unknown", assetId: assetKey };
  }
  return {
    sourceId: assetKey.slice(0, index),
    assetId: assetKey.slice(index + 1),
  };
}

function timestampOrNull(value: string): string | null {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function signalAsset(signal: QuantSignal): {
  sourceId: string;
  assetId: string;
  canonicalAssetId: string;
} {
  const { sourceId, assetId } = splitAssetKey(signal.assetKey);
  return {
    sourceId,
    assetId,
    canonicalAssetId: canonicalAssetId(sourceId, assetId),
  };
}

async function upsertSignalAsset(client: Queryable, signal: QuantSignal): Promise<string> {
  const asset = signalAsset(signal);
  await client.query(
    `
INSERT INTO assets (
  canonical_asset_id, display_name, normalized_name, category, source_ids, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, jsonb_build_object($5::text, $6::text), $7, $7)
ON CONFLICT (canonical_asset_id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  normalized_name = EXCLUDED.normalized_name,
  category = EXCLUDED.category,
  source_ids = assets.source_ids || EXCLUDED.source_ids,
  last_seen_at = GREATEST(assets.last_seen_at, EXCLUDED.last_seen_at)
`,
    [
      asset.canonicalAssetId,
      signal.assetName,
      normalizeAssetName(signal.assetName),
      signal.category,
      asset.sourceId,
      asset.assetId,
      signal.generatedAt,
    ],
  );
  await client.query(
    `
INSERT INTO asset_aliases (
  alias_id, canonical_asset_id, source_id, source_asset_id, alias_name, normalized_alias_name, first_seen_at, last_seen_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
ON CONFLICT (source_id, source_asset_id) DO UPDATE SET
  alias_name = EXCLUDED.alias_name,
  normalized_alias_name = EXCLUDED.normalized_alias_name,
  last_seen_at = GREATEST(asset_aliases.last_seen_at, EXCLUDED.last_seen_at)
`,
    [
      `${asset.sourceId}:${asset.assetId}`,
      asset.canonicalAssetId,
      asset.sourceId,
      asset.assetId,
      signal.assetName,
      normalizeAssetName(signal.assetName),
      signal.generatedAt,
    ],
  );
  return asset.canonicalAssetId;
}

export async function persistQuantSignalReportWithClient(
  client: Queryable,
  report: QuantSignalReport,
): Promise<PersistQuantSignalReportResult> {
  const runId = quantSignalRunId(report);
  await applyMigrationsWithClient(client);
  await client.query("BEGIN");
  try {
    await client.query(
      `
INSERT INTO quant_signal_runs (run_id, generated_at, league, realm, payload)
VALUES ($1, $2, $3, $4, $5::jsonb)
ON CONFLICT (run_id) DO UPDATE SET
  generated_at = EXCLUDED.generated_at,
  payload = EXCLUDED.payload
`,
      [runId, report.generatedAt, report.league, report.realm, JSON.stringify(report)],
    );

    for (const signal of report.signals) {
      const canonicalId = await upsertSignalAsset(client, signal);
      const persistedSignalId = `${runId}:${signal.id}`;
      await client.query(
        `
INSERT INTO quant_signals (
  signal_id, run_id, canonical_asset_id, label, family, score, reasons, generated_at
) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
ON CONFLICT (signal_id) DO UPDATE SET
  label = EXCLUDED.label,
  family = EXCLUDED.family,
  score = EXCLUDED.score,
  reasons = EXCLUDED.reasons,
  generated_at = EXCLUDED.generated_at
`,
        [
          persistedSignalId,
          runId,
          canonicalId,
          signal.label,
          signal.family,
          signal.score,
          JSON.stringify(signal.reasons),
          signal.generatedAt,
        ],
      );
    }

    await client.query("COMMIT");
    return { runId, signals: report.signals.length };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistQuantSignalReportToPostgres(
  report: QuantSignalReport,
): Promise<PersistQuantSignalReportResult> {
  return withPgClient((client) => persistQuantSignalReportWithClient(client, report));
}

export async function persistQuantBacktestWithClient(
  client: Queryable,
  report: QuantSignalBacktestReport,
): Promise<PersistQuantBacktestResult> {
  const runId = quantBacktestRunId(report);
  await applyMigrationsWithClient(client);
  await client.query("BEGIN");
  try {
    await client.query(
      `
INSERT INTO backtest_runs (run_id, generated_at, league, realm, from_time, to_time, payload)
VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
ON CONFLICT (run_id) DO UPDATE SET
  generated_at = EXCLUDED.generated_at,
  payload = EXCLUDED.payload
`,
      [runId, report.generatedAt, report.league, report.realm, timestampOrNull(report.from), timestampOrNull(report.to), JSON.stringify(report)],
    );

    for (const [index, trade] of report.trades.entries()) {
      await client.query(
        `
INSERT INTO backtest_trades (
  run_id, trade_index, strategy_id, opened_at, closed_at, net_roi, payload
) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
ON CONFLICT (run_id, trade_index) DO UPDATE SET
  strategy_id = EXCLUDED.strategy_id,
  opened_at = EXCLUDED.opened_at,
  closed_at = EXCLUDED.closed_at,
  net_roi = EXCLUDED.net_roi,
  payload = EXCLUDED.payload
`,
        [
          runId,
          index,
          trade.signalId,
          trade.openedAt,
          trade.closedAt,
          trade.directionAdjustedReturn,
          JSON.stringify(trade),
        ],
      );
    }

    await client.query("COMMIT");
    return { runId, trades: report.trades.length };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistQuantBacktestToPostgres(
  report: QuantSignalBacktestReport,
): Promise<PersistQuantBacktestResult> {
  return withPgClient((client) => persistQuantBacktestWithClient(client, report));
}
