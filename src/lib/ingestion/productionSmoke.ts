import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import {
  vercelDeploymentBlockerActionItem,
  vercelDeploymentBlockerFromText,
} from "@/lib/ingestion/deploymentHttpStatus";

export type ProductionSmokeEndpoint = {
  id:
    | "home"
    | "dashboard_page"
    | "scanner_page"
    | "market_page"
    | "market_asset_page"
    | "quant_page"
    | "backtest_page"
    | "sources_page"
    | "sources"
    | "sources_markdown"
    | "sources_csv"
    | "ingestion"
    | "ingestion_markdown"
    | "ingestion_csv"
    | "market"
    | "market_markdown"
    | "market_csv"
    | "strategies"
    | "strategies_markdown"
    | "strategies_csv"
    | "backtest_history"
    | "backtest_history_markdown"
    | "backtest_history_csv"
    | "backtest"
    | "backtest_markdown"
    | "backtest_csv"
    | "quant_signals"
    | "quant_signals_markdown"
    | "quant_signals_csv"
    | "quant_backtest"
    | "quant_backtest_markdown"
    | "quant_backtest_csv"
    | "strategy_benchmark"
    | "strategy_benchmark_markdown"
    | "strategy_benchmark_csv"
    | "strategy_detail"
    | "strategy_detail_markdown"
    | "strategy_detail_csv"
    | "market_asset"
    | "market_asset_markdown"
    | "market_asset_csv"
    | "market_asset_history"
    | "market_asset_history_markdown"
    | "market_asset_history_csv"
    | "refresh_unauthorized"
    | "cron_unauthorized";
  method: "GET" | "POST";
  path: string;
  expectedStatus: number;
  status: number | null;
  ok: boolean;
  durationMs: number;
  contentType?: string;
  errorMessage?: string;
  bodyPreview?: string;
};

type EndpointProbe = Pick<ProductionSmokeEndpoint, "id" | "method" | "path" | "expectedStatus"> & {
  expectedContentType?: string;
  bodyIncludes?: string | readonly string[];
};

export type ProductionIngestionEvidence = {
  cacheStatus: string | null;
  cacheAgeMinutes: number | null;
  refreshedAt: string | null;
  marketSnapshots: number | null;
  exchangePairs: number | null;
  rawSamples: number | null;
  latestStrategies: number | null;
  backtestAvailable: boolean | null;
  databaseConfigured: boolean | null;
  databaseConnected: boolean | null;
  migrationsPending: number | null;
  cronProtected: boolean | null;
  cronProductionReady: boolean | null;
  cronMissingRequirements: string[];
  remoteSyncStatus: string | null;
  localSyncStatus: string | null;
  sourceStatuses: Record<string, string>;
  actionItems: string[];
};

export type ProductionSmokeReport = {
  generatedAt: string;
  baseUrl: string;
  ok: boolean;
  endpointOk: boolean;
  phase1Ready: boolean;
  endpoints: ProductionSmokeEndpoint[];
  ingestion: ProductionIngestionEvidence | null;
  phase1Blockers: string[];
  notes: string[];
};

export type ProductionCacheRefreshReport = {
  generatedAt: string;
  baseUrl: string;
  path: CacheRefreshPath;
  ok: boolean;
  status: number | null;
  durationMs: number;
  contentType?: string;
  bodyPreview?: string;
  errorMessage?: string;
};

export type CacheRefreshPersistMode = "disabled" | "required";

type InternalEndpoint = ProductionSmokeEndpoint & {
  body?: string;
};

type ProductionSmokeOptions = {
  baseUrl: string;
  timeoutMs?: number;
  generatedAt?: string;
  proxyUrl?: string;
  retryCount?: number;
  retryDelayMs?: number;
  concurrency?: number;
  fetcher?: FetchLike;
};

type ProductionCacheRefreshOptions = {
  baseUrl: string;
  secret: string;
  persist?: CacheRefreshPersistMode;
  timeoutMs?: number;
  generatedAt?: string;
  proxyUrl?: string;
  fetcher?: FetchLike;
};

