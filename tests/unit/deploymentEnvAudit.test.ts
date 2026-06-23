import { describe, expect, it } from "vitest";
import {
  buildDeploymentEnvAudit,
  buildDeploymentGitStatus,
  buildVercelControlPlaneStatus,
  buildVercelCronConfigStatus,
  buildVercelProjectLinkStatus,
  diagnoseDeploymentGithubWorkflowFailureLog,
  deploymentEnvAuditCsv,
  deploymentEnvAuditMarkdown,
  githubNamesFromJson,
  runDeploymentEnvAudit,
} from "@/lib/ingestion/deploymentEnvAudit";
import {
  buildGithubActionsSchedulerAudit,
  diagnoseGithubActionsFailureLog,
  parseGithubActionsRuns,
} from "@/lib/ingestion/githubActionsScheduler";

const validVercelProject = {
  projectId: "prj_example",
  orgId: "team_example",
  projectName: "pot",
};

const validVercelConfig = {
  crons: [
    {
      path: "/api/cron/refresh",
      schedule: "0 * * * *",
    },
  ],
};

const requiredGithubSecrets = ["CRON_SECRET", "REFRESH_URL", "VERCEL_TOKEN"];
const requiredGithubVariables = ["VERCEL_ORG_ID", "VERCEL_PROJECT_ID"];
const readyGithubVariables = [...requiredGithubVariables, "REQUIRE_POSTGRES_REFRESH"];

