import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import {
  vercelDeploymentBlockerActionItem,
  vercelDeploymentBlockerFromText,
} from "@/lib/ingestion/deploymentHttpStatus";
import {
  CRON_REFRESH_PATH,
  CRON_REFRESH_TARGET_SCHEDULE,
} from "@/lib/ingestion/status";
import type { GithubActionsSchedulerAudit } from "@/lib/ingestion/githubActionsScheduler";

export type DeploymentEnvProviderStatus = {
  configured: boolean | null;
  connected: boolean | null;
  migrationsPending: number | null;
};

export type DeploymentCronStatus = {
  protected: boolean | null;
  productionReady: boolean | null;
  missingRequirements: string[];
  actionItems: string[];
};

export type DeploymentGithubStatus = {
  repo: string | null;
  secrets: string[];
  variables: string[];
  requiredSecrets: string[];
  missingRequiredSecrets: string[];
  requiredVariables: string[];
  missingRequiredVariables: string[];
  recommendedVariables: string[];
  missingRecommendedVariables: string[];
  latestDeployRun: DeploymentGithubWorkflowRun | null;
  latestDeployFailureDiagnosis: DeploymentGithubDeployFailureDiagnosis | null;
  scheduler: GithubActionsSchedulerAudit | null;
  actionItems: string[];
  errorMessage?: string;
};

export type DeploymentGithubWorkflowRun = {
  databaseId: number | null;
  workflowName: string | null;
  status: string;
  conclusion: string | null;
  event: string;
  headSha: string | null;
  headBranch: string | null;
  createdAt: string;
  updatedAt: string | null;
  url: string | null;
};

export type DeploymentGithubDeployFailureDiagnosisCategory =
  | "missing_vercel_deploy_secrets"
  | "missing_vercel_deploy_configuration"
  | "unknown";

export type DeploymentGithubDeployFailureDiagnosis = {
  category: DeploymentGithubDeployFailureDiagnosisCategory;
  summary: string;
  evidence: string[];
  actionItems: string[];
};

export type DeploymentVercelCronConfigStatus = {
  route: typeof CRON_REFRESH_PATH;
  targetSchedule: string;
  configured: boolean;
  schedule: string | null;
  scheduleMatchesTarget: boolean;
  entries: Array<{
    path: string | null;
    schedule: string | null;
  }>;
  missingRequirements: string[];
  actionItems: string[];
  errorMessage?: string;
};

export type DeploymentVercelProjectLinkStatus = {
  linked: boolean;
  projectId: string | null;
  orgId: string | null;
  projectName: string | null;
  missingRequirements: string[];
  actionItems: string[];
  errorMessage?: string;
};

export type DeploymentVercelControlPlaneStatus = {
  projectLive: boolean | null;
  latestDeploymentId: string | null;
  latestDeploymentUrl: string | null;
  latestDeploymentState: string | null;
  latestDeploymentTarget: string | null;
  latestDeploymentCreatedAt: number | null;
  latestDeploymentCommitSha: string | null;
  latestDeploymentCommitRef: string | null;
  inSync: boolean | null;
  missingRequirements: string[];
  actionItems: string[];
  errorMessage?: string;
};

export type DeploymentGitStatus = {
  expectedCommitSha: string | null;
  observedCommitSha: string | null;
  observedCommitRef: string | null;
  observedEnvironment: string | null;
  observedUrl: string | null;
  inSync: boolean | null;
  missingRequirements: string[];
  actionItems: string[];
};

export type DeploymentEnvAudit = {
  generatedAt: string;
  baseUrl: string;
  ok: boolean;
  vercel: {
    project: DeploymentVercelProjectLinkStatus;
    cron: DeploymentVercelCronConfigStatus;
    deployment: DeploymentVercelControlPlaneStatus;
  };
  production: {
    databaseEnvVar: "DATABASE_URL";
    database: DeploymentEnvProviderStatus;
    cron: DeploymentCronStatus;
    deployment: DeploymentGitStatus;
    actionItems: string[];
    errorMessage?: string;
  };
  github: DeploymentGithubStatus;
  blockers: string[];
  notes: string[];
};

type EnvAuditResponse = {
  status: number;
  headers: {
    get(name: string): string | null;
  };
  text(): Promise<string>;
};

type EnvAuditFetch = (input: string, init?: RequestInit) => Promise<EnvAuditResponse>;
type UndiciRequestInit = NonNullable<Parameters<typeof undiciFetch>[1]> & {
  dispatcher?: Dispatcher;
};

const REQUIRED_GITHUB_SECRETS = ["CRON_SECRET", "REFRESH_URL", "VERCEL_TOKEN"];
const REQUIRED_GITHUB_VARIABLES = ["VERCEL_ORG_ID", "VERCEL_PROJECT_ID"];
const RECOMMENDED_GITHUB_VARIABLES = ["REQUIRE_POSTGRES_REFRESH"];

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function objectProp(parent: Record<string, unknown> | null, key: string): Record<string, unknown> | null {
  return parent ? asRecord(parent[key]) : null;
}

function booleanProp(parent: Record<string, unknown> | null, key: string): boolean | null {
  const value = parent?.[key];
  return typeof value === "boolean" ? value : null;
}

