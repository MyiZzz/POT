#!/usr/bin/env node
/**
 * Local Docker hourly collector for POT.
 *
 * Runs `npm run cli -- data refresh --persist-postgres --mode cron --local --format json`
 * on a configurable interval (default: aligned near the top of every UTC hour) so bilateral
 * `exchange_pairs_hourly` and `market_snapshots_hourly` accumulate continuously in local Postgres.
 */

import { spawn } from "node:child_process";

const RUN_ONCE = process.argv.includes("--run-once") || process.env.POT_COLLECTOR_RUN_ONCE === "1";
const INTERVAL_MINUTES = Math.max(5, Number(process.env.POT_COLLECTOR_INTERVAL_MINUTES || 60));
const ALIGN_TO_HOUR = process.env.POT_COLLECTOR_ALIGN_HOUR !== "0";
const ALIGN_OFFSET_SECONDS = Math.max(0, Math.min(300, Number(process.env.POT_COLLECTOR_OFFSET_SECONDS || 90)));

let shuttingDown = false;
let sleepTimer = null;

function log(message) {
  console.log(`[pot-collector ${new Date().toISOString()}] ${message}`);
}

function runRefreshOnce() {
  return new Promise((resolve) => {
    log("Starting hourly market refresh + local Postgres persistence...");
    const child = spawn(
      "npm",
      ["run", "cli", "--", "data", "refresh", "--persist-postgres", "--mode", "cron", "--local", "--format", "json"],
      {
        stdio: "inherit",
        env: process.env,
      },
    );
    child.on("close", (code) => {
      if (code === 0) {
        log("Hourly market refresh + Postgres persistence succeeded.");
      } else {
        log(`Hourly market refresh exited with code ${code}; will retry on next schedule.`);
      }
      resolve(code ?? 1);
    });
    child.on("error", (err) => {
      log(`Failed to spawn refresh CLI: ${err.message}`);
      resolve(1);
    });
  });
}

function msUntilNextRun() {
  if (!ALIGN_TO_HOUR || INTERVAL_MINUTES !== 60) {
    return INTERVAL_MINUTES * 60 * 1000;
  }
  const now = Date.now();
  const hourMs = 60 * 60 * 1000;
  const nextTop = Math.floor(now / hourMs) * hourMs + hourMs + ALIGN_OFFSET_SECONDS * 1000;
  return Math.max(10_000, nextTop - now);
}

function sleep(ms) {
  return new Promise((resolve) => {
    sleepTimer = setTimeout(() => {
      sleepTimer = null;
      resolve();
    }, ms);
  });
}

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    log(`Received ${sig}; stopping collector cleanly.`);
    shuttingDown = true;
    if (sleepTimer) {
      clearTimeout(sleepTimer);
    }
  });
}

async function main() {
  log(`Initialized (interval=${INTERVAL_MINUTES}m, alignToHour=${ALIGN_TO_HOUR}, runOnce=${RUN_ONCE}).`);
  const code = await runRefreshOnce();
  if (RUN_ONCE) {
    process.exit(code);
  }
  while (!shuttingDown) {
    const waitMs = msUntilNextRun();
    log(`Sleeping ${Math.round(waitMs / 1000)}s until next hourly collection...`);
    await sleep(waitMs);
    if (shuttingDown) {
      break;
    }
    await runRefreshOnce();
  }
  log("Collector exited cleanly.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
