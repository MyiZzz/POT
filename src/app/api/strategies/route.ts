import { NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import { strategiesCsv } from "@/lib/reports/csv";
import { strategiesMarkdown } from "@/lib/reports/markdown";
import { runScannerDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requestedFormat = params.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const state = await loadMarketState(true);
  const { filters, graphCaps, top, pool, result, filteredStrategies: filtered } = runScannerDryRun(state, params);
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
    return apiReportResponse([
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
    ].join("\n"), "strategy-scan.md");
  }

  if (format === "csv") {
    return apiReportResponse(strategiesCsv(filtered, exportContext), "strategy-scan.csv");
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