type SmokeResponse = {
  status: number;
  headers: {
    get(name: string): string | null;
  };
  text(): Promise<string>;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<SmokeResponse>;
type UndiciRequestInit = NonNullable<Parameters<typeof undiciFetch>[1]> & {
  dispatcher?: Dispatcher;
};

type ProductionSmokeCsvRow = {
  rowType: string;
  section: string;
  name: string;
  value?: unknown;
  status?: unknown;
  method?: unknown;
  path?: unknown;
  expectedStatus?: unknown;
  actualStatus?: unknown;
  contentType?: unknown;
  durationMs?: unknown;
  actionItems?: string[];
  notes?: string[];
  error?: unknown;
  bodyPreview?: unknown;
};

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_RETRY_COUNT = 2;
const DEFAULT_RETRY_DELAY_MS = 750;
const DEFAULT_CONCURRENCY = 2;
const MAX_RETRY_COUNT = 5;
const MAX_RETRY_DELAY_MS = 10_000;
const MAX_CONCURRENCY = 8;
const BODY_PREVIEW_LIMIT = 180;
type CacheRefreshPath = `/api/cron/refresh?force=1&persist=${CacheRefreshPersistMode}`;
const PRODUCTION_SMOKE_MANUAL_BOUNDARY = "deployment smoke evidence only; does not deploy, trade, click, order, or send game input";

function cacheRefreshPath(persist: CacheRefreshPersistMode = "disabled"): CacheRefreshPath {
  return `/api/cron/refresh?force=1&persist=${persist}`;
}

const ENDPOINTS: EndpointProbe[] = [
  {
    id: "home",
    method: "GET",
    path: "/",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["POT", "Ingestion operations", "Top manual strategy candidates"],
  },
  {
    id: "dashboard_page",
    method: "GET",
    path: "/dashboard",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["Ingestion operations", "Long-term quant", "Top manual strategy candidates"],
  },
  {
    id: "scanner_page",
    method: "GET",
    path: "/scanner",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["current candidates", "best net ROI", "retained graph edges"],
  },
  {
    id: "market_page",
    method: "GET",
    path: "/market",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["Market browser", "tracked assets", "price unit"],
  },
  {
    id: "quant_page",
    method: "GET",
    path: "/quant",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["Quant signals", "Signal replay", "Explainable signals"],
  },
  {
    id: "backtest_page",
    method: "GET",
    path: "/backtest",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["Warehouse evidence", "Quant signal replay", "Recent evaluated trades"],
  },
  {
    id: "sources_page",
    method: "GET",
    path: "/sources",
    expectedStatus: 200,
    expectedContentType: "text/html",
    bodyIncludes: ["Sources and ingestion", "Local cache audit", "Raw samples"],
  },
  {
    id: "sources",
    method: "GET",
    path: "/api/sources",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"sourceId\"",
  },
  {
    id: "sources_markdown",
    method: "GET",
    path: "/api/sources?format=markdown",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Source Health",
  },
  {
    id: "sources_csv",
    method: "GET",
    path: "/api/sources?format=csv",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "source_id",
  },
  {
    id: "ingestion",
    method: "GET",
    path: "/api/ingestion",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"cache\"",
  },
  {
    id: "ingestion_markdown",
    method: "GET",
    path: "/api/ingestion?format=markdown",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Ingestion Status",
  },
  {
    id: "ingestion_csv",
    method: "GET",
    path: "/api/ingestion?format=csv",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: ["cache_freshness", "commands"],
  },
  {
    id: "market",
    method: "GET",
    path: "/api/market",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"assets\"",
  },
  {
    id: "market_markdown",
    method: "GET",
    path: "/api/market?format=markdown",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Market Assets",
  },
  {
    id: "market_csv",
    method: "GET",
    path: "/api/market?format=csv",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "asset_key",
  },
  {
    id: "strategies",
    method: "GET",
    path: "/api/strategies?top=5",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"strategies\"",
  },
  {
    id: "strategies_markdown",
    method: "GET",
    path: "/api/strategies?format=markdown&top=5",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Strategy Scan",
  },
  {
    id: "strategies_csv",
    method: "GET",
    path: "/api/strategies?format=csv&top=5",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "net_roi",
  },
  {
    id: "backtest",
    method: "GET",
    path: "/api/backtest",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"trades\"",
  },
  {
    id: "backtest_markdown",
    method: "GET",
    path: "/api/backtest?format=markdown",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Backtest Summary",
  },
  {
    id: "backtest_csv",
    method: "GET",
    path: "/api/backtest?format=csv",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "row_type",
  },
  {
    id: "backtest_history",
    method: "GET",
    path: "/api/backtest/history",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"runs\"",
  },
  {
    id: "backtest_history_markdown",
    method: "GET",
    path: "/api/backtest/history?format=markdown",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Backtest Run History",
  },
  {
    id: "backtest_history_csv",
    method: "GET",
    path: "/api/backtest/history?format=csv",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "run_id",
  },
  {
    id: "quant_signals",
    method: "GET",
    path: "/api/quant?top=50",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"signals\"",
  },
  {
    id: "quant_signals_markdown",
    method: "GET",
    path: "/api/quant?format=markdown&top=50",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Quant Signals",
  },
  {
    id: "quant_signals_csv",
    method: "GET",
    path: "/api/quant?format=csv&top=50",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "asset_key",
  },
  {
    id: "quant_backtest",
    method: "GET",
    path: "/api/quant/backtest?top=20&maxWindows=4",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"trades\"",
  },
  {
    id: "quant_backtest_markdown",
    method: "GET",
    path: "/api/quant/backtest?format=markdown&top=20&maxWindows=4",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Quant Signal Backtest",
  },
  {
    id: "quant_backtest_csv",
    method: "GET",
    path: "/api/quant/backtest?format=csv&top=20&maxWindows=4",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "direction_adjusted_return",
  },
  {
    id: "strategy_benchmark",
    method: "GET",
    path: "/api/strategies/benchmark?backtest=false&top=50",
    expectedStatus: 200,
    expectedContentType: "application/json",
    bodyIncludes: "\"report\"",
  },
  {
    id: "strategy_benchmark_markdown",
    method: "GET",
    path: "/api/strategies/benchmark?format=markdown&backtest=false&top=50",
    expectedStatus: 200,
    expectedContentType: "text/markdown",
    bodyIncludes: "# Strategy Benchmark",
  },
  {
    id: "strategy_benchmark_csv",
    method: "GET",
    path: "/api/strategies/benchmark?format=csv&backtest=false&top=50",
    expectedStatus: 200,
    expectedContentType: "text/csv",
    bodyIncludes: "promotion_gate_failures",
  },
  { id: "refresh_unauthorized", method: "POST", path: "/api/refresh", expectedStatus: 401 },
  { id: "cron_unauthorized", method: "GET", path: "/api/cron/refresh", expectedStatus: 401 },
];

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

function bodyPreview(text: string): string | undefined {
  return text ? text.slice(0, BODY_PREVIEW_LIMIT) : undefined;
}

function bodyMarkers(endpoint: EndpointProbe): readonly string[] {
  const markers = endpoint.bodyIncludes;
  if (!markers) {
    return [];
  }
  return typeof markers === "string" ? [markers] : markers;
}

function quotedList(items: readonly string[]): string {
  return items.map((item) => `"${item}"`).join(", ");
}

function endpointFailureMessage(
  endpoint: EndpointProbe,
  status: number,
  contentType: string | undefined,
  missingMarkers: readonly string[],
): string | undefined {
  const failures = [
    status !== endpoint.expectedStatus ? `Expected HTTP ${endpoint.expectedStatus}, received ${status}.` : null,
    endpoint.expectedContentType && contentType?.includes(endpoint.expectedContentType) !== true
      ? `Expected content-type containing "${endpoint.expectedContentType}", received "${contentType ?? "none"}".`
      : null,
    missingMarkers.length ? `Missing body marker(s): ${quotedList(missingMarkers)}.` : null,
  ].filter((failure): failure is string => failure !== null);
  return failures.length ? failures.join(" ") : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function objectProp(parent: Record<string, unknown> | null, key: string): Record<string, unknown> | null {
  return parent ? asRecord(parent[key]) : null;
}

function stringProp(parent: Record<string, unknown> | null, key: string): string | null {
  const value = parent?.[key];
  return typeof value === "string" ? value : null;
}

function numberProp(parent: Record<string, unknown> | null, key: string): number | null {
  const value = parent?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function booleanProp(parent: Record<string, unknown> | null, key: string): boolean | null {
  const value = parent?.[key];
  return typeof value === "boolean" ? value : null;
}

function stringArrayProp(parent: Record<string, unknown> | null, key: string): string[] {
  const value = parent?.[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function recordOfStrings(parent: Record<string, unknown> | null, key: string): Record<string, string> {
  const value = objectProp(parent, key);
  if (!value) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function firstMarketAssetKey(value: unknown): string | null {
  const root = asRecord(value);
  const assets = root?.assets;
  if (!Array.isArray(assets)) {
    return null;
  }
  for (const asset of assets) {
    const key = stringProp(asRecord(asset), "assetKey");
    if (key) {
      return key;
    }
  }
  return null;
}

function firstStrategyId(value: unknown): string | null {
  const root = asRecord(value);
  const strategies = root?.strategies;
  if (!Array.isArray(strategies)) {
    return null;
  }
  for (const strategy of strategies) {
    const id = stringProp(asRecord(strategy), "id");
    if (id) {
      return id;
    }
  }
  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetcher: FetchLike,
): Promise<SmokeResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function probeEndpoint(
  baseUrl: string,
  endpoint: EndpointProbe,
  timeoutMs: number,
  fetcher: FetchLike,
): Promise<InternalEndpoint> {
  const startedAt = Date.now();
  const url = `${baseUrl}${endpoint.path}`;
  try {
    const response = await fetchWithTimeout(url, { method: endpoint.method }, timeoutMs, fetcher);
    const body = await response.text();
    const status = response.status;
    const contentType = response.headers.get("content-type") ?? undefined;
    const contentTypeOk = endpoint.expectedContentType ? contentType?.includes(endpoint.expectedContentType) === true : true;
    const missingMarkers = bodyMarkers(endpoint).filter((marker) => !body.includes(marker));
    const bodyOk = missingMarkers.length === 0;
    const ok = status === endpoint.expectedStatus && contentTypeOk && bodyOk;
    return {
      id: endpoint.id,
      method: endpoint.method,
      path: endpoint.path,
      expectedStatus: endpoint.expectedStatus,
      status,
      ok,
      durationMs: Date.now() - startedAt,
      contentType,
      errorMessage: ok ? undefined : endpointFailureMessage(endpoint, status, contentType, missingMarkers),
      bodyPreview: !ok || status >= 400 ? bodyPreview(body) : undefined,
      body,
    };
  } catch (error) {
    return {
      ...endpoint,
      status: null,
      ok: false,
      durationMs: Date.now() - startedAt,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeEndpointWithRetry(
  baseUrl: string,
  endpoint: EndpointProbe,
  timeoutMs: number,
  fetcher: FetchLike,
  retryCount: number,
  retryDelayMs: number,
): Promise<InternalEndpoint> {
  let result = await probeEndpoint(baseUrl, endpoint, timeoutMs, fetcher);
  for (let attempt = 0; attempt < retryCount && !result.ok; attempt += 1) {
    await wait(retryDelayMs);
    result = await probeEndpoint(baseUrl, endpoint, timeoutMs, fetcher);
  }
  return result;
}

async function mapWithConcurrency<T, U>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<U>,
): Promise<U[]> {
  const results = new Array<U>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, items.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index]);
    }
  }));

  return results;
}

function normalizedConcurrency(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_CONCURRENCY;
  }
  return Math.min(MAX_CONCURRENCY, Math.max(1, Math.floor(value)));
}

function normalizedRetryCount(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_RETRY_COUNT;
  }
  return Math.min(MAX_RETRY_COUNT, Math.max(0, Math.floor(value)));
}

