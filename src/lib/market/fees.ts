export type FeeConfig = {
  goldToExRate: number;
  baseGoldCost: number;
  goldPerExTraded: number;
  stepGoldCost: number;
};

export const defaultFeeConfig: FeeConfig = {
  goldToExRate: 0.000007,
  baseGoldCost: 900,
  goldPerExTraded: 115,
  stepGoldCost: 350,
};

export function estimateGoldCost(capitalEx: number, steps: number, config = defaultFeeConfig): number {
  return Math.max(0, Math.round(config.baseGoldCost + capitalEx * config.goldPerExTraded + steps * config.stepGoldCost));
}

export function goldToEx(gold: number, config = defaultFeeConfig): number {
  return gold * config.goldToExRate;
}
