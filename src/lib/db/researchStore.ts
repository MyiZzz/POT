import { createHash } from "node:crypto";
import { withPgClient, type DatabaseTarget } from "@/lib/db/client";
import { canonicalAssetId, normalizeAssetName } from "@/lib/db/marketRows";
import { applyMigrationsWithClient, type Queryable } from "@/lib/db/migrations";
import type { QuantSignalBacktestReport } from "@/lib/quant/backtest";
import type { QuantSignal, QuantSignalReport } from "@/lib/quant/signals";
import type { DryRunResult } from "@/lib/simulation/dryRun";
import {
  DEFAULT_LEAGUE,
  DEFAULT_REALM,
  type BacktestResult,
  type Realm,
  type Strategy,
  type StrategyStep,
} from "@/lib/types";

export type PersistQuantSignalReportResult = {
  runId: string;
  signals: number;
  prunedSignals: number;
};

export type PersistQuantSignalReportOptions = {
  databaseTarget?: DatabaseTarget;
  filters?: unknown;
};

export type PersistBacktestOptions = {
  databaseTarget?: DatabaseTarget;
  parameters?: unknown;
};

export type PersistBacktestResult = {
  runId: string;
  trades: number;
  prunedTrades: number;
};

export type PersistQuantBacktestResult = {
  runId: string;
  trades: number;
  prunedTrades: number;
};

export type PersistQuantBacktestOptions = {
  databaseTarget?: DatabaseTarget;
  parameters?: unknown;
};

export type BacktestRunSummary = {
  runId: string;
  runType: "backtest" | "quant-backtest" | "unknown";
  generatedAt: string;
  league: string;
  realm: string;
  from: string | null;
  to: string | null;
  capitalEx: number | null;
  totalNetRoi: number | null;
  winRate: number | null;
  maxDrawdown: number | null;
  tradeCount: number;
  parameters: Record<string, unknown> | null;
};

export type BacktestRunTypeFilter = Exclude<BacktestRunSummary["runType"], "unknown">;

export type BacktestTradeDetail = {
  tradeIndex: number;
  strategyId: string | null;
  openedAt: string | null;
  closedAt: string | null;
  netRoi: number | null;
  payload: Record<string, unknown> | null;
};

export type ReadBacktestRunSummariesOptions = {
  databaseTarget?: DatabaseTarget;
  limit?: number;
  runId?: string;
  runType?: BacktestRunTypeFilter;
};

export type ReadBacktestRunDetailOptions = {
  databaseTarget?: DatabaseTarget;
  runId: string;
  tradeLimit?: number;
  filters?: BacktestRunDetailFilters;
};

export type BacktestRunDetail = {
  summary: BacktestRunSummary | null;
  trades: BacktestTradeDetail[];
  tradeLimit: number;
  truncated: boolean;
};

export type BacktestRunDetailFilters = {
  family?: string;
  label?: string;
  category?: string;
};

export type PersistStrategyScanOptions = {
  league?: string;
  realm?: Realm;
  databaseTarget?: DatabaseTarget;
};

export type PersistStrategyScanResult = {
  runId: string;
  strategies: number;
  edges: number;
  playbooks: number;
  prunedStrategies: number;
};

function quantSignalRunId(report: QuantSignalReport): string {
  return `quant:${report.league}:${report.realm}:${report.generatedAt}`;
}

function quantBacktestRunId(report: QuantSignalBacktestReport): string {
  return `quant-backtest:${report.league}:${report.realm}:${report.from}:${report.to}:${report.horizonHours}:${report.generatedAt}`;
}

function stableHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

function backtestPayload(result: BacktestResult, options: PersistBacktestOptions = {}): unknown {
  return options.parameters === undefined ? result : { ...result, parameters: options.parameters };
}

function quantSignalPayload(report: QuantSignalReport, options: PersistQuantSignalReportOptions = {}): unknown {
  return options.filters === undefined ? report : { ...report, filters: options.filters };
}

function quantBacktestPayload(report: QuantSignalBacktestReport, options: PersistQuantBacktestOptions = {}): unknown {
  return options.parameters === undefined ? report : { ...report, parameters: options.parameters };
}

function backtestRunId(result: BacktestResult, options: PersistBacktestOptions = {}): string {
  const digest = stableHash(backtestPayload(result, options));
  return `backtest:${result.league}:${result.from}:${result.to}:${digest}`;
}

