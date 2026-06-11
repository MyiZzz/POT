import { NextResponse } from "next/server";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import { buildStrategyBenchmarkEvidenceFromStrategies, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
import { lookupStrategy } from "@/lib/strategies/strategyLookup";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const state = await loadMarketState(true);
  const result = runDryRun(state, { top: 50, minRoi: 0.03, minLiquidity: 10 });
  const lookup = lookupStrategy(result.strategies, state, id);

  if (!lookup.found) {
    return NextResponse.json({
      ok: false,
      error: "strategy_not_found",
      id,
      recipe: lookup.recipe
        ? {
            id,
            inputAssetName: lookup.recipe.inputAssetName,
            inputQuantity: lookup.recipe.inputQuantity,
            outputAssetName: lookup.recipe.outputAssetName,
            outputQuantity: lookup.recipe.outputQuantity,
            sourceId: lookup.recipe.sourceId,
            confidence: lookup.recipe.confidence,
            notes: lookup.recipe.notes,
          }
        : null,
      notes: [
        "The strategy id is not present in the current scan.",
        "It may have been filtered out by ROI, liquidity, risk, freshness, or top-list cutoff.",
      ],
    }, { status: 404 });
  }

  const benchmark = buildStrategyBenchmarkEvidenceFromStrategies(state, result.strategies);

  return NextResponse.json({
    ok: true,
    generatedAt: result.generatedAt,
    nextValidationTarget: result.nextValidationTarget,
    strategy: lookup.strategy,
    benchmarkFamily: strategyBenchmarkFamily(benchmark, lookup.strategy.type),
  });
}
