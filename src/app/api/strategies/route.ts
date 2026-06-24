import { NextResponse } from "next/server";
import { strategiesCsv } from "@/lib/reports/csv";
import { strategiesMarkdown } from "@/lib/reports/markdown";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";
import {
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyGraphCapsFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
} from "@/lib/strategies/strategyFilters";

function strategyReportFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const format = strategyReportFormat(params.get("format"));
  const filters = scannerStrategyFiltersFromParams(params);
  const graphCaps = scannerStrategyGraphCapsFromParams(params);
  const top = scannerStrategyLimitFromParams(params, 20);
  const pool = Math.max(top, scannerStrategyPoolFromParams(params, 250));
  const state = await loadMarketState(true);
  const minRoi = Math.min(0.03, filters.minRoiPct / 100);
  const minLiquidity = Math.min(10, filters.minLiquidityScore);
  const result = runDryRun(state, {
    top: pool,
    minRoi,
    minLiquidity,
    minSpreadPersistence: filters.minSpreadPersistencePct / 100,
    maxSourceDisagreement: filters.maxSourceDisagreementPct / 100,
    ...graphCaps,
  });
  const filtered = filterStrategiesForScanner(result.strategies, filters).slice(0, top);
  const candidateFamilySummary = summarizeStrategyFamilies(result.strategies);
  const filteredFamilySummary = summarizeStrategyFamilies(filtered);

  if (format === "markdown") {
    return new NextResponse([
      "# Strategy Scan",
      "",
      `- generated at: ${result.generatedAt}`,
      `- candidate count: ${result.strategies.length}`,
      `- filtered count: ${filtered.length}`,
      `- baseline filtered: ${filteredFamilySummary.baselineCandidateCount}`,
      `- experimental filtered: ${filteredFamilySummary.experimentalCandidateCount}`,
      `- top: ${top}`,
      "",
      strategiesMarkdown(filtered),
    ].join("\n"), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-scan.md\"",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(strategiesCsv(filtered), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-scan.csv\"",
      },
    });
  }

  return NextResponse.json({
    ...result,
    strategies: filtered,
    filters,
    candidateCount: result.strategies.length,
    filteredCount: filtered.length,
    candidateFamilySummary,
    filteredFamilySummary,
  });
}
