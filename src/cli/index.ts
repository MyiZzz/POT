import { backtestMarkdown, sourceHealthMarkdown, strategiesMarkdown } from "@/lib/reports/markdown";
import { toJson } from "@/lib/reports/json";
import { strategiesCsv } from "@/lib/reports/csv";
import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { refreshMarketData, validateSources } from "@/lib/sources";
import {
  loadLatestBacktest,
  loadMarketState,
  saveLatestBacktest,
  saveLatestStrategies,
  saveMarketState,
} from "@/lib/storage";
import { DEFAULT_LEAGUE, DEFAULT_REALM, type Realm } from "@/lib/types";
import type { Strategy } from "@/lib/types";

type Format = "markdown" | "json" | "csv";

function argValue(args: string[], name: string, fallback?: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return args[index + 1] ?? fallback;
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(name);
}

function numberArg(args: string[], name: string, fallback: number): number {
  const value = Number(argValue(args, name));
  return Number.isFinite(value) ? value : fallback;
}

function formatArg(args: string[], fallback: Format = "markdown"): Format {
  const value = argValue(args, "--format", fallback);
  return value === "json" || value === "csv" || value === "markdown" ? value : fallback;
}

function print(value: string): void {
  process.stdout.write(`${value}\n`);
}

function printStrategies(format: Format, strategies: Strategy[]): void {
  if (format === "json") {
    print(toJson(strategies));
  } else if (format === "csv") {
    print(strategiesCsv(strategies));
  } else {
    print(strategiesMarkdown(strategies));
  }
}

async function run(): Promise<void> {
  const args = process.argv.slice(2);
  const group = args[0];
  const action = args[1];
  const league = argValue(args, "--league", DEFAULT_LEAGUE) ?? DEFAULT_LEAGUE;
  const realm = (argValue(args, "--realm", DEFAULT_REALM) ?? DEFAULT_REALM) as Realm;
  const format = formatArg(args);

  if (group === "sources" && action === "validate") {
    const health = await validateSources(league, realm);
    print(format === "json" ? toJson(health) : sourceHealthMarkdown(health));
    return;
  }

  if (group === "data" && action === "refresh") {
    const state = await refreshMarketData({ league, realm, allowFixtureFallback: true });
    await saveMarketState(state);
    print(format === "json" ? toJson(state) : sourceHealthMarkdown(state.sourceHealth));
    print(`\nSaved ${state.snapshots.length} market snapshots, ${state.exchangeEdges.length} exchange edges, and ${state.rawSamples.length} raw samples.`);
    return;
  }

  if (group === "scan") {
    const state = await loadMarketState(true);
    const result = runDryRun(state, {
      league,
      realm,
      top: numberArg(args, "--top", 20),
      minRoi: numberArg(args, "--min-roi", 0.05),
      minLiquidity: numberArg(args, "--min-liquidity", 15),
    });
    await saveLatestStrategies(result.strategies);
    printStrategies(format, result.strategies);
    print(`\nNext validation target: ${result.nextValidationTarget}`);
    return;
  }

  if (group === "backtest") {
    const result = runBacktest({
      from: argValue(args, "--from"),
      to: argValue(args, "--to"),
      league,
      capitalEx: numberArg(args, "--capital-ex", 1000),
    });
    await saveLatestBacktest(result);
    print(format === "json" ? toJson(result) : backtestMarkdown(result));
    return;
  }

  if (group === "report") {
    let state = await loadMarketState(true);
    if (hasFlag(args, "--refresh")) {
      state = await refreshMarketData({ league, realm, allowFixtureFallback: true });
      await saveMarketState(state);
    }
    const dryRun = runDryRun(state, {
      league,
      realm,
      top: numberArg(args, "--top", 20),
      minRoi: numberArg(args, "--min-roi", 0.05),
    });
    await saveLatestStrategies(dryRun.strategies);
    const latestBacktest = (await loadLatestBacktest()) ?? runBacktest({ league, capitalEx: numberArg(args, "--capital-ex", 1000) });
    if (format === "json") {
      print(toJson({ sourceHealth: state.sourceHealth, strategies: dryRun.strategies, backtest: latestBacktest }));
    } else {
      print(["# PoE2 Manual Arbitrage Dry Run", "", sourceHealthMarkdown(state.sourceHealth), "", strategiesMarkdown(dryRun.strategies), "", backtestMarkdown(latestBacktest)].join("\n"));
    }
    return;
  }

  print(`Unknown command.

Usage:
  npm run cli -- sources validate [--format markdown|json]
  npm run cli -- data refresh --league "Runes of Aldur" --realm poe2
  npm run cli -- scan --dry-run --top 20 --format markdown|json|csv
  npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000
  npm run cli -- report --refresh --top 20 --format markdown|json

All commands are analysis-only. No game input, clicking, order placement, or trading is performed.`);
  process.exitCode = 1;
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