function normalizedRetryDelayMs(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_RETRY_DELAY_MS;
  }
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(0, Math.floor(value)));
}

function missingMarketAssetEndpoint(id: "market_asset" | "market_asset_markdown" | "market_asset_csv", path: string): InternalEndpoint {
  return {
    id,
    method: "GET",
    path,
    expectedStatus: 200,
    status: null,
    ok: false,
    durationMs: 0,
    errorMessage: "No assetKey was available in /api/market response.",
  };
}

function missingMarketAssetPageEndpoint(path: string): InternalEndpoint {
  return {
    id: "market_asset_page",
    method: "GET",
    path,
    expectedStatus: 200,
    status: null,
    ok: false,
    durationMs: 0,
    errorMessage: "No assetKey was available in /api/market response.",
  };
}

function missingMarketAssetHistoryEndpoint(
  id: "market_asset_history" | "market_asset_history_markdown" | "market_asset_history_csv",
  path: string,
): InternalEndpoint {
  return {
    id,
    method: "GET",
    path,
    expectedStatus: 200,
    status: null,
    ok: false,
    durationMs: 0,
    errorMessage: "No assetKey was available in /api/market response.",
  };
}

function missingStrategyEndpoint(
  id: "strategy_detail" | "strategy_detail_markdown" | "strategy_detail_csv",
  path: string,
): InternalEndpoint {
  return {
    id,
    method: "GET",
    path,
    expectedStatus: 200,
    status: null,
    ok: false,
    durationMs: 0,
    errorMessage: "No strategy id was available in /api/strategies response.",
  };
}

