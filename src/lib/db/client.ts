import { Pool, type PoolClient } from "pg";

export type DatabaseTarget = "remote" | "local";

export type DatabaseUrlSelection = {
  target: DatabaseTarget;
  envVar: "DATABASE_URL" | "POT_LOCAL_DATABASE_URL";
  url: string | null;
  maskedUrl: string | null;
};

const DATABASE_ENV_BY_TARGET = {
  remote: "DATABASE_URL",
  local: "POT_LOCAL_DATABASE_URL",
} as const satisfies Record<DatabaseTarget, DatabaseUrlSelection["envVar"]>;

const DEFAULT_PG_POOL_MAX = 3;
const MAX_PG_POOL_MAX = 10;
const pools = new Map<string, Pool>();

export function databaseTargetFrom(value: string | undefined): DatabaseTarget {
  if (!value || value === "remote") {
    return "remote";
  }
  if (value === "local") {
    return "local";
  }
  throw new Error(`Unknown database target: ${value}. Use "remote" or "local".`);
}

export function databaseEnvVarForTarget(target: DatabaseTarget = "remote"): DatabaseUrlSelection["envVar"] {
  return DATABASE_ENV_BY_TARGET[target];
}

export function getDatabaseUrl(target: DatabaseTarget = "remote"): string | null {
  const value = process.env[databaseEnvVarForTarget(target)]?.trim();
  return value ? value : null;
}

export function hasDatabaseUrl(target: DatabaseTarget = "remote"): boolean {
  return getDatabaseUrl(target) !== null;
}

export function maskDatabaseUrl(url: string | null = getDatabaseUrl("remote")): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.password) {
      parsed.password = "****";
    }
    if (parsed.username) {
      parsed.username = "****";
    }
    return parsed.toString();
  } catch {
    return url.replace(/\/\/([^:@/]+)(:[^@/]+)?@/, "//****:****@");
  }
}

export function getDatabaseUrlSelection(target: DatabaseTarget = "remote"): DatabaseUrlSelection {
  const url = getDatabaseUrl(target);
  return {
    target,
    envVar: databaseEnvVarForTarget(target),
    url,
    maskedUrl: maskDatabaseUrl(url),
  };
}

export function postgresPoolMax(value: string | undefined = process.env.POT_PG_POOL_MAX): number {
  const parsed = Number(value ?? DEFAULT_PG_POOL_MAX);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_PG_POOL_MAX;
  }
  return Math.min(MAX_PG_POOL_MAX, Math.floor(parsed));
}

export function getPool(target: DatabaseTarget = "remote"): Pool {
  const selection = getDatabaseUrlSelection(target);
  const connectionString = selection.url;
  if (!connectionString) {
    throw new Error(`${selection.envVar} is not configured.`);
  }
  const poolKey = `${target}:${connectionString}`;
  const existing = pools.get(poolKey);
  if (existing) {
    return existing;
  }
  const pool = new Pool({
    connectionString,
    max: postgresPoolMax(),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pools.set(poolKey, pool);
  return pool;
}

export async function withPgClient<T>(
  operation: (client: PoolClient) => Promise<T>,
  target: DatabaseTarget = "remote",
): Promise<T> {
  const client = await getPool(target).connect();
  try {
    return await operation(client);
  } finally {
    client.release();
  }
}
