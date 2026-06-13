import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { assetNameLabel, localeHref, oppositeLocale, resolveLocale, uiText } from "@/lib/i18n";
import { ex, percent } from "@/lib/market/currencyUnits";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { parseQuantSignalLabel, type QuantSignalLabel } from "@/lib/quant/signals";
import { parseQuantSignalFamily, quantBacktestFamilyLabelDrilldowns, type QuantSignalFilterState } from "@/lib/quant/view";
import { buildBacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { runBacktest } from "@/lib/simulation/backtest";
import { loadLatestBacktest, loadMarketState } from "@/lib/storage";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function numberParam(value: string | string[] | undefined, fallback: number): number {
  const parsed = Number(firstParam(value) ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function boundedNumberParam(value: string | string[] | undefined, fallback: number, min: number, max: number, integer = false): number {
  const parsed = numberParam(value, fallback);
  const bounded = Math.min(max, Math.max(min, parsed));
  return integer ? Math.trunc(bounded) : bounded;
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

function withBacktestFilters(
  path: string,
  locale: "en" | "zh-Hant",
  filters: Pick<QuantSignalFilterState, "family" | "label">,
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (filters.family) {
    params.set("family", filters.family);
  }
  if (filters.label) {
    params.set("label", labelParam(filters.label));
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function quantReplayContext(filters: Pick<QuantSignalFilterState, "category" | "family" | "label">): string {
  const parts = [filters.label, filters.family, filters.category].filter(Boolean);
  return parts.length ? `, ${parts.join(" / ")}` : "";
}

function shortRunId(runId: string): string {
  return runId.length > 42 ? `${runId.slice(0, 39)}...` : runId;
}

function maybePercent(value: number | null): string {
  return value === null ? "n/a" : percent(value);
}

function maybeEx(value: number | null): string {
  return value === null ? "n/a" : ex(value);
}

export default async function BacktestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const t = uiText[locale];
  const category = firstParam(params.category);
  const family = parseQuantSignalFamily(firstParam(params.family));
  const label = parseQuantSignalLabel(firstParam(params.label));
  const horizonHours = boundedNumberParam(params.horizonHours, 1, 1, 24, true);
  const quantTop = boundedNumberParam(params.top, 8, 1, 80, true);
  const maxWindows = boundedNumberParam(params.maxWindows, 2, 1, 12, true);
  const marketState = await loadMarketState(true);
  const backtest = (await loadLatestBacktest()) ?? null;
  const replay = backtest ?? runBacktest({ league: marketState.league });
  const backtestHistory = await buildBacktestRunHistoryReport("remote", 8);
  const quantBacktest = runQuantSignalBacktest({
    state: marketState,
    top: quantTop,
    horizonHours,
    maxWindows,
    category,
    family,
    label,
  });
  const categoryRows = Object.entries(quantBacktest.byCategory)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 12);
  const recentTrades = quantBacktest.trades.slice(-12).reverse();
  const familyLabelRows = quantBacktestFamilyLabelDrilldowns(quantBacktest, 12);

  return (
    <AppChrome locale={locale} active="backtest" league={replay.league} updatedAt={quantBacktest.generatedAt}>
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
            <h2>{replay.from} {t.to} {replay.to}</h2>
          </div>
        </div>
        <PriceChart data={replay.equityCurve} />
      </section>
      <BacktestSummary result={replay} locale={locale} />

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Warehouse evidence</p>
            <h2>{backtestHistory.skipped ? "Persisted runs unavailable" : "Persisted backtest runs"}</h2>
            <p className="panelSubtle">{backtestHistory.reason ?? `${backtestHistory.runs.length} runs from ${backtestHistory.target}`}</p>
          </div>
          <Link className="textLink" href="/api/backtest/history?format=markdown&limit=8">Markdown</Link>
        </div>
        <div className="kpiGrid">
          <div><small>target</small><strong>{backtestHistory.target}</strong></div>
          <div><small>configured</small><strong>{backtestHistory.configured ? "yes" : "no"}</strong></div>
          <div><small>runs</small><strong>{backtestHistory.runs.length}</strong></div>
          <div><small>limit</small><strong>{backtestHistory.limit}</strong></div>
        </div>
        <div className="tableWrap compactTable">
          <table>
            <thead>
              <tr><th>Run</th><th>Type</th><th>Window</th><th>Trades</th><th>Capital</th><th>Net ROI</th><th>Win</th><th>Drawdown</th></tr>
            </thead>
            <tbody>
              {backtestHistory.runs.length === 0 ? (
                <tr><td colSpan={8}>No persisted warehouse backtest runs available.</td></tr>
              ) : backtestHistory.runs.map((run) => (
                <tr key={run.runId}>
                  <td title={run.runId}>{shortRunId(run.runId)}</td>
                  <td>{run.runType}</td>
                  <td>{run.from ?? "n/a"}{" -> "}{run.to ?? "n/a"}</td>
                  <td>{run.tradeCount}</td>
                  <td>{maybeEx(run.capitalEx)}</td>
                  <td>{maybePercent(run.totalNetRoi)}</td>
                  <td>{maybePercent(run.winRate)}</td>
                  <td>{maybePercent(run.maxDrawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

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

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Family / label drilldown</p>
            <h2>Combined replay buckets</h2>
          </div>
        </div>
        <div className="tableWrap compactTable">
          <table>
            <thead>
              <tr><th>Family</th><th>Label</th><th>{t.count}</th><th>{t.winRate}</th><th>Median</th><th>False+</th><th>Liquidity</th><th>Open</th></tr>
            </thead>
            <tbody>
              {familyLabelRows.length === 0 ? (
                <tr><td colSpan={8}>No family and label replay rows match this filter set.</td></tr>
              ) : familyLabelRows.map((row) => (
                <tr key={`${row.family}:${row.label}`}>
                  <td>{row.family}</td>
                  <td>{row.label}</td>
                  <td>{row.count}</td>
                  <td>{percent(row.winRate)}</td>
                  <td>{percent(row.medianReturn)}</td>
                  <td>{percent(row.falsePositiveRateProxy)}</td>
                  <td>{percent(row.liquidityImpactProxy)}</td>
                  <td><Link href={withBacktestFilters("/backtest", locale, { family: row.family, label: row.label })}>filter</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