function strategyScanContext(
  result: DryRunResult,
  options: PersistStrategyScanOptions = {},
): { league: string; realm: Realm } {
  return {
    league: options.league ?? result.strategies[0]?.league ?? DEFAULT_LEAGUE,
    realm: options.realm ?? result.strategies[0]?.realm ?? DEFAULT_REALM,
  };
}

function strategyScanRunId(result: DryRunResult, options: PersistStrategyScanOptions = {}): string {
  const context = strategyScanContext(result, options);
  return `strategy-scan:${context.league}:${context.realm}:${result.generatedAt}`;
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

function timestampOrNull(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function boundedHistoryLimit(limit: number | undefined): number {
  const value = Number.isFinite(limit) ? Math.trunc(limit ?? 20) : 20;
  return Math.min(100, Math.max(1, value));
}

function boundedTradeDetailLimit(limit: number | undefined): number {
  const value = Number.isFinite(limit) ? Math.trunc(limit ?? 500) : 500;
  return Math.min(1000, Math.max(1, value));
}

function normalizedBacktestDetailFilter(value: string | null | undefined): string | null {
  const normalized = value?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return normalized || null;
}

function payloadRecord(value: unknown): Record<string, unknown> | null {
  const parsed = typeof value === "string"
    ? (() => {
        try {
          return JSON.parse(value) as unknown;
        } catch {
          return null;
        }
      })()
    : value;
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

function numberFromPayload(payload: Record<string, unknown> | null, key: string): number | null {
  const value = payload?.[key];
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function numericCount(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function stringFromPayload(payload: Record<string, unknown> | null, key: string): string | null {
  const value = payload?.[key];
  return typeof value === "string" && value ? value : null;
}

function runTypeFromRunId(runId: string): BacktestRunSummary["runType"] {
  if (runId.startsWith("quant-backtest:")) {
    return "quant-backtest";
  }
  if (runId.startsWith("backtest:")) {
    return "backtest";
  }
  return "unknown";
}

type BacktestRunSummaryRow = {
  run_id: string;
  generated_at: Date | string;
  league: string;
  realm: string;
  from_time: Date | string | null;
  to_time: Date | string | null;
  payload: unknown;
  trade_count: number | string | null;
};

type BacktestTradeDetailRow = {
  trade_index: number | string;
  strategy_id: string | null;
  opened_at: Date | string | null;
  closed_at: Date | string | null;
  net_roi: number | string | null;
  payload: unknown;
};

function backtestRunSummaryFromRow(row: BacktestRunSummaryRow): BacktestRunSummary {
  const payload = payloadRecord(row.payload);
  const parameters = payloadRecord(payload?.parameters);
  return {
    runId: row.run_id,
    runType: runTypeFromRunId(row.run_id),
    generatedAt: timestampOrNull(row.generated_at) ?? String(row.generated_at),
    league: row.league,
    realm: row.realm,
    from: timestampOrNull(row.from_time) ?? stringFromPayload(payload, "from"),
    to: timestampOrNull(row.to_time) ?? stringFromPayload(payload, "to"),
    capitalEx: numberFromPayload(payload, "capitalEx"),
    totalNetRoi: numberFromPayload(payload, "totalNetRoi"),
    winRate: numberFromPayload(payload, "winRate"),
    maxDrawdown: numberFromPayload(payload, "maxDrawdown"),
    tradeCount: numericCount(row.trade_count),
    parameters,
  };
}

function backtestTradeDetailFromRow(row: BacktestTradeDetailRow): BacktestTradeDetail {
  return {
    tradeIndex: numericCount(row.trade_index),
    strategyId: row.strategy_id,
    openedAt: timestampOrNull(row.opened_at),
    closedAt: timestampOrNull(row.closed_at),
    netRoi: numberFromPayload({ netRoi: row.net_roi }, "netRoi"),
    payload: payloadRecord(row.payload),
  };
}

function sourceAssetIdsByName(strategy: Strategy): Map<string, string> {
  const entries = strategy.sourceRefs.flatMap((ref) =>
    ref.assetName && ref.assetId ? [[normalizeAssetName(ref.assetName), ref.assetId] as const] : [],
  );
  return new Map(entries);
}

function edgeAssetsFromStep(strategy: Strategy, step: StrategyStep): { fromAssetId: string | null; toAssetId: string | null } {
  const assetIds = sourceAssetIdsByName(strategy);
  const routeParts = step.assetName.split(" -> ").map((part) => part.trim()).filter(Boolean);
  if (routeParts.length === 2) {
    return {
      fromAssetId: assetIds.get(normalizeAssetName(routeParts[0])) ?? routeParts[0],
      toAssetId: assetIds.get(normalizeAssetName(routeParts[1])) ?? routeParts[1],
    };
  }
  const stepAssetId = assetIds.get(normalizeAssetName(step.assetName)) ?? null;
  if (step.action === "buy" || step.action === "craft") {
    return { fromAssetId: null, toAssetId: stepAssetId };
  }
  if (step.action === "sell") {
    return { fromAssetId: stepAssetId, toAssetId: null };
  }
  return { fromAssetId: null, toAssetId: null };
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
  options: PersistQuantSignalReportOptions = {},
): Promise<PersistQuantSignalReportResult> {
  const runId = quantSignalRunId(report);
  const payload = quantSignalPayload(report, options);
  const persistedSignalIds = report.signals.map((signal) => `${runId}:${signal.id}`);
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
      [runId, report.generatedAt, report.league, report.realm, JSON.stringify(payload)],
    );

    const pruneResult = await client.query(
      `
DELETE FROM quant_signals
WHERE run_id = $1
  AND signal_id <> ALL($2::text[])
`,
      [runId, persistedSignalIds],
    );
    const prunedSignals = pruneResult.rowCount ?? 0;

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
    return { runId, signals: report.signals.length, prunedSignals };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistStrategyScanWithClient(
  client: Queryable,
  result: DryRunResult,
  options: PersistStrategyScanOptions = {},
): Promise<PersistStrategyScanResult> {
  const runId = strategyScanRunId(result, options);
  const context = strategyScanContext(result, options);
  const baselineCount = result.strategies.filter((strategy) => strategy.familyLabel === "baseline").length;
  const experimentalCount = result.strategies.length - baselineCount;
  const persistedStrategyIds = result.strategies.map((strategy) => `${runId}:${strategy.id}`);
  let edgeCount = 0;

  await applyMigrationsWithClient(client);
  await client.query("BEGIN");
  try {
    await client.query(
      `
INSERT INTO strategy_runs (
  run_id, generated_at, league, realm, baseline_strategy_count, experimental_strategy_count, payload
) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
ON CONFLICT (run_id) DO UPDATE SET
  generated_at = EXCLUDED.generated_at,
  baseline_strategy_count = EXCLUDED.baseline_strategy_count,
  experimental_strategy_count = EXCLUDED.experimental_strategy_count,
  payload = EXCLUDED.payload
`,
      [
        runId,
        result.generatedAt,
        context.league,
        context.realm,
        baselineCount,
        experimentalCount,
        JSON.stringify(result),
      ],
    );

    const pruneResult = await client.query(
      `
DELETE FROM strategies
WHERE (run_id = $1 OR (run_id IS NULL AND strategy_id LIKE $2))
  AND strategy_id <> ALL($3::text[])
`,
      [runId, `${runId}:%`, persistedStrategyIds],
    );
    const prunedStrategies = pruneResult.rowCount ?? 0;

    for (const strategy of result.strategies) {
      const persistedStrategyId = `${runId}:${strategy.id}`;
      await client.query(
        `
INSERT INTO strategies (
  strategy_id, run_id, strategy_type, label, league, realm, generated_at, net_roi, risk_level, payload
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
ON CONFLICT (strategy_id) DO UPDATE SET
  run_id = EXCLUDED.run_id,
  strategy_type = EXCLUDED.strategy_type,
  label = EXCLUDED.label,
  generated_at = EXCLUDED.generated_at,
  net_roi = EXCLUDED.net_roi,
  risk_level = EXCLUDED.risk_level,
  payload = EXCLUDED.payload
`,
        [
          persistedStrategyId,
          runId,
          strategy.type,
          strategy.familyLabel,
          strategy.league,
          strategy.realm,
          strategy.generatedAt,
          strategy.netRoi,
          strategy.riskLevel,
          JSON.stringify({ ...strategy, originalStrategyId: strategy.id, runId }),
        ],
      );

      await client.query("DELETE FROM strategy_edges WHERE strategy_id = $1", [persistedStrategyId]);
      for (const [index, step] of strategy.steps.entries()) {
        const edgeAssets = edgeAssetsFromStep(strategy, step);
        await client.query(
          `
INSERT INTO strategy_edges (
  strategy_id, edge_index, from_asset_id, to_asset_id, rate, payload
) VALUES ($1, $2, $3, $4, $5, $6::jsonb)
ON CONFLICT (strategy_id, edge_index) DO UPDATE SET
  from_asset_id = EXCLUDED.from_asset_id,
  to_asset_id = EXCLUDED.to_asset_id,
  rate = EXCLUDED.rate,
  payload = EXCLUDED.payload
`,
          [
            persistedStrategyId,
            index,
            edgeAssets.fromAssetId,
            edgeAssets.toAssetId,
            step.priceEx ?? null,
            JSON.stringify(step),
          ],
        );
        edgeCount += 1;
      }

      await client.query(
        `
INSERT INTO strategy_playbooks (
  strategy_id, playbook, abort_conditions
) VALUES ($1, $2::jsonb, $3::jsonb)
ON CONFLICT (strategy_id) DO UPDATE SET
  playbook = EXCLUDED.playbook,
  abort_conditions = EXCLUDED.abort_conditions
`,
        [
          persistedStrategyId,
          JSON.stringify(strategy.manualExecution),
          JSON.stringify(strategy.rejectConditions),
        ],
      );
    }

    await client.query("COMMIT");
    return {
      runId,
      strategies: result.strategies.length,
      edges: edgeCount,
      playbooks: result.strategies.length,
      prunedStrategies,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistStrategyScanToPostgres(
  result: DryRunResult,
  options: PersistStrategyScanOptions = {},
): Promise<PersistStrategyScanResult> {
  return withPgClient((client) => persistStrategyScanWithClient(client, result, options), options.databaseTarget ?? "remote");
}

export async function persistQuantSignalReportToPostgres(
  report: QuantSignalReport,
  targetOrOptions: DatabaseTarget | PersistQuantSignalReportOptions = "remote",
): Promise<PersistQuantSignalReportResult> {
  const options = typeof targetOrOptions === "string" ? { databaseTarget: targetOrOptions } : targetOrOptions;
  return withPgClient(
    (client) => persistQuantSignalReportWithClient(client, report, options),
    options.databaseTarget ?? "remote",
  );
}

export async function persistBacktestWithClient(
  client: Queryable,
  result: BacktestResult,
  options: PersistBacktestOptions = {},
): Promise<PersistBacktestResult> {
  const runId = backtestRunId(result, options);
  const payload = backtestPayload(result, options);
  const generatedAt = timestampOrNull(result.to) ?? new Date().toISOString();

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
      [
        runId,
        generatedAt,
        result.league,
        DEFAULT_REALM,
        timestampOrNull(result.from),
        timestampOrNull(result.to),
        JSON.stringify(payload),
      ],
    );

    const pruneResult = await client.query(
      "DELETE FROM backtest_trades WHERE run_id = $1 AND trade_index >= $2",
      [runId, result.trades.length],
    );
    const prunedTrades = pruneResult.rowCount ?? 0;

    for (const [index, trade] of result.trades.entries()) {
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
          trade.strategyId,
          trade.openedAt,
          trade.closedAt,
          trade.netRoi,
          JSON.stringify(trade),
        ],
      );
    }

    await client.query("COMMIT");
    return { runId, trades: result.trades.length, prunedTrades };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistBacktestToPostgres(
  result: BacktestResult,
  options: PersistBacktestOptions = {},
): Promise<PersistBacktestResult> {
  return withPgClient(
    (client) => persistBacktestWithClient(client, result, options),
    options.databaseTarget ?? "remote",
  );
}

export async function readBacktestRunSummariesWithClient(
  client: Queryable,
  options: ReadBacktestRunSummariesOptions = {},
): Promise<BacktestRunSummary[]> {
  const limit = boundedHistoryLimit(options.limit);
  const runId = options.runId?.trim() || null;
  const runTypePrefix = options.runType ? `${options.runType}:%` : null;
  const result = await client.query<BacktestRunSummaryRow>(`
SELECT
  r.run_id,
  r.generated_at,
  r.league,
  r.realm,
  r.from_time,
  r.to_time,
  r.payload,
  count(t.trade_index) AS trade_count
FROM backtest_runs r
LEFT JOIN backtest_trades t ON t.run_id = r.run_id
WHERE (
  r.run_id LIKE 'backtest:%'
  OR r.run_id LIKE 'quant-backtest:%'
)
  AND ($2::text IS NULL OR r.run_id = $2)
  AND ($3::text IS NULL OR r.run_id LIKE $3)
GROUP BY r.run_id, r.generated_at, r.league, r.realm, r.from_time, r.to_time, r.payload
ORDER BY r.generated_at DESC, r.run_id DESC
LIMIT $1
`, [limit, runId, runTypePrefix]);
  return result.rows.map(backtestRunSummaryFromRow);
}

export async function readBacktestRunSummariesFromPostgres(
  options: ReadBacktestRunSummariesOptions = {},
): Promise<BacktestRunSummary[]> {
  return withPgClient(
    (client) => readBacktestRunSummariesWithClient(client, options),
    options.databaseTarget ?? "remote",
  );
}

export async function readBacktestRunDetailWithClient(
  client: Queryable,
  options: ReadBacktestRunDetailOptions,
): Promise<BacktestRunDetail> {
  const runId = options.runId.trim();
  const tradeLimit = boundedTradeDetailLimit(options.tradeLimit);
  const family = normalizedBacktestDetailFilter(options.filters?.family);
  const label = normalizedBacktestDetailFilter(options.filters?.label);
  const category = normalizedBacktestDetailFilter(options.filters?.category);
  if (!runId) {
    return { summary: null, trades: [], tradeLimit, truncated: false };
  }

  const [summary = null] = await readBacktestRunSummariesWithClient(client, { limit: 1, runId });
  if (!summary) {
    return { summary: null, trades: [], tradeLimit, truncated: false };
  }

  const result = await client.query<BacktestTradeDetailRow>(`
SELECT
  trade_index,
  strategy_id,
  opened_at,
  closed_at,
  net_roi,
  payload
FROM backtest_trades
WHERE run_id = $1
  AND ($3::text IS NULL OR btrim(regexp_replace(lower(coalesce(payload->>'family', '')), '[^a-z0-9]+', '_', 'g'), '_') = $3)
  AND ($4::text IS NULL OR btrim(regexp_replace(lower(coalesce(payload->>'label', '')), '[^a-z0-9]+', '_', 'g'), '_') = $4)
  AND ($5::text IS NULL OR btrim(regexp_replace(lower(coalesce(payload->>'category', '')), '[^a-z0-9]+', '_', 'g'), '_') = $5)
ORDER BY trade_index ASC
LIMIT $2
`, [runId, tradeLimit + 1, family, label, category]);
  const rows = result.rows.slice(0, tradeLimit);
  return {
    summary,
    trades: rows.map(backtestTradeDetailFromRow),
    tradeLimit,
    truncated: result.rows.length > tradeLimit,
  };
}

export async function readBacktestRunDetailFromPostgres(
  options: ReadBacktestRunDetailOptions,
): Promise<BacktestRunDetail> {
  return withPgClient(
    (client) => readBacktestRunDetailWithClient(client, options),
    options.databaseTarget ?? "remote",
  );
}

export async function persistQuantBacktestWithClient(
  client: Queryable,
  report: QuantSignalBacktestReport,
  options: PersistQuantBacktestOptions = {},
): Promise<PersistQuantBacktestResult> {
  const runId = quantBacktestRunId(report);
  const payload = quantBacktestPayload(report, options);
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
      [runId, report.generatedAt, report.league, report.realm, timestampOrNull(report.from), timestampOrNull(report.to), JSON.stringify(payload)],
    );

    const pruneResult = await client.query(
      "DELETE FROM backtest_trades WHERE run_id = $1 AND trade_index >= $2",
      [runId, report.trades.length],
    );
    const prunedTrades = pruneResult.rowCount ?? 0;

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
    return { runId, trades: report.trades.length, prunedTrades };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function persistQuantBacktestToPostgres(
  report: QuantSignalBacktestReport,
  targetOrOptions: DatabaseTarget | PersistQuantBacktestOptions = "remote",
): Promise<PersistQuantBacktestResult> {
  const options = typeof targetOrOptions === "string" ? { databaseTarget: targetOrOptions } : targetOrOptions;
  return withPgClient(
    (client) => persistQuantBacktestWithClient(client, report, options),
    options.databaseTarget ?? "remote",
  );
}
