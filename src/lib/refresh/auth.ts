import type { NextRequest } from "next/server";

export type RefreshAuthResult =
  | { ok: true }
  | {
      ok: false;
      status: 401 | 503;
      error: string;
    };

type RefreshAuthInput = {
  authorization?: string | null;
  querySecret?: string | null;
  headerSecret?: string | null;
  configuredSecret?: string;
  vercelEnv?: string;
};

export function configuredRefreshSecret(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): string | undefined {
  return env.CRON_SECRET?.trim() || env.POE2ARB_REFRESH_SECRET?.trim() || undefined;
}

export function validateRefreshSecret({
  authorization,
  querySecret,
  headerSecret,
  configuredSecret,
  vercelEnv,
}: RefreshAuthInput): RefreshAuthResult {
  const bearerSecret = authorization?.toLowerCase().startsWith("bearer ") ? authorization.slice("Bearer ".length) : null;
  const providedSecret = bearerSecret ?? querySecret ?? headerSecret;

  if (configuredSecret && providedSecret !== configuredSecret) {
    return { ok: false, status: 401, error: "Unauthorized refresh secret." };
  }
  if (!configuredSecret && vercelEnv === "production") {
    return { ok: false, status: 503, error: "CRON_SECRET is required in production." };
  }

  return { ok: true };
}

export function authorizeRefreshRequest(request: NextRequest, env: NodeJS.ProcessEnv = process.env): RefreshAuthResult {
  return validateRefreshSecret({
    authorization: request.headers.get("authorization"),
    querySecret: request.nextUrl.searchParams.get("secret"),
    headerSecret: request.headers.get("x-refresh-secret"),
    configuredSecret: configuredRefreshSecret(env),
    vercelEnv: env.VERCEL_ENV,
  });
}
