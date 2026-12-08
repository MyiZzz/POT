import { FeeWearBreakdown } from "@/components/FeeWearBreakdown";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import type { Locale } from "@/lib/i18n";
import { actionLabel, assetNameLabel, localizePhrase, riskLabel, strategyTitle, strategyTypeLabel, uiText } from "@/lib/i18n";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { StrategyBenchmarkFamily } from "@/lib/strategies/benchmarks";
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

function optionalPercent(value: number | null): string {
  return value === null ? "n/a" : percent(value);
}

function drawdownLabel(family: StrategyBenchmarkFamily): string {
  const evidence = family.drawdownEvidence;
  if (evidence.status === "backtested") {
    return `${percent(evidence.maxDrawdown ?? 0)} / ${evidence.tradeCount} trades`;
  }
  return evidence.status.replaceAll("_", " ");
}

function persistenceLabel(family: StrategyBenchmarkFamily): string {
  const evidence = family.persistenceEvidence;
  return `${evidence.status.replaceAll("_", " ")} / ${evidence.observedWindows}/${evidence.requiredWindows} windows`;
}

function gateStatusLabel(pass: boolean): string {
  return pass ? "pass" : "fail";
}

function benchmarkBaselineLabel(family: StrategyBenchmarkFamily, locale: Locale): string {
  return family.benchmarkBaseline ? strategyTypeLabel(family.benchmarkBaseline, locale) : "n/a";
}

function AssetIcon({ iconUrl, label }: { iconUrl?: string; label: string }) {
  return (
    <span
      aria-hidden
      className={iconUrl ? "assetIcon routeAssetIcon" : "assetIcon routeAssetIcon assetIconFallback"}
      style={iconUrl ? { backgroundImage: `url(${iconUrl})` } : undefined}
      title={label}
    />
  );
}

function RouteAssetCell({ step, locale }: { step: Strategy["steps"][number]; locale: Locale }) {
  const outputName = step.outputAssetName ? assetNameLabel(step.outputAssetName, locale) : null;
  return (
    <div className="routeAssetCell">
      <AssetIcon iconUrl={step.assetIconUrl} label={step.assetName} />
      <span>
        {assetNameLabel(step.assetName, locale)}
        {outputName ? <small>{outputName}</small> : null}
      </span>
      {outputName ? <AssetIcon iconUrl={step.outputAssetIconUrl} label={step.outputAssetName ?? step.assetName} /> : null}
    </div>
  );
}

function SourceRefItem({ sourceRef, locale }: { sourceRef: Strategy["sourceRefs"][number]; locale: Locale }) {
  const assetLabel = sourceRef.assetName ? assetNameLabel(sourceRef.assetName, locale) : sourceRef.assetId ?? "rule";
  const categoryLabel = sourceRef.category ? ` [${sourceRef.category}]` : "";
  const detail = locale === "zh-Hant"
    ? `${sourceRef.sourceId}: ${assetLabel}${categoryLabel}，時間 ${sourceRef.capturedAt}，欄位 ${sourceRef.priceField} ${sourceRef.priceEx ? ex(sourceRef.priceEx) : ""}`
    : `${sourceRef.sourceId}: ${assetLabel}${categoryLabel} at ${sourceRef.capturedAt}, ${sourceRef.priceField} ${sourceRef.priceEx ? ex(sourceRef.priceEx) : ""}`;
  return (
    <span className="sourceRefItem">
      <AssetIcon iconUrl={sourceRef.iconUrl} label={assetLabel} />
      <span>{detail}</span>
    </span>
  );
}

