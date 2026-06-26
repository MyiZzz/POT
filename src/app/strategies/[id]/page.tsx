import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { StrategyDetail } from "@/components/StrategyDetail";
import { getDashboardData } from "@/lib/dashboard";
import { assetNameLabel, oppositeLocale, relativeTimeLabel, resolveLocale, strategyTitle, uiText } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";
import { runDryRun } from "@/lib/simulation/dryRun";
import { buildStrategyBenchmarkEvidenceFromStrategies, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
import {
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyGraphCapsFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
} from "@/lib/strategies/strategyFilters";
import { lookupStrategy } from "@/lib/strategies/strategyLookup";
import type { MarketState, RecipeRule } from "@/lib/types";

function missingReason(state: MarketState, recipe: RecipeRule | undefined, locale: Locale): string {
  if (!recipe) {
    return locale === "zh-Hant"
      ? "此 ID 沒有命中目前市場狀態中的配方或策略。它可能來自舊資料、舊 URL，或刷新前的候選列表。"
      : "This ID does not match a recipe or strategy in the current market state. It may come from old data, an old URL, or a previous scan.";
  }
  const input = state.snapshots.find((snapshot) => snapshot.assetName === recipe.inputAssetName);
  const output = state.snapshots.find((snapshot) => snapshot.assetName === recipe.outputAssetName);
  if (!input || !output) {
    return locale === "zh-Hant"
      ? "目前缺少輸入品或輸出品價格，所以沒有通過掃描。"
      : "The current scan is missing the input or output price.";
  }
  const grossRoi = (recipe.outputQuantity * output.priceEx - recipe.inputQuantity * input.priceEx) / (recipe.inputQuantity * input.priceEx);
  if (recipe.confidence < 0.8 && grossRoi > 2) {
    return locale === "zh-Hant"
      ? `目前毛 ROI 約 ${(grossRoi * 100).toFixed(1)}%，而此靜態配方信心值為 ${recipe.confidence.toFixed(2)}；保守規則會過濾低信心且毛 ROI 超過 200% 的候選，避免價格或配方異常誤導。`
      : `Current gross ROI is about ${(grossRoi * 100).toFixed(1)}%, while this static recipe confidence is ${recipe.confidence.toFixed(2)}. Conservative filters remove low-confidence candidates above 200% gross ROI.`;
  }
  return locale === "zh-Hant"
    ? "這條配方仍存在，但目前未進入候選列表；常見原因是淨 ROI、流動性、風險或排行截斷沒有通過目前篩選。"
    : "The recipe still exists, but it is not in the current candidate list. Net ROI, liquidity, risk, or top-list cutoff may have filtered it out.";
}

function strategyDetailSearchParams(
  queryParams: Record<string, string | string[] | undefined>,
  locale: Locale,
): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (key === "format" || key === "detail" || key === "lang" || value === undefined) {
      continue;
    }
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      search.append(key, item);
    }
  }
  if (locale === "zh-Hant") {
    search.set("lang", locale);
  }
  return search;
}

function strategyDetailPageHref(
  strategyId: string,
  queryParams: Record<string, string | string[] | undefined>,
  locale: Locale,
): string {
  const query = strategyDetailSearchParams(queryParams, locale).toString();
  return `/strategies/${encodeURIComponent(strategyId)}${query ? `?${query}` : ""}`;
}

function strategyDetailReportHref(
  strategyId: string,
  queryParams: Record<string, string | string[] | undefined>,
  locale: Locale,
  format: "csv" | "markdown",
): string {
  const search = strategyDetailSearchParams(queryParams, locale);
  search.set("format", format);
  return `/api/strategies/${encodeURIComponent(strategyId)}?${search.toString()}`;
}

function scannerDetailHref(
  strategyId: string,
  queryParams: Record<string, string | string[] | undefined>,
  locale: Locale,
): string {
  const search = strategyDetailSearchParams(queryParams, locale);
  search.set("detail", strategyId);
  return `/scanner?${search.toString()}#strategy-detail-panel`;
}