async function probeMarketAssetEndpoints(
  baseUrl: string,
  marketEndpoint: InternalEndpoint | undefined,
  timeoutMs: number,
  fetcher: FetchLike,
  retryCount: number,
  retryDelayMs: number,
  concurrency: number,
): Promise<InternalEndpoint[]> {
  const assetKey = marketEndpoint?.body ? firstMarketAssetKey(parseJson(marketEndpoint.body)) : null;
  if (!assetKey) {
    return [
      missingMarketAssetPageEndpoint("/market/{assetKey}"),
      missingMarketAssetEndpoint("market_asset", "/api/market/{assetKey}"),
      missingMarketAssetEndpoint("market_asset_markdown", "/api/market/{assetKey}?format=markdown"),
      missingMarketAssetEndpoint("market_asset_csv", "/api/market/{assetKey}?format=csv"),
      missingMarketAssetHistoryEndpoint("market_asset_history", "/api/market/{assetKey}/history"),
      missingMarketAssetHistoryEndpoint("market_asset_history_markdown", "/api/market/{assetKey}/history?format=markdown"),
      missingMarketAssetHistoryEndpoint("market_asset_history_csv", "/api/market/{assetKey}/history?format=csv"),
    ];
  }

  const encodedAssetKey = encodeURIComponent(assetKey);
  const probes: EndpointProbe[] = [
    {
      id: "market_asset_page",
      method: "GET",
      path: `/market/${encodedAssetKey}`,
      expectedStatus: 200,
      expectedContentType: "text/html",
      bodyIncludes: ["Hourly price", "Daily OHLC", "Source comparison", "Quant signals", "Related strategies", "Raw source refs"],
    },
    {
      id: "market_asset",
      method: "GET",
      path: `/api/market/${encodedAssetKey}`,
      expectedStatus: 200,
      expectedContentType: "application/json",
      bodyIncludes: [
        "\"asset\"",
        "\"assetName\"",
        "\"category\"",
        "\"iconUrl\"",
        "\"priceEx\"",
        "\"priceDiv\"",
        "\"priceChaos\"",
        "\"volume24h\"",
        "\"history\"",
        "\"sourceComparisons\"",
        "\"relatedStrategies\"",
        "\"rawSourceRefs\"",
        "\"dailyOhlcHistory\"",
        "\"volumeHistory\"",
        "\"quantSignals\"",
      ],
    },
    {
      id: "market_asset_markdown",
      method: "GET",
      path: `/api/market/${encodedAssetKey}?format=markdown`,
      expectedStatus: 200,
      expectedContentType: "text/markdown",
      bodyIncludes: "# Asset Research:",
    },
    {
      id: "market_asset_csv",
      method: "GET",
      path: `/api/market/${encodedAssetKey}?format=csv`,
      expectedStatus: 200,
      expectedContentType: "text/csv",
      bodyIncludes: "asset_key",
    },
    {
      id: "market_asset_history",
      method: "GET",
      path: `/api/market/${encodedAssetKey}/history`,
      expectedStatus: 200,
      expectedContentType: "application/json",
      bodyIncludes: "\"hourly\"",
    },
    {
      id: "market_asset_history_markdown",
      method: "GET",
      path: `/api/market/${encodedAssetKey}/history?format=markdown`,
      expectedStatus: 200,
      expectedContentType: "text/markdown",
      bodyIncludes: "# Asset History:",
    },
    {
      id: "market_asset_history_csv",
      method: "GET",
      path: `/api/market/${encodedAssetKey}/history?format=csv`,
      expectedStatus: 200,
      expectedContentType: "text/csv",
      bodyIncludes: "row_type",
    },
  ];
  return mapWithConcurrency(
    probes,
    concurrency,
    (endpoint) => probeEndpointWithRetry(
      baseUrl,
      endpoint,
      timeoutMs,
      fetcher,
      retryCount,
      retryDelayMs,
    ),
  );
}

