import { redactedCsvCell, redactedCsvList, redactedCsvText, type RedactedCsvOptions } from "@/lib/reports/redactedCsv";

export type GithubActionsRun = {
  databaseId: number | null;
  status: string;
  conclusion: string | null;
  event: string;
  createdAt: string;
  updatedAt: string | null;
  url: string | null;
  headBranch: string | null;
  workflowName: string | null;
  displayTitle: string | null;
};

export type GithubActionsSchedulerStatus = "fresh" | "stale" | "missing" | "unavailable";

export type GithubActionsFailureDiagnosisCategory =
  | "vercel_deployment_disabled"
  | "missing_refresh_secrets"
  | "http_failure"
  | "unknown";

export type GithubActionsFailureDiagnosis = {
  category: GithubActionsFailureDiagnosisCategory;
  summary: string;
  evidence: string[];
  actionItems: string[];
};

export type GithubActionsSchedulerAudit = {
  generatedAt: string;
  repo: string | null;
  workflow: string;
  targetMaxAgeMinutes: number;
  ok: boolean;
  status: GithubActionsSchedulerStatus;
  latestRun: GithubActionsRun | null;
  latestSuccessfulRun: GithubActionsRun | null;
  lastSuccessAgeMinutes: number | null;
  runCount: number;
  latestFailureDiagnosis?: GithubActionsFailureDiagnosis | null;
  actionItems: string[];
  notes: string[];
  errorMessage?: string;
};

type SchedulerCsvRow = {
  rowType: string;
  section: string;
  name: string;
  value?: unknown;
  status?: unknown;
  runId?: unknown;
  conclusion?: unknown;
  event?: unknown;
  branch?: unknown;
  url?: unknown;
  actionItems?: string[];
  notes?: string[] | string;
};

const SCHEDULER_MANUAL_BOUNDARY = "read-only scheduler audit; does not trigger refresh, deployment, or game actions";
const SCHEDULER_CSV_REDACTION: RedactedCsvOptions = { databaseUrls: false };

type RawRun = Record<string, unknown>;

function stringProp(value: RawRun, key: string): string | null {
  const prop = value[key];
  return typeof prop === "string" ? prop : null;
}

function numberProp(value: RawRun, key: string): number | null {
  const prop = value[key];
  return typeof prop === "number" && Number.isFinite(prop) ? prop : null;
}

function isValidIsoDate(value: string | null): value is string {
  return value !== null && Number.isFinite(Date.parse(value));
}

export function parseGithubActionsRuns(value: unknown): GithubActionsRun[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      return [];
    }
    const record = item as RawRun;
    const status = stringProp(record, "status");
    const event = stringProp(record, "event");
    const createdAt = stringProp(record, "createdAt");
    if (!status || !event || !isValidIsoDate(createdAt)) {
      return [];
    }
    const updatedAt = stringProp(record, "updatedAt");
    return [{
      databaseId: numberProp(record, "databaseId"),
      status,
      conclusion: stringProp(record, "conclusion"),
      event,
      createdAt,
      updatedAt: isValidIsoDate(updatedAt) ? updatedAt : null,
      url: stringProp(record, "url"),
      headBranch: stringProp(record, "headBranch"),
      workflowName: stringProp(record, "workflowName"),
      displayTitle: stringProp(record, "displayTitle"),
    }];
  });
}

export function parseGithubRepositoryFromRemoteUrl(value: string): string | null {
  const trimmed = value.trim();
  const httpsMatch = /^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?$/i.exec(trimmed);
  if (httpsMatch) {
    return `${httpsMatch[1]}/${httpsMatch[2]}`;
  }
  const sshMatch = /^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?$/i.exec(trimmed);
  if (sshMatch) {
    return `${sshMatch[1]}/${sshMatch[2]}`;
  }
  return null;
}

function completedAt(run: GithubActionsRun): string {
  return run.updatedAt ?? run.createdAt;
}

function minutesBetween(from: string, to: string): number | null {
  const start = Date.parse(from);
  const end = Date.parse(to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }
  return Math.max(0, Math.floor((end - start) / 60_000));
}

function runLabel(run: GithubActionsRun | null): string {
  if (!run) {
    return "none";
  }
  const id = run.databaseId ? `#${run.databaseId}` : "unknown id";
  return `${id} ${run.status}/${run.conclusion ?? "none"} ${run.event} ${completedAt(run)}`;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

export function runtimeLogLines(log: string): string[] {
  return log
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.includes("\u001B[36;1m"));
}

