import { auditLocalMarketState, type LocalMarketAudit } from "@/lib/db/audit";
import { databaseEnvVarForTarget, hasDatabaseUrl, type DatabaseTarget } from "@/lib/db/client";
import { pullMarketStateFromPostgres, type PullMarketStateOptions } from "@/lib/db/postgresPull";
import type { MarketState, Realm } from "@/lib/types";

export type SyncPullResult = {
  ok: boolean;
  source: DatabaseTarget;
  wrote: boolean;
  audit?: LocalMarketAudit;
  errorMessage?: string;
};

export type RunSyncPullOptions = {
  source: DatabaseTarget;
  write: boolean;
  league?: string;
  realm?: Realm;
  since?: string;
  until?: string;
  hasDatabaseUrlForSource?: (source: DatabaseTarget) => boolean;
  pullMarketState?: (options: PullMarketStateOptions) => Promise<MarketState>;
  saveMarketState?: (state: MarketState) => Promise<void>;
};

export function syncPullErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const redactedMessage = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  if (/password|authentication|credential|secret|token/i.test(redactedMessage)) {
    return "Postgres pull failed. Check database credentials and permissions.";
  }
  return redactedMessage;
}

export async function runSyncPull(options: RunSyncPullOptions): Promise<SyncPullResult> {
  const sourceConfigured = options.hasDatabaseUrlForSource?.(options.source) ?? hasDatabaseUrl(options.source);
  if (!sourceConfigured) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: `${databaseEnvVarForTarget(options.source)} is not configured.`,
    };
  }

  try {
    const state = await (options.pullMarketState ?? pullMarketStateFromPostgres)({
      league: options.league,
      realm: options.realm,
      since: options.since,
      until: options.until,
      databaseTarget: options.source,
    });
    if (options.write) {
      if (!options.saveMarketState) {
        return {
          ok: false,
          source: options.source,
          wrote: false,
          errorMessage: "sync pull --write requires a local cache writer.",
        };
      }
      await options.saveMarketState(state);
    }
    return {
      ok: true,
      source: options.source,
      wrote: options.write,
      audit: auditLocalMarketState(state),
    };
  } catch (error) {
    return {
      ok: false,
      source: options.source,
      wrote: false,
      errorMessage: syncPullErrorMessage(error),
    };
  }
}
