export type ProductionUrlEnv = {
  [key: string]: string | undefined;
  POT_PRODUCTION_URL?: string;
  REFRESH_URL?: string;
};

export function cleanProductionUrl(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return trimmed;
    }
  }

  return trimmed.split(/[/?#]/, 1)[0] || undefined;
}

export function productionUrlFromSources(
  explicitUrl: string | null | undefined,
  env: ProductionUrlEnv = process.env,
): string | undefined {
  return cleanProductionUrl(explicitUrl)
    ?? cleanProductionUrl(env.POT_PRODUCTION_URL)
    ?? cleanProductionUrl(env.REFRESH_URL);
}

export function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

export function proxyUrlFromEnv(): string | undefined {
  return process.env.HTTPS_PROXY
    ?? process.env.https_proxy
    ?? process.env.HTTP_PROXY
    ?? process.env.http_proxy;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function objectProp(parent: Record<string, unknown> | null, key: string): Record<string, unknown> | null {
  return parent ? asRecord(parent[key]) : null;
}

export function booleanProp(parent: Record<string, unknown> | null, key: string): boolean | null {
  const value = parent?.[key];
  return typeof value === "boolean" ? value : null;
}

export function numberProp(parent: Record<string, unknown> | null, key: string): number | null {
  const value = parent?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function stringProp(parent: Record<string, unknown> | null, key: string): string | null {
  const value = parent?.[key];
  return typeof value === "string" ? value : null;
}

export function nonEmptyStringProp(parent: Record<string, unknown> | null, key: string): string | null {
  const value = parent?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

export function stringArrayProp(parent: Record<string, unknown> | null, key: string): string[] {
  const value = parent?.[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function yesNoUnknown(value: boolean | null | undefined): string {
  return value === null || value === undefined ? "unknown" : value ? "yes" : "no";
}