export function logEvidenceLines(log: string, patterns: RegExp[], redaction?: RedactedCsvOptions): string[] {
  return uniqueStrings(runtimeLogLines(log)
    .filter((line) => patterns.some((pattern) => pattern.test(line)))
    .map((line) => redactedCsvText(line, redaction)))
    .slice(0, 6);
}

function schedulerCsvRow(row: SchedulerCsvRow): unknown[] {
  const notes = Array.isArray(row.notes) ? redactedCsvList(row.notes, SCHEDULER_CSV_REDACTION) : row.notes ?? "";
  return [
    row.rowType,
    row.section,
    row.name,
    row.value ?? "",
    row.status ?? "",
    row.runId ?? "",
    row.conclusion ?? "",
    row.event ?? "",
    row.branch ?? "",
    row.url ?? "",
    redactedCsvList(row.actionItems ?? [], SCHEDULER_CSV_REDACTION),
    SCHEDULER_MANUAL_BOUNDARY,
    notes,
  ];
}

export function diagnoseGithubActionsFailureLog(log: string): GithubActionsFailureDiagnosis {
  const lines = runtimeLogLines(log);
  const runtimeLog = lines.join("\n");
  const missingSecretsLine = lines.find((line) => /missing repository secret\(s\):/i.test(line));
  const missingSecretsMatch = missingSecretsLine ? /missing repository secret\(s\):\s*(.+)$/i.exec(missingSecretsLine) : null;
  if (missingSecretsMatch) {
    const missingSecrets = missingSecretsMatch[1]
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter((value) => /^[A-Z0-9_]+$/.test(value));
    if (missingSecrets.length > 0) {
      const secretList = uniqueStrings(missingSecrets).join(", ");
      return {
        category: "missing_refresh_secrets",
        summary: `The scheduler failed before calling production because required GitHub repository secrets are missing: ${secretList}.`,
        evidence: logEvidenceLines(log, [/missing repository secret\(s\):/i], SCHEDULER_CSV_REDACTION),
        actionItems: [`Set missing GitHub repository secret(s): ${secretList}.`],
      };
    }
  }

  if (/DEPLOYMENT_DISABLED/i.test(runtimeLog) || /HTTP\s*402/i.test(runtimeLog) || /Payment required/i.test(runtimeLog)) {
    return {
      category: "vercel_deployment_disabled",
      summary: "The scheduler reached production, but Vercel returned an account/project availability response.",
      evidence: logEvidenceLines(log, [/DEPLOYMENT_DISABLED/i, /HTTP\s*402/i, /Payment required/i], SCHEDULER_CSV_REDACTION),
      actionItems: ["Restore the Vercel project/account live state before rerunning the scheduler."],
    };
  }

  const httpFailureMatch = /(Cache refresh failed|Required Postgres refresh failed|refresh failed)\s+with\s+HTTP\s+([0-9]{3})/i.exec(runtimeLog);
  if (httpFailureMatch) {
    return {
      category: "http_failure",
      summary: `The scheduler reached production, but the refresh endpoint returned HTTP ${httpFailureMatch[2]}.`,
      evidence: logEvidenceLines(log, [/refresh failed\s+with\s+HTTP\s+[0-9]{3}/i], SCHEDULER_CSV_REDACTION),
      actionItems: ["Inspect the failed workflow response body and rerun production smoke against the same URL."],
    };
  }

  return {
    category: "unknown",
    summary: "The failed workflow log did not match a known scheduler failure pattern.",
    evidence: ["No known scheduler failure pattern matched the failed workflow log."],
    actionItems: ["Inspect the failed workflow log manually with gh run view <run-id> --log-failed."],
  };
}

