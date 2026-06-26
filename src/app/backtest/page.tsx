import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { assetNameLabel, localeHref, oppositeLocale, resolveLocale, uiText } from "@/lib/i18n";
import { ex, percent } from "@/lib/market/currencyUnits";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import type { QuantSignalLabel } from "@/lib/quant/signals";
import {
  parseQuantSignalFilters,
  QUANT_SIGNAL_FILTER_PRESETS,
  quantBacktestFamilyLabelDrilldowns,
  quantBacktestPresetCategoryDrilldowns,
  quantSignalFilterSummary,
  type QuantBacktestPresetCategoryDrilldown,
  type QuantSignalFilterPresetId,
  type QuantSignalFilterState,
} from "@/lib/quant/view";
import type { BacktestRunSummary, BacktestRunTypeFilter, DatabaseTarget } from "@/lib/db";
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

function labelParam(label: QuantSignalLabel): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function withBacktestPreset(
  path: string,
  locale: "en" | "zh-Hant",
  current: Pick<QuantSignalFilterState, "category"> & { top: number; horizonHours: number; maxWindows: number },
  preset: QuantSignalFilterPresetId,
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  params.set("preset", preset);
  if (current.category) {
    params.set("category", current.category);
  }
  params.set("top", String(current.top));
  params.set("horizonHours", String(current.horizonHours));
  params.set("maxWindows", String(current.maxWindows));
  return `${path}?${params.toString()}`;
}

function backtestReplayHref(
  locale: "en" | "zh-Hant",
  current: Pick<QuantSignalFilterState, "category" | "family" | "label" | "preset"> & {
    top: number;
    horizonHours: number;
    maxWindows: number;
  },
  omit?: "category" | "family" | "label",
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (current.preset && omit !== "family" && omit !== "label") {
    params.set("preset", current.preset);
  } else {
    if (omit !== "family" && current.family) {
      params.set("family", current.family);
    }
    if (omit !== "label" && current.label) {
      params.set("label", labelParam(current.label));
    }
  }
  if (omit !== "category" && current.category) {
    params.set("category", current.category);
  }
  params.set("top", String(current.top));
  params.set("horizonHours", String(current.horizonHours));
  params.set("maxWindows", String(current.maxWindows));
  return `/backtest?${params.toString()}`;
}

function backtestReplayFilterHref(
  locale: "en" | "zh-Hant",
  current: { top: number; horizonHours: number; maxWindows: number },
  filters: { category?: string; family?: string; label?: string; preset?: QuantSignalFilterPresetId },
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (filters.preset && !filters.family && !filters.label) {
    params.set("preset", filters.preset);
  } else {
    if (filters.family) {
      params.set("family", filters.family);
    }
    if (filters.label) {
      params.set("label", labelParam(filters.label as QuantSignalLabel));
    }
  }
  if (filters.category) {
    params.set("category", filters.category);
  }
  params.set("top", String(current.top));
  params.set("horizonHours", String(current.horizonHours));
  params.set("maxWindows", String(current.maxWindows));
  return `/backtest?${params.toString()}`;
}

function backtestHistoryHref(
  runId: string,
  target: DatabaseTarget,
  filters: Pick<QuantSignalFilterState, "family" | "label" | "preset" | "category">,
  format?: "markdown" | "csv",
): string {
  const params = new URLSearchParams();
  params.set("runId", runId);
  params.set("includeTrades", "true");
  params.set("tradeLimit", "500");
  if (target === "local") {
    params.set("target", target);
  }
  if (filters.family) {
    params.set("family", filters.family);
  }
  if (filters.label) {
    params.set("label", filters.label);
  }
  if (filters.preset) {
    params.set("preset", filters.preset);
  }
  if (filters.category) {
    params.set("category", filters.category);
  }
  if (format) {
    params.set("format", format);
  }
  return `/api/backtest/history?${params.toString()}`;
}

function backtestRunTypeParam(value: string | string[] | undefined): BacktestRunTypeFilter | undefined {
  const normalized = firstParam(value)?.trim().toLowerCase();
  return normalized === "backtest" || normalized === "quant-backtest" ? normalized : undefined;
}

function backtestTargetParam(value: string | string[] | undefined): DatabaseTarget {
  return firstParam(value)?.trim().toLowerCase() === "local" ? "local" : "remote";
}

function backtestWarehouseHref(
  locale: "en" | "zh-Hant",
  target: DatabaseTarget,
  runType?: BacktestRunTypeFilter,
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (target === "local") {
    params.set("target", target);
  }
  if (runType) {
    params.set("runType", runType);
  }
  const query = params.toString();
  return query ? `/backtest?${query}` : "/backtest";
}