export default async function StrategyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const queryParams = await searchParams;
  const locale = resolveLocale(queryParams);
  const t = uiText[locale];
  const { state, strategies } = await getDashboardData();
  const csvHref = strategyDetailReportHref(id, queryParams, locale, "csv");
  const markdownHref = strategyDetailReportHref(id, queryParams, locale, "markdown");
  const scannerHref = scannerDetailHref(id, queryParams, locale);
  const languageHref = strategyDetailPageHref(id, queryParams, oppositeLocale(locale));
  let lookupStrategies = strategies;
  let benchmarkStrategies = strategies;
  if (Object.keys(queryParams).some((key) => key !== "lang")) {
    const filters = scannerStrategyFiltersFromParams(queryParams);
    const graphCaps = scannerStrategyGraphCapsFromParams(queryParams);
    const top = scannerStrategyLimitFromParams(queryParams, 50);
    const pool = Math.max(top, scannerStrategyPoolFromParams(queryParams, 250));
    const result = runDryRun(state, {
      top: pool,
      minRoi: Math.min(0.03, filters.minRoiPct / 100),
      minLiquidity: Math.min(10, filters.minLiquidityScore),
      minSpreadPersistence: filters.minSpreadPersistencePct / 100,
      maxSourceDisagreement: filters.maxSourceDisagreementPct / 100,
      ...graphCaps,
    });
    lookupStrategies = filterStrategiesForScanner(result.strategies, filters).slice(0, top);
    benchmarkStrategies = result.strategies;
  }
  const lookup = lookupStrategy(lookupStrategies, state, id);
  if (!lookup.found) {
    const recipe = lookup.recipe;
    return (
      <AppChrome
        locale={locale}
        active="detail"
        league={state.league}
        updatedAt={relativeTimeLabel(state.refreshedAt, locale)}
        languageHref={languageHref}
      >
        <header className="workspaceHeader">
          <div>
            <p className="eyebrow">{t.strategyUnavailable}</p>
            <h1>{t.strategyUnavailableTitle}</h1>
          </div>
          <div className="panelActions">
            <Link className="textLink" href={csvHref}>Export CSV</Link>
            <Link className="textLink" href={markdownHref}>Export Markdown</Link>
            <Link className="textLink" href={scannerHref}>{t.backToScanner}</Link>
          </div>
        </header>
        <section className="panel noticePanel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">{t.possibleReason}</p>
              <h2>{recipe ? `${recipe.inputAssetName} x${recipe.inputQuantity} -> ${recipe.outputAssetName}` : id}</h2>
            </div>
          </div>
          <div className="noticeBody">
            <p>{t.strategyUnavailableBody}</p>
            <p>{missingReason(state, recipe, locale)}</p>
            {recipe ? (
              <div className="noticeRecipe">
                <small>{t.matchedStaticRecipe}</small>
                <strong>
                  {assetNameLabel(recipe.inputAssetName, locale)} x{recipe.inputQuantity} -&gt; {assetNameLabel(recipe.outputAssetName, locale)}
                </strong>
              </div>
            ) : null}
          </div>
        </section>
      </AppChrome>
    );
  }
  const { strategy } = lookup;
  const strategyBenchmark = buildStrategyBenchmarkEvidenceFromStrategies(state, benchmarkStrategies);
  return (
    <AppChrome
      locale={locale}
      active="detail"
      league={strategy.league}
      updatedAt={relativeTimeLabel(strategy.generatedAt, locale)}
      languageHref={languageHref}
    >
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.strategyDetail}</p>
          <h1>{strategyTitle(strategy.title, locale)}</h1>
        </div>
        <div className="panelActions">
          <Link className="textLink" href={csvHref}>Export CSV</Link>
          <Link className="textLink" href={markdownHref}>Export Markdown</Link>
          <Link className="textLink" href={scannerHref}>{t.backToScanner}</Link>
        </div>
      </header>
      <StrategyDetail
        strategy={strategy}
        locale={locale}
        benchmarkFamily={strategyBenchmarkFamily(strategyBenchmark, strategy.type)}
      />
    </AppChrome>
  );
}