export function buildGithubActionsSchedulerAudit(options: {
  generatedAt: string;
  repo: string | null;
  workflow: string;
  targetMaxAgeMinutes: number;
  runs: GithubActionsRun[];
  latestFailureDiagnosis?: GithubActionsFailureDiagnosis | null;
  errorMessage?: string;
}): GithubActionsSchedulerAudit {
  if (!options.repo || options.errorMessage) {
    return {
      generatedAt: options.generatedAt,
      repo: options.repo,
      workflow: options.workflow,
      targetMaxAgeMinutes: options.targetMaxAgeMinutes,
      ok: false,
      status: "unavailable",
      latestRun: null,
      latestSuccessfulRun: null,
      lastSuccessAgeMinutes: null,
      runCount: options.runs.length,
      latestFailureDiagnosis: null,
      errorMessage: options.errorMessage ?? "GitHub repository could not be inferred. Pass --repo owner/name.",
      actionItems: [
        "Run gh auth status and pass --repo owner/name if the Git remote cannot be inferred.",
        "Use gh run list -R owner/name --workflow refresh-market-cache.yml --limit 8 to inspect scheduler history.",
      ],
      notes: ["This audit is read-only and does not trigger production refresh."],
    };
  }

  const latestRun = options.runs[0] ?? null;
  const latestSuccessfulRun = options.runs.find((run) => run.status === "completed" && run.conclusion === "success") ?? null;
  const latestFailureDiagnosis = latestRun
    && latestRun.status === "completed"
    && latestRun.conclusion !== "success"
    ? options.latestFailureDiagnosis ?? null
    : null;
  const lastSuccessAgeMinutes = latestSuccessfulRun
    ? minutesBetween(completedAt(latestSuccessfulRun), options.generatedAt)
    : null;
  const status: GithubActionsSchedulerStatus = latestFailureDiagnosis?.category === "vercel_deployment_disabled" && !latestSuccessfulRun
    ? "unavailable"
    : !latestSuccessfulRun
      ? "missing"
    : lastSuccessAgeMinutes !== null && lastSuccessAgeMinutes <= options.targetMaxAgeMinutes
      ? "fresh"
      : "stale";
  const actionItems = status === "fresh"
    ? []
    : latestFailureDiagnosis
      ? [
          ...latestFailureDiagnosis.actionItems,
          "Rerun the Refresh Market Cache GitHub Actions workflow after the diagnosed blocker is fixed.",
        ]
      : [
          "Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.",
          "Verify CRON_SECRET and REFRESH_URL are configured in GitHub repository secrets.",
          "Run npm run cli -- deploy smoke --refresh-cache when a local refresh secret is available.",
        ];
  if (latestRun && latestRun.status === "completed" && latestRun.conclusion !== "success") {
    if (status === "fresh" && latestFailureDiagnosis) {
      actionItems.push(...latestFailureDiagnosis.actionItems);
    }
    actionItems.push(`Inspect failed workflow run ${latestRun.url ?? runLabel(latestRun)}.`);
  }

  return {
    generatedAt: options.generatedAt,
    repo: options.repo,
    workflow: options.workflow,
    targetMaxAgeMinutes: options.targetMaxAgeMinutes,
    ok: status === "fresh",
    status,
    latestRun,
    latestSuccessfulRun,
    lastSuccessAgeMinutes,
    runCount: options.runs.length,
    latestFailureDiagnosis,
    actionItems: uniqueStrings(actionItems),
    notes: [
      "This audit is read-only and does not trigger production refresh.",
      "Recency is measured from the latest successful workflow completion time.",
    ],
  };
}

