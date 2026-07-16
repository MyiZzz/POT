import { AlertTriangle, Clock, Database, ServerCog, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { SourceHealthPanel } from "@/components/SourceHealthPanel";
import { auditLocalMarketState } from "@/lib/db/audit";
import { getIngestionStatus } from "@/lib/ingestion/status";
import { localeHref, resolveLocale } from "@/lib/i18n";
import { loadMarketState } from "@/lib/storage";

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function formatDelta(value: number | null | undefined, direction?: string): string {
  if (typeof value !== "number") {
    return `n/a (${direction ?? "unknown"})`;
  }
  const formatted = value > 0 ? `+${value}` : String(value);
  return `${formatted} (${direction ?? "unknown"})`;
}

function formatList(values: string[] | undefined): string {
  return values?.length ? values.join(" ") : "n/a";
}

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const state = await loadMarketState(true);
  const ingestion = await getIngestionStatus({ cacheState: state });
  const audit = ingestion.cache.audit ?? auditLocalMarketState(state);
  const remoteDatabase = ingestion.databaseTargets.remote;
  const localDatabase = ingestion.databaseTargets.local;
  const okSources = state.sourceHealth.filter((source) => source.status === "ok").length;
  const degradedSources = state.sourceHealth.filter((source) => source.status === "degraded").length;
  const failedSources = state.sourceHealth.filter((source) => source.status === "down" || source.status === "disabled").length;

  return (
    <AppChrome locale={locale} active="sources" league={state.league} updatedAt={state.refreshedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">Sources and ingestion</p>
          <h1>Sources</h1>
        </div>
        <div className="panelActions">
          <Link className="textLink" href={localeHref("/api/sources?format=csv", locale)}>Source CSV</Link>
          <Link className="textLink" href={localeHref("/api/sources?format=markdown", locale)}>Source Markdown</Link>
          <Link className="textLink" href={localeHref("/api/ingestion?format=csv", locale)}>Ingestion CSV</Link>
          <Link className="textLink" href={localeHref("/api/ingestion?format=markdown", locale)}>Ingestion Markdown</Link>
          <Link className="textLink" href={localeHref("/", locale)}>Dashboard</Link>
        </div>
      </header>

      <section className="statusStrip">
        <div className="metric">
          <ShieldCheck aria-hidden />
          <span><strong>{okSources}</strong><small>ok sources</small></span>
        </div>
        <div className="metric">
          <AlertTriangle aria-hidden />
          <span><strong>{degradedSources} / {failedSources}</strong><small>degraded / offline</small></span>
        </div>
        <div className="metric">
          <Database aria-hidden />
          <span><strong>{audit.assets}</strong><small>tracked assets</small></span>
        </div>
        <div className="metric">
          <Clock aria-hidden />
          <span><strong>{ingestion.cache.ageMinutes ?? "n/a"}</strong><small>cache age min</small></span>
        </div>
        <div className="metric">
          <ServerCog aria-hidden />
          <span><strong>{yesNo(remoteDatabase.configured)}</strong><small>remote db configured</small></span>
        </div>
        <div className="metric">
          <ServerCog aria-hidden />
          <span><strong>{yesNo(ingestion.cron.productionReady)}</strong><small>cron ready</small></span>
        </div>
      </section>

      <SourceHealthPanel health={state.sourceHealth} locale={locale} />

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Local cache audit</p>
              <h2>Snapshot coverage</h2>
            </div>
          </div>
          <div className="kpiGrid wide">
            <div><small>market rows</small><strong>{audit.marketSnapshots}</strong></div>
            <div><small>exchange rows</small><strong>{audit.exchangePairs}</strong></div>
            <div><small>history rows</small><strong>{audit.itemHistory}</strong></div>
            <div><small>daily stats</small><strong>{audit.dailyMarketStats}</strong></div>
            <div><small>raw samples</small><strong>{audit.rawSamples}</strong></div>
            <div><small>health rows</small><strong>{audit.sourceHealth}</strong></div>
            <div><small>snapshot hours</small><strong>{audit.snapshotHours.length}</strong></div>
            <div><small>strategies</small><strong>{ingestion.strategies.latestCount}</strong></div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Source</th><th>Status</th></tr>
              </thead>
              <tbody>
                {Object.entries(audit.sourceStatuses).map(([source, status]) => (
                  <tr key={source}><td>{source}</td><td>{status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Warehouse</p>
              <h2>Cloud and local database status</h2>
            </div>
          </div>
          <div className="kpiGrid">
            <div><small>remote configured</small><strong>{yesNo(remoteDatabase.configured)}</strong></div>
            <div><small>remote connected</small><strong>{yesNo(remoteDatabase.connected)}</strong></div>
            <div><small>local configured</small><strong>{yesNo(localDatabase.configured)}</strong></div>
            <div><small>local connected</small><strong>{yesNo(localDatabase.connected)}</strong></div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Metric</th><th>Value</th></tr>
              </thead>
              <tbody>
                {([
                  ["remote", remoteDatabase, remoteDatabase.overview?.latestIngestionRun],
                  ["local", localDatabase, localDatabase.overview?.latestIngestionRun],
                ] as const).flatMap(([target, database, run]) => [
                  <tr key={`${target}:migrations-applied`}><td>{`${target} migrations applied`}</td><td>{database.migrationsApplied}</td></tr>,
                  <tr key={`${target}:migrations-pending`}><td>{`${target} migrations pending`}</td><td>{database.migrationsPending}</td></tr>,
                  <tr key={`${target}:public-tables`}><td>{`${target} public tables`}</td><td>{database.overview?.tableCount ?? "n/a"}</td></tr>,
                  <tr key={`${target}:missing-tables`}><td>{`${target} missing POT tables`}</td><td>{database.overview?.missingTables.length ? database.overview.missingTables.join(", ") : "n/a"}</td></tr>,
                  <tr key={`${target}:market-rows`}><td>{`${target} market rows`}</td><td>{database.overview?.marketSnapshotRows ?? "n/a"}</td></tr>,
                  <tr key={`${target}:history-rows`}><td>{`${target} item history rows`}</td><td>{database.overview?.itemHistoryRows ?? "n/a"}</td></tr>,
                  <tr key={`${target}:daily-stats`}><td>{`${target} daily market stats`}</td><td>{database.overview?.dailyMarketStatRows ?? "n/a"}</td></tr>,
                  <tr key={`${target}:raw-samples`}><td>{`${target} raw samples`}</td><td>{database.overview?.rawSampleRows ?? "n/a"}</td></tr>,
                  <tr key={`${target}:source-health`}><td>{`${target} source health rows`}</td><td>{database.overview?.sourceHealthRows ?? "n/a"}</td></tr>,
                  <tr key={`${target}:snapshot-hour`}><td>{`${target} latest snapshot hour`}</td><td>{database.overview?.latestSnapshotHour ?? "n/a"}</td></tr>,
                  <tr key={`${target}:ingestion-run`}><td>{`${target} latest ingestion run`}</td><td>{run?.runId ?? "n/a"}</td></tr>,
                  <tr key={`${target}:ingestion-status`}><td>{`${target} latest ingestion status`}</td><td>{run?.status ?? "n/a"}</td></tr>,
                  <tr key={`${target}:ingestion-errors`}><td>{`${target} latest ingestion errors`}</td><td>{formatList(run?.errorMessages)}</td></tr>,
                ])}
                <tr><td>cron route</td><td>{ingestion.cron.route}</td></tr>
                <tr><td>cron schedule</td><td>{ingestion.cron.schedule}</td></tr>
                <tr><td>target schedule</td><td>{ingestion.cron.targetSchedule}</td></tr>
                <tr><td>schedule matches target</td><td>{yesNo(ingestion.cron.scheduleMatchesTarget)}</td></tr>
                <tr><td>manual fallback</td><td>{ingestion.cron.fallbackScheduler.provider}</td></tr>
                <tr><td>fallback schedule</td><td>{ingestion.cron.fallbackScheduler.schedule}</td></tr>
                <tr><td>fallback required secrets</td><td>{ingestion.cron.fallbackScheduler.requiredSecrets.join(", ")}</td></tr>
                <tr><td>cron protected</td><td>{yesNo(ingestion.cron.protected)}</td></tr>
                <tr><td>cron production ready</td><td>{yesNo(ingestion.cron.productionReady)}</td></tr>
                <tr><td>cron missing</td><td>{ingestion.cron.missingRequirements.length ? ingestion.cron.missingRequirements.join(", ") : "none"}</td></tr>
                <tr><td>cron action items</td><td>{formatList(ingestion.cron.actionItems)}</td></tr>
                {([
                  ["remote", ingestion.syncTargets.remote],
                  ["local", ingestion.syncTargets.local],
                ] as const).flatMap(([target, sync]) => [
                  <tr key={`${target}:sync-status`}><td>{`${target} sync status`}</td><td>{sync?.status ?? "n/a"}</td></tr>,
                  <tr key={`${target}:sync-actions`}><td>{`${target} sync action items`}</td><td>{formatList(sync?.actionItems)}</td></tr>,
                  <tr key={`${target}:warehouse-hour`}><td>{`${target} warehouse latest hour`}</td><td>{sync?.remoteLatestSnapshotHour ?? "n/a"}</td></tr>,
                  <tr key={`${target}:market-delta`}><td>{`${target} market row delta`}</td><td>{formatDelta(sync?.rowDeltas.marketSnapshots, sync?.rowDeltaDirections?.marketSnapshots)}</td></tr>,
                  <tr key={`${target}:exchange-delta`}><td>{`${target} exchange row delta`}</td><td>{formatDelta(sync?.rowDeltas.exchangePairs, sync?.rowDeltaDirections?.exchangePairs)}</td></tr>,
                  <tr key={`${target}:history-delta`}><td>{`${target} history row delta`}</td><td>{formatDelta(sync?.rowDeltas.itemHistory, sync?.rowDeltaDirections?.itemHistory)}</td></tr>,
                  <tr key={`${target}:daily-stats-delta`}><td>{`${target} daily stats delta`}</td><td>{formatDelta(sync?.rowDeltas.dailyMarketStats, sync?.rowDeltaDirections?.dailyMarketStats)}</td></tr>,
                  <tr key={`${target}:raw-sample-delta`}><td>{`${target} raw sample delta`}</td><td>{formatDelta(sync?.rowDeltas.rawSamples, sync?.rowDeltaDirections?.rawSamples)}</td></tr>,
                  <tr key={`${target}:source-health-delta`}><td>{`${target} source health delta`}</td><td>{formatDelta(sync?.rowDeltas.sourceHealth, sync?.rowDeltaDirections?.sourceHealth)}</td></tr>,
                ])}
              </tbody>
            </table>
          </div>
          <p className="muted">{ingestion.cron.notes.join(" ")}</p>
        </article>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Raw samples</p>
            <h2>Latest captured source excerpts</h2>
          </div>
        </div>
        <div className="tableWrap">
          <table>
            <thead>
              <tr><th>Source</th><th>Captured</th><th>Endpoint</th><th>Status</th><th>Excerpt</th></tr>
            </thead>
            <tbody>
              {state.rawSamples.slice(0, 20).map((sample) => (
                <tr key={`${sample.sourceId}:${sample.capturedAt}:${sample.endpoint}`}>
                  <td>{sample.sourceId}</td>
                  <td>{sample.capturedAt}</td>
                  <td>{sample.endpoint}</td>
                  <td>{sample.statusCode ?? "n/a"}</td>
                  <td>{sample.excerpt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppChrome>
  );
}
