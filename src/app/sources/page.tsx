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
  const remoteRun = remoteDatabase.overview?.latestIngestionRun;
  const localRun = localDatabase.overview?.latestIngestionRun;
  const remoteSync = ingestion.syncTargets.remote;
  const localSync = ingestion.syncTargets.local;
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
                <tr><td>remote migrations applied</td><td>{remoteDatabase.migrationsApplied}</td></tr>
                <tr><td>remote migrations pending</td><td>{remoteDatabase.migrationsPending}</td></tr>
                <tr><td>remote public tables</td><td>{remoteDatabase.overview?.tableCount ?? "n/a"}</td></tr>
                <tr><td>remote missing POT tables</td><td>{remoteDatabase.overview?.missingTables.length ? remoteDatabase.overview.missingTables.join(", ") : "n/a"}</td></tr>
                <tr><td>remote market rows</td><td>{remoteDatabase.overview?.marketSnapshotRows ?? "n/a"}</td></tr>
                <tr><td>remote item history rows</td><td>{remoteDatabase.overview?.itemHistoryRows ?? "n/a"}</td></tr>
                <tr><td>remote daily market stats</td><td>{remoteDatabase.overview?.dailyMarketStatRows ?? "n/a"}</td></tr>
                <tr><td>remote raw samples</td><td>{remoteDatabase.overview?.rawSampleRows ?? "n/a"}</td></tr>
                <tr><td>remote source health rows</td><td>{remoteDatabase.overview?.sourceHealthRows ?? "n/a"}</td></tr>
                <tr><td>remote latest snapshot hour</td><td>{remoteDatabase.overview?.latestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>remote latest ingestion run</td><td>{remoteRun?.runId ?? "n/a"}</td></tr>
                <tr><td>remote latest ingestion status</td><td>{remoteRun?.status ?? "n/a"}</td></tr>
                <tr><td>remote latest ingestion errors</td><td>{formatList(remoteRun?.errorMessages)}</td></tr>
                <tr><td>local migrations applied</td><td>{localDatabase.migrationsApplied}</td></tr>
                <tr><td>local migrations pending</td><td>{localDatabase.migrationsPending}</td></tr>
                <tr><td>local public tables</td><td>{localDatabase.overview?.tableCount ?? "n/a"}</td></tr>
                <tr><td>local missing POT tables</td><td>{localDatabase.overview?.missingTables.length ? localDatabase.overview.missingTables.join(", ") : "n/a"}</td></tr>
                <tr><td>local market rows</td><td>{localDatabase.overview?.marketSnapshotRows ?? "n/a"}</td></tr>
                <tr><td>local item history rows</td><td>{localDatabase.overview?.itemHistoryRows ?? "n/a"}</td></tr>
                <tr><td>local daily market stats</td><td>{localDatabase.overview?.dailyMarketStatRows ?? "n/a"}</td></tr>
                <tr><td>local raw samples</td><td>{localDatabase.overview?.rawSampleRows ?? "n/a"}</td></tr>
                <tr><td>local source health rows</td><td>{localDatabase.overview?.sourceHealthRows ?? "n/a"}</td></tr>
                <tr><td>local latest snapshot hour</td><td>{localDatabase.overview?.latestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>local latest ingestion run</td><td>{localRun?.runId ?? "n/a"}</td></tr>
                <tr><td>local latest ingestion status</td><td>{localRun?.status ?? "n/a"}</td></tr>
                <tr><td>local latest ingestion errors</td><td>{formatList(localRun?.errorMessages)}</td></tr>
                <tr><td>cron route</td><td>{ingestion.cron.route}</td></tr>
                <tr><td>cron schedule</td><td>{ingestion.cron.schedule}</td></tr>
                <tr><td>target schedule</td><td>{ingestion.cron.targetSchedule}</td></tr>
                <tr><td>schedule matches target</td><td>{yesNo(ingestion.cron.scheduleMatchesTarget)}</td></tr>
                <tr><td>hourly fallback</td><td>{ingestion.cron.fallbackScheduler.provider}</td></tr>
                <tr><td>fallback schedule</td><td>{ingestion.cron.fallbackScheduler.schedule}</td></tr>
                <tr><td>fallback required secrets</td><td>{ingestion.cron.fallbackScheduler.requiredSecrets.join(", ")}</td></tr>
                <tr><td>cron protected</td><td>{yesNo(ingestion.cron.protected)}</td></tr>
                <tr><td>cron production ready</td><td>{yesNo(ingestion.cron.productionReady)}</td></tr>
                <tr><td>cron missing</td><td>{ingestion.cron.missingRequirements.length ? ingestion.cron.missingRequirements.join(", ") : "none"}</td></tr>
                <tr><td>cron action items</td><td>{formatList(ingestion.cron.actionItems)}</td></tr>
                <tr><td>remote sync status</td><td>{remoteSync?.status ?? "n/a"}</td></tr>
                <tr><td>remote sync action items</td><td>{formatList(remoteSync?.actionItems)}</td></tr>
                <tr><td>remote warehouse latest hour</td><td>{remoteSync?.remoteLatestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>remote market row delta</td><td>{formatDelta(remoteSync?.rowDeltas.marketSnapshots, remoteSync?.rowDeltaDirections?.marketSnapshots)}</td></tr>
                <tr><td>remote exchange row delta</td><td>{formatDelta(remoteSync?.rowDeltas.exchangePairs, remoteSync?.rowDeltaDirections?.exchangePairs)}</td></tr>
                <tr><td>remote history row delta</td><td>{formatDelta(remoteSync?.rowDeltas.itemHistory, remoteSync?.rowDeltaDirections?.itemHistory)}</td></tr>
                <tr><td>remote daily stats delta</td><td>{formatDelta(remoteSync?.rowDeltas.dailyMarketStats, remoteSync?.rowDeltaDirections?.dailyMarketStats)}</td></tr>
                <tr><td>remote raw sample delta</td><td>{formatDelta(remoteSync?.rowDeltas.rawSamples, remoteSync?.rowDeltaDirections?.rawSamples)}</td></tr>
                <tr><td>remote source health delta</td><td>{formatDelta(remoteSync?.rowDeltas.sourceHealth, remoteSync?.rowDeltaDirections?.sourceHealth)}</td></tr>
                <tr><td>local sync status</td><td>{localSync?.status ?? "n/a"}</td></tr>
                <tr><td>local sync action items</td><td>{formatList(localSync?.actionItems)}</td></tr>
                <tr><td>local warehouse latest hour</td><td>{localSync?.remoteLatestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>local market row delta</td><td>{formatDelta(localSync?.rowDeltas.marketSnapshots, localSync?.rowDeltaDirections?.marketSnapshots)}</td></tr>
                <tr><td>local exchange row delta</td><td>{formatDelta(localSync?.rowDeltas.exchangePairs, localSync?.rowDeltaDirections?.exchangePairs)}</td></tr>
                <tr><td>local history row delta</td><td>{formatDelta(localSync?.rowDeltas.itemHistory, localSync?.rowDeltaDirections?.itemHistory)}</td></tr>
                <tr><td>local daily stats delta</td><td>{formatDelta(localSync?.rowDeltas.dailyMarketStats, localSync?.rowDeltaDirections?.dailyMarketStats)}</td></tr>
                <tr><td>local raw sample delta</td><td>{formatDelta(localSync?.rowDeltas.rawSamples, localSync?.rowDeltaDirections?.rawSamples)}</td></tr>
                <tr><td>local source health delta</td><td>{formatDelta(localSync?.rowDeltas.sourceHealth, localSync?.rowDeltaDirections?.sourceHealth)}</td></tr>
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
