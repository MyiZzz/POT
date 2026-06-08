import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { BacktestResult, SourceHealth, Strategy } from "@/lib/types";

export function sourceHealthMarkdown(health: SourceHealth[]): string {
  const rows = health.map((item) =>
    `| ${item.sourceId} | ${item.status} | ${item.lastCheckedAt} | ${item.freshnessMinutes ?? "n/a"} | ${item.sampleItemCount} | ${item.errorMessage ?? ""} |`,
  );
  return [
    "| source | status | last_checked_at | freshness_min | sample_item_count | error |",
    "|---|---:|---|---:|---:|---|",
    ...rows,
  ].join("\n");
}

export function strategiesMarkdown(strategies: Strategy[]): string {
  if (strategies.length === 0) {
    return "No strategy candidates passed the current filters.";
  }
  const rows = strategies.map((strategy, index) =>
    `| ${index + 1} | ${strategy.type} | ${strategy.title} | ${percent(strategy.netRoi)} | ${ex(strategy.netProfitEx)} | ${score(strategy.predictionScore)} | ${strategy.riskLevel} | ${strategy.freshnessMinutes} |`,
  );
  return [
    "| rank | type | route | net_roi | net_profit | prediction | risk | freshness_min |",
    "|---:|---|---|---:|---:|---:|---|---:|",
    ...rows,
    "",
    "Manual boundary: these are dry-run suggestions only. They do not execute trades, clicks, orders, or game input.",
  ].join("\n");
}

export function backtestMarkdown(result: BacktestResult): string {
  return [
    `Backtest ${result.from} -> ${result.to}`,
    "",
    `- total net ROI: ${percent(result.totalNetRoi)}`,
    `- win rate: ${percent(result.winRate)}`,
    `- max drawdown: ${percent(result.maxDrawdown)}`,
    `- capital utilization: ${percent(result.capitalUtilization)}`,
    `- gold consumed: ${result.goldConsumed}`,
    `- strategies generated: ${result.strategiesGenerated}`,
    `- strategies rejected by filters: ${result.strategiesRejected}`,
  ].join("\n");
}
