import { FeeWearBreakdown } from "@/components/FeeWearBreakdown";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import type { Locale } from "@/lib/i18n";
import { actionLabel, assetNameLabel, localizePhrase, riskLabel, strategyTitle, strategyTypeLabel, uiText } from "@/lib/i18n";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { Strategy } from "@/lib/types";

function routeQuantityLabel(step: Strategy["steps"][number], locale: Locale): string | null {
  if (step.expectedOutputQuantity === undefined) {
    return null;
  }
  const dust = step.dustQuantity === undefined ? "" : ` / dust ${step.dustQuantity}`;
  if (locale === "zh-Hant") {
    return `out ${step.expectedOutputQuantity}${dust}`;
  }
  return `out ${step.expectedOutputQuantity}${dust}`;
}

function routeDustValue(step: Strategy["steps"][number], locale: Locale): string | null {
  if (!step.dustEx || step.dustEx <= 0) {
    return null;
  }
  return locale === "zh-Hant" ? `dust value ${ex(step.dustEx)}` : `dust value ${ex(step.dustEx)}`;
}

export function StrategyDetail({ strategy, locale }: { strategy: Strategy; locale: Locale }) {
  const t = uiText[locale];
  return (
    <section className="detailGrid">
      <article className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">{strategyTypeLabel(strategy.type, locale)}</p>
            <h2 className="detailTitle"><StrategyGlyph type={strategy.type} /> {strategyTitle(strategy.title, locale)}</h2>
          </div>
          <span className={`riskPill ${strategy.riskLevel}`}>{riskLabel(strategy.riskLevel, locale)}</span>
        </div>
        <div className="kpiGrid">
          <div><small>{t.netRoi}</small><strong>{percent(strategy.netRoi)}</strong></div>
          <div><small>{t.netProfit}</small><strong>{ex(strategy.netProfitEx)}</strong></div>
          <div><small>{t.prediction}</small><strong>{score(strategy.predictionScore)}</strong></div>
          <div><small>{t.fillProbability}</small><strong>{percent(strategy.fillProbabilityEstimate)}</strong></div>
        </div>
        <h3>{t.executionEconomics}</h3>
        <div className="kpiGrid wide">
          <div><small>{t.capital}</small><strong>{ex(strategy.capitalRequiredEx)}</strong></div>
          <div><small>{t.grossProfit}</small><strong>{ex(strategy.grossProfitEx)}</strong></div>
          <div><small>{t.expectedNextHour}</small><strong>{percent(strategy.expectedNetRoiNext1h)}</strong></div>
          <div><small>{t.capacityFloor}</small><strong>{ex(strategy.volumeMinEx)}</strong></div>
          <div><small>{t.suggestedSize}</small><strong>{ex(strategy.maxRecommendedSizeEx)}</strong></div>
          <div><small>{t.roundingLoss}</small><strong>{ex(strategy.roundingLossEx)}</strong></div>
        </div>
        <h3>{t.manualPlaybook}</h3>
        <ol className="stepList">
          {strategy.manualExecution.map((step) => <li key={step}>{localizePhrase(step, locale)}</li>)}
        </ol>
        <h3>{t.routeSteps}</h3>
        <div className="tableWrap">
          <table>
            <thead>
              <tr><th>{t.action}</th><th>{t.asset}</th><th>{t.qty}</th><th>{t.price}</th><th>{t.notes}</th></tr>
            </thead>
            <tbody>
              {strategy.steps.map((step, index) => (
                <tr key={`${step.action}-${step.assetName}-${index}`}>
                  <td>{actionLabel(step.action, locale)}</td>
                  <td>{assetNameLabel(step.assetName, locale)}</td>
                  <td>
                    {step.quantity}
                    {routeQuantityLabel(step, locale) ? <small>{routeQuantityLabel(step, locale)}</small> : null}
                  </td>
                  <td>
                    {step.priceEx ? ex(step.priceEx) : "n/a"}
                    {routeDustValue(step, locale) ? <small>{routeDustValue(step, locale)}</small> : null}
                  </td>
                  <td>{localizePhrase(step.notes, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      <aside className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">{t.costs}</p>
            <h2>{t.feeWearBreakdown}</h2>
          </div>
        </div>
        <FeeWearBreakdown wear={strategy.wear} locale={locale} />
        <h3>{t.predictionExplanation}</h3>
        <ul className="plainList">
          {strategy.predictionExplanation.map((item) => <li key={item}>{localizePhrase(item, locale)}</li>)}
        </ul>
        <h3>{t.riskReasons}</h3>
        <ul className="plainList">
          {strategy.riskReasons.map((item) => <li key={item}>{localizePhrase(item, locale)}</li>)}
        </ul>
        <h3>{t.abortConditions}</h3>
        <ul className="plainList">
          {strategy.rejectConditions.map((item) => <li key={item}>{localizePhrase(item, locale)}</li>)}
        </ul>
        <h3>{t.sourceRefs}</h3>
        <ul className="plainList">
          {strategy.sourceRefs.map((ref, index) => (
            <li key={`${ref.sourceId}-${ref.assetId}-${index}`}>
              {locale === "zh-Hant"
                ? `${ref.sourceId}: ${ref.assetName ? assetNameLabel(ref.assetName, locale) : ref.assetId ?? "rule"}，時間 ${ref.capturedAt}，欄位 ${ref.priceField} ${ref.priceEx ? ex(ref.priceEx) : ""}`
                : `${ref.sourceId}: ${ref.assetName ? assetNameLabel(ref.assetName, locale) : ref.assetId ?? "rule"} at ${ref.capturedAt}, ${ref.priceField} ${ref.priceEx ? ex(ref.priceEx) : ""}`}
            </li>
          ))}
        </ul>
      </aside>
    </section>
  );
}
