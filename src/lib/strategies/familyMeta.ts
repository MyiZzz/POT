import type { StrategyFamilyLabel, StrategyType } from "@/lib/types";

export type StrategyFamilyMeta = {
  label: StrategyFamilyLabel;
  hypothesis: string;
  expectedEdge: string;
  benchmarkBaseline: StrategyType | null;
};

export const STRATEGY_FAMILY_META: Record<StrategyType, StrategyFamilyMeta> = {
  recipe_3_to_1: {
    label: "baseline",
    hypothesis: "Static 3:1 recipe spreads remain actionable when source prices, liquidity, and wear stay conservative.",
    expectedEdge: "Output market value stays above the input basket after gold, slippage, stale-data, and volatility wear.",
    benchmarkBaseline: null,
  },
  cross_currency_flip: {
    label: "baseline",
    hypothesis: "Cross-source or endpoint disagreement can surface manual spread candidates, but disagreement is also the main risk.",
    expectedEdge: "Independent source or endpoint prices disagree enough to leave a manually verifiable spread after disagreement wear.",
    benchmarkBaseline: null,
  },
  triangular: {
    label: "baseline",
    hypothesis: "Three-leg exchange cycles are the primary graph baseline because route length is short enough for manual validation.",
    expectedEdge: "A three-leg exchange cycle closes above the starting asset after integer rounding and route wear.",
    benchmarkBaseline: null,
  },
  quadrilateral: {
    label: "experimental",
    hypothesis: "Four-leg cycles may expand candidate coverage if added leg wear is offset by stronger route-implied pricing.",
    expectedEdge: "A fourth exchange leg uncovers route-implied mispricing that triangles miss without exceeding fill-risk limits.",
    benchmarkBaseline: "triangular",
  },
  multi_hop: {
    label: "experimental",
    hypothesis: "Five-hop cycles can expose research edges but should stay experimental until fill risk and liquidity survive benchmarking.",
    expectedEdge: "A longer constrained cycle finds an edge large enough to survive extra wear, stale-data exposure, and manual execution risk.",
    benchmarkBaseline: "triangular",
  },
};

export function strategyFamilyLabel(type: StrategyType): StrategyFamilyLabel {
  return STRATEGY_FAMILY_META[type].label;
}
