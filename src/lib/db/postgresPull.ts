import { withPgClient, type DatabaseTarget } from "@/lib/db/client";
import { type Queryable } from "@/lib/db/migrations";
import { buildRecipeRulesFromSnapshots } from "@/lib/strategies/recipeRules";
import { DEFAULT_LEAGUE, DEFAULT_REALM, type ExchangeRateEdge, type MarketSnapshot, type MarketState, type PricePoint, type RawSample, type Realm, type SourceHealth } from "@/lib/types";

export type PullMarketStateOptions = {
  league?: string;
  realm?: Realm;
  since?: string;
  until?: string;
  rawSampleLimit?: number;
  databaseTarget?: DatabaseTarget;
};

type TimeWindow = {
  since: string;
  until: string;
  auxUntil: string;
  latestOnly: boolean;
};

const HOUR_MS = 60 * 60 * 1000;
const MAX_SYNC_PULL_WINDOW_HOURS = 744;

type JsonObject = Record<string, unknown>;

type SnapshotPullRow = {
  source_id: string;
  league: string;
  realm: Realm;
  asset_id: string;
  asset_name: string | null;
  category: string | null;
  subcategory: string | null;
  icon_url: string | null;
  asset_metadata: JsonObject | string | null;
  captured_at: Date | string;
  price_ex: number | string | null;
  price_div: number | string | null;
  price_chaos: number | string | null;
  volume: number | string | null;
  stock: number | string | null;
  demand: number | string | null;
  confidence: number | string | null;
  raw_json: JsonObject | string | null;
};

type ExchangePullRow = {
  source_id: string;
  league: string;
  realm: Realm;
  from_asset_id: string;
  to_asset_id: string;
  from_asset_name: string | null;
  to_asset_name: string | null;
  from_category: string | null;
  to_category: string | null;
  from_subcategory: string | null;
  to_subcategory: string | null;
  from_icon_url: string | null;
  to_icon_url: string | null;
  from_metadata: JsonObject | string | null;
  to_metadata: JsonObject | string | null;
  captured_at: Date | string;
  rate: number | string | null;
  volume: number | string | null;
  stock: number | string | null;
  gold_cost: number | string | null;
  confidence: number | string | null;
  raw_json: JsonObject | string | null;
};

type SourceHealthPullRow = {
  source_id: string;
  status: SourceHealth["status"];
  checked_at: Date | string;
  last_success_at: Date | string | null;
  last_failure_at: Date | string | null;
  freshness_minutes: number | string | null;
  rate_limit_policy: string;
  sample_item_count: number | string | null;
  endpoint: string | null;
  error_message: string | null;
};

type RawSamplePullRow = {
  source_id: string;
  captured_at: Date | string;
  endpoint: string;
  status_code: number | string | null;
  excerpt: string;
};

type ItemHistoryPullRow = {
  source_id: string;
  league: string;
  realm: Realm;
  asset_id: string;
  snapshot_hour: Date | string;
  price_ex: number | string | null;
  quantity: number | string | null;
  raw_json: JsonObject | string | null;
};

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNumber(value: number | string | null | undefined): number | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toRequiredNumber(value: number | string | null | undefined, fallback: number): number {
  return toNumber(value) ?? fallback;
}

function parseJson(value: JsonObject | string | null): JsonObject {
  if (!value) {
    return {};
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as JsonObject : {};
    } catch {
      return {};
    }
  }
  return value;
}

function sourcePriceFieldsFrom(rawJson: JsonObject): Record<string, string | number | null> {
  const fields = rawJson.sourcePriceFields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(fields as Record<string, unknown>).filter(([, value]) =>
      typeof value === "string" || typeof value === "number" || value === null,
    ),
  ) as Record<string, string | number | null>;
}

function historyFrom(rawJson: JsonObject): PricePoint[] | undefined {
  const history = rawJson.history;
  if (!Array.isArray(history)) {
    return undefined;
  }
  const points = history.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }
    const record = item as Record<string, unknown>;
    const priceEx = toNumber(record.priceEx as number | string | null | undefined);
    if (typeof record.time !== "string" || priceEx === undefined) {
      return [];
    }
    return [{
      time: record.time,
      priceEx,
      quantity: toNumber(record.quantity as number | string | null | undefined),
    }];
  });
  return points.length ? points : undefined;
}

