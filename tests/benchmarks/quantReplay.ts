import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import type { MarketState } from "@/lib/types";

// node --import tsx tests/benchmarks/quantReplay.ts frozen-market.json [baseline-module.mts]
assert(process.argv[2], "Supply a frozen market-state JSON file.");
const state = JSON.parse(readFileSync(process.argv[2], "utf8")) as MarketState;
const options = { state, maxWindows: 12, top: 80 };
const runners: Record<string, typeof runQuantSignalBacktest> = { current: runQuantSignalBacktest };
if (process.argv[3]) {
  runners.baseline = (await import(pathToFileURL(resolve(process.argv[3])).href)).runQuantSignalBacktest;
}
const normalized = (run: typeof runQuantSignalBacktest) => ({ ...run(options), generatedAt: "fixed" });
const expected = normalized(runQuantSignalBacktest);
for (const run of Object.values(runners)) assert.deepEqual(normalized(run), expected);
const times: Record<string, number[]> = Object.fromEntries(Object.keys(runners).map((key) => [key, []]));
for (let iteration = 0; iteration < 24; iteration++) {
  const order = Object.entries(runners);
  if (iteration % 2) order.reverse();
  for (const [name, run] of order) {
    const start = performance.now();
    run(options);
    if (iteration > 2) times[name].push(performance.now() - start);
  }
}
console.log(JSON.stringify({
  league: state.league,
  snapshots: state.snapshots.length,
  outputHash: createHash("sha256").update(JSON.stringify(expected)).digest("hex"),
  medianMs: Object.fromEntries(Object.entries(times).map(([name, values]) => [name, values.sort((a, b) => a - b)[Math.floor(values.length / 2)]])),
}, null, 2));
