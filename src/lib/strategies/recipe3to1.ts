import { round } from "@/lib/market/currencyUnits";
import { calculateWear } from "@/lib/market/wear";
import { computePriceFeatures } from "@/lib/prediction/features";
import { scorePrediction } from "@/lib/prediction/score";
import { assetKey, findBestSnapshotByName, freshnessMinutes, groupSnapshotsByName, sourceDisagreement } from "@/lib/market/snapshots";
import { liquidityScoreForSnapshot } from "@/lib/market/liquidity";
import { strategyFamilyLabel } from "@/lib/strategies/familyMeta";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

export function scanRecipe3To1(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const generatedAt = state.refreshedAt;
  const groups = groupSnapshotsByName(state.snapshots);
  const minRoi = options.minRoi ?? 0.05;
  const strategies: Strategy[] = [];

  for (const recipe of state.recipes) {
    const input = findBestSnapshotByName(state.snapshots, recipe.inputAssetName);
    const output = findBestSnapshotByName(state.snapshots, recipe.outputAssetName);
    if (!input || !output) {
      continue;
    }

    const capitalRequiredEx = recipe.inputQuantity * input.priceEx;
    const expectedSellValueEx = recipe.outputQuantity * output.priceEx;
    const grossProfitEx = expectedSellValueEx - capitalRequiredEx;
    const grossRoi = capitalRequiredEx > 0 ? grossProfitEx / capitalRequiredEx : 0;
    if (recipe.confidence < 0.8 && grossRoi > 2) {
      continue;
    }
    const liquidityScore = Math.min(liquidityScoreForSnapshot(input), liquidityScoreForSnapshot(output));
    const disagreement = Math.max(
      sourceDisagreement(groups.get(assetKey(input.assetName)) ?? [input]),
      sourceDisagreement(groups.get(assetKey(output.assetName)) ?? [output]),
    );
    const features = computePriceFeatures(output);
    const spreadPersistence = round(features.spreadPersistence);
    const freshness = Math.max(freshnessMinutes(input, generatedAt), freshnessMinutes(output, generatedAt));
    const wear = calculateWear({
      capitalEx: capitalRequiredEx,
      tradeValueEx: Math.max(capitalRequiredEx, expectedSellValueEx),
      steps: 4,
      freshnessMinutes: freshness,
      sourceDisagreement: disagreement,
      volatility: features.volatility,
      liquidityScore,
      riskMultiplier: 0.5,
    });
    const netProfitEx = grossProfitEx - wear.totalWearEx;
    const netRoi = capitalRequiredEx > 0 ? netProfitEx / capitalRequiredEx : 0;
    if (
      netRoi < minRoi
      || liquidityScore < (options.minLiquidity ?? 15)
      || spreadPersistence < (options.minSpreadPersistence ?? 0)
      || disagreement > (options.maxSourceDisagreement ?? 1)
    ) {
      continue;
    }

    const prediction = scorePrediction({
      netRoi,
      liquidityScore,
      sourceDisagreement: disagreement,
      freshnessMinutes: freshness,
      momentum: features.momentum,
      volatility: features.volatility,
      spreadPersistence,
    });
    const riskLevel = prediction.predictionScore >= 72 && liquidityScore >= 65 ? "low" : prediction.predictionScore >= 52 ? "medium" : "high";
    const persistenceRiskReasons = spreadPersistence < 0.5
      ? [`Spread persistence proxy is ${round(spreadPersistence * 100)}%; confirm the output premium persists before batching recipes.`]
      : [];

    strategies.push({
      id: `recipe-${recipe.inputAssetName}-${recipe.outputAssetName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      type: "recipe_3_to_1",
      familyLabel: strategyFamilyLabel("recipe_3_to_1"),
      title: `${recipe.inputAssetName} x3 -> ${recipe.outputAssetName}`,
      league: state.league,
      realm: state.realm,
      generatedAt,
      freshnessMinutes: freshness,
      steps: [
        { action: "buy", assetName: recipe.inputAssetName, assetIconUrl: input.iconUrl, quantity: recipe.inputQuantity, priceEx: input.priceEx, notes: "Buy inputs manually after checking the current exchange." },
        { action: "craft", assetName: recipe.outputAssetName, assetIconUrl: output.iconUrl, quantity: recipe.outputQuantity, notes: "Use Reforging Bench manually. No game input is automated." },
        { action: "sell", assetName: recipe.outputAssetName, assetIconUrl: output.iconUrl, quantity: recipe.outputQuantity, priceEx: output.priceEx, notes: "Sell only after confirming current output bids." },
      ],
      capitalRequiredEx: round(capitalRequiredEx),
      grossProfitEx: round(grossProfitEx),
      grossRoi: round(grossRoi),
      sourceDisagreement: round(disagreement),
      spreadPersistence,
      wear,
      netProfitEx: round(netProfitEx),
      netRoi: round(netRoi),
      expectedNetRoiNext1h: prediction.expectedNetRoiNext1h,
      volumeMinEx: round(Math.min(input.volume24h ?? capitalRequiredEx, output.volume24h ?? expectedSellValueEx)),
      maxRecommendedSizeEx: round(Math.min(capitalRequiredEx * 8, (input.volume24h ?? capitalRequiredEx) * 0.12, (output.volume24h ?? expectedSellValueEx) * 0.12)),
      roundingLossEx: 0,
      liquidityScore,
      predictionScore: prediction.predictionScore,
      fillProbabilityEstimate: prediction.fillProbabilityEstimate,
      riskLevel,
      riskReasons: [...persistenceRiskReasons, ...prediction.riskReasons],
      predictionExplanation: prediction.explanation,
      sourceRefs: [
        { sourceId: input.sourceId, assetId: input.assetId, assetName: input.assetName, iconUrl: input.iconUrl, capturedAt: input.capturedAt, priceField: "CurrentPrice", priceEx: input.priceEx },
        { sourceId: output.sourceId, assetId: output.assetId, assetName: output.assetName, iconUrl: output.iconUrl, capturedAt: output.capturedAt, priceField: "CurrentPrice", priceEx: output.priceEx },
        { sourceId: recipe.sourceId, assetName: recipe.outputAssetName, iconUrl: output.iconUrl, capturedAt: generatedAt, priceField: "3:1 static rule" },
      ],
      manualExecution: [
        `Step 1: verify the input buy price, then pay about ${round(capitalRequiredEx)} Ex to buy ${recipe.inputQuantity} ${recipe.inputAssetName} at about ${round(input.priceEx)} Ex each.`,
        `Step 2: craft one batch manually into ${recipe.outputQuantity} ${recipe.outputAssetName}; no game input is automated.`,
        `Step 3: verify output demand, then sell ${recipe.outputQuantity} ${recipe.outputAssetName}; expected gross return is about ${round(expectedSellValueEx)} Ex.`,
        `Step 4: expected net profit is ${round(netProfitEx)} Ex after total wear ${round(wear.totalWearEx)} Ex and total gold cost ${wear.goldCost}.`,
        `Spread persistence proxy is ${round(spreadPersistence * 100)}%; abort if the output premium is absent on refresh.`,
        `Abort if the bench recipe, visible demand, or visible net ROI no longer clears ${round(minRoi * 100)}%.`,
      ],
      rejectConditions: [
        "Input or output price is missing or stale.",
        "Observed input or output volume cannot support the recommended size.",
        "The Reforging Bench recipe does not match the static rule when checked manually.",
      ],
    });
  }

  return strategies;
}
