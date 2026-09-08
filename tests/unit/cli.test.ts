import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

function cliEnv(dataDir = ""): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${new URL("../fixtures/cli-network.mjs", import.meta.url).href}`,
    DATABASE_URL: "",
    POT_LOCAL_DATABASE_URL: "",
    POT_PRODUCTION_URL: "",
    REFRESH_URL: "",
    BLOB_READ_WRITE_TOKEN: "",
    BLOB_STORE_ID: "",
    POE2ARB_STORAGE: "file",
    POE2ARB_DATA_DIR: dataDir,
  };
}

function runCli(args: string[], timeout = 30_000): { status: number | null; stdout: string; stderr: string } {
  const npmRunner = process.platform === "win32" ? "npm.cmd" : "npm";
  const commandArgs = ["--silent", "run", "cli", "--", ...args];
  const dataDir = mkdtempSync(join(tmpdir(), "pot-cli-data-"));
  writeFileSync(join(dataDir, "market-state.json"), `${JSON.stringify(fixtureMarketState)}\n`, "utf8");
  try {
    const result = process.platform === "win32"
      ? spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `${npmRunner} ${commandArgs.join(" ")}`], {
          cwd: process.cwd(),
          encoding: "utf8",
          env: cliEnv(dataDir),
          timeout,
          windowsHide: true,
        })
      : spawnSync(npmRunner, commandArgs, {
          cwd: process.cwd(),
          encoding: "utf8",
          env: cliEnv(dataDir),
          timeout,
          windowsHide: true,
        });
    return {
      status: result.status,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
    };
  } finally {
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function runCliInEmptyWorkspace(args: string[], timeout = 30_000): { status: number | null; stdout: string; stderr: string } {
  const root = process.cwd();
  const cwd = mkdtempSync(join(tmpdir(), "pot-cli-empty-"));
  const cliPath = join(root, "src", "cli", "index.ts");
  const tsconfigPath = join(root, "tsconfig.json");
  const tsxRunner = join(root, "node_modules", "tsx", "dist", "cli.mjs");
  try {
    const result = spawnSync(process.execPath, [tsxRunner, "--tsconfig", tsconfigPath, cliPath, ...args], {
      cwd,
      encoding: "utf8",
      env: cliEnv(),
      timeout,
      windowsHide: true,
    });
    return {
      status: result.status,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
    };
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

describe("CLI Phase 1 audit output", () => {
  it("documents source health CSV output in CLI usage", () => {
    const result = runCli(["unknown"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("npm run cli -- sources validate [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- ingestion status [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- db status [--local|--db-target remote|local] [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- db preflight [--local|--db-target remote|local] [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- db migrate [--dry-run] [--local|--db-target remote|local] [--format markdown|json|csv]");
    expect(result.stdout).toContain('npm run cli -- data refresh [--dry-run] [--mode manual|cron] --league "Forbidden Rites" --realm poe2 [--format markdown|json|csv]');
    expect(result.stdout).toContain("npm run cli -- data refresh --persist-postgres [--mode manual|cron] [--local|--db-target remote|local] [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- data backfill --from 2026-06-01 --to 2026-06-09 [--max-hours 744] [--persist-postgres] [--source poe2scout] [--format markdown|json|csv]");
    expect(result.stdout).toContain("phase verify [--strict] [--local-only] [--include-unit-tests] [--include-scheduler] [--include-env] [--include-failure-log] [--refresh-cache]");
    expect(result.stdout).toContain("phase verify [--strict] [--local-only] [--include-unit-tests] [--include-scheduler] [--include-env] [--include-failure-log] [--refresh-cache] [--production-url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--expected-git-sha HEAD_SHA] [--vercel-evidence-json path] [--repo owner/name] [--proxy http://127.0.0.1:7890] [--retry-count 2] [--retry-delay-ms 750] [--concurrency 2] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- deploy env [--url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--expected-git-sha HEAD_SHA] [--vercel-evidence-json path] [--repo owner/name] [--include-scheduler] [--include-failure-log] [--proxy http://127.0.0.1:7890] [--retry-count 2] [--retry-delay-ms 750] [--strict] --format markdown|json|csv");
    expect(result.stdout).toContain("[--vercel-evidence-json path]");
    expect(result.stdout).toContain("npm run cli -- deploy scheduler [--repo owner/name] [--workflow refresh-market-cache.yml] [--max-age-minutes 60] [--include-failure-log] [--strict] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- deploy smoke [--url https://pot.vercel.app|POT_PRODUCTION_URL|REFRESH_URL] [--proxy http://127.0.0.1:7890] [--refresh-cache] [--refresh-persist disabled|required] [--strict] [--require-phase-ready] [--retry-count 2] [--retry-delay-ms 750] [--concurrency 2] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- scan --dry-run --top 20 [--pool 250] [--min-roi 0.05] [--min-liquidity 15]");
    expect(result.stdout).toContain("[--graph-max-edges 180] [--graph-max-outgoing 8]");
    expect(result.stdout).toContain("[--risk low|medium|high] [--type triangular] [--family baseline|experimental|all] [--source poe2scout] [--freshness 60m]");
    expect(result.stdout).toContain("npm run cli -- benchmark strategies --top 250 [--graph-max-edges 180] [--graph-max-outgoing 8]");
    expect(result.stdout).toContain("npm run cli -- quant scan --top 120 [--category runes] [--family trend_momentum] [--label watch] [--preset cross-source-persistence]");
    expect(result.stdout).toContain("npm run cli -- quant backtest --top 80 --horizon-hours 1 [--category runes] [--family trend_momentum] [--label watch] [--preset cross-source-persistence]");
    expect(result.stdout).toContain("npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000 [--scan-top 50]");
    expect(result.stdout).toContain("[--max-trades-per-type 1] [--persist-postgres] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- report graph-audit [--refresh] [--graph-max-edges 180] [--graph-max-outgoing 8]");
    expect(result.stdout).toContain("npm run cli -- report market [--category runes] [--q divine] [--top 50] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- report asset-research <assetKey> [--asset poe2scout:divine] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- report asset-history <assetKey> [--asset poe2scout:divine] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- report backtests [--limit 20] [--run-type backtest|quant-backtest] [--run-id id] [--include-trades --trade-limit 500] [--family trend_momentum] [--label Watch] [--preset season-demand] [--category runes] [--local|--db-target remote|local] --format markdown|json|csv");
    expect(result.stdout).toContain("npm run cli -- report --refresh --top 20 [--graph-max-edges 180] [--graph-max-outgoing 8] --format markdown|json|csv");
    expect(result.stdout).toContain("[--retry-count 2] [--retry-delay-ms 750] [--concurrency 2]");
    expect(result.stdout).toContain("[--retry-count 2] [--retry-delay-ms 750] [--strict]");
    expect(result.stdout).toContain("CSV for source health, ingestion status, database status, database preflight, database migrations, data refreshes, data backfills, data audits, sync status, sync pulls, strategy scans, manual arbitrage reports, market asset reports, asset research reports, asset history reports, route graph audits, backtest replays, quant signals, quant backtests, persisted backtest reports, phase verification, deployment environment audits, GitHub Actions scheduler audits, and production smoke checks");
  }, 30_000);

  it("reports source validation JSON with summary and recovery guidance", () => {
    const result = runCli(["sources", "validate", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      generatedAt: string;
      ok: boolean;
      summary: {
        ok: number;
        degraded: number;
        down: number;
        disabled: number;
      };
      sources: { sourceId: string; status: string }[];
      actionItems: string[];
      commands: string[];
    };
    const summaryTotal = report.summary.ok + report.summary.degraded + report.summary.down + report.summary.disabled;

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.generatedAt).toEqual(expect.any(String));
    expect(typeof report.ok).toBe("boolean");
    expect(report.sources.length).toBeGreaterThan(0);
    expect(summaryTotal).toBe(report.sources.length);
    expect(report.actionItems.length).toBeGreaterThan(0);
    expect(report.commands).toContain("npm run cli -- sources validate --format markdown");
    expect(report.commands).toContain("npm run cli -- data refresh --dry-run --format markdown");
    expect(report.commands).toContain("npm run cli -- ingestion status --format markdown");
    expect(Array.isArray(JSON.parse(result.stdout))).toBe(false);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("rejects unknown realms before source fetches", () => {
    const result = runCli(["data", "refresh", "--dry-run", "--realm", "poe1", "--format", "json"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Unknown realm: poe1. Supported realms: poe2.");
    expect(result.stdout).not.toContain("\"dryRun\"");
    expect(result.stdout).not.toContain("\"sourceHealth\"");
    expect(result.stdout).not.toContain("https://api.poe2scout.com");
  }, 30_000);

  it("renders top-level CLI help as a successful command", () => {
    const result = runCli(["--help"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Usage:");
    expect(result.stdout).toContain("npm run cli -- ingestion status [--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- data backfill --from 2026-06-01 --to 2026-06-09");
    expect(result.stdout).toContain("[--max-hours 744]");
    expect(result.stdout).toContain("npm run cli -- sync pull --from remote|local [--write] [--merge|--force] [--since ISO] [--until ISO] [--raw-sample-limit 200] [--format markdown|json|csv]");
    expect(result.stdout).toContain("All commands are analysis-only.");
    expect(result.stdout).toContain("Supported formats:");
    expect(result.stdout).not.toContain("Unknown command.");
  }, 30_000);

  it("renders group-specific CLI help without loading market data or credentials", () => {
    const result = runCli(["data", "--help"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Usage for data:");
    expect(result.stdout).toContain("npm run cli -- data refresh [--dry-run]");
    expect(result.stdout).toContain("[--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- data backfill --from 2026-06-01 --to 2026-06-09");
    expect(result.stdout).toContain("[--max-hours 744]");
    expect(result.stdout).toContain("[--format markdown|json|csv]");
    expect(result.stdout).toContain("npm run cli -- data audit [--remote] [--local]");
    expect(result.stdout).not.toContain("npm run cli -- deploy smoke");
    expect(result.stdout).not.toContain("Unknown command.");
  }, 30_000);

  it("supports help subcommands for local sync workflows", () => {
    const result = runCli(["sync", "pull", "--help"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Usage for sync:");
    expect(result.stdout).toContain("npm run cli -- sync status [--remote] [--local]");
    expect(result.stdout).toContain("npm run cli -- sync pull --from remote|local");
    expect(result.stdout).toContain("[--raw-sample-limit 200]");
    expect(result.stdout).toContain("[--format markdown|json|csv]");
    expect(result.stdout).not.toContain("npm run cli -- data refresh");
    expect(result.stdout).not.toContain("Unknown command.");
  }, 30_000);

  it("rejects unknown output formats before running expensive jobs", () => {
    const audit = runCli(["data", "audit", "--local", "--format", "jsn"]);
    const phaseVerify = runCli(["phase", "verify", "--local-only", "--format", "jsn"]);

    for (const result of [audit, phaseVerify]) {
      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain("Unknown format: jsn.");
      expect(result.stdout).toContain("Supported formats: markdown, json, csv.");
    }
    expect(audit.stdout).not.toContain("# Data Audit");
    expect(phaseVerify.stdout).not.toContain("# Phase 1 Verification");
  }, 30_000);

  it("rejects invalid data refresh modes before running expensive jobs", () => {
    const invalidMode = runCli(["data", "refresh", "--mode", "backfill", "--format", "json"]);
    const missingMode = runCli(["data", "refresh", "--mode", "--format", "json"]);
    const conflictingMode = runCli(["data", "refresh", "--mode", "manual", "--cron", "--format", "json"]);

    for (const result of [invalidMode, missingMode]) {
      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain("Invalid data refresh --mode:");
      expect(result.stdout).toContain("Use manual or cron.");
      expect(result.stdout).not.toContain("# Ingestion Dry Run");
      expect(result.stdout).not.toContain("marketSnapshots");
    }
    expect(conflictingMode.status).toBe(1);
    expect(conflictingMode.stderr).toBe("");
    expect(conflictingMode.stdout).toContain("Conflicting data refresh mode flags:");
    expect(conflictingMode.stdout).not.toContain("marketSnapshots");
  }, 30_000);

  it("rejects unknown database targets through clean CLI output", () => {
    const audit = runCli(["data", "audit", "--db-target", "bogus", "--format", "json"]);
    const sync = runCli(["sync", "pull", "--from", "bogus", "--format", "json"]);

    for (const result of [audit, sync]) {
      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain('Unknown database target: bogus. Use "remote" or "local".');
    }
    expect(audit.stdout).not.toContain("# Data Audit");
    expect(sync.stdout).not.toContain("# Sync Pull");
  }, 30_000);

  it("does not audit fixture data when local cache is missing", () => {
    const audit = runCliInEmptyWorkspace(["data", "audit", "--format", "json"]);
    const sync = runCliInEmptyWorkspace(["sync", "status", "--format", "json"]);
    const phaseVerify = runCliInEmptyWorkspace(["phase", "verify", "--local-only", "--format", "json"]);

    for (const result of [audit, sync, phaseVerify]) {
      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(result.stdout.trim()).toBe("No market state exists for Forbidden Rites. Run data refresh first.");
      expect(result.stdout).not.toContain("fixture:");
      expect(result.stdout).not.toContain("latestSnapshotHash");
      expect(result.stdout).not.toContain("marketSnapshots");
      expect(result.stdout).not.toContain("# Phase 1 Verification");
    }
  }, 30_000);

  it("rejects invalid sync pull raw sample limits before database access", () => {
    const invalid = runCli(["sync", "pull", "--from", "remote", "--raw-sample-limit", "nope", "--format", "json"]);
    const huge = runCli(["sync", "pull", "--from", "remote", "--raw-sample-limit", "999999999", "--format", "json"]);

    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toBe("");
    expect(invalid.stdout).toContain("Invalid --raw-sample-limit: nope. Use a positive integer.");
    expect(invalid.stdout).not.toContain("DATABASE_URL");
    expect(invalid.stdout).not.toContain("connect");
    expect(invalid.stdout).not.toContain("# Sync Pull");

    expect(huge.status).toBe(1);
    expect(huge.stderr).toBe("");
    expect(huge.stdout).toContain("Invalid --raw-sample-limit: 999999999. Use a positive integer up to 1000.");
    expect(huge.stdout).not.toContain("DATABASE_URL");
    expect(huge.stdout).not.toContain("connect");
    expect(huge.stdout).not.toContain("# Sync Pull");
  }, 30_000);

  it("rejects conflicting database target flags through clean CLI output", () => {
    const remoteLocal = runCli(["db", "status", "--local", "--db-target", "remote", "--format", "json"]);
    const localRemote = runCli(["db", "status", "--remote", "--db-target", "local", "--format", "json"]);

    expect(remoteLocal.status).toBe(1);
    expect(remoteLocal.stderr).toBe("");
    expect(remoteLocal.stdout).toContain("Conflicting database target flags: --db-target remote cannot be combined with --local. Choose one target.");
    expect(remoteLocal.stdout).not.toContain("\"target\": \"remote\"");

    expect(localRemote.status).toBe(1);
    expect(localRemote.stderr).toBe("");
    expect(localRemote.stdout).toContain("Conflicting database target flags: --db-target local cannot be combined with --remote. Choose one target.");
    expect(localRemote.stdout).not.toContain("\"target\": \"local\"");
  }, 30_000);

  it("parses deploy smoke refresh persistence before sending refresh credentials", () => {
    const result = runCli([
      "deploy",
      "smoke",
      "--url",
      "https://pot.example.com",
      "--refresh-cache",
      "--refresh-persist",
      "required",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      cacheRefresh: {
        path: string;
        status: number | null;
        errorMessage: string;
      };
    };

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(report.cacheRefresh).toMatchObject({
      path: "/api/cron/refresh?persist=required",
      status: null,
      errorMessage: "CRON_SECRET or POE2ARB_REFRESH_SECRET is required for --refresh-cache.",
    });
    expect(result.stdout).not.toContain("Bearer ");
    expect(result.stdout).not.toContain("test-refresh-secret");
  }, 30_000);

  it("reports market assets as filtered JSON", () => {
    const result = runCli(["report", "market", "--q", "divine", "--top", "3", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      filters: { query: string; top: number };
      counts: { totalAssets: number; filteredAssets: number; returnedAssets: number };
      assets: { assetKey: string; assetName: string }[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.ok).toBe(true);
    expect(report.filters).toMatchObject({ query: "divine", top: 3 });
    expect(report.counts.totalAssets).toBeGreaterThan(0);
    expect(report.counts.returnedAssets).toBeLessThanOrEqual(3);
    expect(report.assets.length).toBe(report.counts.returnedAssets);
    expect(report.assets.every((asset) => `${asset.assetKey} ${asset.assetName}`.toLowerCase().includes("divine"))).toBe(true);
  }, 30_000);

  it("reports market assets as CSV", () => {
    const result = runCli(["report", "market", "--q", "divine", "--top", "2", "--format", "csv"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("asset_key,source_id,asset_id,asset_name,category,price_ex,price_div,price_chaos,volume_24h,confidence,source_count,latest_captured_at");
    expect(result.stdout.split("\n")[0]).toContain("selected_sort,selected_unit,selected_unit_price");
    expect(result.stdout).toContain("divine");
    expect(result.stdout).not.toContain("# Market Assets");
  }, 30_000);

  it("reports asset research from the CLI as JSON", () => {
    const result = runCli(["report", "asset-research", "poe2scout%3Adivine", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      asset: {
        assetKey: string;
        assetName: string;
        sourceComparisons: unknown[];
        quantSignals: unknown[];
        rawSourceRefs: unknown[];
        dailyOhlcHistory: unknown[];
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.ok).toBe(true);
    expect(report.asset.assetKey).toBe("poe2scout:divine");
    expect(report.asset.assetName.toLowerCase()).toContain("divine");
    expect(report.asset.sourceComparisons.length).toBeGreaterThan(0);
    expect(Array.isArray(report.asset.quantSignals)).toBe(true);
    expect(Array.isArray(report.asset.rawSourceRefs)).toBe(true);
    expect(report.asset.dailyOhlcHistory.length).toBeGreaterThan(0);
  }, 30_000);

  it("reports asset research from the CLI as CSV", () => {
    const result = runCli(["report", "asset-research", "--asset", "poe2scout:divine", "--format", "csv"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("asset_key,asset_name,category,latest_captured_at,row_type");
    expect(result.stdout.split("\n")[0]).toContain("raw_source_id,raw_captured_at,raw_status_code,raw_endpoint,raw_excerpt");
    expect(result.stdout).toContain("poe2scout:divine");
    expect(result.stdout).not.toContain("# Asset Research");
  }, 30_000);

  it("reports asset history from the CLI", () => {
    const result = runCli(["report", "asset-history", "poe2scout%3Adivine", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      asset: { assetKey: string; assetName: string; category: string };
      hourly: unknown[];
      dailyOhlc: unknown[];
      volume: unknown[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.ok).toBe(true);
    expect(report.asset.assetKey).toBe("poe2scout:divine");
    expect(report.asset.assetName.toLowerCase()).toContain("divine");
    expect(report.asset.category).toEqual(expect.any(String));
    expect(report.hourly.length).toBeGreaterThan(0);
    expect(report.dailyOhlc.length).toBeGreaterThan(0);
    expect(Array.isArray(report.volume)).toBe(true);
  }, 30_000);

  it.each(["asset-research", "asset-history"])("reports missing %s assets as the shared CSV", (command) => {
    const result = runCli(["report", command, "missing-asset", "--format", "csv"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe("ok,error,asset_id,notes\nfalse,asset_not_found,missing-asset,The asset id is not present in the current market browser state.\n");
  }, 30_000);

  it("rejects unknown report subcommands instead of silently running the manual report", () => {
    const result = runCli(["report", "unknown"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Unknown report command: unknown.");
    expect(result.stdout).toContain("Usage for report:");
    expect(result.stdout).toContain("npm run cli -- report graph-audit");
    expect(result.stdout).toContain("npm run cli -- report asset-research");
    expect(result.stdout).toContain("npm run cli -- report asset-history");
    expect(result.stdout).toContain("npm run cli -- report backtests");
    expect(result.stdout).toContain("npm run cli -- report --refresh");
    expect(result.stdout).not.toContain("# PoE2 Manual Arbitrage Dry Run");
  }, 30_000);

  it("rejects unknown scan and backtest subcommands before running a job", () => {
    for (const group of ["scan", "backtest"]) {
      const result = runCli([group, "unknown"]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain(`Unknown ${group} command: unknown.`);
      expect(result.stdout).toContain(`Usage for ${group}:`);
    }
  }, 30_000);

  it("renders the manual arbitrage report as a portable CSV handoff", () => {
    const result = runCli(["report", "--top", "5", "--format", "csv"], 60_000);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toContain("row_type,section,name,value,strategy_id,strategy_type,title");
    expect(result.stdout).toContain("summary,report,generated_at");
    expect(result.stdout).toContain("source_health,sources");
    expect(result.stdout).toContain("graph_metric,route_graph");
    expect(result.stdout).toContain("strategy,strategies");
    expect(result.stdout).toContain("backtest_summary,backtest,total_net_roi");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# PoE2 Manual Arbitrage Dry Run");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("applies route graph caps to standalone graph-audit reports", () => {
    const result = runCli(["report", "graph-audit", "--graph-max-edges", "25", "--graph-max-outgoing", "2", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      graphAudit: {
        maxEdges: number;
        maxOutgoing: number;
        retainedEdges: number;
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.graphAudit.maxEdges).toBe(25);
    expect(report.graphAudit.maxOutgoing).toBe(2);
    expect(report.graphAudit.retainedEdges).toBeLessThanOrEqual(25);
  }, 60_000);

  it("rejects invalid standalone route graph caps before report generation", () => {
    const result = runCli(["report", "graph-audit", "--graph-max-edges", "nope", "--graph-max-outgoing", "2", "--format", "json"], 60_000);
    const huge = runCli(["report", "graph-audit", "--graph-max-edges", "501", "--graph-max-outgoing", "2", "--format", "json"], 60_000);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("Invalid --graph-max-edges: nope. Use a positive integer.");
    expect(result.stdout).not.toContain("graphAudit");
    expect(result.stdout).not.toContain("strategies");
    expect(result.stdout).not.toContain("persistResult");
    expect(huge.status).toBe(1);
    expect(huge.stderr).toBe("");
    expect(huge.stdout.trim()).toBe("Invalid --graph-max-edges: 501. Use a positive integer up to 500.");
    expect(huge.stdout).not.toContain("graphAudit");
    expect(huge.stdout).not.toContain("strategies");
    expect(huge.stdout).not.toContain("persistResult");
  }, 60_000);

  it("applies route graph caps to manual arbitrage reports", () => {
    const result = runCli(["report", "--graph-max-edges", "30", "--graph-max-outgoing", "3", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      dryRun: {
        graphAudit: {
          maxEdges: number;
          maxOutgoing: number;
          retainedEdges: number;
        };
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.dryRun.graphAudit.maxEdges).toBe(30);
    expect(report.dryRun.graphAudit.maxOutgoing).toBe(3);
    expect(report.dryRun.graphAudit.retainedEdges).toBeLessThanOrEqual(30);
  }, 60_000);

  it("reports data refresh dry-run Postgres intent in JSON without writing", () => {
    const result = runCli(["data", "refresh", "--dry-run", "--persist-postgres", "--mode", "manual", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      dryRun: boolean;
      localCacheWritten: boolean;
      postgresWritten: boolean;
      persistMode: string;
      persistRequested: boolean;
      persistTarget: string;
      persistResult: {
        skipped: boolean;
        target: string;
        reason: string;
        actionItems: string[];
        commands: string[];
      };
      actionItems: string[];
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.dryRun).toBe(true);
    expect(report.localCacheWritten).toBe(false);
    expect(report.postgresWritten).toBe(false);
    expect(report.persistMode).toBe("manual");
    expect(report.persistRequested).toBe(true);
    expect(report.persistTarget).toBe("remote");
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "remote",
      reason: "DATABASE_URL is not configured.",
    });
    expect(report.persistResult.actionItems).toContain("Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(report.persistResult.commands).toContain("npm run cli -- db preflight");
    expect(report.persistResult.commands).toContain("npm run cli -- db migrate --dry-run");
    expect(report.persistResult.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(report.persistResult.commands).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(report.actionItems).toContain("Rerun data refresh without --dry-run only after dry-run output and preflight are acceptable.");
    expect(report.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(report.commands).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("reports data refresh cron mode from explicit mode and the legacy flag", () => {
    const explicitMode = runCli(["data", "refresh", "--dry-run", "--mode", "cron", "--format", "json"], 60_000);
    const legacyFlag = runCli(["data", "refresh", "--dry-run", "--cron", "--format", "json"], 60_000);

    for (const result of [explicitMode, legacyFlag]) {
      const report = JSON.parse(result.stdout) as {
        dryRun: boolean;
        persistMode: string;
        persistRequested: boolean;
        postgresWritten: boolean;
      };

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report.dryRun).toBe(true);
      expect(report.persistMode).toBe("cron");
      expect(report.persistRequested).toBe(false);
      expect(report.postgresWritten).toBe(false);
    }
  }, 120_000);

  it("renders data refresh dry-run local Postgres guidance in Markdown", () => {
    const result = runCli(["data", "refresh", "--dry-run", "--persist-postgres", "--local", "--format", "markdown"], 60_000);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Ingestion Dry Run");
    expect(result.stdout).toContain("- dry run: yes");
    expect(result.stdout).toContain("- local cache written: no");
    expect(result.stdout).toContain("- Postgres written: no");
    expect(result.stdout).toContain("- persist mode: manual");
    expect(result.stdout).toContain("- persist requested: yes");
    expect(result.stdout).toContain("- persist target: local");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("- Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(result.stdout).toContain("- Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(result.stdout).toContain("- Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("- npm run db:local:config");
    expect(result.stdout).toContain("- npm run db:local:up");
    expect(result.stdout).toContain("- npm run db:local:ps");
    expect(result.stdout).toContain("- npm run cli -- db preflight --local");
    expect(result.stdout).toContain("- npm run cli -- db migrate --dry-run --local");
    expect(result.stdout).toContain("- npm run cli -- data audit --local --format markdown");
    expect(result.stdout).not.toContain("- npm run cli -- data refresh --persist-postgres --local --format markdown");
    expect(result.stdout).toContain("## Postgres Persist");
    expect(result.stdout).toContain("- target: local");
    expect(result.stdout).toContain("- reason: POT_LOCAL_DATABASE_URL is not configured.");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("reports data refresh dry-run local Postgres recovery commands in JSON", () => {
    const result = runCli(["data", "refresh", "--dry-run", "--persist-postgres", "--local", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      persistTarget: string;
      persistResult: {
        skipped: boolean;
        target: string;
        actionItems: string[];
        commands: string[];
      };
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.persistTarget).toBe("local");
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "local",
    });
    expect(report.persistResult.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.persistResult.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(report.persistResult.commands).toEqual(expect.arrayContaining([
      "npm run db:local:config",
      "npm run db:local:up",
      "npm run db:local:ps",
      "npm run cli -- db preflight --local",
      "npm run cli -- db migrate --dry-run --local",
      "npm run cli -- data audit --local --format markdown",
    ]));
    expect(report.persistResult.commands).not.toContain("npm run cli -- data refresh --persist-postgres --local --format markdown");
    expect(report.commands).toContain("npm run cli -- data audit --local --format markdown");
    expect(report.commands).not.toContain("npm run cli -- data refresh --persist-postgres --local --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("renders data refresh dry-run local Postgres recovery as CSV", () => {
    const result = runCli(["data", "refresh", "--dry-run", "--persist-postgres", "--local", "--format", "csv"], 60_000);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,section,name,value,target,status,source_id,source_status,notes,manual_boundary");
    expect(result.stdout).toContain("summary,ingestion,dry_run,yes,local,dry_run");
    expect(result.stdout).toContain("summary,ingestion,local_cache_written,no,local,dry_run");
    expect(result.stdout).toContain("summary,ingestion,postgres_written,no,local,dry_run");
    expect(result.stdout).toContain("summary,ingestion,persist_mode,manual,local,dry_run");
    expect(result.stdout).toContain("summary,ingestion,persist_requested,yes,local,dry_run");
    expect(result.stdout).toContain("source_status,sources,poe2scout,,local");
    expect(result.stdout).toContain("action_item,action_items,item_1,Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.,local,required");
    expect(result.stdout).toContain("command,next_commands,command_4,npm run cli -- db preflight --local,local,required");
    expect(result.stdout).toContain("persist,postgres,skipped,yes,local,skipped");
    expect(result.stdout).toContain("persist,postgres,reason,POT_LOCAL_DATABASE_URL is not configured.,local,skipped");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Ingestion Dry Run");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("renders skipped data refresh Postgres persistence when no database URL is configured", () => {
    const result = runCli(["data", "refresh", "--persist-postgres", "--format", "markdown"], 60_000);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Postgres Persist Result");
    expect(result.stdout).toContain("- skipped: yes");
    expect(result.stdout).toContain("- target: remote");
    expect(result.stdout).toContain("- reason: DATABASE_URL is not configured.");
    expect(result.stdout).toContain("# Data Refresh");
    expect(result.stdout).toContain("- persist mode: manual");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("- Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("- npm run cli -- db preflight");
    expect(result.stdout).toContain("- npm run cli -- db migrate --dry-run");
    expect(result.stdout).toContain("- npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("- npm run cli -- data refresh --persist-postgres --format markdown");
    expect(result.stdout).toContain("Saved ");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("renders skipped data refresh Postgres persistence as CSV", () => {
    const result = runCli(["data", "refresh", "--persist-postgres", "--format", "csv"], 60_000);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toBe("row_type,section,name,value,target,status,source_id,source_status,notes,manual_boundary");
    expect(result.stdout).toContain("summary,ingestion,dry_run,no,remote,refreshed");
    expect(result.stdout).toContain("summary,ingestion,local_cache_written,yes,remote,refreshed");
    expect(result.stdout).toContain("summary,ingestion,postgres_written,no,remote,refreshed");
    expect(result.stdout).toContain("summary,ingestion,persist_mode,manual,remote,refreshed");
    expect(result.stdout).toContain("summary,ingestion,persist_requested,yes,remote,refreshed");
    expect(result.stdout).toContain("action_item,action_items,item_1,Set DATABASE_URL before rerunning with --persist-postgres.,remote,required");
    expect(result.stdout).toContain("command,next_commands,command_1,npm run cli -- db preflight,remote,required");
    expect(result.stdout).toContain("persist,postgres,skipped,yes,remote,skipped");
    expect(result.stdout).toContain("persist,postgres,reason,DATABASE_URL is not configured.,remote,skipped");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Postgres Persist Result");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("reports data refresh JSON as a compact audit summary", () => {
    const result = runCli(["data", "refresh", "--mode", "cron", "--persist-postgres", "--format", "json"], 60_000);
    const report = JSON.parse(result.stdout) as {
      dryRun: boolean;
      localCacheWritten: boolean;
      postgresWritten: boolean;
      persistMode: string;
      persistRequested: boolean;
      persistTarget: string;
      persistResult: {
        skipped: boolean;
        target: string;
        reason: string;
        commands: string[];
      };
      audit: {
        marketSnapshots: number;
        exchangePairs: number;
        latestSnapshotHash: string | null;
      };
      actionItems: string[];
      commands: string[];
      state?: unknown;
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.dryRun).toBe(false);
    expect(report.localCacheWritten).toBe(true);
    expect(report.postgresWritten).toBe(false);
    expect(report.persistMode).toBe("cron");
    expect(report.persistRequested).toBe(true);
    expect(report.persistTarget).toBe("remote");
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "remote",
      reason: "DATABASE_URL is not configured.",
    });
    expect(report.persistResult.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(report.persistResult.commands).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(report.audit.marketSnapshots).toBeGreaterThan(0);
    expect(report.audit.exchangePairs).toBeGreaterThanOrEqual(0);
    expect(report.audit.latestSnapshotHash).toEqual(expect.any(String));
    expect(report.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(report.commands).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(report.state).toBeUndefined();
    expect(result.stdout.length).toBeLessThan(200_000);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 60_000);

  it("renders data backfill preview as an audit-ready Markdown report", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-13",
      "--to",
      "2026-06-14",
      "--max-hours",
      "25",
      "--format",
      "markdown",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Data Backfill");
    expect(result.stdout).toContain("- max hours: 25");
    expect(result.stdout).toContain("- persist requested: no");
    expect(result.stdout).toContain("- Postgres written: no");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("Review the reconstructed hours before persisting.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("npm run cli -- db migrate --dry-run");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders data backfill preview JSON with write safety evidence", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-13",
      "--to",
      "2026-06-14",
      "--max-hours",
      "25",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      persistRequested: boolean;
      postgresWritten: boolean;
      persistResult: null;
      maxHours: number;
      actionItems: string[];
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.persistRequested).toBe(false);
    expect(report.postgresWritten).toBe(false);
    expect(report.persistResult).toBeNull();
    expect(report.maxHours).toBe(25);
    expect(report.actionItems.join(" ")).toContain("Review the reconstructed hours");
    expect(report.commands).toEqual(expect.arrayContaining([
      expect.stringContaining("npm run cli -- data backfill --from"),
      "npm run cli -- db migrate --dry-run",
    ]));
    expect(report.commands
      .filter((command) => command.includes("data backfill"))
      .every((command) => command.includes("--max-hours 25"))).toBe(true);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders data backfill preview as a portable CSV handoff", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-13",
      "--to",
      "2026-06-14",
      "--max-hours",
      "25",
      "--format",
      "csv",
    ]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,section,name,value,snapshot_hour,snapshot_count,asset_count,sources,volume_proxy_ex,target,status,notes");
    expect(result.stdout).toContain("summary,window,from,2026-06-13");
    expect(result.stdout).toContain("summary,window,to,2026-06-14");
    expect(result.stdout).toContain("summary,window,max_hours,25");
    expect(result.stdout).toContain("summary,persistence,persist_requested,no");
    expect(result.stdout).toContain("summary,persistence,postgres_written,no");
    expect(result.stdout).toContain("hour,backfill_hour,none,0,none,0,0,none,0.00");
    expect(result.stdout).toContain("action_item,action_items,item_1,Review the reconstructed hours before persisting.");
    expect(result.stdout).toContain("command,next_commands,command_1,npm run cli -- data backfill --from");
    expect(result.stdout).not.toContain("# Data Backfill");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped data backfill Postgres persistence as CSV recovery rows", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-13",
      "--to",
      "2026-06-14",
      "--max-hours",
      "25",
      "--persist-postgres",
      "--format",
      "csv",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("summary,persistence,persist_requested,yes");
    expect(result.stdout).toContain("summary,persistence,postgres_written,no");
    expect(result.stdout).toContain("persist,postgres,skipped,yes,,,,,,remote,skipped");
    expect(result.stdout).toContain("persist,postgres,reason,DATABASE_URL is not configured.,,,,,,remote,skipped");
    expect(result.stdout).toContain("command,next_commands,command_2,npm run cli -- db preflight");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped data backfill Postgres persistence with safe recovery commands", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-13",
      "--to",
      "2026-06-14",
      "--max-hours",
      "25",
      "--persist-postgres",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      persistRequested: boolean;
      postgresWritten: boolean;
      persistResult: {
        skipped: boolean;
        target: string;
        reason: string;
        commands: string[];
      };
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.persistRequested).toBe(true);
    expect(report.postgresWritten).toBe(false);
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "remote",
      reason: "DATABASE_URL is not configured.",
    });
    expect(report.commands).toEqual(expect.arrayContaining([
      expect.stringContaining("npm run cli -- data backfill --from"),
      "npm run cli -- db preflight",
      "npm run cli -- db migrate --dry-run",
      "npm run cli -- data audit --remote --format markdown",
    ]));
    expect(report.commands).not.toEqual(expect.arrayContaining([expect.stringContaining("--persist-postgres")]));
    expect(report.persistResult.commands).not.toEqual(expect.arrayContaining([expect.stringContaining("--persist-postgres")]));
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders recoverable data backfill argument errors", () => {
    const result = runCli(["data", "backfill", "--format", "markdown"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("data backfill requires --from and --to.");
    expect(result.stdout).toContain("Usage for data:");
    expect(result.stdout).toContain("Examples:");
    expect(result.stdout).toContain("npm run cli -- data backfill --from 2026-06-13 --to 2026-06-14 --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("rejects invalid data backfill windows through clean CLI output", () => {
    const invalidFrom = runCli(["data", "backfill", "--from", "nope", "--to", "2026-06-14", "--format", "json"]);
    const reversed = runCli(["data", "backfill", "--from", "2026-06-15", "--to", "2026-06-14", "--format", "json"]);

    expect(invalidFrom.status).toBe(1);
    expect(invalidFrom.stderr).toBe("");
    expect(invalidFrom.stdout).toContain("Invalid --from: nope");
    expect(invalidFrom.stdout).not.toContain("# Data Backfill");

    expect(reversed.status).toBe(1);
    expect(reversed.stderr).toBe("");
    expect(reversed.stdout).toContain("--from must be before or equal to --to.");
    expect(reversed.stdout).not.toContain("# Data Backfill");
  }, 30_000);

  it("rejects invalid data backfill max-hours through clean CLI output", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-18",
      "--to",
      "2026-06-19",
      "--max-hours",
      "nope",
      "--format",
      "json",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Invalid --max-hours: nope. Use a positive integer.");
    expect(result.stdout).not.toContain("candidateHistoryPoints");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("rejects unknown data backfill sources through clean CLI output", () => {
    const result = runCli([
      "data",
      "backfill",
      "--from",
      "2026-06-18",
      "--to",
      "2026-06-19",
      "--source",
      "not-a-real-source",
      "--format",
      "json",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Unknown source: not-a-real-source.");
    expect(result.stdout).toContain("Available sources: poe2db, poe2scout, poe_ninja.");
    expect(result.stdout).not.toContain("candidateHistoryPoints");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders ingestion status as an ops-safe Markdown report", () => {
    const result = runCli(["ingestion", "status", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Ingestion Status");
    expect(result.stdout).toContain("## Cache Freshness");
    expect(result.stdout).toContain("## Cron Readiness");
    expect(result.stdout).toContain("## Remote Warehouse");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("npm run cli -- ingestion status --format markdown");
    expect(result.stdout).toContain("npm run cli -- data refresh --dry-run --format markdown");
    expect(result.stdout).toContain("DATABASE_URL");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders ingestion status as an ops-safe CSV report", () => {
    const result = runCli(["ingestion", "status", "--format", "csv"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("cache_freshness");
    expect(result.stdout).toContain("remote_latest_ingestion_status");
    expect(result.stdout).toContain("cron_production_ready");
    expect(result.stdout.split("\n")[0]).toContain("commands");
    expect(result.stdout).toContain("npm run cli -- ingestion status --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password=");
  }, 30_000);

  it("renders database status without requiring credentials", () => {
    const result = runCli(["db", "status", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Database Status");
    expect(result.stdout).toContain("- target: remote");
    expect(result.stdout).toContain("- env var: DATABASE_URL");
    expect(result.stdout).toContain("- configured: no");
    expect(result.stdout).toContain("- database: DATABASE_URL not set");
    expect(result.stdout).toContain("- pending 0001_postgres_foundation");
    expect(result.stdout).toContain("- pending 0002_strategy_run_membership");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("Set DATABASE_URL for the remote warehouse.");
    expect(result.stdout).toContain("Run npm run cli -- db preflight before applying migrations or persisting data.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("npm run cli -- db preflight");
    expect(result.stdout).toContain("npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders database status as a portable CSV recovery handoff", () => {
    const result = runCli(["db", "status", "--format", "csv"]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,target,section,name,value,status,local_value,warehouse_value,direction,action_items,commands,manual_boundary,notes");
    expect(result.stdout).toContain("database_status,remote,database,env_var,DATABASE_URL");
    expect(result.stdout).toContain("database_status,remote,database,database,DATABASE_URL not set,not_configured");
    expect(result.stdout).toContain("database_status,remote,database,configured,false,not_configured");
    expect(result.stdout).toContain("database_status,remote,database,migrations_pending,2,pending");
    expect(result.stdout).toContain("action_item,remote,database,action_1,Set DATABASE_URL for the remote warehouse.");
    expect(result.stdout).toContain("command,remote,database,command_1,npm run cli -- db preflight");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Database Status");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders local database status JSON with recovery commands", () => {
    const result = runCli(["db", "status", "--local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      target: string;
      envVar: string;
      configured: boolean;
      connected: boolean;
      actionItems: string[];
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report).toMatchObject({
      target: "local",
      envVar: "POT_LOCAL_DATABASE_URL",
      configured: false,
      connected: false,
    });
    expect(report.actionItems).toEqual([
      "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
      "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
      "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
      "Run npm run cli -- db preflight --local before applying migrations or persisting data.",
    ]);
    expect(report.commands).toEqual(expect.arrayContaining([
      "npm run db:local:config",
      "npm run db:local:up",
      "npm run db:local:ps",
      "npm run cli -- db preflight --local",
      "npm run cli -- db migrate --dry-run --local",
      "npm run cli -- data audit --local --format markdown",
    ]));
    expect(report.commands).not.toContain("npm run cli -- data refresh --persist-postgres --local --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders migration dry-run fingerprints without requiring credentials", () => {
    const result = runCli(["db", "migrate", "--dry-run", "--local", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Database Migration Dry Run");
    expect(result.stdout).toContain("- target: local");
    expect(result.stdout).toContain("## 0001_postgres_foundation");
    expect(result.stdout).toMatch(/- SQL SHA-256: [a-f0-9]{64}/);
    expect(result.stdout).toMatch(/- statement count: [1-9][0-9]*/);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders migration dry-run fingerprints as portable CSV without SQL bodies", () => {
    const result = runCli(["db", "migrate", "--dry-run", "--local", "--format", "csv"]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,target,section,name,value,status,local_value,warehouse_value,direction,action_items,commands,manual_boundary,notes");
    expect(result.stdout).toContain("migration_dry_run,local,database,dry_run,true,dry_run");
    expect(result.stdout).toContain("migration_dry_run,local,database,env_var,POT_LOCAL_DATABASE_URL");
    expect(result.stdout).toContain("migration_dry_run,local,database,migrations_planned,2");
    expect(result.stdout).toContain("migration,local,migration_plan,0001_postgres_foundation,Postgres market warehouse foundation,planned");
    expect(result.stdout).toMatch(/migration_metric,local,migration_plan,0001_postgres_foundation\.sql_sha256,[a-f0-9]{64}/);
    expect(result.stdout).toMatch(/migration_metric,local,migration_plan,0001_postgres_foundation\.statement_count,[1-9][0-9]*/);
    expect(result.stdout).toContain("migration,local,migration_plan,0002_strategy_run_membership,Strategy research run membership,planned");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Database Migration Dry Run");
    expect(result.stdout).not.toContain("CREATE TABLE");
    expect(result.stdout).not.toContain("ALTER TABLE");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders local database preflight without requiring credentials", () => {
    const result = runCli(["db", "preflight", "--local", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Database Preflight");
    expect(result.stdout).toContain("- target: local");
    expect(result.stdout).toContain("- env var: POT_LOCAL_DATABASE_URL");
    expect(result.stdout).toContain("- status: not_configured");
    expect(result.stdout).toContain("## Local Runtime");
    expect(result.stdout).toContain("- compose file: present");
    expect(result.stdout).toContain("- config command: npm run db:local:config");
    expect(result.stdout).toContain("- up command: npm run db:local:up");
    expect(result.stdout).toContain("- ps command: npm run db:local:ps");
    expect(result.stdout).toContain("- down command: npm run db:local:down");
    expect(result.stdout).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(result.stdout).toContain("Copy the commented POT_LOCAL_DATABASE_URL sample from .env.example into .env.local when using docker-compose.local.yml.");
    expect(result.stdout).toContain("npm run db:local:config");
    expect(result.stdout).toContain("npm run db:local:up");
    expect(result.stdout).toContain("npm run db:local:ps");
    expect(result.stdout).toContain("npm run cli -- db migrate --dry-run --local");
    expect(result.stdout).toContain("npm run cli -- data audit --local");
    expect(result.stdout).toContain("npm run cli -- phase verify --local-only --refresh-cache");
    expect(result.stdout).not.toContain("- npm run cli -- db migrate --local");
    expect(result.stdout).not.toContain("- npm run cli -- data refresh --persist-postgres --local");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders local database preflight JSON without requiring credentials", () => {
    const result = runCli(["db", "preflight", "--local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      target: string;
      envVar: string;
      status: string;
      configured: boolean;
      connected: boolean;
      migrationsPlanned: number;
      localRuntime?: {
        status: string;
        composeFilePresent: boolean;
        dockerCliAvailable: boolean;
        dockerComposeAvailable: boolean;
        composeConfigValid: boolean | null;
        commands: {
          config: string;
          up: string;
          ps: string;
          down: string;
        };
      };
      actionItems: string[];
      commands: string[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report).toMatchObject({
      target: "local",
      envVar: "POT_LOCAL_DATABASE_URL",
      status: "not_configured",
      configured: false,
      connected: false,
      migrationsPlanned: 2,
    });
    expect(report.actionItems.join(" ")).toContain("POT_LOCAL_DATABASE_URL");
    expect(report.actionItems).toContain("Copy the commented POT_LOCAL_DATABASE_URL sample from .env.example into .env.local when using docker-compose.local.yml.");
    expect(report.localRuntime).toMatchObject({
      composeFilePresent: true,
      commands: {
        config: "npm run db:local:config",
        up: "npm run db:local:up",
        ps: "npm run db:local:ps",
        down: "npm run db:local:down",
      },
    });
    expect(typeof report.localRuntime?.dockerCliAvailable).toBe("boolean");
    expect(typeof report.localRuntime?.dockerComposeAvailable).toBe("boolean");
    expect(["ready", "missing_compose_file", "missing_docker", "missing_compose", "invalid_compose_config"]).toContain(report.localRuntime?.status);
    expect([true, false, null]).toContain(report.localRuntime?.composeConfigValid ?? null);
    if (report.localRuntime?.status === "missing_docker") {
      expect(report.actionItems).toContain("Install Docker Desktop or put docker on PATH before using the project local Postgres service.");
      expect(report.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
      expect(report.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    }
    expect(report.commands).toContain("npm run db:local:config");
    expect(report.commands).toContain("npm run db:local:up");
    expect(report.commands).toContain("npm run db:local:ps");
    expect(report.commands).toContain("npm run cli -- db migrate --dry-run --local");
    expect(report.commands).toContain("npm run cli -- data audit --local");
    expect(report.commands).toContain("npm run cli -- phase verify --local-only --refresh-cache");
    expect(report.commands).not.toContain("npm run cli -- db migrate --local");
    expect(report.commands).not.toContain("npm run cli -- data refresh --persist-postgres --local");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders local database preflight as a portable CSV recovery handoff", () => {
    const result = runCli(["db", "preflight", "--local", "--format", "csv"]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,target,section,name,value,status,local_value,warehouse_value,direction,action_items,commands,manual_boundary,notes");
    expect(result.stdout).toContain("preflight_status,local,database,status,not_configured,not_configured");
    expect(result.stdout).toContain("preflight_status,local,database,env_var,POT_LOCAL_DATABASE_URL");
    expect(result.stdout).toContain("preflight_metric,local,database,migrations_pending,2,pending");
    expect(result.stdout).toContain("local_runtime,local,local_runtime,status,");
    expect(result.stdout).toContain("local_runtime,local,local_runtime,config_command,npm run db:local:config");
    expect(result.stdout).toContain("action_item,local,preflight,action_1,Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(result.stdout).toContain("action_item,local,preflight,action_2,Copy the commented POT_LOCAL_DATABASE_URL sample from .env.example into .env.local when using docker-compose.local.yml.");
    expect(result.stdout).toContain("command,local,preflight,command_1,npm run db:local:config");
    expect(result.stdout).toContain("command,local,preflight,command_5,npm run cli -- db migrate --dry-run --local");
    expect(result.stdout).toContain('note,local,preflight,note_1,"This preflight does not apply migrations');
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Database Preflight");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders remote and local warehouse audit action items in one command", () => {
    const result = runCli(["data", "audit", "--remote", "--local", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Data Audit");
    expect(result.stdout).toContain("samples:");
    expect(result.stdout).toContain("endpoint:");
    expect(result.stdout).toContain("## Cache / Remote Warehouse Comparison");
    expect(result.stdout).toContain("## Cache / Local Warehouse Comparison");
    expect(result.stdout).toContain("- market snapshot row delta: unavailable (unknown)");
    expect(result.stdout).toContain("- source health row delta: unavailable (unknown)");
    expect(result.stdout).toContain("Set DATABASE_URL for the remote warehouse.");
    expect(result.stdout).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(result.stdout).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(result.stdout).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(result.stdout).toContain("Run npm run cli -- db status after configuring the database URL.");
    expect(result.stdout).toContain("Run npm run cli -- db status --local after configuring the database URL.");
    expect(result.stdout).toContain("Run npm run cli -- db preflight --local before any local warehouse write.");
    expect(result.stdout).toContain("Run npm run cli -- db migrate --dry-run --local to inspect pending local schema changes.");
    expect(result.stdout).toContain("After preflight and dry-run migration review, run npm run cli -- data refresh --persist-postgres --local --format markdown to seed the local warehouse from the current cache.");
    expect(result.stdout).not.toContain("postgres://");
  }, 30_000);

  it("keeps distinct default database behavior for data audit and sync status", () => {
    const audit = runCli(["data", "audit", "--format", "json"]);
    const sync = runCli(["sync", "status", "--format", "json"]);
    const auditReport = JSON.parse(audit.stdout) as {
      target: string;
      database?: unknown;
      comparison?: unknown;
      remoteComparison?: unknown;
    };
    const syncReport = JSON.parse(sync.stdout) as {
      target: string;
      database: { target: string };
      comparison: { status: string };
      remoteComparison: { status: string };
    };

    expect(audit.status).toBe(0);
    expect(audit.stderr).toBe("");
    expect(auditReport.target).toBe("remote");
    expect(auditReport).not.toHaveProperty("database");
    expect(auditReport).not.toHaveProperty("comparison");
    expect(auditReport).not.toHaveProperty("remoteComparison");
    expect(sync.status).toBe(0);
    expect(sync.stderr).toBe("");
    expect(syncReport.target).toBe("remote");
    expect(syncReport.database.target).toBe("remote");
    expect(syncReport.comparison.status).toBe("not_configured");
    expect(syncReport.remoteComparison).toEqual(syncReport.comparison);
  }, 30_000);

  it("renders data audit JSON with database recovery commands for both targets", () => {
    const result = runCli(["data", "audit", "--remote", "--local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      databaseTargets: {
        remote: { database: { actionItems: string[]; commands: string[] } };
        local: { database: { actionItems: string[]; commands: string[] } };
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.databaseTargets.remote.database.actionItems).toContain("Set DATABASE_URL for the remote warehouse.");
    expect(report.databaseTargets.remote.database.commands).toEqual(expect.arrayContaining([
      "npm run cli -- db preflight",
      "npm run cli -- data audit --remote --format markdown",
    ]));
    expect(report.databaseTargets.remote.database.commands).not.toContain("npm run cli -- data refresh --persist-postgres --format markdown");
    expect(report.databaseTargets.local.database.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.databaseTargets.local.database.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(report.databaseTargets.local.database.commands).toEqual(expect.arrayContaining([
      "npm run db:local:config",
      "npm run db:local:up",
      "npm run cli -- db preflight --local",
      "npm run cli -- data audit --local --format markdown",
    ]));
    expect(report.databaseTargets.local.database.commands).not.toContain("npm run cli -- data refresh --persist-postgres --local --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("keeps remote as the primary sync status target when auditing both warehouses", () => {
    const result = runCli(["sync", "status", "--local", "--remote", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      database: { target: string };
      remoteComparison: { status: string };
      databaseTargets: {
        remote: { database: { target: string }; comparison: { status: string } };
        local: { database: { target: string } };
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(Object.keys(report.databaseTargets)).toEqual(["remote", "local"]);
    expect(report.databaseTargets.remote.database.target).toBe("remote");
    expect(report.databaseTargets.local.database.target).toBe("local");
    expect(report.database).toEqual(report.databaseTargets.remote.database);
    expect(report.remoteComparison).toEqual(report.databaseTargets.remote.comparison);
  }, 30_000);

  it("renders single-target data audit JSON with target-neutral comparison", () => {
    const result = runCli(["data", "audit", "--local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      target: string;
      comparison: { status: string; rowDeltaDirections?: { marketSnapshots: string }; actionItems: string[] };
      remoteComparison: { status: string; rowDeltaDirections?: { marketSnapshots: string }; actionItems: string[] };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.target).toBe("local");
    expect(report.comparison.status).toBe("not_configured");
    expect(report.comparison.rowDeltaDirections?.marketSnapshots).toBe("unknown");
    expect(report.comparison.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.comparison.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(report.comparison.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(report.comparison.actionItems).toContain("Run npm run cli -- db preflight --local before any local warehouse write.");
    expect(report.remoteComparison.status).toBe("not_configured");
    expect(report.remoteComparison.rowDeltaDirections?.marketSnapshots).toBe("unknown");
    expect(report.remoteComparison.actionItems).toEqual(report.comparison.actionItems);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders data audit CSV with local cache and warehouse targets", () => {
    const result = runCli(["data", "audit", "--remote", "--local", "--format", "csv"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("row_type,target,section,name,value,status,local_value,warehouse_value");
    expect(result.stdout).toContain("local_metric,local,cache,market_snapshots");
    expect(result.stdout).toContain("source_status,local,source_health");
    expect(result.stdout).toContain("source_detail,local,source_health");
    expect(result.stdout).toMatch(/source_detail,local,source_health,[^\n]*(https:\/\/|fixture:)/);
    expect(result.stdout).toContain("comparison,remote,warehouse,status");
    expect(result.stdout).toContain("database_status,local,database,configured,false,not_configured");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Data Audit");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders sync status JSON with local database recovery commands", () => {
    const result = runCli(["sync", "status", "--local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      target: string;
      database: { actionItems: string[]; commands: string[] };
      comparison: { status: string; actionItems: string[] };
      remoteComparison: { status: string; actionItems: string[] };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.target).toBe("local");
    expect(report.database.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.database.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(report.comparison.status).toBe("not_configured");
    expect(report.comparison.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.comparison.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(report.comparison.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(report.comparison.actionItems).toContain("Run npm run cli -- db preflight --local before any local warehouse write.");
    expect(report.comparison.actionItems).toContain("Run npm run cli -- db migrate --dry-run --local to inspect pending local schema changes.");
    expect(report.comparison.actionItems).toContain("Run npm run cli -- data audit --local --format markdown to verify local row counts and latest snapshot hash.");
    expect(report.remoteComparison.actionItems).toEqual(report.comparison.actionItems);
    expect(report.database.commands).toEqual(expect.arrayContaining([
      "npm run cli -- db preflight --local",
      "npm run cli -- data audit --local --format markdown",
    ]));
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders sync status CSV with local recovery commands", () => {
    const result = runCli(["sync", "status", "--local", "--format", "csv"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("row_type,target,section,name,value,status,local_value,warehouse_value");
    expect(result.stdout).toContain("comparison,local,warehouse,status");
    expect(result.stdout).toContain("action_item,local,warehouse");
    expect(result.stdout).toContain("command,local,database");
    expect(result.stdout).toContain("npm run cli -- data audit --local --format markdown");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Data Audit");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders sync pull failures as ops-safe Markdown", () => {
    const result = runCli(["sync", "pull", "--from", "remote", "--format", "markdown"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Sync Pull");
    expect(result.stdout).toContain("- source: remote");
    expect(result.stdout).toContain("- wrote local cache: no");
    expect(result.stdout).toContain("- error: DATABASE_URL is not configured.");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("Set DATABASE_URL for the remote warehouse.");
    expect(result.stdout).toContain("Run npm run cli -- db preflight before retrying sync pull.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("npm run cli -- db preflight");
    expect(result.stdout).toContain("npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).toContain("npm run cli -- sync pull --from remote --format markdown");
    expect(result.stdout).not.toMatch(/- npm run cli -- db migrate\r?\n/);
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders sync pull failures as a portable CSV recovery handoff", () => {
    const result = runCli(["sync", "pull", "--from", "remote", "--format", "csv"]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(rows[0]).toBe("row_type,source,section,name,value,status,local_value,pulled_value,merged_value,write_mode,recommended_action,recommended_write_mode,notes,manual_boundary");
    expect(result.stdout).toContain("summary,remote,result,ok,no,failed");
    expect(result.stdout).toContain("summary,remote,error,error,DATABASE_URL is not configured.,failed");
    expect(result.stdout).toContain("action_item,remote,recovery,item_1,Set DATABASE_URL for the remote warehouse.,required");
    expect(result.stdout).toContain("command,remote,next_commands,command_1,npm run cli -- db preflight,required");
    expect(result.stdout).toContain("command,remote,next_commands,command_5,npm run cli -- sync pull --from remote --format markdown,required");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Sync Pull");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders local sync pull recovery commands in JSON", () => {
    const result = runCli(["sync", "pull", "--from", "local", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      source: string;
      wrote: boolean;
      errorMessage: string;
      actionItems: string[];
      commands: string[];
    };

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(report).toMatchObject({
      ok: false,
      source: "local",
      wrote: false,
      errorMessage: "POT_LOCAL_DATABASE_URL is not configured.",
    });
    expect(report.actionItems).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(report.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(report.commands).toEqual(expect.arrayContaining([
      "npm run db:local:config",
      "npm run db:local:up",
      "npm run db:local:ps",
      "npm run cli -- db preflight --local",
      "npm run cli -- data audit --local --format markdown",
      "npm run cli -- sync pull --from local --format markdown",
    ]));
    expect(report.commands).not.toContain("npm run cli -- db migrate --local");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("postgresql://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("filters strategy scan JSON output by scanner filter arguments", () => {
    const result = runCli([
      "scan",
      "--family",
      "baseline",
      "--type",
      "cross_currency_flip",
      "--source",
      "poe2scout",
      "--min-roi",
      "0.02",
      "--min-liquidity",
      "10",
      "--top",
      "5",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      strategies: {
        type: string;
        familyLabel: string;
        sourceRefs: { sourceId: string }[];
      }[];
      filters: {
        minRoiPct: number;
        minLiquidityScore: number;
        type: string;
        family: string;
        sourceId: string;
      };
      candidateCount: number;
      filteredCount: number;
      top: number;
      pool: number;
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.filters).toMatchObject({
      minRoiPct: 2,
      minLiquidityScore: 10,
      type: "cross_currency_flip",
      family: "baseline",
      sourceId: "poe2scout",
    });
    expect(report.top).toBe(5);
    expect(report.pool).toBeGreaterThanOrEqual(report.top);
    expect(report.candidateCount).toBeGreaterThanOrEqual(report.filteredCount);
    expect(report.filteredCount).toBe(report.strategies.length);
    expect(report.strategies.length).toBeGreaterThan(0);
    expect(report.strategies.every((strategy) => strategy.type === "cross_currency_flip")).toBe(true);
    expect(report.strategies.every((strategy) => strategy.familyLabel === "baseline")).toBe(true);
    expect(report.strategies.every((strategy) => strategy.sourceRefs.some((ref) => ref.sourceId === "poe2scout"))).toBe(true);
  }, 30_000);

  it("rejects invalid strategy scan graph caps before persistence", () => {
    const result = runCli(["scan", "--graph-max-outgoing", "nope", "--persist-postgres", "--format", "json"]);
    const huge = runCli(["scan", "--graph-max-outgoing", "51", "--persist-postgres", "--format", "json"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("Invalid --graph-max-outgoing: nope. Use a positive integer.");
    expect(result.stdout).not.toContain("graphAudit");
    expect(result.stdout).not.toContain("strategies");
    expect(result.stdout).not.toContain("persistResult");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
    expect(huge.status).toBe(1);
    expect(huge.stderr).toBe("");
    expect(huge.stdout.trim()).toBe("Invalid --graph-max-outgoing: 51. Use a positive integer up to 50.");
    expect(huge.stdout).not.toContain("graphAudit");
    expect(huge.stdout).not.toContain("strategies");
    expect(huge.stdout).not.toContain("persistResult");
    expect(huge.stdout).not.toContain("postgres://");
    expect(huge.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped strategy scan Postgres persistence with recovery guidance", () => {
    const result = runCli(["scan", "--top", "5", "--persist-postgres", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      persistResult: {
        skipped: boolean;
        target: string;
        reason: string;
        actionItems: string[];
        commands: string[];
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "remote",
      reason: "DATABASE_URL is not configured.",
    });
    expect(report.persistResult.actionItems).toContain("Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(report.persistResult.actionItems).toContain("Run npm run cli -- db preflight before retrying Postgres persistence.");
    expect(report.persistResult.commands).toContain("npm run cli -- db preflight");
    expect(report.persistResult.commands).toContain("npm run cli -- db migrate --dry-run");
    expect(report.persistResult.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders skipped strategy scan Postgres persistence guidance in Markdown", () => {
    const result = runCli(["scan", "--top", "5", "--persist-postgres", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Strategy Scan Persist");
    expect(result.stdout).toContain("- skipped: yes");
    expect(result.stdout).toContain("- target: remote");
    expect(result.stdout).toContain("- reason: DATABASE_URL is not configured.");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("- Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("- npm run cli -- db preflight");
    expect(result.stdout).toContain("- npm run cli -- db migrate --dry-run");
    expect(result.stdout).toContain("- npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("filters quant scan CSV output by signal family", () => {
    const result = runCli(["quant", "scan", "--family", "trend_momentum", "--label", "watch", "--top", "5", "--format", "csv"]);
    const rows = result.stdout.trim().split("\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(rows[0]).toContain("family,label");
    expect(rows[0]).toContain("filter_family");
    expect(rows[0]).toContain("filter_label");
    expect(rows[0]).toContain("filter_preset");
    expect(rows[0]).toContain("filter_top");
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.slice(1).every((row) => row.includes(",trend_momentum,"))).toBe(true);
    expect(rows.slice(1).every((row) => row.endsWith(",trend_momentum,Watch,,5"))).toBe(true);
  }, 30_000);

  it("renders quant scan Markdown with filter provenance", () => {
    const result = runCli(["quant", "scan", "--family", "trend_momentum", "--label", "watch", "--top", "5", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Quant Signals");
    expect(result.stdout).toContain("- filter family: trend_momentum");
    expect(result.stdout).toContain("- filter label: Watch");
    expect(result.stdout).toContain("- filter preset: all");
    expect(result.stdout).toContain("- filter top: 5");
  }, 30_000);

  it("applies quant scan preset filters in CLI exports", () => {
    const presetResult = runCli(["quant", "scan", "--preset", "season-demand", "--top", "5", "--format", "markdown"]);

    expect(presetResult.status).toBe(0);
    expect(presetResult.stderr).toBe("");
    expect(presetResult.stdout).toContain("# Quant Signals");
    expect(presetResult.stdout).toContain("- filter family: season_phase");
    expect(presetResult.stdout).toContain("- filter label: Accumulate Candidate");
    expect(presetResult.stdout).toContain("- filter preset: season-demand");
    expect(presetResult.stdout).toContain("- filter top: 5");

    const overrideResult = runCli([
      "quant",
      "scan",
      "--preset",
      "cross-source-persistence",
      "--family",
      "season-phase",
      "--label",
      "accumulate",
      "--top",
      "5",
      "--format",
      "markdown",
    ]);

    expect(overrideResult.status).toBe(0);
    expect(overrideResult.stderr).toBe("");
    expect(overrideResult.stdout).toContain("- filter family: season_phase");
    expect(overrideResult.stdout).toContain("- filter label: Accumulate Candidate");
    expect(overrideResult.stdout).toContain("- filter preset: cross-source-persistence");
    expect(overrideResult.stdout).toContain("- filter top: 5");
  }, 30_000);

  it("renders skipped quant scan Postgres persistence guidance in Markdown", () => {
    const result = runCli(["quant", "scan", "--top", "5", "--persist-postgres", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Quant Signal Persist");
    expect(result.stdout).toContain("- skipped: yes");
    expect(result.stdout).toContain("- target: remote");
    expect(result.stdout).toContain("- reason: DATABASE_URL is not configured.");
    expect(result.stdout).toContain("## Action Items");
    expect(result.stdout).toContain("- Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(result.stdout).toContain("## Next Commands");
    expect(result.stdout).toContain("- npm run cli -- db preflight");
    expect(result.stdout).toContain("- npm run cli -- db migrate --dry-run");
    expect(result.stdout).toContain("- npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("filters quant backtest JSON output by family and label", () => {
    const result = runCli([
      "quant",
      "backtest",
      "--family",
      "trend_momentum",
      "--label",
      "watch",
      "--top",
      "8",
      "--max-windows",
      "6",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      horizonHours: number;
      observedHorizonHours: { min: number; median: number; max: number };
      trades: { family: string; label: string; horizonHours: number; observedHorizonHours: number }[];
      byFamily: Record<string, { count: number }>;
      byLabel: Record<string, { count: number }>;
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.trades.length).toBeGreaterThan(0);
    expect(report.trades.every((trade) => trade.family === "trend_momentum")).toBe(true);
    expect(report.trades.every((trade) => trade.label === "Watch")).toBe(true);
    expect(report.observedHorizonHours.min).toBeGreaterThanOrEqual(report.horizonHours);
    expect(report.trades.every((trade) => trade.observedHorizonHours >= trade.horizonHours)).toBe(true);
    expect(report.byFamily.trend_momentum.count).toBe(report.trades.length);
    expect(report.byLabel.Watch.count).toBe(report.trades.length);
  }, 30_000);

  it("applies quant backtest preset filters in CLI exports", () => {
    const result = runCli([
      "quant",
      "backtest",
      "--preset",
      "season-demand",
      "--top",
      "8",
      "--max-windows",
      "6",
      "--format",
      "markdown",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Quant Signal Backtest");
    expect(result.stdout).toContain("- filter family: season_phase");
    expect(result.stdout).toContain("- filter label: Accumulate Candidate");
    expect(result.stdout).toContain("- filter preset: season-demand");
    expect(result.stdout).toContain("- filter top: 8");
    expect(result.stdout).toContain("- observed horizon hours:");
  }, 30_000);

  it("rejects invalid quant backtest horizon hours before persistence", () => {
    const result = runCli([
      "quant",
      "backtest",
      "--horizon-hours",
      "nope",
      "--persist-postgres",
      "--format",
      "json",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("Invalid --horizon-hours: nope. Use a positive integer.");
    expect(result.stdout).not.toContain("horizonHours");
    expect(result.stdout).not.toContain("trades");
    expect(result.stdout).not.toContain("persistResult");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("rejects invalid quant backtest max windows before persistence", () => {
    const result = runCli([
      "quant",
      "backtest",
      "--max-windows",
      "nope",
      "--persist-postgres",
      "--format",
      "json",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("Invalid --max-windows: nope. Use a positive integer.");
    expect(result.stdout).not.toContain("windowCount");
    expect(result.stdout).not.toContain("trades");
    expect(result.stdout).not.toContain("persistResult");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("passes bounded replay controls into backtest JSON output", () => {
    const result = runCli([
      "backtest",
      "--capital-ex",
      "500",
      "--scan-top",
      "20",
      "--min-roi",
      "0.04",
      "--min-liquidity",
      "20",
      "--max-trades",
      "3",
      "--max-trades-per-type",
      "1",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      capitalEx: number;
      trades: unknown[];
      parameters: {
        capitalEx: number;
        scanTop: number;
        minRoi: number;
        minLiquidity: number;
        maxTradesPerWindow: number;
        maxTradesPerType: number;
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.parameters).toMatchObject({
      capitalEx: 500,
      scanTop: 20,
      minRoi: 0.04,
      minLiquidity: 20,
      maxTradesPerWindow: 3,
      maxTradesPerType: 1,
    });
    expect(report.capitalEx).toBe(500);
    expect(report.trades).toEqual([]);
  }, 30_000);

  it("rejects invalid backtest windows before saving or persistence", () => {
    const invalid = runCli(["backtest", "--from", "not-a-date", "--to", "2026-06-07", "--persist-postgres", "--format", "json"]);
    const reversed = runCli(["backtest", "--from", "2026-06-30", "--to", "2026-06-01", "--persist-postgres", "--format", "json"]);

    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toBe("");
    expect(invalid.stdout.trim()).toBe("Invalid --from: not-a-date. Use an ISO date or timestamp.");
    expect(invalid.stdout).not.toContain("trades");
    expect(invalid.stdout).not.toContain("persistResult");
    expect(invalid.stdout).not.toContain("postgres://");

    expect(reversed.status).toBe(1);
    expect(reversed.stderr).toBe("");
    expect(reversed.stdout.trim()).toBe("Invalid backtest window: --from must be before or equal to --to.");
    expect(reversed.stdout).not.toContain("trades");
    expect(reversed.stdout).not.toContain("persistResult");
    expect(reversed.stdout).not.toContain("postgres://");
  }, 30_000);

  it("clamps out-of-range backtest CLI replay controls", () => {
    const result = runCli([
      "backtest",
      "--capital-ex",
      "-10",
      "--scan-top",
      "9999",
      "--min-roi",
      "2",
      "--min-liquidity",
      "-1",
      "--max-trades",
      "0",
      "--max-trades-per-type",
      "99",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      parameters: {
        capitalEx: number;
        scanTop: number;
        minRoi: number;
        minLiquidity: number;
        maxTradesPerWindow: number;
        maxTradesPerType: number;
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.parameters).toMatchObject({
      capitalEx: 1,
      scanTop: 250,
      minRoi: 1,
      minLiquidity: 0,
      maxTradesPerWindow: 1,
      maxTradesPerType: 10,
    });
  }, 30_000);

  it("reports skipped backtest Postgres persistence when no database URL is configured", () => {
    const result = runCli([
      "backtest",
      "--capital-ex",
      "500",
      "--scan-top",
      "20",
      "--persist-postgres",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      persistResult: {
        skipped: boolean;
        target: string;
        reason: string;
        actionItems: string[];
        commands: string[];
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.persistResult).toMatchObject({
      skipped: true,
      target: "remote",
      reason: "DATABASE_URL is not configured.",
    });
    expect(report.persistResult.actionItems).toContain("Set DATABASE_URL before rerunning with --persist-postgres.");
    expect(report.persistResult.commands).toContain("npm run cli -- db preflight");
    expect(report.persistResult.commands).toContain("npm run cli -- db migrate --dry-run");
    expect(report.persistResult.commands).toContain("npm run cli -- data audit --remote --format markdown");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped persisted backtest history when no database URL is configured", () => {
    const result = runCli(["report", "backtests", "--limit", "7", "--run-type", "quant-backtest", "--format", "markdown"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Backtest Run History");
    expect(result.stdout).toContain("- target: remote");
    expect(result.stdout).toContain("- configured: no");
    expect(result.stdout).toContain("- skipped: yes");
    expect(result.stdout).toContain("- reason: DATABASE_URL is not configured.");
    expect(result.stdout).toContain("- limit: 7");
    expect(result.stdout).toContain("- run type: quant-backtest");
    expect(result.stdout).toContain("| none | n/a |");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped quant backtest history JSON when no database URL is configured", () => {
    const result = runCli(["report", "backtests", "--type", "quant-backtest", "--limit", "5", "--format", "json"]);
    const report = JSON.parse(result.stdout) as {
      skipped: boolean;
      reason: string;
      limit: number;
      runType: string;
      runs: unknown[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report).toMatchObject({
      skipped: true,
      reason: "DATABASE_URL is not configured.",
      limit: 5,
      runType: "quant-backtest",
      runs: [],
    });
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("rejects invalid persisted backtest run type filters", () => {
    const result = runCli(["report", "backtests", "--run-type", "quantt", "--limit", "5", "--format", "json"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("Invalid --run-type/--type: quantt. Use backtest or quant-backtest.");
    expect(result.stdout).not.toContain("runs");
    expect(result.stdout).not.toContain("runType");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("reports skipped persisted backtest detail JSON when no database URL is configured", () => {
    const result = runCli([
      "report",
      "backtests",
      "--run-id",
      "backtest:abc123",
      "--include-trades",
      "--trade-limit",
      "4",
      "--family",
      "trend-momentum",
      "--label",
      "Watch",
      "--preset",
      "season-demand",
      "--category",
      "runes",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      configured: boolean;
      skipped: boolean;
      found: boolean;
      reason: string;
      runId: string;
      tradeLimit: number;
      filters: {
        family: string;
        label: string;
        preset: string;
        category: string;
      };
      trades: unknown[];
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report).toMatchObject({
      configured: false,
      skipped: true,
      found: false,
      reason: "DATABASE_URL is not configured.",
      runId: "backtest:abc123",
      tradeLimit: 4,
      filters: {
        family: "trend_momentum",
        label: "watch",
        preset: "season-demand",
        category: "runes",
      },
      trades: [],
    });
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("applies persisted quant backtest detail preset filters in CLI reports", () => {
    const result = runCli([
      "report",
      "backtests",
      "--run-id",
      "quant-backtest:xyz789",
      "--include-trades",
      "--preset",
      "season-demand",
      "--trade-limit",
      "4",
      "--format",
      "json",
    ]);
    const report = JSON.parse(result.stdout) as {
      filters: {
        family: string;
        label: string;
        preset: string;
      };
    };

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(report.filters).toMatchObject({
      family: "season_phase",
      label: "accumulate_candidate",
      preset: "season-demand",
    });
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders persisted backtest detail Markdown from the CLI without credentials", () => {
    const result = runCli([
      "report",
      "backtests",
      "--run-id",
      "quant-backtest:xyz789",
      "--detail",
      "--trade-limit",
      "3",
      "--family",
      "relative_strength",
      "--category",
      "currency",
      "--local",
      "--format",
      "markdown",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Backtest Run Detail");
    expect(result.stdout).toContain("- target: local");
    expect(result.stdout).toContain("- reason: POT_LOCAL_DATABASE_URL is not configured.");
    expect(result.stdout).toContain("- run id: quant-backtest:xyz789");
    expect(result.stdout).toContain("- trade limit: 3");
    expect(result.stdout).toContain("- family filter: relative_strength");
    expect(result.stdout).not.toContain("- preset filter:");
    expect(result.stdout).toContain("- category filter: currency");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders persisted backtest detail CSV from the CLI without credentials", () => {
    const result = runCli([
      "report",
      "backtests",
      "--run-id",
      "quant-backtest:xyz789",
      "--detail",
      "--trade-limit",
      "3",
      "--family",
      "relative_strength",
      "--category",
      "currency",
      "--local",
      "--format",
      "csv",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("generated_at,target,configured,skipped,found,reason,run_id");
    expect(result.stdout.split("\n")[0]).toContain("filter_family,filter_label,filter_preset,filter_category");
    expect(result.stdout).toContain("local,false,true,false,POT_LOCAL_DATABASE_URL is not configured.,quant-backtest:xyz789,3");
    expect(result.stdout).toContain("relative_strength,,,currency");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);

  it("renders backtest replay controls in Markdown output", () => {
    const result = runCli([
      "backtest",
      "--capital-ex",
      "750",
      "--scan-top",
      "30",
      "--min-roi",
      "0.03",
      "--min-liquidity",
      "10",
      "--format",
      "markdown",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Backtest Parameters");
    expect(result.stdout).toContain("- capital: 750 Ex");
    expect(result.stdout).toContain("- scan top: 30");
    expect(result.stdout).toContain("- min ROI: 3.00%");
    expect(result.stdout).toContain("# Backtest Summary");
  }, 30_000);

  it("renders backtest replay CSV output", () => {
    const result = runCli([
      "backtest",
      "--capital-ex",
      "750",
      "--scan-top",
      "30",
      "--min-roi",
      "0.03",
      "--format",
      "csv",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.split("\n")[0]).toContain("row_type,from,to,league,parameter_capital_ex");
    expect(result.stdout).toContain("summary,");
    expect(result.stdout).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(result.stdout).not.toContain("# Backtest Summary");
    expect(result.stdout).not.toContain("postgres://");
    expect(result.stdout).not.toContain("password");
  }, 30_000);
});
