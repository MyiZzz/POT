import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadLatestBacktest, loadLatestStrategies, loadMarketState } from "@/lib/storage";

export async function getDashboardData() {
  const state = await loadMarketState(true);
  const dryRun = runDryRun(state, { top: 20, minRoi: 0.03, minLiquidity: 10 });
  const strategies = (await loadLatestStrategies()) ?? dryRun.strategies;
  const backtest = (await loadLatestBacktest()) ?? runBacktest({ league: state.league });
  return {
    state,
    strategies: strategies.length ? strategies : dryRun.strategies,
    dryRun,
    backtest,
  };
}