function numberProp(parent: Record<string, unknown> | null, key: string): number | null {
  const value = parent?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringProp(parent: Record<string, unknown> | null, key: string): string | null {
  const value = parent?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

function stringArrayProp(parent: Record<string, unknown> | null, key: string): string[] {
  const value = parent?.[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function objectArrayProp(parent: Record<string, unknown> | null, key: string): Record<string, unknown>[] {
  const value = parent?.[key];
  return Array.isArray(value)
    ? value.map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => item !== null)
    : [];
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function githubRequiredSecretActionItem(secret: string): string {
  if (secret === "VERCEL_TOKEN") {
    return "Create a Vercel access token with permission to deploy this project, then set GitHub repository secret VERCEL_TOKEN.";
  }
  return `Set GitHub repository secret ${secret}.`;
}

function githubRequiredVariableActionItem(variable: string, project: DeploymentVercelProjectLinkStatus): string {
  if (variable === "VERCEL_ORG_ID" && project.orgId) {
    return `Set GitHub repository variable VERCEL_ORG_ID to linked Vercel org id ${project.orgId}.`;
  }
  if (variable === "VERCEL_PROJECT_ID" && project.projectId) {
    return `Set GitHub repository variable VERCEL_PROJECT_ID to linked Vercel project id ${project.projectId}.`;
  }
  return `Set GitHub repository variable ${variable}.`;
}

function runtimeLogLines(log: string): string[] {
  return log
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.includes("\u001B[36;1m"));
}

function logEvidenceLines(log: string, patterns: RegExp[]): string[] {
  return [...new Set(runtimeLogLines(log)
    .filter((line) => patterns.some((pattern) => pattern.test(line)))
    .map(auditCsvText))]
    .slice(0, 6);
}

export function parseDeploymentGithubWorkflowRuns(value: unknown): DeploymentGithubWorkflowRun[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    const record = asRecord(item);
    const status = stringProp(record, "status");
    const event = stringProp(record, "event");
    const createdAt = stringProp(record, "createdAt");
    if (!status || !event || !createdAt || !Number.isFinite(Date.parse(createdAt))) {
      return [];
    }
    const updatedAt = stringProp(record, "updatedAt");
    const databaseId = numberProp(record, "databaseId");
    return [{
      databaseId,
      workflowName: stringProp(record, "workflowName"),
      status,
      conclusion: stringProp(record, "conclusion"),
      event,
      headSha: stringProp(record, "headSha"),
      headBranch: stringProp(record, "headBranch"),
      createdAt,
      updatedAt: updatedAt && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : null,
      url: stringProp(record, "url"),
    }];
  });
}

export function diagnoseDeploymentGithubWorkflowFailureLog(log: string): DeploymentGithubDeployFailureDiagnosis {
  const runtimeLog = runtimeLogLines(log).join("\n");
  const missingConfigMatch = /missing deployment configuration:\s*([A-Z0-9_,\s-]+)/i.exec(runtimeLog);
  if (missingConfigMatch && /VERCEL_[A-Z0-9_]+/.test(missingConfigMatch[1])) {
    const missingConfig = missingConfigMatch[1]
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter((value) => value.startsWith("VERCEL_"));
    const configList = [...new Set(missingConfig)].join(", ");
    return {
      category: "missing_vercel_deploy_configuration",
      summary: `The Vercel deployment workflow failed before deployment because required GitHub deployment configuration is missing: ${configList}.`,
      evidence: logEvidenceLines(log, [/missing deployment configuration:/i]),
      actionItems: [`Set missing GitHub deployment configuration: ${configList}.`],
    };
  }

  const missingSecretsMatch = /missing repository secret\(s\):\s*([A-Z0-9_,\s-]+)/i.exec(runtimeLog);
  if (missingSecretsMatch && /VERCEL_[A-Z0-9_]+/.test(missingSecretsMatch[1])) {
    const missingSecrets = missingSecretsMatch[1]
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter((value) => value.startsWith("VERCEL_"));
    const secretList = [...new Set(missingSecrets)].join(", ");
    return {
      category: "missing_vercel_deploy_secrets",
      summary: `The Vercel deployment workflow failed before deployment because required GitHub repository secrets are missing: ${secretList}.`,
      evidence: logEvidenceLines(log, [/missing repository secret\(s\):/i]),
      actionItems: [`Set missing GitHub repository secret(s): ${secretList}.`],
    };
  }

  return {
    category: "unknown",
    summary: "The failed Vercel deployment workflow log did not match a known deployment failure pattern.",
    evidence: ["No known Vercel deployment workflow failure pattern matched the failed workflow log."],
    actionItems: ["Inspect the failed Vercel deployment workflow log manually with gh run view <run-id> --log-failed."],
  };
}

function normalizeGitSha(value: string | null | undefined): string | null {
  const normalized = value?.trim().toLowerCase();
  return normalized && /^[0-9a-f]{7,40}$/.test(normalized) ? normalized : null;
}

function gitShaMatches(expected: string, observed: string): boolean {
  const normalizedExpected = normalizeGitSha(expected);
  const normalizedObserved = normalizeGitSha(observed);
  if (!normalizedExpected || !normalizedObserved) {
    return false;
  }
  return normalizedExpected.startsWith(normalizedObserved) || normalizedObserved.startsWith(normalizedExpected);
}

export function buildDeploymentGitStatus(
  deployment: Record<string, unknown> | null,
  expectedCommitSha?: string,
): DeploymentGitStatus {
  const expected = normalizeGitSha(expectedCommitSha);
  const observed = normalizeGitSha(stringProp(deployment, "commitSha"));
  const inSync = expected ? observed ? gitShaMatches(expected, observed) : false : null;
  const missingRequirements = expected && !inSync ? ["production deployment git sha"] : [];
  const actionItems = expected && !inSync
    ? observed
      ? [`Redeploy the current main commit ${expected} to Vercel; latest production reports ${observed}.`]
      : [`Expose deployment.git commit metadata from /api/ingestion, then redeploy current main commit ${expected} to Vercel.`]
    : [];

  return {
    expectedCommitSha: expected,
    observedCommitSha: observed,
    observedCommitRef: stringProp(deployment, "commitRef"),
    observedEnvironment: stringProp(deployment, "environment"),
    observedUrl: stringProp(deployment, "url"),
    inSync,
    missingRequirements,
    actionItems,
  };
}

function productionRuntimeStatusActionItem(errorMessage: string | undefined): string | null {
  if (!errorMessage) {
    return null;
  }
  if (/Production URL is not configured/i.test(errorMessage)) {
    return "Set POT_PRODUCTION_URL or REFRESH_URL to the production Vercel origin before running deploy env.";
  }
  return null;
}

function vercelEvidenceProject(root: Record<string, unknown> | null): Record<string, unknown> | null {
  const explicitProject = objectProp(root, "project");
  if (explicitProject) {
    return explicitProject;
  }
  return root && ("live" in root || "latestDeployment" in root) ? root : null;
}

function vercelEvidenceDeployments(root: Record<string, unknown> | null): Record<string, unknown>[] {
  if (!root) {
    return [];
  }
  const directDeployments = objectArrayProp(root, "deployments");
  if (directDeployments.length > 0) {
    return directDeployments;
  }
  return objectArrayProp(objectProp(root, "deployments"), "deployments");
}

export function buildVercelControlPlaneStatus(
  evidence: unknown,
  expectedCommitSha?: string,
  errorMessage?: string,
): DeploymentVercelControlPlaneStatus {
  const expected = normalizeGitSha(expectedCommitSha);
  const root = asRecord(evidence);
  const hasEvidence = root !== null || Boolean(errorMessage);
  const project = vercelEvidenceProject(root);
  const projectLatestDeployment = objectProp(project, "latestDeployment");
  const deployments = vercelEvidenceDeployments(root);
  const projectLatestDeploymentId = stringProp(projectLatestDeployment, "id");
  const latestDeployment = deployments.find((deployment) => stringProp(deployment, "id") === projectLatestDeploymentId)
    ?? deployments.find((deployment) => stringProp(deployment, "target") === "production")
    ?? projectLatestDeployment
    ?? deployments[0]
    ?? null;
  const latestDeploymentMeta = objectProp(latestDeployment, "meta");
  const latestDeploymentCommitSha = normalizeGitSha(
    stringProp(latestDeploymentMeta, "githubCommitSha") ?? stringProp(latestDeployment, "githubCommitSha"),
  );
  const latestDeploymentCommitRef = stringProp(latestDeploymentMeta, "githubCommitRef")
    ?? stringProp(latestDeployment, "githubCommitRef");
  const latestDeploymentState = stringProp(latestDeployment, "state")
    ?? stringProp(latestDeployment, "readyState");
  const latestDeploymentTarget = stringProp(latestDeployment, "target");
  const inSync = hasEvidence && expected ? latestDeploymentCommitSha ? gitShaMatches(expected, latestDeploymentCommitSha) : false : null;
  const missingRequirements = [
    errorMessage ? "Vercel control-plane evidence" : null,
    booleanProp(project, "live") === false ? "Vercel project live state" : null,
    latestDeploymentState && latestDeploymentState !== "READY" ? "Vercel latest deployment ready" : null,
    hasEvidence && expected && !inSync ? "Vercel latest deployment git sha" : null,
  ].filter((item): item is string => item !== null);
  const actionItems = [
    errorMessage ? "Provide readable Vercel control-plane evidence JSON before relying on deployment freshness checks." : null,
    booleanProp(project, "live") === false ? "Restore the Vercel project live state so pushed main commits can create and serve production deployments." : null,
    latestDeploymentState && latestDeploymentState !== "READY"
      ? `Inspect Vercel build logs for deployment ${stringProp(latestDeployment, "id") ?? "unknown"} before treating production as updated.`
      : null,
    hasEvidence && expected && !inSync
      ? latestDeploymentCommitSha
        ? `Investigate Vercel Git integration or redeploy current main commit ${expected}; latest Vercel deployment reports ${latestDeploymentCommitSha}.`
        : `Capture Vercel latest deployment metadata after push and verify it reports current main commit ${expected}.`
      : null,
  ].filter((item): item is string => item !== null);

  return {
    projectLive: booleanProp(project, "live"),
    latestDeploymentId: stringProp(latestDeployment, "id"),
    latestDeploymentUrl: stringProp(latestDeployment, "url"),
    latestDeploymentState,
    latestDeploymentTarget,
    latestDeploymentCreatedAt: numberProp(latestDeployment, "created") ?? numberProp(latestDeployment, "createdAt"),
    latestDeploymentCommitSha,
    latestDeploymentCommitRef,
    inSync,
    missingRequirements,
    actionItems,
    errorMessage,
  };
}

function proxyUrlFromEnv(): string | undefined {
  return process.env.HTTPS_PROXY
    ?? process.env.https_proxy
    ?? process.env.HTTP_PROXY
    ?? process.env.http_proxy;
}

function envAuditFetch(proxyUrl?: string, fetcher?: EnvAuditFetch): EnvAuditFetch {
  if (fetcher) {
    return fetcher;
  }
  const resolvedProxy = proxyUrl ?? proxyUrlFromEnv();
  if (!resolvedProxy) {
    return fetch;
  }
  const dispatcher = new ProxyAgent(resolvedProxy);
  return async (input, init) => undiciFetch(input, {
    ...(init as UndiciRequestInit | undefined),
    dispatcher,
  } as UndiciRequestInit);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function githubNamesFromJson(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return uniqueSorted(value.flatMap((item) => {
    const record = asRecord(item);
    const name = record && typeof record.name === "string" ? record.name : null;
    return name ? [name] : [];
  }));
}

export function buildVercelProjectLinkStatus(value: unknown, errorMessage?: string): DeploymentVercelProjectLinkStatus {
  const root = errorMessage ? null : asRecord(value);
  const projectId = stringProp(root, "projectId");
  const orgId = stringProp(root, "orgId");
  const projectName = stringProp(root, "projectName");
  const linked = Boolean(!errorMessage && projectId && orgId && projectName);
  const missingRequirements = [
    errorMessage ? ".vercel/project.json" : null,
    !errorMessage && !linked ? "Vercel project link" : null,
  ].filter((item): item is string => item !== null);

  return {
    linked,
    projectId,
    orgId,
    projectName,
    missingRequirements,
    actionItems: [
      errorMessage ? "Restore readable .vercel/project.json by relinking the Vercel project." : null,
      !errorMessage && !linked ? "Run vercel link --yes with the intended project and scope before deployment checks." : null,
    ].filter((item): item is string => item !== null),
    errorMessage,
  };
}

function vercelCronEntries(value: unknown): DeploymentVercelCronConfigStatus["entries"] {
  const root = asRecord(value);
  const crons = root?.crons;
  if (!Array.isArray(crons)) {
    return [];
  }
  return crons.flatMap((item) => {
    const record = asRecord(item);
    if (!record) {
      return [];
    }
    const path = typeof record.path === "string" ? record.path : null;
    const schedule = typeof record.schedule === "string" ? record.schedule : null;
    return [{ path, schedule }];
  });
}

export function buildVercelCronConfigStatus(value: unknown, errorMessage?: string): DeploymentVercelCronConfigStatus {
  const entries = errorMessage ? [] : vercelCronEntries(value);
  const configuredEntry = entries.find((entry) => entry.path === CRON_REFRESH_PATH);
  const configured = configuredEntry !== undefined;
  const schedule = configuredEntry?.schedule ?? null;
  const scheduleMatchesTarget = schedule === CRON_REFRESH_TARGET_SCHEDULE;
  const missingRequirements = [
    errorMessage ? "vercel.json cron configuration" : null,
    !errorMessage && !configured ? `Vercel cron ${CRON_REFRESH_PATH}` : null,
    configured && !scheduleMatchesTarget ? "hourly Vercel cron schedule" : null,
  ].filter((item): item is string => item !== null);

  return {
    route: CRON_REFRESH_PATH,
    targetSchedule: CRON_REFRESH_TARGET_SCHEDULE,
    configured,
    schedule,
    scheduleMatchesTarget,
    entries,
    missingRequirements,
    actionItems: [
      errorMessage ? "Restore readable vercel.json cron configuration before production deployment." : null,
      !errorMessage && !configured ? `Add ${CRON_REFRESH_PATH} to vercel.json crons.` : null,
      configured && !scheduleMatchesTarget ? `Set ${CRON_REFRESH_PATH} schedule to ${CRON_REFRESH_TARGET_SCHEDULE}.` : null,
    ].filter((item): item is string => item !== null),
    errorMessage,
  };
}

export function buildDeploymentEnvAudit(input: {
  generatedAt: string;
  baseUrl: string;
  ingestionPayload: unknown;
  githubRepo: string | null;
  githubSecrets: string[];
  githubVariables: string[];
  githubErrorMessage?: string;
  productionErrorMessage?: string;
  vercelProject?: unknown;
  vercelProjectErrorMessage?: string;
  vercelConfig?: unknown;
  vercelConfigErrorMessage?: string;
  vercelDeploymentEvidence?: unknown;
  vercelDeploymentEvidenceErrorMessage?: string;
  expectedGitSha?: string;
  githubLatestDeployRun?: DeploymentGithubWorkflowRun | null;
  githubDeployFailureDiagnosis?: DeploymentGithubDeployFailureDiagnosis | null;
  githubSchedulerAudit?: GithubActionsSchedulerAudit | null;
}): DeploymentEnvAudit {
  const root = asRecord(input.ingestionPayload);
  const database = objectProp(root, "database");
  const cron = objectProp(root, "cron");
  const sync = objectProp(root, "sync");
  const syncTargets = objectProp(root, "syncTargets");
  const localSync = objectProp(syncTargets, "local");
  const deployment = objectProp(root, "deployment");
  const productionActionItems = uniqueSorted([
    ...stringArrayProp(cron, "actionItems"),
    ...stringArrayProp(sync, "actionItems"),
    ...stringArrayProp(localSync, "actionItems"),
  ]);
  const githubSecrets = uniqueSorted(input.githubSecrets);
  const githubVariables = uniqueSorted(input.githubVariables);
  const missingRequiredSecrets = REQUIRED_GITHUB_SECRETS.filter((name) => !githubSecrets.includes(name));
  const missingRequiredVariables = REQUIRED_GITHUB_VARIABLES.filter((name) =>
    !githubVariables.includes(name) && !githubSecrets.includes(name),
  );
  const missingRecommendedVariables = RECOMMENDED_GITHUB_VARIABLES.filter((name) => !githubVariables.includes(name));
  const latestDeployRun = input.githubLatestDeployRun ?? null;
  const latestDeployFailureDiagnosis = latestDeployRun
    && latestDeployRun.status === "completed"
    && latestDeployRun.conclusion !== "success"
    ? input.githubDeployFailureDiagnosis ?? null
    : null;
  const latestDeployFailureActionItems = latestDeployFailureDiagnosis?.category === "missing_vercel_deploy_secrets"
    && missingRequiredVariables.length === 0
    ? []
    : latestDeployFailureDiagnosis?.actionItems ?? [];
  const latestDeployRunFailed = latestDeployRun?.status === "completed" && latestDeployRun.conclusion !== "success";
  const githubSchedulerAudit = input.githubSchedulerAudit ?? null;
  const vercelProject = buildVercelProjectLinkStatus(input.vercelProject, input.vercelProjectErrorMessage);
  const vercelCron = buildVercelCronConfigStatus(input.vercelConfig, input.vercelConfigErrorMessage);
  const vercelDeployment = buildVercelControlPlaneStatus(
    input.vercelDeploymentEvidence,
    input.expectedGitSha,
    input.vercelDeploymentEvidenceErrorMessage,
  );
  const productionDatabase: DeploymentEnvProviderStatus = {
    configured: booleanProp(database, "configured"),
    connected: booleanProp(database, "connected"),
    migrationsPending: numberProp(database, "migrationsPending"),
  };
  const productionCron: DeploymentCronStatus = {
    protected: booleanProp(cron, "protected"),
    productionReady: booleanProp(cron, "productionReady"),
    missingRequirements: stringArrayProp(cron, "missingRequirements"),
    actionItems: stringArrayProp(cron, "actionItems"),
  };
  const productionDeployment = buildDeploymentGitStatus(
    deployment,
    input.productionErrorMessage && !deployment ? undefined : input.expectedGitSha,
  );
  const productionDeploymentBlocker = vercelDeploymentBlockerFromText(input.productionErrorMessage);
  const productionRuntimeActionItem = productionRuntimeStatusActionItem(input.productionErrorMessage);
  const blockers = [
    ...vercelProject.missingRequirements,
    ...vercelCron.missingRequirements,
    ...vercelDeployment.missingRequirements,
    ...productionDeployment.missingRequirements,
    productionDeploymentBlocker
      ? productionDeploymentBlocker
      : input.productionErrorMessage ? "production ingestion status unavailable" : null,
    productionDatabase.configured === false ? "DATABASE_URL" : null,
    productionDatabase.configured === true && productionDatabase.connected === false ? "DATABASE_URL connectivity" : null,
    productionCron.protected === false ? "CRON_SECRET or POE2ARB_REFRESH_SECRET" : null,
    ...missingRequiredSecrets.map((secret) => `GitHub secret ${secret}`),
    ...missingRequiredVariables.map((variable) => `GitHub variable ${variable}`),
    latestDeployRunFailed ? "GitHub Actions Deploy to Vercel workflow" : null,
    githubSchedulerAudit && !githubSchedulerAudit.ok ? "GitHub Actions Refresh Market Cache scheduler" : null,
  ].filter((item): item is string => item !== null);

  return {
    generatedAt: input.generatedAt,
    baseUrl: input.baseUrl,
    ok: blockers.length === 0,
    vercel: {
      project: vercelProject,
      cron: vercelCron,
      deployment: vercelDeployment,
    },
    production: {
      databaseEnvVar: "DATABASE_URL",
      database: productionDatabase,
      cron: productionCron,
      deployment: productionDeployment,
      actionItems: uniqueSorted([
        ...productionActionItems,
        ...productionDeployment.actionItems,
        productionRuntimeActionItem,
        productionDeploymentBlocker
          ? vercelDeploymentBlockerActionItem(productionDeploymentBlocker)
          : null,
      ].filter((item): item is string => item !== null)),
      errorMessage: input.productionErrorMessage,
    },
    github: {
      repo: input.githubRepo,
      secrets: githubSecrets,
      variables: githubVariables,
      requiredSecrets: REQUIRED_GITHUB_SECRETS,
      missingRequiredSecrets,
      requiredVariables: REQUIRED_GITHUB_VARIABLES,
      missingRequiredVariables,
      recommendedVariables: RECOMMENDED_GITHUB_VARIABLES,
      missingRecommendedVariables,
      latestDeployRun,
      latestDeployFailureDiagnosis,
      scheduler: githubSchedulerAudit,
      actionItems: uniqueSorted([
        ...missingRequiredSecrets.map((secret) => githubRequiredSecretActionItem(secret)),
        ...missingRequiredVariables.map((variable) => githubRequiredVariableActionItem(variable, vercelProject)),
        ...missingRecommendedVariables.map((variable) => `Set GitHub repository variable ${variable}=true after DATABASE_URL is configured and migrations are applied.`),
        ...latestDeployFailureActionItems,
        latestDeployRunFailed ? `Inspect failed Deploy to Vercel workflow run ${latestDeployRun.url ?? latestDeployRun.databaseId ?? "unknown"}.` : null,
        ...(githubSchedulerAudit?.actionItems ?? []),
      ].filter((item): item is string => item !== null)),
      errorMessage: input.githubErrorMessage,
    },
    blockers,
    notes: [
      "This audit reads production /api/ingestion and GitHub secret or variable names only; it does not read secret values.",
      "DATABASE_URL must be configured in Vercel production before Phase 1 cloud warehouse and sync checks can pass.",
      "VERCEL_TOKEN must remain a GitHub repository secret; VERCEL_ORG_ID and VERCEL_PROJECT_ID can be GitHub repository variables or legacy secrets.",
    ],
  };
}

export async function runDeploymentEnvAudit(options: {
  baseUrl: string;
  githubRepo: string | null;
  githubSecrets: string[];
  githubVariables: string[];
  githubErrorMessage?: string;
  generatedAt?: string;
  proxyUrl?: string;
  timeoutMs?: number;
  retryCount?: number;
  retryDelayMs?: number;
  fetcher?: EnvAuditFetch;
  vercelProject?: unknown;
  vercelProjectErrorMessage?: string;
  vercelConfig?: unknown;
  vercelConfigErrorMessage?: string;
  vercelDeploymentEvidence?: unknown;
  vercelDeploymentEvidenceErrorMessage?: string;
  expectedGitSha?: string;
  githubLatestDeployRun?: DeploymentGithubWorkflowRun | null;
  githubDeployFailureDiagnosis?: DeploymentGithubDeployFailureDiagnosis | null;
  githubSchedulerAudit?: GithubActionsSchedulerAudit | null;
}): Promise<DeploymentEnvAudit> {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetcher = envAuditFetch(options.proxyUrl, options.fetcher);
  let payload: unknown = null;
  let productionErrorMessage: string | undefined;
  const maxAttempts = Math.max(1, Math.floor((options.retryCount ?? 2) + 1));
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);
    try {
      const response = await fetcher(`${baseUrl}/api/ingestion`, { method: "GET", signal: controller.signal });
      const body = await response.text();
      payload = parseJson(body);
      if (response.status !== 200) {
        const suffix = body.trim() ? `: ${body.trim().slice(0, 240)}` : "";
        productionErrorMessage = `Production ingestion returned HTTP ${response.status}${suffix}.`;
      } else if (!payload) {
        productionErrorMessage = "Production ingestion did not return JSON.";
      } else {
        productionErrorMessage = undefined;
        break;
      }
    } catch (error) {
      productionErrorMessage = error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(timeout);
    }
    if (attempt + 1 < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 750));
    }
  }

  return buildDeploymentEnvAudit({
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    baseUrl,
    ingestionPayload: payload,
    githubRepo: options.githubRepo,
    githubSecrets: options.githubSecrets,
    githubVariables: options.githubVariables,
    githubErrorMessage: options.githubErrorMessage,
    productionErrorMessage,
    vercelProject: options.vercelProject,
    vercelProjectErrorMessage: options.vercelProjectErrorMessage,
    vercelConfig: options.vercelConfig,
    vercelConfigErrorMessage: options.vercelConfigErrorMessage,
    vercelDeploymentEvidence: options.vercelDeploymentEvidence,
    vercelDeploymentEvidenceErrorMessage: options.vercelDeploymentEvidenceErrorMessage,
    expectedGitSha: options.expectedGitSha,
    githubLatestDeployRun: options.githubLatestDeployRun,
    githubDeployFailureDiagnosis: options.githubDeployFailureDiagnosis,
    githubSchedulerAudit: options.githubSchedulerAudit,
  });
}

