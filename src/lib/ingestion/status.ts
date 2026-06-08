import { auditLocalMarketState, compareLocalToDatabase, type LocalMarketAudit, type RemoteDataComparison } from "@/lib/db/audit";
import { getDatabaseStatus, type DatabaseStatus } from "@/lib/db/migrations";
import { marketStateAgeMinutes } from "@/lib/refresh/marketCache";
import { loadLatestBacktest, loadLatestStrategies, loadMarketState } from "@/lib/storage";
import type { BacktestResult, MarketState, Strategy } from "@/lib/types";

export type PublicDatabaseStatus = {
  configured: boolean;
  connected: boolean;
  migrationsApplied: number;
  migrationsPending: number;
  overview: DatabaseStatus["overview"];
  errorMessage?: string;
};

export type IngestionStatus = {
  ok: true;
  cache: {
    available: boolean;
    ageMinutes: number | null;
    audit: LocalMarketAudit | null;
  };
  strategies: {
    latestCount: number;
  };
  backtest: {
    available: boolean;
    tradeCount: number;
  };
  database: PublicDatabaseStatus;
  sync: RemoteDataComparison | null;
  manualOnly: true;
};

export function toPublicDatabaseStatus(status: DatabaseStatus): PublicDatabaseStatus {
  return {
    configured: status.configured,
    connected: status.connected,
    migrationsApplied: status.migrations.filter((migration) => migration.applied).length,
    migrationsPending: status.migrations.filter((migration) => !migration.applied).length,
    overview: status.overview,
    errorMessage: status.errorMessage ? "Database status unavailable." : undefined,
  };
}

function latestStrategyCount(strategies: Strategy[] | null): number {
  return strategies?.length ?? 0;
}

function backtestTradeCount(backtest: BacktestResult | null): number {
  return backtest?.trades.length ?? 0;
}

async function loadCacheState(): Promise<MarketState | null> {
  try {
    return await loadMarketState(false);
  } catch {
    return null;
  }
}

export async function getIngestionStatus(): Promise<IngestionStatus> {
  const [state, strategies, backtest, database] = await Promise.all([
    loadCacheState(),
    loadLatestStrategies(),
    loadLatestBacktest(),
    getDatabaseStatus(),
  ]);
  const cacheAudit = state ? auditLocalMarketState(state) : null;

  return {
    ok: true,
    cache: {
      available: state !== null,
      ageMinutes: state ? marketStateAgeMinutes(state) : null,
      audit: cacheAudit,
    },
    strategies: {
      latestCount: latestStrategyCount(strategies),
    },
    backtest: {
      available: backtest !== null,
      tradeCount: backtestTradeCount(backtest),
    },
    database: toPublicDatabaseStatus(database),
    sync: cacheAudit ? compareLocalToDatabase(cacheAudit, database) : null,
    manualOnly: true,
  };
}
