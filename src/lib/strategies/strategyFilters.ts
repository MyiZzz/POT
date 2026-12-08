import type { Strategy, StrategyType } from "@/lib/types";

export type StrategyFreshnessFilter = "all" | "15m" | "60m" | "24h" | "stale";
export type StrategyFamilyFilter = "all" | Strategy["familyLabel"];
export type ScannerStrategyParamSource = URLSearchParams | Record<string, string | string[] | undefined>;

export type ScannerStrategyFilters = {
  minRoiPct: number;
  minLiquidityScore: number;
  minSpreadPersistencePct: number;
  maxSourceDisagreementPct: number;
  risk: "all" | Strategy["riskLevel"];
  type: "all" | StrategyType;
  family: StrategyFamilyFilter;
  sourceId: "all" | string;
  freshness: StrategyFreshnessFilter;
  lagResilientOnly?: boolean;
};

export type ScannerStrategyGraphCaps = {
  graphMaxEdges?: number;
  graphMaxOutgoing?: number;
};

export const defaultScannerStrategyFilters: ScannerStrategyFilters = {
  minRoiPct: 3,
  minLiquidityScore: 0,
  minSpreadPersistencePct: 0,
  maxSourceDisagreementPct: 100,
  risk: "all",
  type: "all",
  family: "baseline",
  sourceId: "all",
  freshness: "all",
};

const STRATEGY_RISKS = new Set<ScannerStrategyFilters["risk"]>(["all", "low", "medium", "high"]);
const STRATEGY_TYPES = new Set<ScannerStrategyFilters["type"]>([
  "all",
  "cross_currency_flip",
  "recipe_3_to_1",
  "triangular",
  "quadrilateral",
  "multi_hop",
]);
const STRATEGY_FAMILIES = new Set<StrategyFamilyFilter>(["all", "baseline", "experimental"]);
const FRESHNESS_FILTERS = new Set<StrategyFreshnessFilter>(["all", "15m", "60m", "24h", "stale"]);

