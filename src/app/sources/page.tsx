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

function formatDelta(value: number | null | undefined): string {
  if (typeof value !== "number") {
    return "n/a";
  }
  return value > 0 ? `+${value}` : String(value);
}

function formatList(values: string[] | undefined): string {
  return values?.length ? values.join(" ") : "n/a";
}

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const state = await loadMarketState(true);
  const audit = auditLocalMarketState(state);
  const ingestion = await getIngestionStatus();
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
        <Link className="textLink" href={localeHref("/", locale)}>Dashboard</Link>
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
          <span><strong>{yesNo(ingestion.database.configured)}</strong><small>database configured</small></span>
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
              <h2>Cloud database status</h2>
            </div>
          </div>
          <div className="kpiGrid">
            <div><small>configured</small><strong>{yesNo(ingestion.database.configured)}</strong></div>
            <div><small>connected</small><strong>{yesNo(ingestion.database.connected)}</strong></div>
            <div><small>migrations applied</small><strong>{ingestion.database.migrationsApplied}</strong></div>
            <div><small>migrations pending</small><strong>{ingestion.database.migrationsPending}</strong></div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Metric</th><th>Value</th></tr>
              </thead>
              <tbody>
                <tr><td>public tables</td><td>{ingestion.database.overview?.tableCount ?? "n/a"}</td></tr>
                <tr><td>missing POT tables</td><td>{ingestion.database.overview?.missingTables.length ? ingestion.database.overview.missingTables.join(", ") : "n/a"}</td></tr>
                <tr><td>market rows</td><td>{ingestion.database.overview?.marketSnapshotRows ?? "n/a"}</td></tr>
                <tr><td>item history rows</td><td>{ingestion.database.overview?.itemHistoryRows ?? "n/a"}</td></tr>
                <tr><td>daily market stats</td><td>{ingestion.database.overview?.dailyMarketStatRows ?? "n/a"}</td></tr>
                <tr><td>latest snapshot hour</td><td>{ingestion.database.overview?.latestSnapshotHour ?? "n/a"}</td></tr>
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
                <tr><td>sync status</td><td>{ingestion.sync?.status ?? "n/a"}</td></tr>
                <tr><td>sync action items</td><td>{formatList(ingestion.sync?.actionItems)}</td></tr>
                <tr><td>local latest hour</td><td>{ingestion.sync?.localLatestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>remote latest hour</td><td>{ingestion.sync?.remoteLatestSnapshotHour ?? "n/a"}</td></tr>
                <tr><td>market row delta</td><td>{formatDelta(ingestion.sync?.rowDeltas.marketSnapshots)}</td></tr>
                <tr><td>exchange row delta</td><td>{formatDelta(ingestion.sync?.rowDeltas.exchangePairs)}</td></tr>
                <tr><td>history row delta</td><td>{formatDelta(ingestion.sync?.rowDeltas.itemHistory)}</td></tr>
                <tr><td>daily stats delta</td><td>{formatDelta(ingestion.sync?.rowDeltas.dailyMarketStats)}</td></tr>
                <tr><td>raw sample delta</td><td>{formatDelta(ingestion.sync?.rowDeltas.rawSamples)}</td></tr>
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