function backtestHistoryExportHref(target: DatabaseTarget, runType: BacktestRunTypeFilter | undefined, format: "markdown" | "csv"): string {
  const params = new URLSearchParams();
  params.set("format", format);
  params.set("limit", "8");
  if (target === "local") {
    params.set("target", target);
  }
  if (runType) {
    params.set("runType", runType);
  }
  return `/api/backtest/history?${params.toString()}`;
}

function quantSignalHref(locale: "en" | "zh-Hant", filters: QuantSignalFilterState): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (filters.preset) {
    params.set("preset", filters.preset);
  } else {
    if (filters.family) {
      params.set("family", filters.family);
    }
    if (filters.label) {
      params.set("label", labelParam(filters.label));
    }
  }
  if (filters.category) {
    params.set("category", filters.category);
  }
  const query = params.toString();
  return query ? `/quant?${query}` : "/quant";
}

function quantBacktestExportHref(
  locale: "en" | "zh-Hant",
  filters: QuantSignalFilterState,
  current: { top: number; horizonHours: number; maxWindows: number },
  format: "csv" | "markdown",
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (filters.preset) {
    params.set("preset", filters.preset);
  } else {
    if (filters.family) {
      params.set("family", filters.family);
    }
    if (filters.label) {
      params.set("label", labelParam(filters.label));
    }
  }
  if (filters.category) {
    params.set("category", filters.category);
  }
  params.set("top", String(current.top));
  params.set("horizonHours", String(current.horizonHours));
  params.set("maxWindows", String(current.maxWindows));
  params.set("format", format);
  return `/api/quant/backtest?${params.toString()}`;
}

function presetCategoryFilters(row: QuantBacktestPresetCategoryDrilldown, top: number): QuantSignalFilterState {
  return {
    category: row.category,
    family: row.preset.family,
    label: row.preset.label,
    preset: row.preset.id,
    top,
  };
}

