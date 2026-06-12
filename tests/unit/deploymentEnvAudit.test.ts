import { describe, expect, it } from "vitest";
import {
  buildDeploymentEnvAudit,
  deploymentEnvAuditMarkdown,
  githubNamesFromJson,
  runDeploymentEnvAudit,
} from "@/lib/ingestion/deploymentEnvAudit";

describe("deployment environment audit", () => {
  it("extracts GitHub secret and variable names from JSON output", () => {
    expect(githubNamesFromJson([
      { name: "REFRESH_URL", updatedAt: "2026-06-08T18:41:03Z" },
      { name: "CRON_SECRET", updatedAt: "2026-06-08T18:41:00Z" },
      { updatedAt: "2026-06-08T18:41:00Z" },
    ])).toEqual(["CRON_SECRET", "REFRESH_URL"]);
  });

  it("reports missing production DATABASE_URL without exposing secret values", () => {
    const report = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "https://pot.example.test",
      ingestionPayload: {
        database: {
          configured: false,
          connected: false,
          migrationsPending: 2,
        },
        cron: {
          protected: true,
          productionReady: false,
          missingRequirements: ["DATABASE_URL"],
          actionItems: ["Set DATABASE_URL in the Vercel production environment."],
        },
        sync: {
          status: "not_configured",
          actionItems: ["Set DATABASE_URL for the remote warehouse."],
        },
        syncTargets: {
          local: {
            status: "not_configured",
            actionItems: ["Set POT_LOCAL_DATABASE_URL for the local warehouse."],
          },
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET", "REFRESH_URL"],
      githubVariables: [],
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual(["DATABASE_URL"]);
    expect(report.github.missingRequiredSecrets).toEqual([]);
    expect(report.github.missingRecommendedVariables).toEqual(["REQUIRE_POSTGRES_REFRESH"]);
    expect(markdown).toContain("- database configured: no");
    expect(markdown).toContain("- cron protected: yes");
    expect(markdown).toContain("- present secrets: CRON_SECRET, REFRESH_URL");
    expect(markdown).toContain("Set DATABASE_URL in the Vercel production environment.");
    expect(markdown).not.toContain("postgres://");
    expect(markdown).not.toContain("Bearer ");
  });

  it("passes when production database and required GitHub scheduler secrets are configured", () => {
    const report = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "https://pot.example.test",
      ingestionPayload: {
        database: {
          configured: true,
          connected: true,
          migrationsPending: 0,
        },
        cron: {
          protected: true,
          productionReady: true,
          missingRequirements: [],
          actionItems: [],
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET", "REFRESH_URL"],
      githubVariables: ["REQUIRE_POSTGRES_REFRESH"],
    });

    expect(report.ok).toBe(true);
    expect(report.blockers).toEqual([]);
    expect(deploymentEnvAuditMarkdown(report)).toContain("- environment ok: yes");
    expect(deploymentEnvAuditMarkdown(report)).toContain("- missing recommended variables: none");
  });

  it("reports Vercel deployment disabled from production HTTP evidence", async () => {
    const report = await runDeploymentEnvAudit({
      baseUrl: "https://pot.example.test",
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET", "REFRESH_URL"],
      githubVariables: [],
      retryCount: 0,
      fetcher: async () => new Response("Payment required\n\nDEPLOYMENT_DISABLED", { status: 402 }),
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toContain("Vercel deployment disabled");
    expect(report.production.errorMessage).toContain("DEPLOYMENT_DISABLED");
    expect(report.production.actionItems).toContain("Restore the Vercel project or account live state before rerunning production deployment checks.");
    expect(markdown).toContain("- blockers: Vercel deployment disabled");
    expect(markdown).toContain("Restore the Vercel project or account live state before rerunning production deployment checks.");
  });
});