async function probeStrategyDetailEndpoints(
  baseUrl: string,
  strategiesEndpoint: InternalEndpoint | undefined,
  timeoutMs: number,
  fetcher: FetchLike,
  retryCount: number,
  retryDelayMs: number,
  concurrency: number,
): Promise<InternalEndpoint[]> {
  const strategyId = strategiesEndpoint?.body ? firstStrategyId(parseJson(strategiesEndpoint.body)) : null;
  if (!strategyId) {
    return [
      missingStrategyEndpoint("strategy_detail", "/api/strategies/{id}"),
      missingStrategyEndpoint("strategy_detail_markdown", "/api/strategies/{id}?format=markdown"),
      missingStrategyEndpoint("strategy_detail_csv", "/api/strategies/{id}?format=csv"),
    ];
  }

  const encodedStrategyId = encodeURIComponent(strategyId);
  const probes: EndpointProbe[] = [
    {
      id: "strategy_detail",
      method: "GET",
      path: `/api/strategies/${encodedStrategyId}`,
      expectedStatus: 200,
      expectedContentType: "application/json",
      bodyIncludes: "\"strategy\"",
    },
    {
      id: "strategy_detail_markdown",
      method: "GET",
      path: `/api/strategies/${encodedStrategyId}?format=markdown`,
      expectedStatus: 200,
      expectedContentType: "text/markdown",
      bodyIncludes: "# Strategy Detail:",
    },
    {
      id: "strategy_detail_csv",
      method: "GET",
      path: `/api/strategies/${encodedStrategyId}?format=csv`,
      expectedStatus: 200,
      expectedContentType: "text/csv",
      bodyIncludes: "strategy_id",
    },
  ];
  return mapWithConcurrency(
    probes,
    concurrency,
    (endpoint) => probeEndpointWithRetry(
      baseUrl,
      endpoint,
      timeoutMs,
      fetcher,
      retryCount,
      retryDelayMs,
    ),
  );
}

function extractIngestionEvidence(value: unknown): ProductionIngestionEvidence | null {
  const root = asRecord(value);
  if (!root) {
    return null;
  }
  const cache = objectProp(root, "cache");
  const cacheFreshness = objectProp(cache, "freshness");
  const cacheAudit = objectProp(cache, "audit");
  const strategies = objectProp(root, "strategies");
  const backtest = objectProp(root, "backtest");
  const database = objectProp(root, "database");
  const cron = objectProp(root, "cron");
  const sync = objectProp(root, "sync");
  const syncTargets = objectProp(root, "syncTargets");
  const localSync = objectProp(syncTargets, "local");
  const actionItems = [
    ...stringArrayProp(cacheFreshness, "actionItems"),
    ...stringArrayProp(cron, "actionItems"),
    ...stringArrayProp(sync, "actionItems"),
    ...stringArrayProp(localSync, "actionItems"),
  ];

  return {
    cacheStatus: stringProp(cacheFreshness, "status"),
    cacheAgeMinutes: numberProp(cache, "ageMinutes") ?? numberProp(cacheFreshness, "ageMinutes"),
    refreshedAt: stringProp(cacheAudit, "refreshedAt"),
    marketSnapshots: numberProp(cacheAudit, "marketSnapshots"),
    exchangePairs: numberProp(cacheAudit, "exchangePairs"),
    rawSamples: numberProp(cacheAudit, "rawSamples"),
    latestStrategies: numberProp(strategies, "latestCount"),
    backtestAvailable: booleanProp(backtest, "available"),
    databaseConfigured: booleanProp(database, "configured"),
    databaseConnected: booleanProp(database, "connected"),
    migrationsPending: numberProp(database, "migrationsPending"),
    cronProtected: booleanProp(cron, "protected"),
    cronProductionReady: booleanProp(cron, "productionReady"),
    cronMissingRequirements: stringArrayProp(cron, "missingRequirements"),
    remoteSyncStatus: stringProp(sync, "status"),
    localSyncStatus: stringProp(localSync, "status"),
    sourceStatuses: recordOfStrings(cacheAudit, "sourceStatuses"),
    actionItems: [...new Set(actionItems)],
  };
}

function deploymentBlockers(endpoints: InternalEndpoint[]): string[] {
  return [...new Set(endpoints.flatMap((endpoint) => {
    if (endpoint.status !== 402) {
      return [];
    }
    const blocker = vercelDeploymentBlockerFromText(endpoint.bodyPreview ?? endpoint.body);
    return blocker ? [blocker] : [];
  }))];
}

function phase1Blockers(ingestion: ProductionIngestionEvidence | null, endpoints: InternalEndpoint[] = []): string[] {
  const deploymentIssues = deploymentBlockers(endpoints);
  if (deploymentIssues.length) {
    return deploymentIssues;
  }
  if (!ingestion) {
    return ["production ingestion status unavailable"];
  }
  const blockers = [
    ingestion.cacheStatus && ingestion.cacheStatus !== "fresh" ? `production cache ${ingestion.cacheStatus}` : null,
    ingestion.databaseConfigured === false ? "DATABASE_URL" : null,
    ingestion.databaseConfigured === true && ingestion.databaseConnected === false ? "reachable database connection" : null,
    ingestion.remoteSyncStatus && ingestion.remoteSyncStatus !== "in_sync" ? `remote sync ${ingestion.remoteSyncStatus}` : null,
    ingestion.localSyncStatus && ingestion.localSyncStatus !== "in_sync" ? `local sync ${ingestion.localSyncStatus}` : null,
    ...ingestion.cronMissingRequirements,
  ].filter((item): item is string => item !== null);
  return [...new Set(blockers)];
}

function proxyUrlFromEnv(): string | undefined {
  return process.env.HTTPS_PROXY
    ?? process.env.https_proxy
    ?? process.env.HTTP_PROXY
    ?? process.env.http_proxy;
}

function smokeFetch(options: ProductionSmokeOptions): FetchLike {
  if (options.fetcher) {
    return options.fetcher;
  }
  const proxyUrl = options.proxyUrl ?? proxyUrlFromEnv();
  if (!proxyUrl) {
    return fetch;
  }
  const dispatcher = new ProxyAgent(proxyUrl);
  return async (input, init) => undiciFetch(input, {
    ...(init as UndiciRequestInit | undefined),
    dispatcher,
  } as UndiciRequestInit);
}