function quantReplayContext(filters: QuantSignalFilterState): string {
  const summary = quantSignalFilterSummary(filters);
  return summary === "All quant signals" ? "" : `, ${summary}`;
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

type PersistedRunTypeSummary = {
  runType: BacktestRunTypeFilter;
  count: number;
  trades: number;
  latestGeneratedAt: string;
  weightedWinRate: number | null;
  bestNetRoi: number | null;
  maxDrawdown: number | null;
};

function maxNullable(values: Array<number | null>): number | null {
  const numbers = values.filter((value): value is number => value !== null);
  return numbers.length ? Math.max(...numbers) : null;
}

function weightedWinRate(runs: BacktestRunSummary[]): number | null {
  const weightedRuns = runs.filter((run) => run.winRate !== null && run.tradeCount > 0);
  const trades = weightedRuns.reduce((sum, run) => sum + run.tradeCount, 0);
  if (trades === 0) {
    return null;
  }
  return weightedRuns.reduce((sum, run) => sum + (run.winRate ?? 0) * run.tradeCount, 0) / trades;
}

function persistedRunTypeSummaries(runs: BacktestRunSummary[]): PersistedRunTypeSummary[] {
  return (["quant-backtest", "backtest"] satisfies BacktestRunTypeFilter[])
    .map((runType) => {
      const rows = runs.filter((run) => run.runType === runType);
      if (rows.length === 0) {
        return null;
      }
      return {
        runType,
        count: rows.length,
        trades: rows.reduce((sum, run) => sum + run.tradeCount, 0),
        latestGeneratedAt: rows.map((run) => run.generatedAt).sort().at(-1) ?? "n/a",
        weightedWinRate: weightedWinRate(rows),
        bestNetRoi: maxNullable(rows.map((run) => run.totalNetRoi)),
        maxDrawdown: maxNullable(rows.map((run) => run.maxDrawdown)),
      };
    })
    .filter((row): row is PersistedRunTypeSummary => row !== null);
}

function runTypeLabel(runType: BacktestRunTypeFilter): string {
  return runType === "quant-backtest" ? "signal replay" : "strategy replay";
}

export default async function BacktestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const t = uiText[locale];
  const filters = parseQuantSignalFilters(params);
  const { category, family, label } = filters;
  const horizonHours = boundedNumberParam(params.horizonHours, 1, 1, 24, true);
  const quantTop = boundedNumberParam(params.top, 8, 1, 80, true);
  const maxWindows = boundedNumberParam(params.maxWindows, 2, 2, 12, true);
  const persistedRunType = backtestRunTypeParam(params.runType ?? params.type);
  const persistedTarget = backtestTargetParam(params.target ?? params.dbTarget);
  const marketState = await loadMarketState(true);
  const backtest = (await loadLatestBacktest()) ?? null;
  const replay = backtest ?? runBacktest({ league: marketState.league });
  const backtestHistory = await buildBacktestRunHistoryReport(persistedTarget, 8, undefined, persistedRunType);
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
  const presetReports = QUANT_SIGNAL_FILTER_PRESETS.map((preset) => {
    const report = runQuantSignalBacktest({
      state: marketState,
      top: quantTop,
      horizonHours,
      maxWindows,
      category,
      family: preset.family,
      label: preset.label,
    });
    return { preset, report };
  });
  const presetRows = presetReports.map(({ preset, report }) => {
    return {
      preset,
      count: report.signalsEvaluated,
      winRate: report.winRate,
      falsePositiveRateProxy: report.falsePositiveRateProxy,
    };
  });
  const presetCategoryRows = quantBacktestPresetCategoryDrilldowns(presetReports, 12);
  const activePresetId = QUANT_SIGNAL_FILTER_PRESETS.find((preset) => (
    filters.family === preset.family && filters.label === preset.label
  ))?.id;
  const replayPresetState = { category, top: quantTop, horizonHours, maxWindows };
  const replayLinkState = { ...filters, top: quantTop, horizonHours, maxWindows };
  const replayExportState = { top: quantTop, horizonHours, maxWindows };
  const persistedRunSummaries = persistedRunTypeSummaries(backtestHistory.runs);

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
            <p className="panelSubtle">{backtestHistory.reason ?? `${backtestHistory.runs.length} ${persistedRunType ?? "all"} runs from ${backtestHistory.target}`}</p>
          </div>
          <div className="panelActions">
            <Link className="textLink" href={backtestHistoryExportHref(persistedTarget, persistedRunType, "markdown")}>Markdown</Link>
            <Link className="textLink" href={backtestHistoryExportHref(persistedTarget, persistedRunType, "csv")}>CSV</Link>
          </div>
        </div>
        <div className="categoryStrip quantFilterStrip">
          <Link className={persistedTarget === "remote" ? "active" : undefined} href={backtestWarehouseHref(locale, "remote", persistedRunType)}>Remote <small>warehouse</small></Link>
          <Link className={persistedTarget === "local" ? "active" : undefined} href={backtestWarehouseHref(locale, "local", persistedRunType)}>Local <small>warehouse</small></Link>
        </div>
        <div className="categoryStrip quantFilterStrip">
          <Link className={!persistedRunType ? "active" : undefined} href={backtestWarehouseHref(locale, persistedTarget)}>All <small>stored runs</small></Link>
          <Link className={persistedRunType === "backtest" ? "active" : undefined} href={backtestWarehouseHref(locale, persistedTarget, "backtest")}>Backtest <small>strategy replay</small></Link>
          <Link className={persistedRunType === "quant-backtest" ? "active" : undefined} href={backtestWarehouseHref(locale, persistedTarget, "quant-backtest")}>Quant Backtest <small>signal replay</small></Link>
        </div>
        <div className="kpiGrid">
          <div><small>target</small><strong>{backtestHistory.target}</strong></div>
          <div><small>configured</small><strong>{backtestHistory.configured ? "yes" : "no"}</strong></div>
          <div><small>type</small><strong>{persistedRunType ?? "all"}</strong></div>
          <div><small>runs</small><strong>{backtestHistory.runs.length}</strong></div>
          <div><small>limit</small><strong>{backtestHistory.limit}</strong></div>
        </div>
        {persistedRunSummaries.length > 0 ? (
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Run type summary</th><th>Runs</th><th>Trades</th><th>Latest</th><th>Weighted win</th><th>Best net ROI</th><th>Max drawdown</th></tr>
              </thead>
              <tbody>
                {persistedRunSummaries.map((row) => (
                  <tr key={row.runType}>
                    <td>{runTypeLabel(row.runType)} <small>{row.runType}</small></td>
                    <td>{row.count}</td>
                    <td>{row.trades}</td>
                    <td>{row.latestGeneratedAt}</td>
                    <td>{maybePercent(row.weightedWinRate)}</td>
                    <td>{maybePercent(row.bestNetRoi)}</td>
                    <td>{maybePercent(row.maxDrawdown)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className="tableWrap compactTable">
          <table>
            <thead>
              <tr><th>Run</th><th>Type</th><th>Window</th><th>Trades</th><th>Capital</th><th>Net ROI</th><th>Win</th><th>Drawdown</th><th>Artifacts</th></tr>
            </thead>
            <tbody>
              {backtestHistory.runs.length === 0 ? (
                <tr><td colSpan={9}>No persisted warehouse backtest runs available.</td></tr>
              ) : backtestHistory.runs.map((run) => {
                const artifactFilters = run.runType === "quant-backtest" ? { family, label, preset: filters.preset, category } : {};
                return (
                  <tr key={run.runId}>
                    <td title={run.runId}>{shortRunId(run.runId)}</td>
                    <td>{run.runType}</td>
                    <td>{run.from ?? "n/a"}{" -> "}{run.to ?? "n/a"}</td>
                    <td>{run.tradeCount}</td>
                    <td>{maybeEx(run.capitalEx)}</td>
                    <td>{maybePercent(run.totalNetRoi)}</td>
                    <td>{maybePercent(run.winRate)}</td>
                    <td>{maybePercent(run.maxDrawdown)}</td>
                    <td>
                      <Link href={backtestHistoryHref(run.runId, persistedTarget, artifactFilters)}>json</Link>
                      {" / "}
                      <Link href={backtestHistoryHref(run.runId, persistedTarget, artifactFilters, "markdown")}>md</Link>
                      {" / "}
                      <Link href={backtestHistoryHref(run.runId, persistedTarget, artifactFilters, "csv")}>csv</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Preset / category drilldown</p>
            <h2>Category-aware replay slices</h2>
          </div>
        </div>
        <div className="tableWrap compactTable">
          <table>
            <thead>
              <tr><th>Preset</th><th>Category</th><th>{t.count}</th><th>{t.winRate}</th><th>Median</th><th>False+</th><th>Liquidity</th><th>Open</th><th>CSV</th><th>MD</th></tr>
            </thead>
            <tbody>
              {presetCategoryRows.length === 0 ? (
                <tr><td colSpan={10}>No preset category rows match this replay window.</td></tr>
              ) : presetCategoryRows.map((row) => (
                <tr key={`${row.preset.id}:${row.category}`}>
                  <td>{row.preset.title}</td>
                  <td>{row.category}</td>
                  <td>{row.count}</td>
                  <td>{percent(row.winRate)}</td>
                  <td>{percent(row.medianReturn)}</td>
                  <td>{percent(row.falsePositiveRateProxy)}</td>
                  <td>{percent(row.liquidityImpactProxy)}</td>
                  <td><Link href={withBacktestPreset("/backtest", locale, { ...replayPresetState, category: row.category }, row.preset.id)}>filter</Link></td>
                  <td><Link href={quantBacktestExportHref(locale, presetCategoryFilters(row, quantTop), replayExportState, "csv")}>csv</Link></td>
                  <td><Link href={quantBacktestExportHref(locale, presetCategoryFilters(row, quantTop), replayExportState, "markdown")}>md</Link></td>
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
            <p className="panelSubtle">T+{quantBacktest.horizonHours}h, {quantBacktest.windowCount} windows, {quantBacktest.signalsEvaluated} evaluated signals{quantReplayContext(filters)}</p>
          </div>
          <div className="panelActions">
            <Link className="textLink" href={quantSignalHref(locale, filters)}>Quant signals</Link>
            <Link className="textLink" href={quantBacktestExportHref(locale, filters, replayExportState, "csv")}>Replay CSV</Link>
            <Link className="textLink" href={quantBacktestExportHref(locale, filters, replayExportState, "markdown")}>Replay MD</Link>
          </div>
        </div>
        <div className="categoryStrip quantFilterStrip">
          {presetRows.map((row) => (
            <Link
              className={activePresetId === row.preset.id ? "active" : undefined}
              href={withBacktestPreset("/backtest", locale, replayPresetState, row.preset.id)}
              key={row.preset.id}
              title={row.preset.description}
            >
              {row.preset.title} <small>{row.count} / {percent(row.winRate)} / false+ {percent(row.falsePositiveRateProxy)}</small>
            </Link>
          ))}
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
                  <td><Link href={backtestReplayFilterHref(locale, replayLinkState, { family: row.family, label: row.label, category })}>filter</Link></td>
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
                    <td><Link href={backtestReplayFilterHref(locale, replayLinkState, { family, category })}>filter</Link></td>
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
            {label ? <Link className="textLink" href={backtestReplayHref(locale, replayLinkState, "label")}>Clear</Link> : null}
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
                    <td><Link href={backtestReplayFilterHref(locale, replayLinkState, { label, category })}>filter</Link></td>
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
            {category ? <Link className="textLink" href={backtestReplayHref(locale, replayLinkState, "category")}>Clear</Link> : null}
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
                    <td><Link href={backtestReplayFilterHref(locale, replayLinkState, {
                      preset: replayLinkState.preset,
                      family: replayLinkState.preset ? undefined : family,
                      label: replayLinkState.preset ? undefined : label,
                      category: rowCategory,
                    })}>filter</Link></td>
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
