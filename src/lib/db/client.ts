import { Pool, type PoolClient } from "pg";

let pool: Pool | null = null;

export function getDatabaseUrl(): string | null {
  const value = process.env.DATABASE_URL?.trim();
  return value ? value : null;
}

export function hasDatabaseUrl(): boolean {
  return getDatabaseUrl() !== null;
}

export function maskDatabaseUrl(url: string | null = getDatabaseUrl()): string | null {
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

export function getPool(): Pool {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }
  pool ??= new Pool({
    connectionString,
    max: Number(process.env.POT_PG_POOL_MAX ?? 3),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  return pool;
}

export async function withPgClient<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    return await operation(client);
  } finally {
    client.release();
  }
}
