import { NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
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

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requestedFormat = params.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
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
  const exportContext = {
    generatedAt: result.generatedAt,
    candidateCount: result.strategies.length,
    filteredCount: filtered.length,
    candidateFamilySummary,
    filteredFamilySummary,
    top,
    pool,
    filters,
    graphCaps,
  };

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
      `- pool: ${pool}`,
      `- filter min ROI pct: ${filters.minRoiPct}`,
      `- filter min liquidity score: ${filters.minLiquidityScore}`,
      `- filter min spread persistence pct: ${filters.minSpreadPersistencePct}`,
      `- filter max source disagreement pct: ${filters.maxSourceDisagreementPct}`,
      `- filter risk: ${filters.risk}`,
      `- filter type: ${filters.type}`,
      `- filter family: ${filters.family}`,
      `- filter source: ${filters.sourceId}`,
      `- filter freshness: ${filters.freshness}`,
      `- graph max edges: ${graphCaps.graphMaxEdges ?? "default"}`,
      `- graph max outgoing: ${graphCaps.graphMaxOutgoing ?? "default"}`,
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
    return new NextResponse(strategiesCsv(filtered, exportContext), {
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
    graphCaps,
    top,
    pool,
    candidateCount: result.strategies.length,
    filteredCount: filtered.length,
    candidateFamilySummary,
    filteredFamilySummary,
  });
}
