import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildRecipeRulesFromSnapshots } from "@/lib/strategies/recipeRules";
import { poe2DbAdapter } from "@/lib/sources/poe2db";
import { poe2ScoutAdapter } from "@/lib/sources/poe2scout";
import { poeNinjaAdapter } from "@/lib/sources/poeNinja";
import type { SourceAdapter, SourceContext } from "@/lib/sources/SourceAdapter";
import { sourceRegistry } from "@/lib/sources/sourceRegistry";
import type { MarketState, Realm, SourceHealth } from "@/lib/types";
import { DEFAULT_LEAGUE, DEFAULT_REALM } from "@/lib/types";

export const sourceAdapters: SourceAdapter[] = [poe2ScoutAdapter, poeNinjaAdapter, poe2DbAdapter];

export async function validateSources(
  league = DEFAULT_LEAGUE,
  realm: Realm = DEFAULT_REALM,
): Promise<SourceHealth[]> {
  const context: SourceContext = {
    league,
    realm,
    capturedAt: new Date().toISOString(),
  };
  const implemented = await Promise.all(sourceAdapters.map((adapter) => adapter.validate(context)));
  const referenceOnly: SourceHealth[] = sourceRegistry
    .filter((entry) => !entry.implemented)
    .map((entry) => ({
      sourceId: entry.id,
      status: entry.reliability === "disabled" ? "disabled" : "degraded",
      lastCheckedAt: context.capturedAt,
      freshnessMinutes: null,
      rateLimitPolicy: entry.refreshCadenceMinutes ? `${entry.refreshCadenceMinutes} minute reference cadence` : "not automated",
      sampleItemCount: 0,
      endpoint: entry.baseUrl,
      errorMessage: entry.notes,
    }));
  return [...implemented, ...referenceOnly];
}

export async function refreshMarketData(options?: {
  league?: string;
  realm?: Realm;
  allowFixtureFallback?: boolean;
}): Promise<MarketState> {
  const context: SourceContext = {
    league: options?.league ?? DEFAULT_LEAGUE,
    realm: options?.realm ?? DEFAULT_REALM,
    capturedAt: new Date().toISOString(),
  };
  const results = await Promise.all(sourceAdapters.map((adapter) => adapter.refresh(context)));
  const state: MarketState = {
    refreshedAt: context.capturedAt,
    league: context.league,
    realm: context.realm,
    sourceHealth: results.map((result) => result.health),
    snapshots: results.flatMap((result) => result.snapshots),
    exchangeEdges: results.flatMap((result) => result.exchangeEdges),
    recipes: results.flatMap((result) => result.recipes),
    rawSamples: results.flatMap((result) => result.rawSamples),
    notes: results.flatMap((result) => result.notes),
  };
  state.recipes = buildRecipeRulesFromSnapshots(state.snapshots, state.recipes);

  if (state.snapshots.length === 0 && options?.allowFixtureFallback) {
    return {
      ...fixtureMarketState,
      refreshedAt: context.capturedAt,
      league: context.league,
      realm: context.realm,
      sourceHealth: [
        ...state.sourceHealth,
        ...fixtureMarketState.sourceHealth.map((health) => ({
          ...health,
          status: health.sourceId === "poe2scout" ? "degraded" : health.status,
          errorMessage: "Live refresh failed; fixture fallback is active.",
        })),
      ],
      notes: [...state.notes, "Live sources returned no snapshots. Fixture fallback is active."],
    };
  }

  return state;
}
