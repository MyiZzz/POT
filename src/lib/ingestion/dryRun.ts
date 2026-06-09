import { auditLocalMarketState, type LocalMarketAudit } from "@/lib/db/audit";
import type { MarketState } from "@/lib/types";

export type IngestionDryRunSummary = {
  dryRun: true;
  localCacheWritten: false;
  postgresWritten: false;
  refreshedAt: string;
  league: string;
  realm: string;
  audit: LocalMarketAudit;
  notes: string[];
};

export function buildIngestionDryRunSummary(state: MarketState): IngestionDryRunSummary {
  return {
    dryRun: true,
    localCacheWritten: false,
    postgresWritten: false,
    refreshedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    audit: auditLocalMarketState(state),
    notes: state.notes,
  };
}
