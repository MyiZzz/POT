import { scanStrategies } from "@/lib/strategies/ranking";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

export type DryRunResult = {
  generatedAt: string;
  strategies: Strategy[];
  notes: string[];
  nextValidationTarget: string;
};

export function runDryRun(state: MarketState, options: ScanOptions = {}): DryRunResult {
  const strategies = scanStrategies(state, options);
  const nextValidationTarget = new Date(Date.parse(state.refreshedAt) + 60 * 60 * 1000).toISOString();
  const notes = [
    "Dry-run only: no game input, clicking, order placement, or trading is performed.",
    strategies.length
      ? `${strategies.length} strategy candidates passed conservative fee and wear filters.`
      : "No strategy passed filters. Check source health, liquidity, freshness, and min ROI.",
  ];
  return {
    generatedAt: state.refreshedAt,
    strategies,
    notes,
    nextValidationTarget,
  };
}
