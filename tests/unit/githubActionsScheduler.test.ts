import { describe, expect, it } from "vitest";
import {
  buildGithubActionsSchedulerAudit,
  githubActionsSchedulerCsv,
  githubActionsSchedulerMarkdown,
  parseGithubActionsRuns,
  parseGithubRepositoryFromRemoteUrl,
} from "@/lib/ingestion/githubActionsScheduler";

describe("GitHub Actions scheduler audit", () => {
  it("parses GitHub repository names from common remote URL formats", () => {
    expect(parseGithubRepositoryFromRemoteUrl("https://github.com/MyiZzz/POT.git")).toBe("MyiZzz/POT");
    expect(parseGithubRepositoryFromRemoteUrl("git@github.com:MyiZzz/POT.git")).toBe("MyiZzz/POT");
    expect(parseGithubRepositoryFromRemoteUrl("https://example.com/MyiZzz/POT.git")).toBeNull();
  });

  it("keeps only well-formed GitHub Actions run rows", () => {
    const runs = parseGithubActionsRuns([
      {
        databaseId: 27410681248,
        status: "completed",
        conclusion: "success",
        event: "schedule",
        createdAt: "2026-06-12T10:41:46Z",
        updatedAt: "2026-06-12T10:42:02Z",
        url: "https://github.com/MyiZzz/POT/actions/runs/27410681248",
        headBranch: "main",
        workflowName: "Refresh Market Cache",
        displayTitle: "Refresh Market Cache",
      },
      { status: "completed", event: "schedule", createdAt: "not a date" },
      null,
    ]);

    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      databaseId: 27410681248,
      status: "completed",
      conclusion: "success",
      event: "schedule",
      updatedAt: "2026-06-12T10:42:02Z",
    });
  });

  it("passes when the latest successful refresh is within the near-hourly target", () => {
    const report = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T11:20:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: parseGithubActionsRuns([
        {
          databaseId: 1,
          status: "completed",
          conclusion: "success",
          event: "schedule",
          createdAt: "2026-06-12T10:41:46Z",
          updatedAt: "2026-06-12T10:42:02Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/1",
        },
      ]),
    });

    expect(report.ok).toBe(true);
    expect(report.status).toBe("fresh");
    expect(report.lastSuccessAgeMinutes).toBe(37);
    expect(githubActionsSchedulerMarkdown(report)).toContain("- scheduler ok: yes");
    expect(githubActionsSchedulerMarkdown(report)).toContain("https://github.com/MyiZzz/POT/actions/runs/1");
    expect(githubActionsSchedulerMarkdown(report)).toContain("## Action Items");
    expect(githubActionsSchedulerMarkdown(report)).toContain("- none");
  });

  it("warns with recovery actions when the latest successful refresh is stale", () => {
    const report = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: parseGithubActionsRuns([
        {
          databaseId: 27410681248,
          status: "completed",
          conclusion: "success",
          event: "schedule",
          createdAt: "2026-06-12T10:41:46Z",
          updatedAt: "2026-06-12T10:42:02Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27410681248",
          headBranch: "main",
        },
      ]),
    });
    const markdown = githubActionsSchedulerMarkdown(report);

    expect(report.ok).toBe(false);
    expect(report.status).toBe("stale");
    expect(report.lastSuccessAgeMinutes).toBe(149);
    expect(report.actionItems).toEqual(expect.arrayContaining([
      "Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.",
      "Verify CRON_SECRET and REFRESH_URL are configured in GitHub repository secrets.",
    ]));
    expect(markdown).toContain("- status: stale");
    expect(markdown).toContain("workflow_dispatch");
    expect(markdown).toContain("deploy smoke --refresh-cache");
    expect(markdown).not.toContain("CRON_SECRET=");
  });

  it("renders scheduler audit CSV as a portable deployment evidence handoff", () => {
    const report = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: parseGithubActionsRuns([
        {
          databaseId: 27410681248,
          status: "completed",
          conclusion: "success",
          event: "schedule",
          createdAt: "2026-06-12T10:41:46Z",
          updatedAt: "2026-06-12T10:42:02Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27410681248",
          headBranch: "main",
        },
      ]),
    });
    const csv = githubActionsSchedulerCsv(report);
    const rows = csv.split("\n");

    expect(rows[0]).toBe("row_type,section,name,value,status,run_id,conclusion,event,branch,url,action_items,manual_boundary,notes");
    expect(csv).toContain("summary,scheduler,workflow,refresh-market-cache.yml,stale");
    expect(csv).toContain("summary,scheduler,last_success_age_minutes,149,stale");
    expect(csv).toContain("run,recent_runs,latest_run,2026-06-12T10:42:02Z,completed,27410681248,success,schedule,main,https://github.com/MyiZzz/POT/actions/runs/27410681248");
    expect(csv).toContain("action_item,recovery,action_1,Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.,stale");
    expect(csv).toContain("read-only scheduler audit; does not trigger refresh, deployment, or game actions");
    expect(csv).not.toContain("CRON_SECRET=");
    expect(csv).not.toContain("# GitHub Actions Scheduler Audit");
  });

  it("records failed latest runs separately from older successful runs", () => {
    const report = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: parseGithubActionsRuns([
        {
          databaseId: 2,
          status: "completed",
          conclusion: "failure",
          event: "schedule",
          createdAt: "2026-06-12T13:00:00Z",
          updatedAt: "2026-06-12T13:00:15Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/2",
        },
        {
          databaseId: 1,
          status: "completed",
          conclusion: "success",
          event: "schedule",
          createdAt: "2026-06-12T10:41:46Z",
          updatedAt: "2026-06-12T10:42:02Z",
        },
      ]),
    });

    expect(report.status).toBe("stale");
    expect(report.latestRun?.conclusion).toBe("failure");
    expect(report.latestSuccessfulRun?.databaseId).toBe(1);
    expect(report.actionItems.join(" ")).toContain("https://github.com/MyiZzz/POT/actions/runs/2");
  });

  it("reports unavailable audit evidence without a repository", () => {
    const report = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: null,
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: [],
    });

    expect(report.ok).toBe(false);
    expect(report.status).toBe("unavailable");
    expect(report.actionItems.join(" ")).toContain("--repo owner/name");
  });
});
