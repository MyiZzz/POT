import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { calculateWear } from "@/lib/market/wear";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { runBacktest } from "@/lib/simulation/backtest";
import { sourceAdapters } from "@/lib/sources";
import { sourceRegistry } from "@/lib/sources/sourceRegistry";
import { STRATEGY_FAMILY_META } from "@/lib/strategies/familyMeta";
import { defaultScannerStrategyFilters } from "@/lib/strategies/strategyFilters";
import type { MarketState } from "@/lib/types";

const REPO_ROOT = path.resolve(new URL("../..", import.meta.url).pathname);

function walkFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("Executable repository guardrails (replacing prose rules)", () => {
  it("ignores local artifacts, caches, secrets, and DB files in .gitignore and tracks none of them", () => {
    const gitignore = readFileSync(path.join(REPO_ROOT, ".gitignore"), "utf8");
    for (const requiredPattern of [
      ".codegraph/",
      ".env",
      ".env.local",
      "node_modules/",
      ".next/",
      "data/*.json",
      "data/*.db",
      "data/*.sqlite",
      "coverage/",
      ".vercel/",
      "tsconfig.tsbuildinfo",
    ]) {
      expect(gitignore).toContain(requiredPattern);
    }

    const lsFiles = spawnSync("git", ["ls-files"], { cwd: REPO_ROOT, encoding: "utf8" });
    expect(lsFiles.status).toBe(0);
    const tracked = lsFiles.stdout.split(/\r?\n/).filter(Boolean);
    const forbidden = tracked.filter((file) =>
      file.startsWith(".codegraph/")
      || file.startsWith(".next/")
      || (file.startsWith(".env") && file !== ".env.example")
      || /^data\/.*\.(json|db|sqlite|sqlite3)$/.test(file),
    );
    expect(forbidden).toEqual([]);
  });

  it("keeps production src/ free of private game credentials, NEXT_PUBLIC secrets, fixture fallbacks, and local-DB leaks in cron/refresh routes", () => {
    const srcFiles = walkFiles(path.join(REPO_ROOT, "src"));
    for (const file of srcFiles) {
      const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      expect(content, `${rel} must not reference POESESSID`).not.toMatch(/POESESSID/i);
      expect(content, `${rel} must not expose secrets via NEXT_PUBLIC_*`).not.toMatch(
        /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|TOKEN|DATABASE_URL|PASSWORD)/,
      );
      if (!rel.startsWith("src/lib/fixtures/")) {
        expect(content, `${rel} must not import demo fixtures`).not.toMatch(
          /from\s+["'](?:@\/lib\/fixtures\/|\.\.?\/.*fixtures\/)/,
        );
      }
      if (rel.startsWith("src/app/api/cron/") || rel.startsWith("src/app/api/refresh/")) {
        expect(content, `${rel} must not reference POT_LOCAL_DATABASE_URL`).not.toContain("POT_LOCAL_DATABASE_URL");
      }
    }
  });

  it("keeps sourceRegistry aligned with implemented sourceAdapters and leaves reference/disabled sources unfetched", () => {
    const registryById = new Map(sourceRegistry.map((entry) => [entry.id, entry]));
    const implementedRegistryIds = sourceRegistry
      .filter((entry) => entry.implemented)
      .map((entry) => entry.id)
      .sort();
    const adapterIds = sourceAdapters.map((adapter) => adapter.id).sort();

    expect(adapterIds).toEqual(implementedRegistryIds);
    expect(registryById.get("poe2scout")).toMatchObject({
      reliability: "primary",
      requiresAuth: false,
      hasDocumentedApi: true,
      implemented: true,
    });
    for (const unfetchedId of ["repoe", "divine_tendies", "poe2fun", "ggg_cxapi"]) {
      expect(registryById.get(unfetchedId)?.implemented).toBe(false);
    }
  });

  it("preserves baseline vs experimental strategy family separation and baseline-first scanner default", () => {
    const baseline = Object.entries(STRATEGY_FAMILY_META)
      .filter(([, meta]) => meta.label === "baseline")
      .map(([type]) => type)
      .sort();
    const experimental = Object.entries(STRATEGY_FAMILY_META)
      .filter(([, meta]) => meta.label === "experimental")
      .map(([type]) => type)
      .sort();

    expect(baseline).toEqual(["cross_currency_flip", "recipe_3_to_1", "triangular"]);
    expect(experimental).toEqual(["multi_hop", "quadrilateral"]);
    expect(defaultScannerStrategyFilters.family).toBe("baseline");
  });

  it("enforces fee/wear sum identity and conservative monotonicity", () => {
    const base = calculateWear({
      capitalEx: 100,
      tradeValueEx: 100,
      steps: 2,
      freshnessMinutes: 30,
      sourceDisagreement: 0.05,
      volatility: 0.08,
      liquidityScore: 70,
    });
    const componentSum = base.goldCostExEquivalent
      + base.slippageWearEx
      + base.staleDataWearEx
      + base.sourceDisagreementWearEx
      + base.volatilityWearEx;
    expect(Math.abs(base.totalWearEx - componentSum)).toBeLessThanOrEqual(0.05);

    const staler = calculateWear({
      capitalEx: 100,
      tradeValueEx: 100,
      steps: 2,
      freshnessMinutes: 180,
      sourceDisagreement: 0.05,
      volatility: 0.08,
      liquidityScore: 70,
    });
    const lessLiquid = calculateWear({
      capitalEx: 100,
      tradeValueEx: 100,
      steps: 2,
      freshnessMinutes: 30,
      sourceDisagreement: 0.05,
      volatility: 0.08,
      liquidityScore: 20,
    });
    expect(staler.staleDataWearEx).toBeGreaterThan(base.staleDataWearEx);
    expect(lessLiquid.slippageWearEx).toBeGreaterThan(base.slippageWearEx);
  });

  it("never fabricates strategy replay trades on empty history and enforces no-look-ahead in quant signal replay", () => {
    const emptyReplay = runBacktest({ states: [], capitalEx: 1000 });
    expect(emptyReplay.trades).toEqual([]);
    expect(emptyReplay.totalNetRoi).toBe(0);

    const original = structuredClone(fixtureMarketState);
    const mutatedFuture: MarketState = structuredClone(original);
    // Find the latest history timestamp across snapshots and mutate only that final future point.
    let latestTime = 0;
    for (const snap of mutatedFuture.snapshots) {
      for (const point of snap.history ?? []) {
        latestTime = Math.max(latestTime, Date.parse(point.time));
      }
      latestTime = Math.max(latestTime, Date.parse(snap.capturedAt));
    }
    const latestIso = new Date(latestTime).toISOString();
    for (const snap of mutatedFuture.snapshots) {
      if (snap.history) {
        for (const point of snap.history) {
          if (Date.parse(point.time) === latestTime) {
            point.priceEx *= 5;
          }
        }
      }
      if (Date.parse(snap.capturedAt) === latestTime) {
        snap.priceEx *= 5;
      }
    }

    const replayA = runQuantSignalBacktest({ state: original, horizonHours: 1 });
    const replayB = runQuantSignalBacktest({ state: mutatedFuture, horizonHours: 1 });
    // Trades opened strictly before latestIso must have identical signal selection, score, confidence, and openPriceEx.
    const openedEarlier = (trades: typeof replayA.trades) =>
      trades
        .filter((t) => Date.parse(t.openedAt) < latestTime)
        .map((t) => ({
          signalId: t.signalId,
          assetKey: t.assetKey,
          family: t.family,
          label: t.label,
          openedAt: t.openedAt,
          openPriceEx: t.openPriceEx,
          score: t.score,
          confidence: t.confidence,
        }));

    expect(openedEarlier(replayB.trades)).toEqual(openedEarlier(replayA.trades));
    expect(latestIso).toBeTruthy();
  });
});
