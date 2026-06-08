import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, Database, LineChart, ShieldCheck } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { PriceChart } from "@/components/PriceChart";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import { findMarketAssetDetail, getMarketBrowserData, parseMarketPriceUnit, priceInUnit } from "@/lib/market/browser";
import { assetNameLabel, localeHref, resolveLocale, strategyTypeLabel } from "@/lib/i18n";

function formatPrice(value: number | null): string {
  return value === null ? "n/a" : value.toFixed(4);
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
  const { state } = await getMarketBrowserData();
  const detail = findMarketAssetDetail(state, decodeURIComponent(assetId));

  if (!detail) {
    notFound();
  }

  return (
    <AppChrome locale={locale} active="market" league={state.league} updatedAt={detail.latestCapturedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{detail.category}</p>
          <h1>{assetNameLabel(detail.assetName, locale)}</h1>
        </div>
        <Link className="textLink" href={localeHref(`/market?category=${encodeURIComponent(detail.category)}`, locale)}>Market</Link>
      </header>

      <section className="statusStrip">
        <div className="metric">
          <ShieldCheck aria-hidden />
          <span><strong>{formatPrice(priceInUnit(detail, unit))}</strong><small>{unit.toUpperCase()} price</small></span>
        </div>
        <div className="metric">
          <Database aria-hidden />
          <span><strong>{ex(detail.priceEx)}</strong><small>normalized Ex</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{detail.sourceCount}</strong><small>sources</small></span>
        </div>
        <div className="metric">
          <LineChart aria-hidden />
          <span><strong>{detail.history.length}</strong><small>history points</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{score(detail.confidence * 100)}</strong><small>confidence</small></span>
        </div>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Hourly price</p>
              <h2>{detail.assetName}</h2>
            </div>
          </div>
          <PriceChart data={detail.history.map((point) => ({ time: point.time, equityEx: point.priceEx }))} label={`${detail.assetName} price history`} />
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Source comparison</p>
              <h2>{detail.sourceComparisons.length} estimates</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Source</th><th>Price Ex</th><th>Volume</th><th>Confidence</th></tr>
              </thead>
              <tbody>
                {detail.sourceComparisons.map((source) => (
                  <tr key={`${source.sourceId}-${source.assetId}`}>
                    <td>{source.sourceId}<small>{source.assetId}</small></td>
                    <td>{ex(source.priceEx)}</td>
                    <td>{source.volume24h?.toFixed(1) ?? "n/a"}</td>
                    <td>{score(source.confidence * 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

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
              <tr><th>Type</th><th>Route</th><th>Net ROI</th><th>Net</th><th>Risk</th></tr>
            </thead>
            <tbody>
              {detail.relatedStrategies.map((strategy) => (
                <tr key={strategy.id}>
                  <td><StrategyGlyph type={strategy.type} /> {strategyTypeLabel(strategy.type, locale)}</td>
                  <td><Link href={localeHref(`/strategies/${strategy.id}`, locale)}>{strategy.title}</Link></td>
                  <td className="profitCell">{percent(strategy.netRoi)}</td>
                  <td>{ex(strategy.netProfitEx)}</td>
                  <td>{strategy.riskLevel}</td>
                </tr>
              ))}
              {detail.relatedStrategies.length === 0 ? (
                <tr><td colSpan={5}>No current strategy candidate references this asset.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </AppChrome>
  );
}