function yesNoUnknown(value: boolean | null): string {
  return value === null ? "unknown" : value ? "yes" : "no";
}

export function deploymentEnvAuditMarkdown(report: DeploymentEnvAudit): string {
  return [
    "# Deployment Environment Audit",
    "",
    `- generated at: ${report.generatedAt}`,
    `- url: ${report.baseUrl}`,
    `- environment ok: ${report.ok ? "yes" : "no"}`,
    `- blockers: ${report.blockers.join(", ") || "none"}`,
    "",
    "## Vercel Production Runtime",
    `- database env var: ${report.production.databaseEnvVar}`,
    `- database configured: ${yesNoUnknown(report.production.database.configured)}`,
    `- database connected: ${yesNoUnknown(report.production.database.connected)}`,
    `- migrations pending: ${report.production.database.migrationsPending ?? "unknown"}`,
    `- cron protected: ${yesNoUnknown(report.production.cron.protected)}`,
    `- cron production ready: ${yesNoUnknown(report.production.cron.productionReady)}`,
    `- cron missing requirements: ${report.production.cron.missingRequirements.join(", ") || "none"}`,
    report.production.errorMessage ? `- error: ${report.production.errorMessage}` : null,
    "",
    "## Production Deployment",
    `- expected git sha: ${report.production.deployment.expectedCommitSha ?? "unverified"}`,
    `- observed git sha: ${report.production.deployment.observedCommitSha ?? "unavailable"}`,
    `- observed git ref: ${report.production.deployment.observedCommitRef ?? "unavailable"}`,
    `- observed environment: ${report.production.deployment.observedEnvironment ?? "unavailable"}`,
    `- observed url: ${report.production.deployment.observedUrl ?? "unavailable"}`,
    `- git sha in sync: ${yesNoUnknown(report.production.deployment.inSync)}`,
    `- missing requirements: ${report.production.deployment.missingRequirements.join(", ") || "none"}`,
    "",
    "## Vercel Deployment Control Plane",
    `- project live: ${yesNoUnknown(report.vercel.deployment.projectLive)}`,
    `- latest deployment id: ${report.vercel.deployment.latestDeploymentId ?? "unavailable"}`,
    `- latest deployment url: ${report.vercel.deployment.latestDeploymentUrl ?? "unavailable"}`,
    `- latest deployment state: ${report.vercel.deployment.latestDeploymentState ?? "unavailable"}`,
    `- latest deployment target: ${report.vercel.deployment.latestDeploymentTarget ?? "unavailable"}`,
    `- latest deployment created at: ${report.vercel.deployment.latestDeploymentCreatedAt ?? "unavailable"}`,
    `- latest deployment git sha: ${report.vercel.deployment.latestDeploymentCommitSha ?? "unavailable"}`,
    `- latest deployment git ref: ${report.vercel.deployment.latestDeploymentCommitRef ?? "unavailable"}`,
    `- latest deployment git sha in sync: ${yesNoUnknown(report.vercel.deployment.inSync)}`,
    `- latest deployment missing requirements: ${report.vercel.deployment.missingRequirements.join(", ") || "none"}`,
    report.vercel.deployment.errorMessage ? `- latest deployment evidence error: ${report.vercel.deployment.errorMessage}` : null,
    "",
    "## Vercel Project Configuration",
    `- project linked: ${report.vercel.project.linked ? "yes" : "no"}`,
    `- project id: ${report.vercel.project.projectId ?? "none"}`,
    `- org id: ${report.vercel.project.orgId ?? "none"}`,
    `- project name: ${report.vercel.project.projectName ?? "none"}`,
    `- project missing requirements: ${report.vercel.project.missingRequirements.join(", ") || "none"}`,
    report.vercel.project.errorMessage ? `- project error: ${report.vercel.project.errorMessage}` : null,
    `- cron route: ${report.vercel.cron.route}`,
    `- cron configured: ${report.vercel.cron.configured ? "yes" : "no"}`,
    `- cron schedule: ${report.vercel.cron.schedule ?? "none"}`,
    `- target schedule: ${report.vercel.cron.targetSchedule}`,
    `- schedule matches target: ${report.vercel.cron.scheduleMatchesTarget ? "yes" : "no"}`,
    `- cron entries: ${report.vercel.cron.entries.map((entry) => `${entry.path ?? "none"} ${entry.schedule ?? "none"}`).join(", ") || "none"}`,
    `- missing requirements: ${report.vercel.cron.missingRequirements.join(", ") || "none"}`,
    report.vercel.cron.errorMessage ? `- error: ${report.vercel.cron.errorMessage}` : null,
    "",
    "## GitHub Actions Configuration",
    `- repo: ${report.github.repo ?? "unknown"}`,
    `- required secrets: ${report.github.requiredSecrets.join(", ")}`,
    `- present secrets: ${report.github.secrets.join(", ") || "none"}`,
    `- missing required secrets: ${report.github.missingRequiredSecrets.join(", ") || "none"}`,
    `- required variables: ${report.github.requiredVariables.join(", ")}`,
    `- missing required variables: ${report.github.missingRequiredVariables.join(", ") || "none"}`,
    `- recommended variables: ${report.github.recommendedVariables.join(", ")}`,
    `- present variables: ${report.github.variables.join(", ") || "none"}`,
    `- missing recommended variables: ${report.github.missingRecommendedVariables.join(", ") || "none"}`,
    report.github.errorMessage ? `- error: ${report.github.errorMessage}` : null,
    "",
    "## GitHub Deploy Workflow",
    `- latest run id: ${report.github.latestDeployRun?.databaseId ?? "none"}`,
    `- latest run workflow: ${report.github.latestDeployRun?.workflowName ?? "none"}`,
    `- latest run status: ${report.github.latestDeployRun ? `${report.github.latestDeployRun.status}/${report.github.latestDeployRun.conclusion ?? "none"}` : "none"}`,
    `- latest run event: ${report.github.latestDeployRun?.event ?? "none"}`,
    `- latest run branch: ${report.github.latestDeployRun?.headBranch ?? "none"}`,
    `- latest run head sha: ${report.github.latestDeployRun?.headSha ?? "none"}`,
    `- latest run url: ${report.github.latestDeployRun?.url ?? "none"}`,
    report.github.latestDeployFailureDiagnosis ? `- latest failure category: ${report.github.latestDeployFailureDiagnosis.category}` : null,
    report.github.latestDeployFailureDiagnosis ? `- latest failure summary: ${report.github.latestDeployFailureDiagnosis.summary}` : null,
    report.github.latestDeployFailureDiagnosis ? "- latest failure evidence:" : null,
    ...(report.github.latestDeployFailureDiagnosis?.evidence.map((item) => `  - ${item}`) ?? []),
    ...(report.github.scheduler
      ? [
          "",
          "## GitHub Scheduler Workflow",
          `- workflow: ${report.github.scheduler.workflow}`,
          `- scheduler ok: ${report.github.scheduler.ok ? "yes" : "no"}`,
          `- status: ${report.github.scheduler.status}`,
          `- target max age minutes: ${report.github.scheduler.targetMaxAgeMinutes}`,
          `- last success age minutes: ${report.github.scheduler.lastSuccessAgeMinutes ?? "unknown"}`,
          `- latest run id: ${report.github.scheduler.latestRun?.databaseId ?? "none"}`,
          `- latest run status: ${report.github.scheduler.latestRun ? `${report.github.scheduler.latestRun.status}/${report.github.scheduler.latestRun.conclusion ?? "none"}` : "none"}`,
          `- latest run event: ${report.github.scheduler.latestRun?.event ?? "none"}`,
          `- latest run branch: ${report.github.scheduler.latestRun?.headBranch ?? "none"}`,
          `- latest run url: ${report.github.scheduler.latestRun?.url ?? "none"}`,
          `- latest successful run id: ${report.github.scheduler.latestSuccessfulRun?.databaseId ?? "none"}`,
          `- latest successful run url: ${report.github.scheduler.latestSuccessfulRun?.url ?? "none"}`,
          report.github.scheduler.latestFailureDiagnosis ? `- latest failure category: ${report.github.scheduler.latestFailureDiagnosis.category}` : null,
          report.github.scheduler.latestFailureDiagnosis ? `- latest failure summary: ${report.github.scheduler.latestFailureDiagnosis.summary}` : null,
          report.github.scheduler.latestFailureDiagnosis ? "- latest failure evidence:" : null,
          ...(report.github.scheduler.latestFailureDiagnosis?.evidence.map((item) => `  - ${item}`) ?? []),
        ]
      : []),
    "",
    "## Action Items",
    ...(
      report.vercel.project.actionItems.length || report.vercel.cron.actionItems.length || report.vercel.deployment.actionItems.length || report.production.actionItems.length || report.github.actionItems.length
        ? [...report.vercel.project.actionItems, ...report.vercel.cron.actionItems, ...report.vercel.deployment.actionItems, ...report.production.actionItems, ...report.github.actionItems].map((item) => `- ${item}`)
        : ["- none"]
    ),
    "",
    "## Notes",
    ...report.notes.map((note) => `- ${note}`),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

const DEPLOYMENT_ENV_AUDIT_MANUAL_BOUNDARY = "research-only; does not execute trades, clicks, orders, or game input";

function auditCsvText(value: unknown): string {
  const text = String(value ?? "");
  const withoutUrls = text.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  return withoutUrls.replace(/((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi, "$1[redacted]");
}

function auditCsvCell(value: unknown): string {
  const text = auditCsvText(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function auditCsvList(values: string[]): string {
  return values.map(auditCsvText).join("; ");
}

function deploymentEnvAuditCsvRow(row: {
  rowType: string;
  provider: string;
  section: string;
  name: string;
  value?: unknown;
  status?: unknown;
  configured?: boolean | null;
  connected?: boolean | null;
  missingRequirements?: string[];
  actionItems?: string[];
  report: DeploymentEnvAudit;
}): unknown[] {
  return [
    row.rowType,
    row.provider,
    row.section,
    row.name,
    row.value ?? "",
    row.status ?? "",
    row.configured === undefined ? "" : yesNoUnknown(row.configured),
    row.connected === undefined ? "" : yesNoUnknown(row.connected),
    auditCsvList(row.missingRequirements ?? []),
    auditCsvList(row.actionItems ?? []),
    row.report.generatedAt,
    row.report.baseUrl,
    row.report.ok ? "yes" : "no",
    auditCsvList(row.report.blockers),
    auditCsvList(row.report.notes),
    DEPLOYMENT_ENV_AUDIT_MANUAL_BOUNDARY,
  ];
}

export function deploymentEnvAuditCsv(report: DeploymentEnvAudit): string {
  const header = [
    "row_type",
    "provider",
    "section",
    "name",
    "value",
    "status",
    "configured",
    "connected",
    "missing_requirements",
    "action_items",
    "generated_at",
    "base_url",
    "ok",
    "blockers",
    "notes",
    "manual_boundary",
  ];
  const rows: unknown[][] = [
    deploymentEnvAuditCsvRow({
      rowType: "summary",
      provider: "deployment",
      section: "environment",
      name: "ok",
      value: report.ok ? "yes" : "no",
      status: report.ok ? "pass" : "blocked",
      missingRequirements: report.blockers,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "project",
      name: "linked",
      value: report.vercel.project.linked ? "yes" : "no",
      status: report.vercel.project.linked ? "pass" : "blocked",
      missingRequirements: report.vercel.project.missingRequirements,
      actionItems: report.vercel.project.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "project",
      name: "project_id",
      value: report.vercel.project.projectId ?? "none",
      missingRequirements: report.vercel.project.missingRequirements,
      actionItems: report.vercel.project.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "project",
      name: "org_id",
      value: report.vercel.project.orgId ?? "none",
      missingRequirements: report.vercel.project.missingRequirements,
      actionItems: report.vercel.project.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "cron",
      name: "configured",
      value: report.vercel.cron.configured ? "yes" : "no",
      status: report.vercel.cron.configured && report.vercel.cron.scheduleMatchesTarget ? "pass" : "blocked",
      configured: report.vercel.cron.configured,
      missingRequirements: report.vercel.cron.missingRequirements,
      actionItems: report.vercel.cron.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "deployment",
      name: "project_live",
      value: yesNoUnknown(report.vercel.deployment.projectLive),
      status: report.vercel.deployment.projectLive === false ? "blocked" : report.vercel.deployment.projectLive === true ? "pass" : "unverified",
      missingRequirements: report.vercel.deployment.missingRequirements,
      actionItems: report.vercel.deployment.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "deployment",
      name: "latest_deployment_id",
      value: report.vercel.deployment.latestDeploymentId ?? "unavailable",
      status: report.vercel.deployment.latestDeploymentState ?? "unavailable",
      missingRequirements: report.vercel.deployment.missingRequirements,
      actionItems: report.vercel.deployment.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "vercel",
      provider: "vercel",
      section: "deployment",
      name: "latest_deployment_git_sha",
      value: report.vercel.deployment.latestDeploymentCommitSha ?? "unavailable",
      status: report.vercel.deployment.inSync === false ? "blocked" : report.vercel.deployment.inSync === true ? "pass" : "unverified",
      missingRequirements: report.vercel.deployment.missingRequirements,
      actionItems: report.vercel.deployment.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "production",
      provider: "vercel",
      section: "runtime",
      name: "database",
      value: report.production.databaseEnvVar,
      status: report.production.database.configured === true && report.production.database.connected !== false ? "pass" : "blocked",
      configured: report.production.database.configured,
      connected: report.production.database.connected,
      missingRequirements: report.production.database.configured === false ? [report.production.databaseEnvVar] : [],
      actionItems: report.production.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "production",
      provider: "vercel",
      section: "runtime",
      name: "cron",
      value: "cron_protection",
      status: report.production.cron.productionReady === true ? "pass" : "blocked",
      configured: report.production.cron.protected,
      missingRequirements: report.production.cron.missingRequirements,
      actionItems: report.production.cron.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "production",
      provider: "vercel",
      section: "deployment",
      name: "git_sha",
      value: report.production.deployment.observedCommitSha ?? "unavailable",
      status: report.production.deployment.inSync === false ? "blocked" : report.production.deployment.inSync === true ? "pass" : "unverified",
      missingRequirements: report.production.deployment.missingRequirements,
      actionItems: report.production.deployment.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "actions",
      name: "required_secrets",
      value: auditCsvList(report.github.requiredSecrets),
      status: report.github.missingRequiredSecrets.length ? "blocked" : "pass",
      missingRequirements: report.github.missingRequiredSecrets,
      actionItems: report.github.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "actions",
      name: "required_variables",
      value: auditCsvList(report.github.requiredVariables),
      status: report.github.missingRequiredVariables.length ? "blocked" : "pass",
      missingRequirements: report.github.missingRequiredVariables,
      actionItems: report.github.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "actions",
      name: "recommended_variables",
      value: auditCsvList(report.github.recommendedVariables),
      status: report.github.missingRecommendedVariables.length ? "warning" : "pass",
      missingRequirements: report.github.missingRecommendedVariables,
      actionItems: report.github.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "deploy_workflow",
      name: "latest_run_id",
      value: report.github.latestDeployRun?.databaseId ?? "none",
      status: report.github.latestDeployRun
        ? `${report.github.latestDeployRun.status}/${report.github.latestDeployRun.conclusion ?? "none"}`
        : "unavailable",
      missingRequirements: report.github.latestDeployRun?.status === "completed" && report.github.latestDeployRun.conclusion !== "success"
        ? ["GitHub Actions Deploy to Vercel workflow"]
        : [],
      actionItems: report.github.actionItems,
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "deploy_workflow",
      name: "latest_run_head_sha",
      value: report.github.latestDeployRun?.headSha ?? "none",
      status: report.github.latestDeployRun ? report.github.latestDeployRun.status : "unavailable",
      report,
    }),
    deploymentEnvAuditCsvRow({
      rowType: "github",
      provider: "github",
      section: "deploy_workflow",
      name: "latest_failure_category",
      value: report.github.latestDeployFailureDiagnosis?.category ?? "none",
      status: report.github.latestDeployFailureDiagnosis ? "blocked" : "none",
      actionItems: report.github.latestDeployFailureDiagnosis?.actionItems ?? [],
      report,
    }),
    ...(report.github.latestDeployFailureDiagnosis?.evidence.map((item, index) =>
      deploymentEnvAuditCsvRow({
        rowType: "github",
        provider: "github",
        section: "deploy_workflow",
        name: `latest_failure_evidence_${index + 1}`,
        value: item,
        status: "blocked",
        report,
      }),
    ) ?? []),
    ...(report.github.scheduler
      ? [
          deploymentEnvAuditCsvRow({
            rowType: "github",
            provider: "github",
            section: "scheduler_workflow",
            name: "latest_run_id",
            value: report.github.scheduler.latestRun?.databaseId ?? "none",
            status: report.github.scheduler.latestRun
              ? `${report.github.scheduler.latestRun.status}/${report.github.scheduler.latestRun.conclusion ?? "none"}`
              : "unavailable",
            missingRequirements: report.github.scheduler.ok ? [] : ["GitHub Actions Refresh Market Cache scheduler"],
            actionItems: report.github.scheduler.actionItems,
            report,
          }),
          deploymentEnvAuditCsvRow({
            rowType: "github",
            provider: "github",
            section: "scheduler_workflow",
            name: "status",
            value: report.github.scheduler.status,
            status: report.github.scheduler.ok ? "pass" : "blocked",
            missingRequirements: report.github.scheduler.ok ? [] : ["GitHub Actions Refresh Market Cache scheduler"],
            actionItems: report.github.scheduler.actionItems,
            report,
          }),
          deploymentEnvAuditCsvRow({
            rowType: "github",
            provider: "github",
            section: "scheduler_workflow",
            name: "latest_failure_category",
            value: report.github.scheduler.latestFailureDiagnosis?.category ?? "none",
            status: report.github.scheduler.latestFailureDiagnosis ? "blocked" : "none",
            actionItems: report.github.scheduler.latestFailureDiagnosis?.actionItems ?? [],
            report,
          }),
          ...(report.github.scheduler.latestFailureDiagnosis?.evidence.map((item, index) =>
            deploymentEnvAuditCsvRow({
              rowType: "github",
              provider: "github",
              section: "scheduler_workflow",
              name: `latest_failure_evidence_${index + 1}`,
              value: item,
              status: "blocked",
              report,
            }),
          ) ?? []),
        ]
      : []),
  ];
  if (report.production.errorMessage) {
    rows.push(deploymentEnvAuditCsvRow({
      rowType: "error",
      provider: "vercel",
      section: "runtime",
      name: "production_error",
      value: report.production.errorMessage,
      status: "blocked",
      actionItems: report.production.actionItems,
      report,
    }));
  }
  rows.push(
    ...report.blockers.map((blocker, index) =>
      deploymentEnvAuditCsvRow({
        rowType: "blocker",
        provider: "deployment",
        section: "blockers",
        name: `blocker_${index + 1}`,
        value: blocker,
        status: "blocked",
        report,
      }),
    ),
    ...[
      ...report.vercel.project.actionItems,
      ...report.vercel.cron.actionItems,
      ...report.vercel.deployment.actionItems,
      ...report.production.actionItems,
      ...report.github.actionItems,
    ].map((item, index) =>
      deploymentEnvAuditCsvRow({
        rowType: "action_item",
        provider: "deployment",
        section: "action_items",
        name: `item_${index + 1}`,
        value: item,
        report,
      }),
    ),
    ...report.notes.map((note, index) =>
      deploymentEnvAuditCsvRow({
        rowType: "note",
        provider: "deployment",
        section: "notes",
        name: `note_${index + 1}`,
        value: note,
        report,
      }),
    ),
  );
  return [header, ...rows].map((row) => row.map(auditCsvCell).join(",")).join("\n");
}