describe("deployment environment audit", () => {
  it("extracts GitHub secret and variable names from JSON output", () => {
    expect(githubNamesFromJson([
      { name: "REFRESH_URL", updatedAt: "2026-06-08T18:41:03Z" },
      { name: "CRON_SECRET", updatedAt: "2026-06-08T18:41:00Z" },
      { updatedAt: "2026-06-08T18:41:00Z" },
    ])).toEqual(["CRON_SECRET", "REFRESH_URL"]);
  });

  it("reports the latest failed Deploy to Vercel workflow diagnosis", () => {
    const diagnosis = diagnoseDeploymentGithubWorkflowFailureLog([
      "deploy Check Vercel deployment configuration 2026-06-22T20:15:47.2710682Z \u001B[36;1m  printf 'Vercel deployment failed; missing deployment configuration: %s\\n' \"${missing[*]}\"\u001B[0m",
      "Vercel deployment failed; missing deployment configuration: VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID",
    ].join("\n"));
    const report = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "not configured",
      ingestionPayload: null,
      productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET", "REFRESH_URL"],
      githubVariables: [],
      githubLatestDeployRun: {
        databaseId: 27981112448,
        workflowName: "Deploy to Vercel",
        status: "completed",
        conclusion: "failure",
        event: "push",
        headSha: "8afa816360eb19a3c86727b5ae50288483a0e7f4",
        headBranch: "main",
        createdAt: "2026-06-22T20:15:40Z",
        updatedAt: "2026-06-22T20:15:51Z",
        url: "https://github.com/MyiZzz/POT/actions/runs/27981112448",
      },
      githubDeployFailureDiagnosis: diagnosis,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });
    const markdown = deploymentEnvAuditMarkdown(report);
    const csv = deploymentEnvAuditCsv(report);

    expect(diagnosis.category).toBe("missing_vercel_deploy_configuration");
    expect(diagnosis.evidence.join(" ")).not.toContain("\u001B[36;1m");
    expect(report.blockers).toContain("GitHub Actions Deploy to Vercel workflow");
    expect(report.github.actionItems).toContain("Set missing GitHub deployment configuration: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID.");
    expect(report.github.actionItems).toContain("Create a Vercel access token with permission to deploy this project, then set GitHub repository secret VERCEL_TOKEN.");
    expect(report.github.actionItems).toContain("Set GitHub repository variable VERCEL_ORG_ID to linked Vercel org id team_example.");
    expect(report.github.actionItems).toContain("Set GitHub repository variable VERCEL_PROJECT_ID to linked Vercel project id prj_example.");
    expect(markdown).toContain("## GitHub Deploy Workflow");
    expect(markdown).toContain("- latest failure category: missing_vercel_deploy_configuration");
    expect(csv).toContain("github,github,deploy_workflow,latest_failure_category,missing_vercel_deploy_configuration,blocked");
    expect(csv).toContain("27981112448");
    expect(csv).toContain("linked Vercel project id prj_example");
  });

  it("keeps legacy missing-secret deploy failure logs readable", () => {
    const diagnosis = diagnoseDeploymentGithubWorkflowFailureLog(
      "Vercel deployment failed; missing repository secret(s): VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID",
    );

    expect(diagnosis.category).toBe("missing_vercel_deploy_secrets");
    expect(diagnosis.summary).toContain("VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID");
    expect(diagnosis.actionItems).toContain("Set missing GitHub repository secret(s): VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID.");
  });

  it("includes scheduler failure evidence when requested", () => {
    const schedulerAudit = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      latestFailureDiagnosis: diagnoseGithubActionsFailureLog([
        "Vercel cache refresh returned HTTP 402. Restore the Vercel project/account live state before rerunning the scheduler.",
        "Cache refresh failed with HTTP 402",
        "Payment required",
        "DEPLOYMENT_DISABLED",
      ].join("\n")),
      runs: parseGithubActionsRuns([
        {
          databaseId: 27991580049,
          status: "completed",
          conclusion: "failure",
          event: "schedule",
          createdAt: "2026-06-12T13:00:00Z",
          updatedAt: "2026-06-12T13:00:15Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27991580049",
          headBranch: "main",
          workflowName: "Refresh Market Cache",
        },
      ]),
    });
    const report = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "not configured",
      ingestionPayload: null,
      productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      githubSchedulerAudit: schedulerAudit,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });
    const markdown = deploymentEnvAuditMarkdown(report);
    const csv = deploymentEnvAuditCsv(report);

    expect(report.blockers).toContain("GitHub Actions Refresh Market Cache scheduler");
    expect(report.github.scheduler?.latestFailureDiagnosis?.category).toBe("vercel_deployment_disabled");
    expect(report.github.actionItems).toContain("Restore the Vercel project/account live state before rerunning the scheduler.");
    expect(markdown).toContain("## GitHub Scheduler Workflow");
    expect(markdown).toContain("- latest failure category: vercel_deployment_disabled");
    expect(markdown).toContain("DEPLOYMENT_DISABLED");
    expect(csv).toContain("github,github,scheduler_workflow,latest_failure_category,vercel_deployment_disabled,blocked");
    expect(csv).toContain("GitHub Actions Refresh Market Cache scheduler");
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
      githubSecrets: requiredGithubSecrets,
      githubVariables: requiredGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual(["DATABASE_URL"]);
    expect(report.github.missingRequiredSecrets).toEqual([]);
    expect(report.github.missingRequiredVariables).toEqual([]);
    expect(report.github.missingRecommendedVariables).toEqual(["REQUIRE_POSTGRES_REFRESH"]);
    expect(markdown).toContain("- database configured: no");
    expect(markdown).toContain("- project linked: yes");
    expect(markdown).toContain("- project name: pot");
    expect(markdown).toContain("- cron configured: yes");
    expect(markdown).toContain("- schedule matches target: yes");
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
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });

    expect(report.ok).toBe(true);
    expect(report.blockers).toEqual([]);
    expect(deploymentEnvAuditMarkdown(report)).toContain("- environment ok: yes");
    expect(deploymentEnvAuditMarkdown(report)).toContain("- missing recommended variables: none");
  });

  it("matches deployment git status when expected sha is a short prefix", () => {
    const deployment = buildDeploymentGitStatus({
      commitSha: "1234567890abcdef1234567890abcdef12345678",
      commitRef: "main",
      environment: "production",
      url: "pot.example.test",
    }, "1234567");

    expect(deployment).toMatchObject({
      expectedCommitSha: "1234567",
      observedCommitSha: "1234567890abcdef1234567890abcdef12345678",
      observedCommitRef: "main",
      observedEnvironment: "production",
      observedUrl: "pot.example.test",
      inSync: true,
      missingRequirements: [],
      actionItems: [],
    });
  });

  it("passes deployment readiness when production reports the expected git commit", () => {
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
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: "1234567890abcdef1234567890abcdef12345678",
          commitRef: "main",
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      expectedGitSha: "1234567",
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(true);
    expect(report.blockers).toEqual([]);
    expect(report.production.deployment.inSync).toBe(true);
    expect(report.production.deployment.missingRequirements).toEqual([]);
    expect(markdown).toContain("## Production Deployment");
    expect(markdown).toContain("- git sha in sync: yes");
  });

  it("blocks deployment readiness when production reports a stale git commit", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const observedSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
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
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: observedSha,
          commitRef: "main",
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      expectedGitSha: expectedSha,
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual(["production deployment git sha"]);
    expect(report.production.deployment.inSync).toBe(false);
    expect(report.production.actionItems).toContain(
      `Redeploy the current main commit ${expectedSha} to Vercel; latest production reports ${observedSha}.`,
    );
    expect(markdown).toContain("- git sha in sync: no");
  });

  it("matches Vercel control-plane deployment evidence when latest production deployment is current", () => {
    const status = buildVercelControlPlaneStatus({
      project: {
        live: true,
        latestDeployment: {
          id: "dpl_current",
        },
      },
      deployments: {
        deployments: [
          {
            id: "dpl_current",
            url: "pot-current.example.test",
            state: "READY",
            target: "production",
            created: 1781276282318,
            meta: {
              githubCommitSha: "1234567890abcdef1234567890abcdef12345678",
              githubCommitRef: "main",
            },
          },
        ],
      },
    }, "1234567");

    expect(status).toMatchObject({
      projectLive: true,
      latestDeploymentId: "dpl_current",
      latestDeploymentUrl: "pot-current.example.test",
      latestDeploymentState: "READY",
      latestDeploymentTarget: "production",
      latestDeploymentCreatedAt: 1781276282318,
      latestDeploymentCommitSha: "1234567890abcdef1234567890abcdef12345678",
      latestDeploymentCommitRef: "main",
      inSync: true,
      missingRequirements: [],
      actionItems: [],
    });
  });

  it("blocks deployment readiness when Vercel control-plane evidence is stale or not live", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const observedSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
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
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: expectedSha,
          commitRef: "main",
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      vercelDeploymentEvidence: {
        project: {
          live: false,
          latestDeployment: {
            id: "dpl_old",
          },
        },
        deployments: {
          deployments: [
            {
              id: "dpl_old",
              url: "pot-old.example.test",
              state: "READY",
              target: "production",
              meta: {
                githubCommitSha: observedSha,
                githubCommitRef: "main",
              },
            },
          ],
        },
      },
      expectedGitSha: expectedSha,
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual([
      "Vercel project live state",
      "Vercel latest deployment git sha",
    ]);
    expect(report.vercel.deployment.inSync).toBe(false);
    expect(report.vercel.deployment.actionItems).toContain(
      "Restore the Vercel project live state so pushed main commits can create and serve production deployments.",
    );
    expect(report.vercel.deployment.actionItems).toContain(
      `Investigate Vercel Git integration or redeploy current main commit ${expectedSha}; latest Vercel deployment reports ${observedSha}.`,
    );
    expect(markdown).toContain("## Vercel Deployment Control Plane");
    expect(markdown).toContain("- project live: no");
    expect(markdown).toContain(`- latest deployment git sha: ${observedSha}`);
    expect(markdown).toContain("- latest deployment git sha in sync: no");
  });

  it("renders deployment environment blockers as redacted CSV evidence", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const observedSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const databaseUrl = ["postgres", "://example.invalid/pot"].join("");
    const tokenValue = ["token", "=abc123"].join("");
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
          protected: false,
          productionReady: false,
          missingRequirements: ["DATABASE_URL"],
          actionItems: ["Set DATABASE_URL in the Vercel production environment."],
        },
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: observedSha,
          commitRef: "main",
        },
      },
      productionErrorMessage: `Production failed with ${databaseUrl} ${tokenValue}.`,
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET"],
      githubVariables: [],
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      vercelDeploymentEvidence: {
        project: {
          live: false,
          latestDeployment: {
            id: "dpl_old",
          },
        },
        deployments: {
          deployments: [
            {
              id: "dpl_old",
              url: "pot-old.example.test",
              state: "READY",
              target: "production",
              meta: {
                githubCommitSha: observedSha,
                githubCommitRef: "main",
              },
            },
          ],
        },
      },
      expectedGitSha: expectedSha,
    });
    const csv = deploymentEnvAuditCsv(report);

    expect(csv.split("\n")[0]).toBe("row_type,provider,section,name,value,status,configured,connected,missing_requirements,action_items,generated_at,base_url,ok,blockers,notes,manual_boundary");
    expect(csv).toContain("summary,deployment,environment,ok,no,blocked");
    expect(csv).toContain("vercel,vercel,deployment,project_live,no,blocked");
    expect(csv).toContain(`vercel,vercel,deployment,latest_deployment_git_sha,${observedSha},blocked`);
    expect(csv).toContain("github,github,actions,required_secrets");
    expect(csv).toContain("VERCEL_TOKEN");
    expect(csv).toContain("github,github,actions,required_variables");
    expect(csv).toContain("VERCEL_ORG_ID; VERCEL_PROJECT_ID");
    expect(csv).toContain("research-only; does not execute trades");
    expect(csv).toContain("[redacted database url]");
    expect(csv).toContain(["token", "=[redacted]"].join(""));
    expect(csv).not.toContain(databaseUrl);
    expect(csv).not.toContain(tokenValue);
  });

  it("keeps Vercel control-plane blockers visible when production URL is not configured", () => {
    const report = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "not configured",
      ingestionPayload: null,
      productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      expectedGitSha: "1234567",
      vercelDeploymentEvidence: {
        project: {
          live: false,
          latestDeployment: {
            id: "dpl_disabled",
          },
        },
        deployments: [
          {
            id: "dpl_disabled",
            url: "pot-disabled.example.test",
            readyState: "READY",
            target: "production",
          },
        ],
      },
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual([
      "Vercel project live state",
      "Vercel latest deployment git sha",
      "production ingestion status unavailable",
    ]);
    expect(report.blockers).not.toContain("production deployment git sha");
    expect(report.vercel.deployment.projectLive).toBe(false);
    expect(report.production.deployment.missingRequirements).toEqual([]);
    expect(report.production.actionItems).toContain("Set POT_PRODUCTION_URL or REFRESH_URL to the production Vercel origin before running deploy env.");
    expect(report.production.errorMessage).toContain("Production URL is not configured");
    expect(markdown).toContain("- url: not configured");
    expect(markdown).toContain("- project live: no");
    expect(markdown).toContain("Production URL is not configured; runtime /api/ingestion was not fetched.");
  });

  it("keeps git metadata blockers when production ingestion is fetched without deployment metadata", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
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
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      expectedGitSha: expectedSha,
    });

    expect(report.ok).toBe(false);
    expect(report.blockers).toEqual(["production deployment git sha"]);
    expect(report.production.deployment.missingRequirements).toEqual(["production deployment git sha"]);
    expect(report.production.actionItems).toContain(
      `Expose deployment.git commit metadata from /api/ingestion, then redeploy current main commit ${expectedSha} to Vercel.`,
    );
  });

  it("blocks deployment readiness when vercel.json does not register the protected hourly cron", () => {
    const cron = buildVercelCronConfigStatus({ crons: [{ path: "/api/other", schedule: "0 * * * *" }] });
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
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: { crons: [{ path: "/api/other", schedule: "0 * * * *" }] },
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(cron).toMatchObject({
      configured: false,
      schedule: null,
      missingRequirements: ["Vercel cron /api/cron/refresh"],
    });
    expect(report.ok).toBe(false);
    expect(report.blockers).toContain("Vercel cron /api/cron/refresh");
    expect(report.vercel.cron.actionItems).toContain("Add /api/cron/refresh to vercel.json crons.");
    expect(markdown).toContain("## Vercel Project Configuration");
    expect(markdown).toContain("- cron configured: no");
    expect(markdown).toContain("- missing requirements: Vercel cron /api/cron/refresh");
    expect(markdown).toContain("Add /api/cron/refresh to vercel.json crons.");
  });

  it("blocks deployment readiness when the local Vercel project link is missing", () => {
    const project = buildVercelProjectLinkStatus(null, "Unable to read .vercel/project.json: missing");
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
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProjectErrorMessage: "Unable to read .vercel/project.json: missing",
      vercelConfig: validVercelConfig,
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(project).toMatchObject({
      linked: false,
      projectId: null,
      orgId: null,
      projectName: null,
      missingRequirements: [".vercel/project.json"],
    });
    expect(report.ok).toBe(false);
    expect(report.blockers).toContain(".vercel/project.json");
    expect(report.vercel.project.actionItems).toContain("Restore readable .vercel/project.json by relinking the Vercel project.");
    expect(markdown).toContain("- project linked: no");
    expect(markdown).toContain("- project missing requirements: .vercel/project.json");
    expect(markdown).toContain("Restore readable .vercel/project.json by relinking the Vercel project.");
  });

  it("reports Vercel deployment disabled from production HTTP evidence", async () => {
    const report = await runDeploymentEnvAudit({
      baseUrl: "https://pot.example.test",
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: requiredGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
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

  it("reports Vercel fair-use blocks from production HTTP evidence", async () => {
    const report = await runDeploymentEnvAudit({
      baseUrl: "https://pot.example.test",
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: requiredGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      retryCount: 0,
      fetcher: async () => new Response("Your Team exceeded our fair use limits and has been blocked.", { status: 402 }),
    });
    const markdown = deploymentEnvAuditMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.blockers).toContain("Vercel fair-use block");
    expect(report.production.errorMessage).toContain("fair use limits");
    expect(report.production.actionItems).toContain("Resolve the Vercel team fair-use block before rerunning production deployment checks.");
    expect(markdown).toContain("- blockers: Vercel fair-use block");
    expect(markdown).toContain("Resolve the Vercel team fair-use block before rerunning production deployment checks.");
  });
});
