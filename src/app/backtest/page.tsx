import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { getDashboardData } from "@/lib/dashboard";
import { assetNameLabel, localeHref, oppositeLocale, resolveLocale, uiText } from "@/lib/i18n";
import { percent } from "@/lib/market/currencyUnits";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { parseQuantSignalLabel, type QuantSignalLabel } from "@/lib/quant/signals";
import { parseQuantSignalFamily, type QuantSignalFilterState } from "@/lib/quant/view";
import { loadMarketState } from "@/lib/storage";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function numberParam(value: string | string[] | undefined, fallback: number): number {
  const parsed = Number(firstParam(value) ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function withBacktestParam(path: string, locale: "en" | "zh-Hant", key: string, value: string): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (value) {
    params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function labelParam(label: QuantSignalLabel): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function quantReplayContext(filters: Pick<QuantSignalFilterState, "category" | "family" | "label">): string {
  const parts = [filters.label, filters.family, filters.category].filter(Boolean);
  return parts.length ? `, ${parts.join(" / ")}` : "";
}

export default async function BacktestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const t = uiText[locale];
  const category = firstParam(params.category);
  const family = parseQuantSignalFamily(firstParam(params.family));
  const label = parseQuantSignalLabel(firstParam(params.label));
  const horizonHours = numberParam(params.horizonHours, 1);
  const quantTop = numberParam(params.top, 80);
  const { backtest } = await getDashboardData();
  const marketState = await loadMarketState(true);
  const quantBacktest = runQuantSignalBacktest({
    state: marketState,
    top: quantTop,
    horizonHours,
    maxWindows: 12,
    category,
    family,
    label,
  });
  const categoryRows = Object.entries(quantBacktest.byCategory)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 12);
  const recentTrades = quantBacktest.trades.slice(-12).reverse();

  return (
    <AppChrome locale={locale} active="backtest" league={backtest.league} updatedAt={quantBacktest.generatedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.simulation}</p>
          <h1>{t.backtestReview}</h1>
        </div>
        <Link className="textLink" href={localeHref("/backtest", oppositeLocale(locale))}>{locale === "zh-Hant" ? t.english : t.traditionalChinese}</Link>
      </header>
      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">{t.equityCurve}</p>
            <h2>{backtest.from} {t.to} {backtest.to}</h2>
          </div>
        </div>
        <PriceChart data={backtest.equityCurve} />
      </section>
      <BacktestSummary result={backtest} locale={locale} />

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Quant signal replay</p>
            <h2>{quantBacktest.from} {t.to} {quantBacktest.to}</h2>
            <p className="panelSubtle">T+{quantBacktest.horizonHours}h, {quantBacktest.windowCount} windows, {quantBacktest.signalsEvaluated} evaluated signals{quantReplayContext({ category, family, label })}</p>
          </div>
          <Link className="textLink" href={localeHref("/quant", locale)}>Quant signals</Link>
        </div>
        <div className="kpiGrid wide">
          <div><small>{t.winRate}</small><strong>{percent(quantBacktest.winRate)}</strong></div>
          <div><small>average return</small><strong>{percent(quantBacktest.averageReturn)}</strong></div>
          <div><small>median return</small><strong>{percent(quantBacktest.medianReturn)}</strong></div>
          <div><small>{t.maxDrawdown}</small><strong>{percent(quantBacktest.maxDrawdown)}</strong></div>
          <div><small>turnover</small><strong>{percent(quantBacktest.turnover)}</strong></div>
          <div><small>false positives</small><strong>{percent(quantBacktest.falsePositiveRateProxy)}</strong></div>
        </div>
        <PriceChart data={quantBacktest.equityCurve.map((point) => ({ time: point.time, equityEx: point.equity }))} label="quant signal replay equity" />
        <p className="muted">{quantBacktest.notes.join(" ")}</p>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Signal families</p>
              <h2>Long-term signal outcomes</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Family</th><th>{t.count}</th><th>{t.winRate}</th><th>Avg</th><th>False+</th><th>Open</th></tr>
              </thead>
              <tbody>
                {Object.entries(quantBacktest.byFamily).map(([family, stats]) => (
                  <tr key={family}>
                    <td>{family}</td>
                    <td>{stats.count}</td>
                    <td>{percent(stats.winRate)}</td>
                    <td>{percent(stats.averageReturn)}</td>
                    <td>{percent(stats.falsePositiveRateProxy)}</td>
                    <td><Link href={withBacktestParam("/backtest", locale, "family", family)}>filter</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Research labels</p>
              <h2>{label ?? "Bucket performance"}</h2>
            </div>
            {label ? <Link className="textLink" href={localeHref("/backtest", locale)}>Clear</Link> : null}
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Label</th><th>{t.count}</th><th>{t.winRate}</th><th>Median</th><th>Liquidity</th><th>Open</th></tr>
              </thead>
              <tbody>
                {Object.entries(quantBacktest.byLabel).map(([label, stats]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>{stats.count}</td>
                    <td>{percent(stats.winRate)}</td>
                    <td>{percent(stats.medianReturn)}</td>
                    <td>{percent(stats.liquidityImpactProxy)}</td>
                    <td><Link href={withBacktestParam("/backtest", locale, "label", labelParam(label as QuantSignalLabel))}>filter</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Category filter</p>
              <h2>By-category replay</h2>
            </div>
            {category ? <Link className="textLink" href={localeHref("/backtest", locale)}>Clear</Link> : null}
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Category</th><th>{t.count}</th><th>{t.winRate}</th><th>Avg</th><th>Open</th></tr>
              </thead>
              <tbody>
                {categoryRows.length === 0 ? (
                  <tr><td colSpan={5}>No category replay rows match this filter set.</td></tr>
                ) : categoryRows.map(([rowCategory, stats]) => (
                  <tr key={rowCategory}>
                    <td>{rowCategory}</td>
                    <td>{stats.count}</td>
                    <td>{percent(stats.winRate)}</td>
                    <td>{percent(stats.averageReturn)}</td>
                    <td><Link href={withBacktestParam("/backtest", locale, "category", rowCategory)}>filter</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Recent evaluated trades</p>
              <h2>{category ?? label ?? family ?? "All categories"}</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Asset</th><th>Family</th><th>Direction</th><th>Return</th><th>Outcome</th></tr>
              </thead>
              <tbody>
                {recentTrades.length === 0 ? (
                  <tr><td colSpan={5}>No evaluated trades match this replay.</td></tr>
                ) : recentTrades.map((trade) => (
                  <tr key={`${trade.signalId}:${trade.openedAt}`}>
                    <td>
                      <Link href={localeHref(`/market/${encodeURIComponent(trade.assetKey)}`, locale)}>
                        {assetNameLabel(trade.assetName, locale)}
                      </Link>
                      <small>{trade.category}</small>
                    </td>
                    <td>{trade.family}</td>
                    <td>{trade.direction}</td>
                    <td>{percent(trade.directionAdjustedReturn)}</td>
                    <td>{trade.outcome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </AppChrome>
  );
}
