import { NextResponse } from "next/server";
import { strategyDetailCsv, strategyDetailNotFoundCsv } from "@/lib/reports/csv";
import { strategyDetailMarkdown } from "@/lib/reports/markdown";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import { buildStrategyBenchmarkEvidenceFromStrategies, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
import { lookupStrategy } from "@/lib/strategies/strategyLookup";

function strategyDetailFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const format = strategyDetailFormat(new URL(request.url).searchParams.get("format"));
  const state = await loadMarketState(true);
  const result = runDryRun(state, { top: 50, minRoi: 0.03, minLiquidity: 10 });
  const lookup = lookupStrategy(result.strategies, state, id);

  if (!lookup.found) {
    if (format === "markdown") {
      return new NextResponse([
        "# Strategy Detail",
        "",
        `- ok: no`,
        `- error: strategy_not_found`,
        `- id: ${id}`,
        lookup.recipe ? `- recipe: ${lookup.recipe.inputAssetName} -> ${lookup.recipe.outputAssetName}` : "- recipe: none",
        "",
        "## Notes",
        "- The strategy id is not present in the current scan.",
        "- It may have been filtered out by ROI, liquidity, risk, freshness, or top-list cutoff.",
      ].join("\n"), {
        status: 404,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": "attachment; filename=\"strategy-detail.md\"",
        },
      });
    }
    if (format === "csv") {
      return new NextResponse(strategyDetailNotFoundCsv(id, lookup.recipe), {
        status: 404,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"strategy-detail.csv\"",
        },
      });
    }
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
  const benchmarkFamily = strategyBenchmarkFamily(benchmark, lookup.strategy.type);

  if (format === "markdown") {
    return new NextResponse(strategyDetailMarkdown(lookup.strategy, {
      generatedAt: result.generatedAt,
      nextValidationTarget: result.nextValidationTarget,
      benchmarkFamily,
    }), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-detail.md\"",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(strategyDetailCsv(lookup.strategy, {
      generatedAt: result.generatedAt,
      nextValidationTarget: result.nextValidationTarget,
      benchmarkFamily,
    }), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-detail.csv\"",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    generatedAt: result.generatedAt,
    nextValidationTarget: result.nextValidationTarget,
    strategy: lookup.strategy,
    benchmarkFamily,
  });
}