function toPublicEndpoint(endpoint: InternalEndpoint): ProductionSmokeEndpoint {
  return {
    id: endpoint.id,
    method: endpoint.method,
    path: endpoint.path,
    expectedStatus: endpoint.expectedStatus,
    status: endpoint.status,
    ok: endpoint.ok,
    durationMs: endpoint.durationMs,
    contentType: endpoint.contentType,
    errorMessage: endpoint.errorMessage,
    bodyPreview: endpoint.bodyPreview,
  };
}

export async function runProductionSmoke(options: ProductionSmokeOptions): Promise<ProductionSmokeReport> {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetcher = smokeFetch(options);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryCount = normalizedRetryCount(options.retryCount);
  const retryDelayMs = normalizedRetryDelayMs(options.retryDelayMs);
  const concurrency = normalizedConcurrency(options.concurrency);
  const endpoints = await mapWithConcurrency(
    ENDPOINTS,
    concurrency,
    (endpoint) => probeEndpointWithRetry(
      baseUrl,
      endpoint,
      timeoutMs,
      fetcher,
      retryCount,
      retryDelayMs,
    ),
  );
  const marketEndpoint = endpoints.find((endpoint) => endpoint.id === "market");
  const strategiesEndpoint = endpoints.find((endpoint) => endpoint.id === "strategies");
  const marketAssetEndpoints = await probeMarketAssetEndpoints(
    baseUrl,
    marketEndpoint,
    timeoutMs,
    fetcher,
    retryCount,
    retryDelayMs,
    concurrency,
  );
  const strategyDetailEndpoints = await probeStrategyDetailEndpoints(
    baseUrl,
    strategiesEndpoint,
    timeoutMs,
    fetcher,
    retryCount,
    retryDelayMs,
    concurrency,
  );
  const allEndpoints = [...endpoints, ...marketAssetEndpoints, ...strategyDetailEndpoints];
  const ingestionEndpoint = allEndpoints.find((endpoint) => endpoint.id === "ingestion");
  const ingestion = ingestionEndpoint?.body ? extractIngestionEvidence(parseJson(ingestionEndpoint.body)) : null;
  const endpointOk = allEndpoints.every((endpoint) => endpoint.ok);
  const blockers = phase1Blockers(ingestion, allEndpoints);
  const publicEndpoints = allEndpoints.map(toPublicEndpoint);
  const deploymentBlocker = deploymentBlockers(allEndpoints)[0];

  return {
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    baseUrl,
    ok: endpointOk,
    endpointOk,
    phase1Ready: endpointOk && blockers.length === 0,
    endpoints: publicEndpoints,
    ingestion,
    phase1Blockers: blockers,
    notes: [
      "This smoke check is read-only and does not send refresh credentials.",
      "401 on refresh endpoints proves unauthorized callers cannot trigger production refresh.",
      "Phase 1 readiness still requires the ingestion endpoint to report a connected warehouse and in-sync remote audit.",
      deploymentBlocker ? vercelDeploymentBlockerActionItem(deploymentBlocker) : null,
    ].filter((note): note is string => note !== null),
  };
}

