import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CRON_REFRESH_PATH,
  CRON_REFRESH_SCHEDULE,
  CRON_REFRESH_TARGET_SCHEDULE,
  GITHUB_ACTIONS_REFRESH_SCHEDULE,
  GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH,
  buildCronReadiness,
} from "@/lib/ingestion/status";
import { buildMigrationPlan, type DatabaseStatus } from "@/lib/db/migrations";

type VercelConfig = {
  crons?: Array<{
    path?: string;
    schedule?: string;
  }>;
};

function databaseStatus(): DatabaseStatus {
  return {
    target: "remote",
    envVar: "DATABASE_URL",
    configured: false,
    maskedUrl: null,
    connected: false,
    migrations: buildMigrationPlan(new Set()),
    overview: null,
  };
}

describe("Vercel production cron configuration", () => {
  it("documents every Phase 1 deployment variable needed for cache, warehouse, and scheduler readiness", () => {
    const envExample = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
    const deploymentDoc = readFileSync(new URL("../../docs/deployment.md", import.meta.url), "utf8");
    const expectedKeys = [
      "POE2ARB_STORAGE",
      "POE2ARB_USER_AGENT",
      "CRON_SECRET",
      "POE2ARB_REFRESH_SECRET",
      "BLOB_READ_WRITE_TOKEN",
      "DATABASE_URL",
      "POT_LOCAL_DATABASE_URL",
      "POT_PG_POOL_MAX",
      "REFRESH_URL",
      "REQUIRE_POSTGRES_REFRESH",
      "POT_PRODUCTION_URL",
      "VERCEL_TOKEN",
      "VERCEL_ORG_ID",
      "VERCEL_PROJECT_ID",
    ];

    for (const key of expectedKeys.slice(0, 11)) {
      expect(envExample).toContain(`${key}=`);
      expect(deploymentDoc).toContain(key);
    }
    for (const key of expectedKeys.slice(11)) {
      expect(envExample).not.toContain(`${key}=`);
      expect(deploymentDoc).toContain(key);
    }
    expect(deploymentDoc).toContain("`DATABASE_URL` is the production/cloud authority");
    expect(deploymentDoc).toContain("`POT_LOCAL_DATABASE_URL` is only used when a CLI command is explicitly run with `--local`");
    expect(deploymentDoc).toContain("`REFRESH_URL` is a GitHub Actions repository secret, not a Vercel runtime variable");
    expect(deploymentDoc).toContain("`REQUIRE_POSTGRES_REFRESH=true`");
    expect(deploymentDoc).toContain("`POT_PRODUCTION_URL` is an optional local CLI convenience for `deploy smoke`");
    expect(deploymentDoc).toContain("`VERCEL_TOKEN` is a GitHub Actions repository secret");
    expect(deploymentDoc).toContain("`VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are non-token GitHub Actions repository variables");
    expect(deploymentDoc).toContain("hourly `0 * * * *` Vercel Cron schedule");
    expect(deploymentDoc).toContain("GitHub Actions as a manual scheduler fallback");
    expect(deploymentDoc).toContain("https://vercel.com/docs/cron-jobs/usage-and-pricing");
  });

  it("documents the local-only Postgres compose path without making it a production dependency", () => {
    const envExample = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
    const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
      scripts: Record<string, string>;
    };
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    const deploymentDoc = readFileSync(new URL("../../docs/deployment.md", import.meta.url), "utf8");
    const compose = readFileSync(new URL("../../docker-compose.local.yml", import.meta.url), "utf8");

    expect(envExample).toContain("# POT_LOCAL_DATABASE_URL=postgresql://pot:pot_local_dev@127.0.0.1:55432/pot");
    expect(packageJson.scripts["db:local:up"]).toBe("docker compose -f docker-compose.local.yml up -d pot-postgres");
    expect(packageJson.scripts["db:local:down"]).toBe("docker compose -f docker-compose.local.yml down");
    expect(packageJson.scripts["db:local:ps"]).toBe("docker compose -f docker-compose.local.yml ps");
    expect(packageJson.scripts["db:local:config"]).toBe("docker compose -f docker-compose.local.yml config");
    expect(readme).toContain("npm run db:local:up");
    expect(deploymentDoc).toContain("npm run db:local:up");
    expect(deploymentDoc).toContain("do not reuse the local compose credentials for cloud, Vercel, or Neon");
    expect(compose).toContain("image: postgres:16-alpine");
    expect(compose).toContain("127.0.0.1:55432:5432");
    expect(compose).toContain("pot-postgres-data:/var/lib/postgresql/data");
  });

  it("registers the protected market refresh endpoint on the deployable schedule advertised by ingestion status", () => {
    const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as VercelConfig;

    expect(config.crons).toEqual([
      {
        path: CRON_REFRESH_PATH,
        schedule: CRON_REFRESH_SCHEDULE,
      },
    ]);
  });

  it("keeps the deployed Vercel Cron schedule aligned with the hourly ingestion target", () => {
    const readiness = buildCronReadiness(databaseStatus());

    expect(CRON_REFRESH_TARGET_SCHEDULE).toBe("0 * * * *");
    expect(readiness).toMatchObject({
      schedule: "0 * * * *",
      targetSchedule: "0 * * * *",
      scheduleMatchesTarget: true,
      productionReady: false,
    });
    expect(readiness.missingRequirements).toEqual(["CRON_SECRET or POE2ARB_REFRESH_SECRET", "DATABASE_URL"]);
    expect(readiness.notes.join(" ")).toContain("Vercel cron schedule matches the hourly ingestion target.");
  });

  it("keeps the GitHub Actions manual fallback aligned with the protected cron endpoint", () => {
    const workflow = readFileSync(new URL(`../../${GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH}`, import.meta.url), "utf8");
    const deploymentDoc = readFileSync(new URL("../../docs/deployment.md", import.meta.url), "utf8");
    const readiness = buildCronReadiness(databaseStatus());

    expect(GITHUB_ACTIONS_REFRESH_SCHEDULE).toBe("manual");
    expect(workflow).not.toContain("schedule:");
    expect(workflow).not.toContain("force=1");
    expect(workflow).toContain(`"\${REFRESH_URL%/}${CRON_REFRESH_PATH}?persist=disabled"`);
    expect(workflow).toContain(`"\${REFRESH_URL%/}${CRON_REFRESH_PATH}?persist=required"`);
    expect(workflow).toContain('--header "Authorization: Bearer ${CRON_SECRET}"');
    expect(workflow).toContain("Refresh Market Cache cannot run; missing repository secret(s):");
    expect(workflow).toContain("Refresh Market Cache cannot verify persistence; missing repository secret(s):");
    expect(workflow).toContain('cat "$response_file"');
    expect(workflow).toContain("Vercel cache refresh returned HTTP 402. Restore the Vercel project/account live state before rerunning the scheduler.");
    expect(workflow).toContain("Cache refresh failed with HTTP ${http_status}");
    expect(workflow).toContain("Vercel required persistence refresh returned HTTP 402. Restore the Vercel project/account live state before treating warehouse verification as meaningful.");
    expect(workflow).toContain("REQUIRE_POSTGRES_REFRESH: ${{ vars.REQUIRE_POSTGRES_REFRESH }}");
    expect(workflow).toContain("Postgres refresh is not yet required; continuing after HTTP ${http_status}.");
    expect(workflow).toContain("REFRESH_URL: ${{ secrets.REFRESH_URL }}");
    expect(readiness.fallbackScheduler).toMatchObject({
      provider: "github_actions",
      workflowPath: GITHUB_ACTIONS_REFRESH_WORKFLOW_PATH,
      schedule: GITHUB_ACTIONS_REFRESH_SCHEDULE,
      hourly: false,
      route: CRON_REFRESH_PATH,
      persistRequired: false,
      requiredSecrets: ["CRON_SECRET", "REFRESH_URL"],
    });
    expect(readiness.fallbackScheduler.notes.join(" ")).toContain("persist=disabled");
    expect(readiness.fallbackScheduler.notes.join(" ")).toContain("manual");
    expect(readiness.fallbackScheduler.notes.join(" ")).toContain("REQUIRE_POSTGRES_REFRESH=true");
    expect(deploymentDoc).toContain("If the `Refresh Market Cache` workflow fails with HTTP 402");
  });

  it("keeps main verification while gating the Vercel deploy fallback to manual runs", () => {
    const workflow = readFileSync(new URL("../../.github/workflows/deploy-vercel.yml", import.meta.url), "utf8");
    const deploymentDoc = readFileSync(new URL("../../docs/deployment.md", import.meta.url), "utf8");

    expect(workflow).toContain("name: Deploy to Vercel");
    expect(workflow).toContain("push:");
    expect(workflow).toContain("branches:");
    expect(workflow).toContain("- main");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}");
    expect(workflow).toContain("VERCEL_ORG_ID: ${{ vars.VERCEL_ORG_ID || secrets.VERCEL_ORG_ID }}");
    expect(workflow).toContain("VERCEL_PROJECT_ID: ${{ vars.VERCEL_PROJECT_ID || secrets.VERCEL_PROJECT_ID }}");
    expect(workflow).toContain("configured=false");
    expect(workflow).toContain("Vercel deployment failed; missing deployment configuration:");
    expect(workflow).toContain("GITHUB_STEP_SUMMARY");
    expect(workflow).toContain("## Vercel deployment not started");
    expect(workflow).toContain("Set VERCEL_TOKEN as a repository secret. Set VERCEL_ORG_ID and VERCEL_PROJECT_ID as repository variables or legacy secrets before rerunning this workflow.");
    expect(workflow).toContain("exit 1");
    expect(workflow).toContain("if: github.event_name == 'workflow_dispatch' && steps.vercel_secrets.outputs.configured == 'true'");
    expect(workflow).toContain("npm ci");
    expect(workflow).toContain("npm run typecheck");
    expect(workflow).toContain("npm run lint");
    expect(workflow).toContain("npm test");
    expect(workflow).toContain("npm run build");
    expect(workflow).toContain("vercel pull --yes --environment=production");
    expect(workflow).toContain("vercel build --prod");
    expect(workflow).toContain("vercel deploy --prebuilt --prod");
    expect(workflow).toContain('--token="$VERCEL_TOKEN"');
    expect(workflow.match(/github\.event_name == 'workflow_dispatch'/g)).toHaveLength(4);
    expect(workflow.indexOf("npm run build")).toBeLessThan(workflow.indexOf("Check Vercel deployment configuration"));
    expect(workflow).not.toContain("VERCEL_TOKEN=");
    expect(deploymentDoc).toContain(".github/workflows/deploy-vercel.yml");
    expect(deploymentDoc).toContain("Pushes to `main` still run the local verification steps");
    expect(deploymentDoc).toContain("do not call Vercel or create a deployment");
    expect(deploymentDoc).toContain("This path avoids relying on a local Vercel CLI login cache.");
    expect(deploymentDoc).toContain("fails the job");
  });
});
