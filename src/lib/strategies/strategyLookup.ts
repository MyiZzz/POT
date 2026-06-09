import type { MarketState, RecipeRule, Strategy } from "@/lib/types";

export type StrategyLookupResult =
  | { found: true; strategy: Strategy; recipe?: undefined }
  | { found: false; strategy?: undefined; recipe?: RecipeRule };

export function recipeStrategyId(recipe: RecipeRule): string {
  return `recipe-${recipe.inputAssetName}-${recipe.outputAssetName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export function findRecipeForStrategyId(state: MarketState, id: string): RecipeRule | undefined {
  return state.recipes.find((recipe) => recipeStrategyId(recipe) === id);
}

export function lookupStrategy(
  strategies: Strategy[],
  state: MarketState,
  id: string,
): StrategyLookupResult {
  const strategy = strategies.find((item) => item.id === id);
  if (strategy) {
    return { found: true, strategy };
  }
  return { found: false, recipe: findRecipeForStrategyId(state, id) };
}
