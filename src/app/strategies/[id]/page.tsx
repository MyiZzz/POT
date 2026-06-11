import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { StrategyDetail } from "@/components/StrategyDetail";
import { getDashboardData } from "@/lib/dashboard";
import { assetNameLabel, localeHref, oppositeLocale, relativeTimeLabel, resolveLocale, strategyTitle, uiText } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";
import { buildStrategyBenchmarkEvidenceFromStrategies, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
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

export default async function StrategyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const locale = resolveLocale(await searchParams);
  const t = uiText[locale];
  const { state, strategies } = await getDashboardData();
  const lookup = lookupStrategy(strategies, state, id);
  if (!lookup.found) {
    const recipe = lookup.recipe;
    return (
      <AppChrome
        locale={locale}
        active="detail"
        league={state.league}
        updatedAt={relativeTimeLabel(state.refreshedAt, locale)}
        languageHref={localeHref(`/strategies/${id}`, oppositeLocale(locale))}
      >
        <header className="workspaceHeader">
          <div>
            <p className="eyebrow">{t.strategyUnavailable}</p>
            <h1>{t.strategyUnavailableTitle}</h1>
          </div>
          <Link className="textLink" href={localeHref("/", locale)}>{t.backToScanner}</Link>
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
  const strategyBenchmark = buildStrategyBenchmarkEvidenceFromStrategies(state, strategies);
  return (
    <AppChrome
      locale={locale}
      active="detail"
      league={strategy.league}
      updatedAt={relativeTimeLabel(strategy.generatedAt, locale)}
      languageHref={localeHref(`/strategies/${strategy.id}`, oppositeLocale(locale))}
    >
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.strategyDetail}</p>
          <h1>{strategyTitle(strategy.title, locale)}</h1>
        </div>
        <Link className="textLink" href={localeHref("/", locale)}>{t.backToDashboard}</Link>
      </header>
      <StrategyDetail
        strategy={strategy}
        locale={locale}
        benchmarkFamily={strategyBenchmarkFamily(strategyBenchmark, strategy.type)}
      />
    </AppChrome>
  );
}