function paramValue(params: ScannerStrategyParamSource, key: string): string | undefined {
  if (params instanceof URLSearchParams) {
    return params.get(key) ?? undefined;
  }
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function finiteNumberParam(value: string | undefined): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function boundedNumber(value: number | null, fallback: number, min: number, max: number): number {
  if (value === null) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

export function scannerStrategyFiltersFromParams(
  params: ScannerStrategyParamSource,
  defaults: ScannerStrategyFilters = defaultScannerStrategyFilters,
): ScannerStrategyFilters {
  const minRoiPctRaw = finiteNumberParam(paramValue(params, "minRoiPct"));
  const minRoiRaw = finiteNumberParam(paramValue(params, "minRoi"));
  const minRoiPct = minRoiPctRaw ?? (minRoiRaw === null ? null : minRoiRaw * 100);
  const minLiquidityScore = finiteNumberParam(paramValue(params, "minLiquidityScore"))
    ?? finiteNumberParam(paramValue(params, "minLiquidity"));
  const minSpreadPersistencePctRaw = finiteNumberParam(paramValue(params, "minSpreadPersistencePct"))
    ?? finiteNumberParam(paramValue(params, "minPersistencePct"));
  const minSpreadPersistenceRaw = finiteNumberParam(paramValue(params, "minSpreadPersistence"))
    ?? finiteNumberParam(paramValue(params, "minPersistence"));
  const minSpreadPersistencePct = minSpreadPersistencePctRaw
    ?? (minSpreadPersistenceRaw === null ? null : minSpreadPersistenceRaw * 100);
  const maxSourceDisagreementPctRaw = finiteNumberParam(paramValue(params, "maxSourceDisagreementPct"))
    ?? finiteNumberParam(paramValue(params, "maxDisagreementPct"));
  const maxSourceDisagreementRaw = finiteNumberParam(paramValue(params, "maxSourceDisagreement"))
    ?? finiteNumberParam(paramValue(params, "maxDisagreement"));
  const maxSourceDisagreementPct = maxSourceDisagreementPctRaw
    ?? (maxSourceDisagreementRaw === null ? null : maxSourceDisagreementRaw * 100);
  const risk = paramValue(params, "risk");
  const type = paramValue(params, "type");
  const family = paramValue(params, "family") ?? paramValue(params, "label");
  const sourceId = paramValue(params, "sourceId") ?? paramValue(params, "source");
  const freshness = paramValue(params, "freshness");
  const lagResilientRaw = paramValue(params, "lagResilientOnly") ?? paramValue(params, "makerOnly");
  const lagResilientOnly = lagResilientRaw !== undefined
    ? ["1", "true", "yes", "on"].includes(lagResilientRaw.trim().toLowerCase())
    : defaults.lagResilientOnly;

  return {
    minRoiPct: boundedNumber(minRoiPct, defaults.minRoiPct, 0, 500),
    minLiquidityScore: boundedNumber(minLiquidityScore, defaults.minLiquidityScore, 0, 100),
    minSpreadPersistencePct: boundedNumber(minSpreadPersistencePct, defaults.minSpreadPersistencePct, 0, 100),
    maxSourceDisagreementPct: boundedNumber(maxSourceDisagreementPct, defaults.maxSourceDisagreementPct, 0, 100),
    risk: STRATEGY_RISKS.has(risk as ScannerStrategyFilters["risk"]) ? risk as ScannerStrategyFilters["risk"] : defaults.risk,
    type: STRATEGY_TYPES.has(type as ScannerStrategyFilters["type"]) ? type as ScannerStrategyFilters["type"] : defaults.type,
    family: STRATEGY_FAMILIES.has(family as StrategyFamilyFilter) ? family as StrategyFamilyFilter : defaults.family,
    sourceId: sourceId?.trim() ? sourceId.trim() : defaults.sourceId,
    freshness: FRESHNESS_FILTERS.has(freshness as StrategyFreshnessFilter) ? freshness as StrategyFreshnessFilter : defaults.freshness,
    ...(lagResilientOnly ? { lagResilientOnly: true } : {}),
  };
}

export function scannerStrategyLimitFromParams(params: ScannerStrategyParamSource, fallback = 20): number {
  return Math.round(boundedNumber(finiteNumberParam(paramValue(params, "top")), fallback, 1, 250));
}

export function scannerStrategyPoolFromParams(params: ScannerStrategyParamSource, fallback = 250): number {
  return Math.round(boundedNumber(finiteNumberParam(paramValue(params, "pool")), fallback, 20, 500));
}

function positiveIntegerParam(params: ScannerStrategyParamSource, key: string, legacyKey: string, max = Number.POSITIVE_INFINITY): number | undefined {
  const parsed = finiteNumberParam(paramValue(params, key) ?? paramValue(params, legacyKey));
  return parsed !== null && parsed > 0 ? Math.max(1, Math.round(Math.min(parsed, max))) : undefined;
}

export function scannerStrategyGraphCapsFromParams(params: ScannerStrategyParamSource): ScannerStrategyGraphCaps {
  return {
    graphMaxEdges: positiveIntegerParam(params, "graphMaxEdges", "graph-max-edges", 500),
    graphMaxOutgoing: positiveIntegerParam(params, "graphMaxOutgoing", "graph-max-outgoing", 50),
  };
}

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
    if (strategy.spreadPersistence * 100 < filters.minSpreadPersistencePct) {
      return false;
    }
    if (strategy.sourceDisagreement * 100 > filters.maxSourceDisagreementPct) {
      return false;
    }
    if (filters.risk !== "all" && strategy.riskLevel !== filters.risk) {
      return false;
    }
    if (filters.type !== "all" && strategy.type !== filters.type) {
      return false;
    }
    if (filters.family !== "all" && strategy.familyLabel !== filters.family) {
      return false;
    }
    if (filters.sourceId !== "all" && !strategySourceIds(strategy).includes(filters.sourceId)) {
      return false;
    }
    if (filters.lagResilientOnly && strategy.lagResilience?.makerReady !== true) {
      return false;
    }
    return passesFreshness(strategy, filters.freshness, now);
  });
}
