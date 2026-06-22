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

function safeCsvText(value: unknown): string {
  const text = String(value ?? "");
  return text.replace(/((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi, "$1[redacted]");
}

function csvCell(value: unknown): string {
  const text = safeCsvText(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvList(values: string[]): string {
  return values.map(safeCsvText).join("; ");
}

function schedulerCsvRow(row: SchedulerCsvRow): unknown[] {
  const notes = Array.isArray(row.notes) ? csvList(row.notes) : row.notes ?? "";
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
    csvList(row.actionItems ?? []),
    SCHEDULER_MANUAL_BOUNDARY,
    notes,
  ];
}

export function buildGithubActionsSchedulerAudit(options: {
  generatedAt: string;
  repo: string | null;
  workflow: string;
  targetMaxAgeMinutes: number;
  runs: GithubActionsRun[];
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
  const lastSuccessAgeMinutes = latestSuccessfulRun
    ? minutesBetween(completedAt(latestSuccessfulRun), options.generatedAt)
    : null;
  const status: GithubActionsSchedulerStatus = !latestSuccessfulRun
    ? "missing"
    : lastSuccessAgeMinutes !== null && lastSuccessAgeMinutes <= options.targetMaxAgeMinutes
      ? "fresh"
      : "stale";
  const actionItems = status === "fresh"
    ? []
    : [
        "Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.",
        "Verify CRON_SECRET and REFRESH_URL are configured in GitHub repository secrets.",
        "Run npm run cli -- deploy smoke --refresh-cache when a local refresh secret is available.",
      ];
  if (latestRun && latestRun.status === "completed" && latestRun.conclusion !== "success") {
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
    actionItems,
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
  return [header, ...rows.map(schedulerCsvRow)].map((row) => row.map(csvCell).join(",")).join("\n");
}
