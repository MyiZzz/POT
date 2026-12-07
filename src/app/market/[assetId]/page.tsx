import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, Database, FileText, ShieldCheck, TrendingUp } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { PriceChart } from "@/components/PriceChart";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { quantSignalDrilldownGroups } from "@/lib/quant/view";
import { strategySourceIds } from "@/lib/strategies/strategyFilters";
import {
  getMarketBrowserData,
  marketPriceQuotes,
  marketPriceUnitLabel,
  parseMarketPriceUnit,
  parseMarketSortKey,
  priceInUnit,
  sourcePriceDelta,
  sourcePriceSpread,
  type MarketPriceUnit,
} from "@/lib/market/browser";
import { decodeMarketAssetId, marketAssetApiHref, marketAssetHistoryApiHref, marketAssetHref, marketHref } from "@/lib/market/navigation";
import { assetNameLabel, localeHref, oppositeLocale, resolveLocale, strategyTypeLabel } from "@/lib/i18n";

function formatPrice(value: number | null): string {
  return value === null ? "n/a" : value.toFixed(4);
}

function formatVolume(value: number | null): string {
  return value === null ? "n/a" : value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

function formatDelta(value: number): string {
  return value === 0 ? "baseline" : `+${formatPrice(value)}`;
}

const PRICE_UNITS: MarketPriceUnit[] = ["ex", "div", "chaos"];

function valueFromParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function selectedUnitRatio(asset: { priceEx: number; priceDiv: number | null; priceChaos: number | null }, unit: MarketPriceUnit): number | null {
  const current = priceInUnit(asset, unit);
  return current !== null && Number.isFinite(current) && current > 0 && asset.priceEx > 0 ? current / asset.priceEx : null;
}

function priceExInSelectedUnit(priceEx: number, ratio: number | null): number | null {
  return ratio !== null && Number.isFinite(priceEx) && priceEx > 0 ? priceEx * ratio : null;
}

function selectedPriceText(priceEx: number, ratio: number | null): string {
  return formatPrice(priceExInSelectedUnit(priceEx, ratio));
}

export default async function AssetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ assetId }, search] = await Promise.all([params, searchParams]);
  const locale = resolveLocale(search);
  const unit = parseMarketPriceUnit(search.unit);
  const decodedAssetId = decodeMarketAssetId(assetId);
  if (decodedAssetId === null) {
    notFound();
  }
  const { state } = await getMarketBrowserData();
  const detail = buildAssetResearch(state, decodedAssetId);

  if (!detail) {
    notFound();
  }
  const spread = sourcePriceSpread(detail.sourceComparisons, unit);
  const drilldownGroups = quantSignalDrilldownGroups(detail.quantSignals, 1);
  const unitLabel = marketPriceUnitLabel(unit);
  const unitRatio = selectedUnitRatio(detail, unit);
  const hourlyPriceData = unitRatio === null ? [] : detail.history.map((point) => ({ time: point.time, equityEx: point.priceEx * unitRatio }));
  const dailyCloseData = unitRatio === null ? [] : detail.dailyOhlcHistory.map((point) => ({ time: point.day, equityEx: point.closeEx * unitRatio }));
  const navigation = {
    category: valueFromParam(search.category) ?? detail.category,
    locale,
    q: valueFromParam(search.q),
    sort: parseMarketSortKey(search.sort),
    unit,
  };
  const csvHref = marketAssetApiHref(detail.assetKey, navigation, "csv");
  const markdownHref = marketAssetApiHref(detail.assetKey, navigation, "markdown");
  const historyCsvHref = marketAssetHistoryApiHref(detail.assetKey, navigation, "csv");
  const historyMarkdownHref = marketAssetHistoryApiHref(detail.assetKey, navigation, "markdown");
  const languageHref = marketAssetHref(detail.assetKey, { ...navigation, locale: oppositeLocale(locale) });

  return (
    <AppChrome locale={locale} active="market" league={state.league} updatedAt={detail.latestCapturedAt} languageHref={languageHref}>
      <header className="workspaceHeader">
        <div className="assetHeaderTitle">
          <span
            aria-hidden
            className={detail.iconUrl ? "assetIcon assetHeaderIcon" : "assetIcon assetHeaderIcon assetIconFallback"}
            style={detail.iconUrl ? { backgroundImage: `url(${detail.iconUrl})` } : undefined}
          />
          <div>
            <p className="eyebrow">{detail.category}</p>
            <h1>{assetNameLabel(detail.assetName, locale)}</h1>
          </div>
        </div>
        <div className="panelActions">
          <Link className="textLink" href={csvHref}>Research CSV</Link>
          <Link className="textLink" href={markdownHref}>Research Markdown</Link>
          <Link className="textLink" href={historyCsvHref}>History CSV</Link>
          <Link className="textLink" href={historyMarkdownHref}>History Markdown</Link>
          <Link className="textLink" href={marketHref(navigation)}>Market</Link>
        </div>
      </header>

      <nav className="categoryStrip assetUnitStrip" aria-label="Price unit">
        {PRICE_UNITS.map((candidate) => (
          <Link
            className={unit === candidate ? "active" : ""}
            href={marketAssetHref(detail.assetKey, { ...navigation, unit: candidate })}
            key={candidate}
          >
            {marketPriceUnitLabel(candidate)}
            <small>{candidate.toUpperCase()}</small>
          </Link>
        ))}
      </nav>

      <section className="statusStrip assetStatusStrip">
        {marketPriceQuotes(detail).map((quote) => (
          <div className="metric" key={quote.unit}>
            <ShieldCheck aria-hidden />
            <span><strong>{formatPrice(quote.value)}</strong><small>{quote.label} price</small></span>
          </div>
        ))}
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{detail.sourceCount}</strong><small>sources</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{spread ? percent(spread.percent) : "n/a"}</strong><small>{marketPriceUnitLabel(unit)} source spread</small></span>
        </div>
        <div className="metric">
          <Database aria-hidden />
          <span><strong>{formatVolume(detail.volume24h)}</strong><small>24h volume Ex</small></span>
        </div>
        <div className="metric">
          <TrendingUp aria-hidden />
          <span><strong>{detail.quantSignals.length}</strong><small>asset signals</small></span>
        </div>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Hourly price</p>
              <h2>{detail.assetName} ({unitLabel})</h2>
            </div>
          </div>
          <PriceChart data={hourlyPriceData} label={`${detail.assetName} ${unitLabel} price history`} />
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Volume proxy</p>
              <h2>{detail.volumeHistory.length} points</h2>
            </div>
          </div>
          <PriceChart data={detail.volumeHistory.map((point) => ({ time: point.time, equityEx: point.volume }))} label={`${detail.assetName} volume history`} />
        </article>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Daily close</p>
              <h2>{detail.dailyOhlcHistory.length} OHLC bars ({unitLabel})</h2>
            </div>
          </div>
          <PriceChart
            data={dailyCloseData}
            label={`${detail.assetName} ${unitLabel} daily close history`}
          />
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Daily OHLC</p>
              <h2>Price and volume</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Day</th><th>Open ({unitLabel})</th><th>High ({unitLabel})</th><th>Low ({unitLabel})</th><th>Close ({unitLabel})</th><th>Volume</th></tr>
              </thead>
              <tbody>
                {detail.dailyOhlcHistory.map((point) => (
                  <tr key={point.day}>
                    <td>{point.day}</td>
                    <td>{selectedPriceText(point.openEx, unitRatio)}</td>
                    <td>{selectedPriceText(point.highEx, unitRatio)}</td>
                    <td>{selectedPriceText(point.lowEx, unitRatio)}</td>
                    <td>{selectedPriceText(point.closeEx, unitRatio)}</td>
                    <td>{point.volume.toLocaleString("en-US", { maximumFractionDigits: 1 })}</td>
                  </tr>
                ))}
                {detail.dailyOhlcHistory.length === 0 ? (
                  <tr><td colSpan={6}>No daily OHLC points are available for this asset.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Source comparison</p>
              <h2>{detail.sourceComparisons.length} estimates</h2>
              <p className="muted">
                {spread
                  ? `${spread.label} low ${spread.low.sourceId} ${formatPrice(spread.low.value)} / high ${spread.high.sourceId} ${formatPrice(spread.high.value)}`
                  : `Need at least two priced ${marketPriceUnitLabel(unit)} sources for spread evidence.`}
              </p>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Source</th><th>Price Ex</th><th>Delta</th><th>Volume</th><th>Confidence</th></tr>
              </thead>
              <tbody>
                {detail.sourceComparisons.map((source) => {
                  const delta = spread ? sourcePriceDelta(source, spread) : null;
                  return (
                    <tr key={`${source.sourceId}-${source.assetId}`}>
                      <td>{source.sourceId}<small>{source.assetId}</small></td>
                      <td>
                        {ex(source.priceEx)}
                        <small>{marketPriceUnitLabel(unit)} {formatPrice(priceInUnit(source, unit))}</small>
                      </td>
                      <td>
                        {delta ? formatDelta(delta.delta) : "n/a"}
                        <small>
                          {delta ? `${percent(delta.percent)} from low${delta.isHigh ? " / high" : ""}` : "no selected-unit quote"}
                        </small>
                      </td>
                      <td>{source.volume24h?.toFixed(1) ?? "n/a"}</td>
                      <td>{score(source.confidence * 100)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Quant signals</p>
              <h2>{detail.quantSignals.length} families</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Family</th><th>Label</th><th>Score</th><th>Confidence</th><th>Reason</th></tr>
              </thead>
              <tbody>
                {detail.quantSignals.map((signal) => (
                  <tr key={signal.id}>
                    <td>{signal.family}</td>
                    <td>{signal.label}</td>
                    <td>{score(signal.score)}</td>
                    <td>{percent(signal.confidence)}</td>
                    <td>{signal.reasons[0]}</td>
                  </tr>
                ))}
                {detail.quantSignals.length === 0 ? (
                  <tr><td colSpan={5}>No current quant signal references this asset.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {drilldownGroups.length > 0 ? (
        <section className="twoColumn">
          {drilldownGroups.map((group) => {
            const row = group.rows[0];
            return (
              <article className="panel" key={group.family}>
                <div className="panelHeader">
                  <div>
                    <p className="eyebrow">{group.family}</p>
                    <h2>{group.title}</h2>
                    <p className="panelSubtle">{row.signal.label} / {score(row.signal.score)} / {percent(row.signal.confidence)}</p>
                  </div>
                </div>
                <div className="tableWrap compactTable">
                  <table>
                    <thead>
                      <tr><th>Metric</th><th>Value</th></tr>
                    </thead>
                    <tbody>
                      {row.metrics.map((metric) => (
                        <tr key={metric.label}>
                          <td>{metric.label}</td>
                          <td>{metric.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="muted">{row.signal.reasons.join(" ")}</p>
              </article>
            );
          })}
        </section>
      ) : null}

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Related strategies</p>
            <h2>{detail.relatedStrategies.length} current candidates</h2>
          </div>
        </div>
        <div className="tableWrap marketTable">
          <table>
            <thead>
              <tr><th>Type</th><th>Route</th><th>Net ROI</th><th>Net</th><th>Fill</th><th>Sources</th><th>Risk</th></tr>
            </thead>
            <tbody>
              {detail.relatedStrategies.map((strategy) => (
                <tr key={strategy.id}>
                  <td><StrategyGlyph type={strategy.type} /> {strategyTypeLabel(strategy.type, locale)}</td>
                  <td><Link href={localeHref(`/strategies/${strategy.id}`, locale)}>{strategy.title}</Link></td>
                  <td className="profitCell">{percent(strategy.netRoi)}</td>
                  <td>{ex(strategy.netProfitEx)}</td>
                  <td>{percent(strategy.fillProbabilityEstimate)}</td>
                  <td>{strategySourceIds(strategy).join(", ")}</td>
                  <td>{strategy.riskLevel}</td>
                </tr>
              ))}
              {detail.relatedStrategies.length === 0 ? (
                <tr><td colSpan={7}>No current strategy candidate references this asset.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Raw source refs</p>
            <h2>{detail.rawSourceRefs.length} captured samples</h2>
          </div>
          <FileText aria-hidden className="mutedIcon" />
        </div>
        <div className="tableWrap marketTable">
          <table>
            <thead>
              <tr><th>Source</th><th>Captured</th><th>Endpoint</th><th>Status</th><th>Excerpt</th></tr>
            </thead>
            <tbody>
              {detail.rawSourceRefs.map((ref) => (
                <tr key={`${ref.sourceId}-${ref.endpoint}-${ref.capturedAt}`}>
                  <td>{ref.sourceId}</td>
                  <td>{ref.capturedAt}</td>
                  <td>{ref.endpoint}</td>
                  <td>{ref.statusCode ?? "n/a"}</td>
                  <td>{ref.excerpt}</td>
                </tr>
              ))}
              {detail.rawSourceRefs.length === 0 ? (
                <tr><td colSpan={5}>No raw sample is cached for this asset source set.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </AppChrome>
  );
}