export function githubActionsSchedulerMarkdown(report: GithubActionsSchedulerAudit): string {
  const runRows = [
    report.latestRun,
    ...(report.latestSuccessfulRun && report.latestSuccessfulRun !== report.latestRun ? [report.latestSuccessfulRun] : []),
  ]
    .filter((run): run is GithubActionsRun => run !== null)
    .map((run) =>
      `| ${run.databaseId ?? "n/a"} | ${run.status} | ${run.conclusion ?? "none"} | ${run.event} | ${run.headBranch ?? "n/a"} | ${run.createdAt} | ${run.updatedAt ?? "n/a"} | ${run.url ?? "n/a"} |`,
    );

  return [
    "# GitHub Actions Scheduler Audit",
    "",
    `- generated at: ${report.generatedAt}`,
    `- repo: ${report.repo ?? "unknown"}`,
    `- workflow: ${report.workflow}`,
    `- scheduler ok: ${report.ok ? "yes" : "no"}`,
    `- status: ${report.status}`,
    `- target max age minutes: ${report.targetMaxAgeMinutes}`,
    `- last success age minutes: ${report.lastSuccessAgeMinutes ?? "unknown"}`,
    `- latest run: ${runLabel(report.latestRun)}`,
    `- latest successful run: ${runLabel(report.latestSuccessfulRun)}`,
    report.errorMessage ? `- error: ${report.errorMessage}` : null,
    "",
    "## Recent Run Evidence",
    "",
    "| run id | status | conclusion | event | branch | created | updated | url |",
    "|---:|---|---|---|---|---|---|---|",
    ...(runRows.length ? runRows : ["| n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    report.latestFailureDiagnosis ? "## Latest Failure Diagnosis" : null,
    report.latestFailureDiagnosis ? "" : null,
    report.latestFailureDiagnosis ? `- category: ${report.latestFailureDiagnosis.category}` : null,
    report.latestFailureDiagnosis ? `- summary: ${report.latestFailureDiagnosis.summary}` : null,
    report.latestFailureDiagnosis ? "- evidence:" : null,
    ...(report.latestFailureDiagnosis
      ? report.latestFailureDiagnosis.evidence.map((item) => `  - ${item}`)
      : []),
    report.latestFailureDiagnosis ? "" : null,
    "## Action Items",
    ...(report.actionItems.length ? report.actionItems.map((item) => `- ${item}`) : ["- none"]),
    "",
    "## Notes",
    ...report.notes.map((note) => `- ${note}`),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function githubActionsSchedulerCsv(report: GithubActionsSchedulerAudit): string {
  const runRows = [
    { name: "latest_run", run: report.latestRun },
    ...(report.latestSuccessfulRun && report.latestSuccessfulRun !== report.latestRun
      ? [{ name: "latest_successful_run", run: report.latestSuccessfulRun }]
      : []),
  ].flatMap(({ name, run }): SchedulerCsvRow[] => {
    if (!run) {
      return [{
        rowType: "run",
        section: "recent_runs",
        name,
        value: "none",
        status: "missing",
      }];
    }
    return [{
      rowType: "run",
      section: "recent_runs",
      name,
      value: completedAt(run),
      status: run.status,
      runId: run.databaseId ?? "",
      conclusion: run.conclusion ?? "",
      event: run.event,
      branch: run.headBranch ?? "",
      url: run.url ?? "",
    }];
  });
  const diagnosisRows: SchedulerCsvRow[] = report.latestFailureDiagnosis
    ? [
        {
          rowType: "diagnosis",
          section: "latest_failure",
          name: "category",
          value: report.latestFailureDiagnosis.category,
          status: report.status,
          actionItems: report.latestFailureDiagnosis.actionItems,
          notes: report.latestFailureDiagnosis.summary,
        },
        {
          rowType: "diagnosis",
          section: "latest_failure",
          name: "summary",
          value: report.latestFailureDiagnosis.summary,
          status: report.status,
        },
        ...report.latestFailureDiagnosis.evidence.map((item, index) => ({
          rowType: "diagnosis",
          section: "latest_failure",
          name: `evidence_${index + 1}`,
          value: item,
          status: report.status,
        })),
      ]
    : [];
  const rows: SchedulerCsvRow[] = [
    {
      rowType: "summary",
      section: "scheduler",
      name: "generated_at",
      value: report.generatedAt,
      status: report.status,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "repo",
      value: report.repo ?? "unknown",
      status: report.status,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "workflow",
      value: report.workflow,
      status: report.status,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "ok",
      value: report.ok,
      status: report.ok ? "ok" : report.status,
      actionItems: report.actionItems,
      notes: report.notes,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "target_max_age_minutes",
      value: report.targetMaxAgeMinutes,
      status: report.status,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "last_success_age_minutes",
      value: report.lastSuccessAgeMinutes ?? "",
      status: report.status,
    },
    {
      rowType: "summary",
      section: "scheduler",
      name: "run_count",
      value: report.runCount,
      status: report.status,
    },
    ...(report.errorMessage ? [{
      rowType: "error",
      section: "scheduler",
      name: "error",
      value: report.errorMessage,
      status: "error",
    }] : []),
    ...runRows,
    ...diagnosisRows,
    ...report.actionItems.map((item, index) => ({
      rowType: "action_item",
      section: "recovery",
      name: `action_${index + 1}`,
      value: item,
      status: report.status,
    })),
    ...report.notes.map((note, index) => ({
      rowType: "note",
      section: "notes",
      name: `note_${index + 1}`,
      value: note,
      status: report.status,
    })),
  ];
  const header = [
    "row_type",
    "section",
    "name",
    "value",
    "status",
    "run_id",
    "conclusion",
    "event",
    "branch",
    "url",
    "action_items",
    "manual_boundary",
    "notes",
  ];
  return [header, ...rows.map(schedulerCsvRow)]
    .map((row) => row.map((value) => redactedCsvCell(value, SCHEDULER_CSV_REDACTION)).join(","))
    .join("\n");
}