export async function runProductionCacheRefresh(options: ProductionCacheRefreshOptions): Promise<ProductionCacheRefreshReport> {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const secret = options.secret.trim();
  const path = cacheRefreshPath(options.persist);
  if (!secret) {
    return {
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      baseUrl,
      path,
      ok: false,
      status: null,
      durationMs: 0,
      errorMessage: "CRON_SECRET or POE2ARB_REFRESH_SECRET is required for --refresh-cache.",
    };
  }

  const startedAt = Date.now();
  const fetcher = smokeFetch(options);
  try {
    const response = await fetchWithTimeout(
      `${baseUrl}${path}`,
      {
        method: "GET",
        headers: {
          authorization: `Bearer ${secret}`,
        },
      },
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      fetcher,
    );
    const body = await response.text();
    const status = response.status;
    const ok = status >= 200 && status < 300;
    return {
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      baseUrl,
      path,
      ok,
      status,
      durationMs: Date.now() - startedAt,
      contentType: response.headers.get("content-type") ?? undefined,
      bodyPreview: bodyPreview(body),
      errorMessage: ok ? undefined : `Production cache refresh failed with HTTP ${status}.`,
    };
  } catch (error) {
    return {
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      baseUrl,
      path,
      ok: false,
      status: null,
      durationMs: Date.now() - startedAt,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

function yesNo(value: boolean | null): string {
  return value === null ? "unknown" : value ? "yes" : "no";
}

function smokeCsvText(value: unknown): string {
  const text = String(value ?? "");
  const withoutUrls = text.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  const withoutBearer = withoutUrls.replace(/Bearer\s+[^\s;,]+/gi, "Bearer [redacted]");
  return withoutBearer.replace(/((?:authorization|password|credential|secret|token)[\w-]*\s*[=:]\s*)[^\s;,]+/gi, "$1[redacted]");
}

function smokeCsvCell(value: unknown): string {
  const text = smokeCsvText(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function smokeCsvList(values: string[]): string {
  return values.map(smokeCsvText).join("; ");
}

function smokeCsvRow(row: ProductionSmokeCsvRow): unknown[] {
  return [
    row.rowType,
    row.section,
    row.name,
    row.value ?? "",
    row.status ?? "",
    row.method ?? "",
    row.path ?? "",
    row.expectedStatus ?? "",
    row.actualStatus ?? "",
    row.contentType ?? "",
    row.durationMs ?? "",
    smokeCsvList(row.actionItems ?? []),
    smokeCsvList(row.notes ?? []),
    row.error ?? "",
    row.bodyPreview ?? "",
    PRODUCTION_SMOKE_MANUAL_BOUNDARY,
  ];
}

function smokeCsvRows(rows: ProductionSmokeCsvRow[], includeHeader: boolean): string {
  const header = [
    "row_type",
    "section",
    "name",
    "value",
    "status",
    "method",
    "path",
    "expected_status",
    "actual_status",
    "content_type",
    "duration_ms",
    "action_items",
    "notes",
    "error",
    "body_preview",
    "manual_boundary",
  ];
  const csvRows = rows.map(smokeCsvRow);
  return [includeHeader ? header : null, ...csvRows]
    .filter((row): row is unknown[] => row !== null)
    .map((row) => row.map(smokeCsvCell).join(","))
    .join("\n");
}

export function productionCacheRefreshMarkdown(report: ProductionCacheRefreshReport): string {
  return [
    "# Production Cache Refresh",
    "",
    `- generated at: ${report.generatedAt}`,
    `- url: ${report.baseUrl}`,
    `- path: ${report.path}`,
    `- cache refresh ok: ${report.ok ? "yes" : "no"}`,
    `- status: ${report.status ?? "not sent"}`,
    `- content type: ${report.contentType ?? "n/a"}`,
    `- duration ms: ${report.durationMs}`,
    report.errorMessage ? `- error: ${report.errorMessage}` : null,
    report.bodyPreview ? `- body preview: ${report.bodyPreview}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function productionCacheRefreshCsv(report: ProductionCacheRefreshReport, includeHeader = true): string {
  return smokeCsvRows([
    {
      rowType: "cache_refresh",
      section: "summary",
      name: "generated_at",
      value: report.generatedAt,
      status: report.ok ? "pass" : "fail",
    },
    {
      rowType: "cache_refresh",
      section: "summary",
      name: "base_url",
      value: report.baseUrl,
      status: report.ok ? "pass" : "fail",
    },
    {
      rowType: "cache_refresh",
      section: "request",
      name: "refresh",
      value: report.ok ? "sent" : "not_sent",
      status: report.ok ? "pass" : "fail",
      method: "GET",
      path: report.path,
      actualStatus: report.status ?? "",
      contentType: report.contentType ?? "",
      durationMs: report.durationMs,
      error: report.errorMessage ?? "",
      bodyPreview: report.bodyPreview ?? "",
    },
  ], includeHeader);
}

export function productionSmokeMarkdown(report: ProductionSmokeReport): string {
  const endpointRows = report.endpoints.map((endpoint) =>
    `| ${endpoint.method} | ${endpoint.path} | ${endpoint.expectedStatus} | ${endpoint.status ?? "error"} | ${endpoint.ok ? "pass" : "fail"} | ${endpoint.contentType ?? "n/a"} | ${endpoint.durationMs} |`,
  );
  const endpointFailureLines = report.endpoints.flatMap((endpoint) => {
    if (endpoint.ok) {
      return [];
    }
    return [
      `### ${endpoint.method} ${endpoint.path}`,
      "",
      `- expected status: ${endpoint.expectedStatus}`,
      `- actual status: ${endpoint.status ?? "error"}`,
      `- content type: ${endpoint.contentType ?? "n/a"}`,
      endpoint.errorMessage ? `- error: ${endpoint.errorMessage}` : null,
      endpoint.bodyPreview ? `- body preview: ${endpoint.bodyPreview}` : null,
      "",
    ].filter((line): line is string => line !== null);
  });
  const sourceLines = report.ingestion
    ? Object.entries(report.ingestion.sourceStatuses).map(([sourceId, status]) => `- ${sourceId}: ${status}`)
    : [];
  return [
    "# Production Deployment Smoke",
    "",
    `- generated at: ${report.generatedAt}`,
    `- url: ${report.baseUrl}`,
    `- smoke ok: ${report.ok ? "yes" : "no"}`,
    `- phase 1 ready: ${report.phase1Ready ? "yes" : "no"}`,
    "",
    "## Endpoint Checks",
    "",
    "| method | path | expected | actual | result | content type | ms |",
    "|---|---|---:|---:|---|---|---:|",
    ...endpointRows,
    "",
    ...(endpointFailureLines.length ? [
      "## Endpoint Failure Details",
      "",
      ...endpointFailureLines,
    ] : []),
    "## Ingestion Evidence",
    "",
    report.ingestion ? `- cache status: ${report.ingestion.cacheStatus ?? "unknown"}` : "- ingestion status: unavailable",
    report.ingestion ? `- cache age minutes: ${report.ingestion.cacheAgeMinutes ?? "unknown"}` : null,
    report.ingestion ? `- refreshed at: ${report.ingestion.refreshedAt ?? "unknown"}` : null,
    report.ingestion ? `- market snapshots: ${report.ingestion.marketSnapshots ?? "unknown"}` : null,
    report.ingestion ? `- exchange pairs: ${report.ingestion.exchangePairs ?? "unknown"}` : null,
    report.ingestion ? `- raw samples: ${report.ingestion.rawSamples ?? "unknown"}` : null,
    report.ingestion ? `- latest strategies: ${report.ingestion.latestStrategies ?? "unknown"}` : null,
    report.ingestion ? `- backtest available: ${yesNo(report.ingestion.backtestAvailable)}` : null,
    report.ingestion ? `- database configured: ${yesNo(report.ingestion.databaseConfigured)}` : null,
    report.ingestion ? `- database connected: ${yesNo(report.ingestion.databaseConnected)}` : null,
    report.ingestion ? `- migrations pending: ${report.ingestion.migrationsPending ?? "unknown"}` : null,
    report.ingestion ? `- cron protected: ${yesNo(report.ingestion.cronProtected)}` : null,
    report.ingestion ? `- cron production ready: ${yesNo(report.ingestion.cronProductionReady)}` : null,
    report.ingestion ? `- remote sync status: ${report.ingestion.remoteSyncStatus ?? "unknown"}` : null,
    report.ingestion ? `- local sync status: ${report.ingestion.localSyncStatus ?? "unknown"}` : null,
    "",
    "## Source Status",
    ...(sourceLines.length ? sourceLines : ["- unavailable"]),
    "",
    "## Phase 1 Blockers",
    ...(report.phase1Blockers.length ? report.phase1Blockers.map((blocker) => `- ${blocker}`) : ["- none"]),
    "",
    "## Phase 1 Action Items",
    ...(report.ingestion?.actionItems.length ? report.ingestion.actionItems.map((item) => `- ${item}`) : ["- none"]),
    "",
    "## Notes",
    ...report.notes.map((note) => `- ${note}`),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function productionSmokeCsv(report: ProductionSmokeReport, includeHeader = true): string {
  const ingestionMetrics: Array<[string, unknown]> = report.ingestion
    ? [
      ["cache_status", report.ingestion.cacheStatus ?? "unknown"],
      ["cache_age_minutes", report.ingestion.cacheAgeMinutes ?? "unknown"],
      ["refreshed_at", report.ingestion.refreshedAt ?? "unknown"],
      ["market_snapshots", report.ingestion.marketSnapshots ?? "unknown"],
      ["exchange_pairs", report.ingestion.exchangePairs ?? "unknown"],
      ["raw_samples", report.ingestion.rawSamples ?? "unknown"],
      ["latest_strategies", report.ingestion.latestStrategies ?? "unknown"],
      ["backtest_available", yesNo(report.ingestion.backtestAvailable)],
      ["database_configured", yesNo(report.ingestion.databaseConfigured)],
      ["database_connected", yesNo(report.ingestion.databaseConnected)],
      ["migrations_pending", report.ingestion.migrationsPending ?? "unknown"],
      ["cron_protected", yesNo(report.ingestion.cronProtected)],
      ["cron_production_ready", yesNo(report.ingestion.cronProductionReady)],
      ["remote_sync_status", report.ingestion.remoteSyncStatus ?? "unknown"],
      ["local_sync_status", report.ingestion.localSyncStatus ?? "unknown"],
    ]
    : [];
  const ingestionRows: ProductionSmokeCsvRow[] = report.ingestion
    ? ingestionMetrics.map(([name, value]) => ({
      rowType: "ingestion",
      section: "production",
      name,
      value,
      status: report.phase1Ready ? "pass" : "blocked",
      actionItems: report.ingestion?.actionItems ?? [],
    }))
    : [{
      rowType: "ingestion",
      section: "production",
      name: "status",
      value: "unavailable",
      status: "blocked",
    }];
  const sourceRows: ProductionSmokeCsvRow[] = report.ingestion
    ? Object.entries(report.ingestion.sourceStatuses).map(([sourceId, status]) => ({
      rowType: "source",
      section: "source_status",
      name: sourceId,
      value: status,
      status,
    }))
    : [];
  const rows: ProductionSmokeCsvRow[] = [
    {
      rowType: "summary",
      section: "smoke",
      name: "generated_at",
      value: report.generatedAt,
      status: report.ok ? "pass" : "fail",
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "smoke",
      name: "base_url",
      value: report.baseUrl,
      status: report.ok ? "pass" : "fail",
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "smoke",
      name: "ok",
      value: report.ok,
      status: report.ok ? "pass" : "fail",
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "smoke",
      name: "endpoint_ok",
      value: report.endpointOk,
      status: report.endpointOk ? "pass" : "fail",
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "smoke",
      name: "phase1_ready",
      value: report.phase1Ready,
      status: report.phase1Ready ? "pass" : "blocked",
      actionItems: report.ingestion?.actionItems ?? [],
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "smoke",
      name: "endpoint_count",
      value: report.endpoints.length,
      status: report.endpointOk ? "pass" : "fail",
    },
    ...report.endpoints.map((endpoint) => ({
      rowType: "endpoint",
      section: "endpoint_checks",
      name: endpoint.id,
      value: endpoint.ok ? "pass" : "fail",
      status: endpoint.ok ? "pass" : "fail",
      method: endpoint.method,
      path: endpoint.path,
      expectedStatus: endpoint.expectedStatus,
      actualStatus: endpoint.status ?? "error",
      contentType: endpoint.contentType ?? "",
      durationMs: endpoint.durationMs,
      error: endpoint.errorMessage ?? "",
      bodyPreview: endpoint.bodyPreview ?? "",
    })),
    ...ingestionRows,
    ...sourceRows,
    ...report.phase1Blockers.map((blocker, index) => ({
      rowType: "blocker",
      section: "phase1",
      name: `blocker_${index + 1}`,
      value: blocker,
      status: "blocked",
      actionItems: report.ingestion?.actionItems ?? [],
    })),
    ...(report.ingestion?.actionItems ?? []).map((item, index) => ({
      rowType: "action_item",
      section: "phase1",
      name: `action_${index + 1}`,
      value: item,
      status: report.phase1Ready ? "pass" : "blocked",
    })),
    ...report.notes.map((note, index) => ({
      rowType: "note",
      section: "notes",
      name: `note_${index + 1}`,
      value: note,
      status: report.ok ? "pass" : "fail",
    })),
  ];
  return smokeCsvRows(rows, includeHeader);
}
