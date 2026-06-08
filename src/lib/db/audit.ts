import { getDatabaseStatus, type DatabaseStatus } from "@/lib/db/migrations";
import {
  assetRowsFromMarketState,
  exchangePairRowsFromState,
  marketSnapshotRowsFromState,
  rawSampleRowsFromState,
} from "@/lib/db/marketRows";
import type { MarketState } from "@/lib/types";

export type LocalMarketAudit = {
  refreshedAt: string;
  league: string;
  realm: string;
  assets: number;
  marketSnapshots: number;
  exchangePairs: number;
  rawSamples: number;
  sourceHealth: number;
  snapshotHours: string[];
  sourceStatuses: Record<string, string>;
};

export type DataAuditResult = {
  local: LocalMarketAudit;
  database?: DatabaseStatus;
};

export function auditLocalMarketState(state: MarketState): LocalMarketAudit {
  const snapshotHours = new Set(marketSnapshotRowsFromState(state).map((row) => row.snapshotHour));
  return {
    refreshedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    assets: assetRowsFromMarketState(state).length,
    marketSnapshots: state.snapshots.length,
    exchangePairs: exchangePairRowsFromState(state).length,
    rawSamples: rawSampleRowsFromState(state).length,
    sourceHealth: state.sourceHealth.length,
    snapshotHours: [...snapshotHours].sort(),
    sourceStatuses: Object.fromEntries(state.sourceHealth.map((health) => [health.sourceId, health.status])),
  };
}

export async function auditMarketState(state: MarketState, includeDatabase: boolean): Promise<DataAuditResult> {
  return {
    local: auditLocalMarketState(state),
    database: includeDatabase ? await getDatabaseStatus() : undefined,
  };
}
