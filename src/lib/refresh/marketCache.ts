import { hasDatabaseUrl } from "@/lib/db/client";
import { persistMarketStateToPostgres, type PersistMarketStateResult, type PersistMode } from "@/lib/db/postgresStore";
import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { refreshMarketData } from "@/lib/sources";
import {
  loadLatestStrategies,
  loadMarketState,
  saveLatestBacktest,
  saveLatestStrategies,
  saveMarketState,
} from "@/lib/storage";
import type { BacktestResult, MarketState, Realm, Strategy } from "@/lib/types";
import { DEFAULT_LEAGUE, DEFAULT_REALM } from "@/lib/types";

export const DEFAULT_REFRESH_COOLDOWN_MINUTES = 60;

export type PostgresPersistenceMode = "auto" | "required" | "disabled";

type RefreshMarketCacheOptions = {
  force?: boolean;
  maxAgeMinutes?: number;
  league?: string;
  realm?: Realm;
  allowFixtureFallback?: boolean;
  includeBacktest?: boolean;
  postgresPersistence?: PostgresPersistenceMode;
  postgresPersistMode?: PersistMode;
};

export type RefreshPersistenceResult = {
  postgresEnabled: boolean;
  postgresPersisted: boolean;
  postgresRequired: boolean;
  runId?: string;
  rows?: Omit<PersistMarketStateResult, "runId">;
};

export type RefreshMarketCacheResult = {
  state: MarketState;
  strategies: Strategy[];
  backtest?: BacktestResult;
  refreshed: boolean;
  cacheStatus: "fresh" | "refreshed";
  ageMinutes: number | null;
  maxAgeMinutes: number;
  persistence: RefreshPersistenceResult;
};

let inFlightRefresh: Promise<RefreshMarketCacheResult> | null = null;

export function marketStateAgeMinutes(state: Pick<MarketState, "refreshedAt">, now = new Date()): number | null {
  const refreshedAt = new Date(state.refreshedAt).getTime();
  if (!Number.isFinite(refreshedAt)) {
    return null;
  }
  return Math.max(0, Math.round((now.getTime() - refreshedAt) / 60000));
}

export function isMarketStateFresh(
  state: Pick<MarketState, "refreshedAt">,
  maxAgeMinutes = DEFAULT_REFRESH_COOLDOWN_MINUTES,
  now = new Date(),
): boolean {
  const ageMinutes = marketStateAgeMinutes(state, now);
  return ageMinutes !== null && ageMinutes < maxAgeMinutes;
}

export function shouldPersistMarketStateToPostgres(
  mode: PostgresPersistenceMode = "auto",
  databaseConfigured = hasDatabaseUrl(),
): boolean {
  if (mode === "disabled") {
    return false;
  }
  if (mode === "required") {
    return true;
  }
  return databaseConfigured || process.env.POE2ARB_STORAGE === "postgres";
}

function skippedPersistenceResult(mode: PostgresPersistenceMode = "auto"): RefreshPersistenceResult {
  return {
    postgresEnabled: false,
    postgresPersisted: false,
    postgresRequired: mode === "required",
  };
}

async function persistIfConfigured(
  state: MarketState,
  options: Pick<RefreshMarketCacheOptions, "postgresPersistence" | "postgresPersistMode">,
): Promise<RefreshPersistenceResult> {
  const postgresPersistence = options.postgresPersistence ?? "auto";
  if (!shouldPersistMarketStateToPostgres(postgresPersistence)) {
    if (postgresPersistence === "required") {
      await persistMarketStateToPostgres(state, options.postgresPersistMode ?? "manual");
    }
    return skippedPersistenceResult(postgresPersistence);
  }

  const result = await persistMarketStateToPostgres(state, options.postgresPersistMode ?? "manual");
  return {
    postgresEnabled: true,
    postgresPersisted: true,
    postgresRequired: postgresPersistence === "required",
    runId: result.runId,
    rows: {
      assets: result.assets,
      marketSnapshots: result.marketSnapshots,
      exchangePairs: result.exchangePairs,
      itemHistory: result.itemHistory,
      dailyMarketStats: result.dailyMarketStats,
      rawSamples: result.rawSamples,
      sourceHealth: result.sourceHealth,
      rowsInserted: result.rowsInserted,
      rowsUpdated: result.rowsUpdated,
      rowsSkipped: result.rowsSkipped,
    },
  };
}

async function loadExistingMarketState(): Promise<MarketState | null> {
  try {
    return await loadMarketState(false);
  } catch {
    return null;
  }
}

export async function refreshMarketCache(options: RefreshMarketCacheOptions = {}): Promise<RefreshMarketCacheResult> {
  const league = options.league ?? DEFAULT_LEAGUE;
  const realm = options.realm ?? DEFAULT_REALM;
  const maxAgeMinutes = options.maxAgeMinutes ?? DEFAULT_REFRESH_COOLDOWN_MINUTES;
  const existingState = await loadExistingMarketState();

  if (
    existingState &&
    !options.force &&
    existingState.league === league &&
    existingState.realm === realm &&
    isMarketStateFresh(existingState, maxAgeMinutes)
  ) {
    const strategies = (await loadLatestStrategies()) ?? runDryRun(existingState, { top: 20, minRoi: 0.03, minLiquidity: 10 }).strategies;
    const persistence = await persistIfConfigured(existingState, options);
    return {
      state: existingState,
      strategies,
      refreshed: false,
      cacheStatus: "fresh",
      ageMinutes: marketStateAgeMinutes(existingState),
      maxAgeMinutes,
      persistence,
    };
  }

  if (inFlightRefresh && !options.force) {
    return inFlightRefresh;
  }

  const refreshPromise = refreshStaleMarketCache({ ...options, league, realm, maxAgeMinutes });
  inFlightRefresh = refreshPromise;
  try {
    return await refreshPromise;
  } finally {
    if (inFlightRefresh === refreshPromise) {
      inFlightRefresh = null;
    }
  }
}

async function refreshStaleMarketCache(
  options: RefreshMarketCacheOptions & { league: string; realm: Realm; maxAgeMinutes: number },
): Promise<RefreshMarketCacheResult> {
  const state = await refreshMarketData({
    league: options.league,
    realm: options.realm,
    allowFixtureFallback: options.allowFixtureFallback,
  });
  await saveMarketState(state);
  const persistence = await persistIfConfigured(state, options);

  const dryRun = runDryRun(state, { top: 20, minRoi: 0.03, minLiquidity: 10 });
  await saveLatestStrategies(dryRun.strategies);

  let backtest: BacktestResult | undefined;
  if (options.includeBacktest) {
    backtest = runBacktest({ league: state.league });
    await saveLatestBacktest(backtest);
  }

  return {
    state,
    strategies: dryRun.strategies,
    backtest,
    refreshed: true,
    cacheStatus: "refreshed",
    ageMinutes: 0,
    maxAgeMinutes: options.maxAgeMinutes,
    persistence,
  };
}
