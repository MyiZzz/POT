export type ProductionUrlEnv = {
  [key: string]: string | undefined;
  POT_PRODUCTION_URL?: string;
  REFRESH_URL?: string;
};

export function cleanProductionUrl(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function productionUrlFromSources(
  explicitUrl: string | null | undefined,
  env: ProductionUrlEnv = process.env,
): string | undefined {
  return cleanProductionUrl(explicitUrl)
    ?? cleanProductionUrl(env.POT_PRODUCTION_URL)
    ?? cleanProductionUrl(env.REFRESH_URL);
}
