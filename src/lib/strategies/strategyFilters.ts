import type { Strategy, StrategyType } from "@/lib/types";

export type StrategyFreshnessFilter = "all" | "15m" | "60m" | "24h" | "stale";

export type ScannerStrategyFilters = {
  minRoiPct: number;
  minLiquidityScore: number;
  risk: "all" | Strategy["riskLevel"];
  type: "all" | StrategyType;
  sourceId: "all" | string;
  freshness: StrategyFreshnessFilter;
};

export const defaultScannerStrategyFilters: ScannerStrategyFilters = {
  minRoiPct: 3,
  minLiquidityScore: 0,
  risk: "all",
  type: "all",
  sourceId: "all",
  freshness: "all",
};

export function strategySourceIds(strategy: Strategy): string[] {
  return [...new Set(strategy.sourceRefs.map((ref) => ref.sourceId))].sort();
}

export function freshnessMinutes(strategy: Pick<Strategy, "generatedAt">, now = new Date()): number {
  const generatedAt = Date.parse(strategy.generatedAt);
  if (!Number.isFinite(generatedAt)) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(0, Math.round((now.getTime() - generatedAt) / 60_000));
}

function passesFreshness(strategy: Strategy, freshness: StrategyFreshnessFilter, now: Date): boolean {
  if (freshness === "all") {
    return true;
  }
  const age = freshnessMinutes(strategy, now);
  if (freshness === "stale") {
    return age > 24 * 60;
  }
  const thresholds: Record<Exclude<StrategyFreshnessFilter, "all" | "stale">, number> = {
    "15m": 15,
    "60m": 60,
    "24h": 24 * 60,
  };
  return age <= thresholds[freshness];
}

export function filterStrategiesForScanner(
  strategies: Strategy[],
  filters: ScannerStrategyFilters,
  now = new Date(),
): Strategy[] {
  return strategies.filter((strategy) => {
    if (strategy.netRoi * 100 < filters.minRoiPct) {
      return false;
    }
    if (strategy.liquidityScore < filters.minLiquidityScore) {
      return false;
    }
    if (filters.risk !== "all" && strategy.riskLevel !== filters.risk) {
      return false;
    }
    if (filters.type !== "all" && strategy.type !== filters.type) {
      return false;
    }
    if (filters.sourceId !== "all" && !strategySourceIds(strategy).includes(filters.sourceId)) {
      return false;
    }
    return passesFreshness(strategy, filters.freshness, now);
  });
}