export function StrategyDetail({
  strategy,
  locale,
  benchmarkFamily,
}: {
  strategy: Strategy;
  locale: Locale;
  benchmarkFamily?: StrategyBenchmarkFamily | null;
}) {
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
          <div><small>Source disagreement</small><strong>{percent(strategy.sourceDisagreement)}</strong></div>
          <div><small>{t.spreadPersistence}</small><strong>{percent(strategy.spreadPersistence)}</strong></div>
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
        {strategy.lagResilience ? (
          <>
            <h3>{t.lagResilience}</h3>
            <div className="kpiGrid wide">
              <div>
                <small>{t.lagAdjustedRoi}</small>
                <strong>{percent(strategy.lagResilience.lagAdjustedNetRoi)}</strong>
              </div>
              <div>
                <small>{t.makerAdjustedRoi}</small>
                <strong>{percent(strategy.lagResilience.makerAdjustedNetRoi)}</strong>
              </div>
              <div>
                <small>{t.volatilityDrag}</small>
                <strong>{percent(strategy.lagResilience.volatilityDragRoi)}</strong>
              </div>
              <div>
                <small>{t.persistenceScore}</small>
                <strong>{score(strategy.lagResilience.persistenceScore)}</strong>
              </div>
              {strategy.lagResilience.liveBreakEven.maxBuyPriceEx !== undefined ? (
                <div>
                  <small>{t.maxBuyLive}</small>
                  <strong>{ex(strategy.lagResilience.liveBreakEven.maxBuyPriceEx)}</strong>
                </div>
              ) : null}
              {strategy.lagResilience.liveBreakEven.minSellPriceEx !== undefined ? (
                <div>
                  <small>{t.minSellLive}</small>
                  <strong>{ex(strategy.lagResilience.liveBreakEven.minSellPriceEx)}</strong>
                </div>
              ) : null}
              {strategy.lagResilience.liveBreakEven.minLoopMultiplier !== undefined ? (
                <div>
                  <small>{t.minLoopLive}</small>
                  <strong>{strategy.lagResilience.liveBreakEven.minLoopMultiplier.toFixed(4)}x</strong>
                </div>
              ) : null}
              {strategy.lagResilience.liveBreakEven.maxSlippageTolerancePct !== undefined ? (
                <div>
                  <small>{t.maxDecayLive}</small>
                  <strong>{strategy.lagResilience.liveBreakEven.maxSlippageTolerancePct.toFixed(1)}%</strong>
                </div>
              ) : null}
            </div>
            <ul className="plainList">
              <li>{strategy.lagResilience.liveBreakEven.summary}</li>
              <li>{strategy.lagResilience.rationale}</li>
            </ul>
          </>
        ) : null}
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
                  <td><RouteAssetCell step={step} locale={locale} /></td>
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
        {benchmarkFamily ? (
          <>
            <h3>Family benchmark</h3>
            <div className="benchmarkEvidenceGrid">
              <span>
                <small>label</small>
                <strong>{benchmarkFamily.label}</strong>
              </span>
              <span>
                <small>candidates</small>
                <strong>{benchmarkFamily.candidateCount}</strong>
              </span>
              <span>
                <small>median ROI</small>
                <strong>{percent(benchmarkFamily.netRoiMedian)}</strong>
              </span>
              <span>
                <small>{t.spreadPersistence}</small>
                <strong>{percent(benchmarkFamily.averageSpreadPersistence)}</strong>
              </span>
              <span>
                <small>source disagreement</small>
                <strong>{percent(benchmarkFamily.averageSourceDisagreement)}</strong>
              </span>
              <span>
                <small>drawdown</small>
                <strong>{drawdownLabel(benchmarkFamily)}</strong>
              </span>
              <span>
                <small>persistence</small>
                <strong>{persistenceLabel(benchmarkFamily)}</strong>
              </span>
              <span>
                <small>win rate</small>
                <strong>{optionalPercent(benchmarkFamily.drawdownEvidence.winRate)}</strong>
              </span>
              <span>
                <small>recommendation</small>
                <strong>{benchmarkFamily.recommendation}</strong>
              </span>
            </div>
            <h3>Promotion gate audit</h3>
            <div className="benchmarkEvidenceGrid">
              <span>
                <small>benchmark baseline</small>
                <strong>{benchmarkBaselineLabel(benchmarkFamily, locale)}</strong>
              </span>
              <span>
                <small>median ROI gate</small>
                <strong>{gateStatusLabel(benchmarkFamily.promotionGate.medianRoiPass)} / {percent(benchmarkFamily.promotionGate.minimumMedianNetRoi)}</strong>
              </span>
              <span>
                <small>liquidity gate</small>
                <strong>{gateStatusLabel(benchmarkFamily.promotionGate.liquidityPass)} / {score(benchmarkFamily.promotionGate.minimumAverageLiquidityScore)}</strong>
              </span>
              <span>
                <small>fill gate</small>
                <strong>{gateStatusLabel(benchmarkFamily.promotionGate.fillPass)} / {percent(benchmarkFamily.promotionGate.minimumAverageFillProbability)}</strong>
              </span>
              <span>
                <small>risk gate</small>
                <strong>{gateStatusLabel(benchmarkFamily.promotionGate.highRiskPass)} / max {percent(benchmarkFamily.promotionGate.maximumHighRiskShare)}</strong>
              </span>
              <span>
                <small>false-positive proxy</small>
                <strong>{percent(benchmarkFamily.falsePositiveProxy)}</strong>
              </span>
            </div>
            <ul className="plainList">
              <li>{benchmarkFamily.reason}</li>
              <li>{benchmarkFamily.expectedEdge}</li>
              <li>{benchmarkFamily.sourceDisagreementProfile}</li>
              <li>{benchmarkFamily.spreadPersistenceProfile}</li>
              <li>{benchmarkFamily.liquidityProfile}</li>
              <li>{benchmarkFamily.fillRiskProfile}</li>
              <li>{benchmarkFamily.drawdownEvidence.reason}</li>
              <li>{benchmarkFamily.persistenceEvidence.reason}</li>
              {benchmarkFamily.promotionGate.failures.length ? (
                <li>Promotion gate: {benchmarkFamily.promotionGate.failures.join("; ")}</li>
              ) : (
                <li>Promotion gate: clear</li>
              )}
            </ul>
          </>
        ) : null}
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
          {strategy.sourceRefs.map((sourceRef, index) => (
            <li key={`${sourceRef.sourceId}-${sourceRef.assetId}-${index}`}>
              <SourceRefItem sourceRef={sourceRef} locale={locale} />
            </li>
          ))}
        </ul>
      </aside>
    </section>
  );
}