function objectMetadataFrom(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function sourceMetadataFrom(sourceId: string, assetMetadata: JsonObject, fallbackMetadata?: unknown): Record<string, unknown> | undefined {
  const sourceMetadata = assetMetadata[sourceId];
  return objectMetadataFrom(sourceMetadata) ?? objectMetadataFrom(fallbackMetadata);
}

function hourAfter(value: string): string {
  return new Date(Date.parse(value) + HOUR_MS).toISOString();
}

function validateDateArg(value: string, name: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return date.toISOString();
}

async function resolveWindow(client: Queryable, options: Required<Pick<PullMarketStateOptions, "league" | "realm">> & PullMarketStateOptions): Promise<TimeWindow> {
  if (options.since || options.until) {
    const since = validateDateArg(options.since ?? "1970-01-01T00:00:00.000Z", "--since");
    const until = validateDateArg(options.until ?? new Date().toISOString(), "--until");
    const sinceMs = Date.parse(since);
    const untilMs = Date.parse(until);
    if (sinceMs > untilMs) {
      throw new Error("--since must be before or equal to --until.");
    }
    const windowHours = Math.floor((untilMs - sinceMs) / HOUR_MS) + 1;
    if (windowHours > MAX_SYNC_PULL_WINDOW_HOURS) {
      throw new Error(`Sync pull window spans ${windowHours} hours, above the safety limit of ${MAX_SYNC_PULL_WINDOW_HOURS}. Use a narrower --since/--until window.`);
    }
    return { since, until, auxUntil: until, latestOnly: false };
  }

  const result = await client.query<{ latest_snapshot_hour: Date | string | null }>(
    "SELECT max(snapshot_hour) AS latest_snapshot_hour FROM market_snapshots_hourly WHERE league = $1 AND realm = $2",
    [options.league, options.realm],
  );
  const latest = result.rows[0]?.latest_snapshot_hour;
  if (!latest) {
    throw new Error(`No remote market snapshots found for ${options.league}/${options.realm}.`);
  }
  const hour = toIso(latest);
  return { since: hour, until: hour, auxUntil: hourAfter(hour), latestOnly: true };
}

function snapshotFromRow(row: SnapshotPullRow): MarketSnapshot {
  const rawJson = parseJson(row.raw_json);
  const assetMetadata = parseJson(row.asset_metadata);
  return {
    sourceId: row.source_id,
    league: row.league,
    realm: row.realm,
    capturedAt: toIso(row.captured_at),
    assetId: row.asset_id,
    assetName: row.asset_name ?? row.asset_id,
    category: row.category ?? "unknown",
    subcategory: row.subcategory ?? undefined,
    iconUrl: row.icon_url ?? (typeof rawJson.iconUrl === "string" ? rawJson.iconUrl : undefined),
    metadata: sourceMetadataFrom(row.source_id, assetMetadata, rawJson.metadata),
    priceEx: toRequiredNumber(row.price_ex, 0),
    priceDiv: toNumber(row.price_div),
    priceChaos: toNumber(row.price_chaos),
    volume24h: toNumber(row.volume),
    supply: toNumber(row.stock),
    demand: toNumber(row.demand),
    confidence: toRequiredNumber(row.confidence, 0),
    sourcePriceFields: sourcePriceFieldsFrom(rawJson),
    rawExcerpt: typeof rawJson.rawExcerpt === "string" ? rawJson.rawExcerpt : undefined,
    history: historyFrom(rawJson),
  };
}

function exchangeEdgeFromRow(row: ExchangePullRow): ExchangeRateEdge {
  const rawJson = parseJson(row.raw_json);
  const fromMetadata = parseJson(row.from_metadata);
  const toMetadata = parseJson(row.to_metadata);
  return {
    sourceId: row.source_id,
    league: row.league,
    realm: row.realm,
    capturedAt: toIso(row.captured_at),
    fromAssetId: row.from_asset_id,
    fromAssetName: row.from_asset_name ?? row.from_asset_id,
    fromCategory: row.from_category ?? undefined,
    fromSubcategory: row.from_subcategory ?? undefined,
    fromIconUrl: row.from_icon_url ?? (typeof rawJson.fromIconUrl === "string" ? rawJson.fromIconUrl : undefined),
    fromMetadata: sourceMetadataFrom(row.source_id, fromMetadata, rawJson.fromMetadata),
    toAssetId: row.to_asset_id,
    toAssetName: row.to_asset_name ?? row.to_asset_id,
    toCategory: row.to_category ?? undefined,
    toSubcategory: row.to_subcategory ?? undefined,
    toIconUrl: row.to_icon_url ?? (typeof rawJson.toIconUrl === "string" ? rawJson.toIconUrl : undefined),
    toMetadata: sourceMetadataFrom(row.source_id, toMetadata, rawJson.toMetadata),
    rate: toRequiredNumber(row.rate, 0),
    fromPriceEx: toNumber(rawJson.fromPriceEx as number | string | null | undefined),
    toPriceEx: toNumber(rawJson.toPriceEx as number | string | null | undefined),
    volumeEx: toNumber(row.volume),
    stock: toNumber(row.stock),
    fromVolumeTraded: toNumber(rawJson.fromVolumeTraded as number | string | null | undefined),
    toVolumeTraded: toNumber(rawJson.toVolumeTraded as number | string | null | undefined),
    fromHighestStock: toNumber(rawJson.fromHighestStock as number | string | null | undefined),
    toHighestStock: toNumber(rawJson.toHighestStock as number | string | null | undefined),
    goldCost: toNumber(row.gold_cost),
    confidence: toRequiredNumber(row.confidence, 0),
  };
}

function sourceHealthFromRow(row: SourceHealthPullRow): SourceHealth {
  return {
    sourceId: row.source_id,
    status: row.status,
    lastCheckedAt: toIso(row.checked_at),
    lastSuccessAt: row.last_success_at ? toIso(row.last_success_at) : undefined,
    lastFailureAt: row.last_failure_at ? toIso(row.last_failure_at) : undefined,
    freshnessMinutes: toNumber(row.freshness_minutes) ?? null,
    rateLimitPolicy: row.rate_limit_policy,
    sampleItemCount: toRequiredNumber(row.sample_item_count, 0),
    endpoint: row.endpoint ?? undefined,
    errorMessage: row.error_message ?? undefined,
  };
}

function rawSampleFromRow(row: RawSamplePullRow): RawSample {
  return {
    sourceId: row.source_id,
    capturedAt: toIso(row.captured_at),
    endpoint: row.endpoint,
    statusCode: toNumber(row.status_code),
    excerpt: row.excerpt,
  };
}

function historyKey(row: Pick<ItemHistoryPullRow, "source_id" | "league" | "realm" | "asset_id">): string {
  return `${row.source_id}:${row.league}:${row.realm}:${row.asset_id}`;
}

function snapshotHistoryKey(snapshot: Pick<MarketSnapshot, "sourceId" | "league" | "realm" | "assetId">): string {
  return `${snapshot.sourceId}:${snapshot.league}:${snapshot.realm}:${snapshot.assetId}`;
}

function isoFromRawCapturedAt(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function historyPointFromRow(row: ItemHistoryPullRow): PricePoint | null {
  const priceEx = toNumber(row.price_ex);
  if (priceEx === undefined || priceEx <= 0) {
    return null;
  }
  const rawJson = parseJson(row.raw_json);
  return {
    time: isoFromRawCapturedAt(rawJson.capturedAt) ?? toIso(row.snapshot_hour),
    priceEx,
    quantity: toNumber(row.quantity),
  };
}

function mergeHistory(existing: PricePoint[] | undefined, pulled: PricePoint[], capturedAt: string): PricePoint[] | undefined {
  const cutoff = Date.parse(capturedAt);
  const byTime = new Map<string, PricePoint>();
  for (const point of [...(existing ?? []), ...pulled]) {
    if (!Number.isFinite(point.priceEx) || point.priceEx <= 0) {
      continue;
    }
    const pointTime = Date.parse(point.time);
    if (!Number.isFinite(pointTime) || pointTime > cutoff) {
      continue;
    }
    byTime.set(point.time, point);
  }
  const merged = [...byTime.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  return merged.length ? merged : undefined;
}

function attachHistoryToSnapshots(snapshots: MarketSnapshot[], rows: ItemHistoryPullRow[]): MarketSnapshot[] {
  const byAsset = new Map<string, PricePoint[]>();
  for (const row of rows) {
    const point = historyPointFromRow(row);
    if (!point) {
      continue;
    }
    const key = historyKey(row);
    const points = byAsset.get(key) ?? [];
    points.push(point);
    byAsset.set(key, points);
  }

  return snapshots.map((snapshot) => ({
    ...snapshot,
    history: mergeHistory(snapshot.history, byAsset.get(snapshotHistoryKey(snapshot)) ?? [], snapshot.capturedAt),
  }));
}

function latestCapturedAt(snapshots: MarketSnapshot[], fallback: string): string {
  const latest = snapshots.reduce((max, snapshot) => {
    const capturedAt = Date.parse(snapshot.capturedAt);
    return Number.isFinite(capturedAt) ? Math.max(max, capturedAt) : max;
  }, Number.NEGATIVE_INFINITY);
  return Number.isFinite(latest) ? new Date(latest).toISOString() : fallback;
}

export async function pullMarketStateWithClient(client: Queryable, options: PullMarketStateOptions = {}): Promise<MarketState> {
  const resolved = {
    league: options.league ?? DEFAULT_LEAGUE,
    realm: options.realm ?? DEFAULT_REALM,
    ...options,
  };
  const window = await resolveWindow(client, resolved);
  const rawSampleLimit = Math.max(0, Math.floor(options.rawSampleLimit ?? 50));

  const [snapshots, exchangeEdges, sourceHealth, rawSamples, itemHistory] = await Promise.all([
    client.query<SnapshotPullRow>(
      `
SELECT
  m.source_id, m.league, m.realm, m.asset_id, a.display_name AS asset_name, a.category,
  a.subcategory, a.icon_url, a.metadata AS asset_metadata,
  m.captured_at, m.price_ex, m.price_div, m.price_chaos, m.volume, m.stock, m.demand,
  m.confidence, m.raw_json
FROM market_snapshots_hourly m
LEFT JOIN assets a ON a.canonical_asset_id = m.canonical_asset_id
WHERE m.league = $1 AND m.realm = $2 AND m.snapshot_hour >= $3::timestamptz AND m.snapshot_hour <= $4::timestamptz
ORDER BY m.snapshot_hour ASC, m.source_id, m.asset_id
`,
      [resolved.league, resolved.realm, window.since, window.until],
    ),
    client.query<ExchangePullRow>(
      `
SELECT
  e.source_id, e.league, e.realm, e.from_asset_id, e.to_asset_id,
  from_asset.display_name AS from_asset_name, to_asset.display_name AS to_asset_name,
  from_asset.category AS from_category, to_asset.category AS to_category,
  from_asset.subcategory AS from_subcategory, to_asset.subcategory AS to_subcategory,
  from_asset.icon_url AS from_icon_url, to_asset.icon_url AS to_icon_url,
  from_asset.metadata AS from_metadata, to_asset.metadata AS to_metadata,
  e.captured_at, e.rate, e.volume, e.stock, e.gold_cost, e.confidence, e.raw_json
FROM exchange_pairs_hourly e
LEFT JOIN assets from_asset ON from_asset.canonical_asset_id = e.from_canonical_asset_id
LEFT JOIN assets to_asset ON to_asset.canonical_asset_id = e.to_canonical_asset_id
WHERE e.league = $1 AND e.realm = $2 AND e.snapshot_hour >= $3::timestamptz AND e.snapshot_hour <= $4::timestamptz
ORDER BY e.snapshot_hour ASC, e.source_id, e.from_asset_id, e.to_asset_id
`,
      [resolved.league, resolved.realm, window.since, window.until],
    ),
    client.query<SourceHealthPullRow>(
      `
SELECT DISTINCT ON (source_id)
  source_id, status, checked_at, last_success_at, last_failure_at, freshness_minutes,
  rate_limit_policy, sample_item_count, endpoint, error_message
FROM source_health
WHERE checked_at <= $1::timestamptz
ORDER BY source_id, checked_at DESC
`,
      [window.auxUntil],
    ),
    client.query<RawSamplePullRow>(
      `
SELECT source_id, captured_at, endpoint, status_code, excerpt
FROM raw_samples
WHERE captured_at >= $1::timestamptz AND captured_at <= $2::timestamptz
ORDER BY captured_at DESC, source_id
LIMIT $3
`,
      [window.since, window.auxUntil, rawSampleLimit],
    ),
    client.query<ItemHistoryPullRow>(
      `
SELECT source_id, league, realm, asset_id, snapshot_hour, price_ex, quantity, raw_json
FROM item_history_hourly
WHERE league = $1 AND realm = $2 AND snapshot_hour >= $3::timestamptz AND snapshot_hour <= $4::timestamptz
ORDER BY snapshot_hour ASC, source_id, asset_id
`,
      [resolved.league, resolved.realm, window.since, window.auxUntil],
    ),
  ]);

  const marketSnapshots = attachHistoryToSnapshots(snapshots.rows.map(snapshotFromRow), itemHistory.rows);
  const state: MarketState = {
    refreshedAt: latestCapturedAt(marketSnapshots, window.latestOnly ? window.auxUntil : window.until),
    league: resolved.league,
    realm: resolved.realm,
    sourceHealth: sourceHealth.rows.map(sourceHealthFromRow),
    snapshots: marketSnapshots,
    exchangeEdges: exchangeEdges.rows.map(exchangeEdgeFromRow),
    recipes: buildRecipeRulesFromSnapshots(marketSnapshots),
    rawSamples: rawSamples.rows.map(rawSampleFromRow),
    notes: [
      `Pulled from Postgres warehouse for ${resolved.league}/${resolved.realm}.`,
      window.latestOnly ? `Pulled latest snapshot hour ${window.since}.` : `Pulled snapshot window ${window.since} to ${window.until}.`,
    ],
  };

  if (state.snapshots.length === 0) {
    throw new Error(`Remote warehouse returned no market snapshots for ${resolved.league}/${resolved.realm}.`);
  }

  return state;
}

export async function pullMarketStateFromPostgres(options: PullMarketStateOptions = {}): Promise<MarketState> {
  return withPgClient((client) => pullMarketStateWithClient(client, options), options.databaseTarget ?? "remote");
}
