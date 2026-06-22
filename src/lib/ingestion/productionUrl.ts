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
