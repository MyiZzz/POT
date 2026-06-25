import { snapshotHour } from "@/lib/db/marketRows";
import { buildRecipeRulesFromSnapshots } from "@/lib/strategies/recipeRules";
import { type MarketSnapshot, type MarketState, type Realm } from "@/lib/types";

export type HistoryBackfillOptions = {
  from: string;
  to: string;
  league?: string;
  realm?: Realm;
  sourceId?: string;
  maxHours?: number;
};

export type HistoryBackfillHour = {
  snapshotHour: string;
  snapshotCount: number;
  assetCount: number;
  sourceIds: string[];
  minPriceEx: number;
  maxPriceEx: number;
  volumeProxyEx: number;
};

export type HistoryBackfillBuildResult = {
  generatedAt: string;
  from: string;
  to: string;
  league: string;
  realm: Realm;
  sourceStateRefreshedAt: string;
  maxHours: number;
  candidateHistoryPoints: number;
  totalSnapshots: number;
  hours: HistoryBackfillHour[];
  states: MarketState[];
  notes: string[];
};

const DEFAULT_MAX_HOURS = 744;
const MAX_BACKFILL_HOURS = 744;
const TIMEZONE_SUFFIX = /(?:z|[+-]\d{2}:?\d{2})$/i;

function parseUtc(value: string, name: string): string {
  const normalized = TIMEZONE_SUFFIX.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return date.toISOString();
}

function compareIso(a: string, b: string): number {
  return Date.parse(a) - Date.parse(b);
}

function convertPrice(snapshot: MarketSnapshot, priceEx: number): Pick<MarketSnapshot, "priceDiv" | "priceChaos"> {
  if (!Number.isFinite(snapshot.priceEx) || snapshot.priceEx <= 0) {
    return {};
  }
  return {
    priceDiv: snapshot.priceDiv === undefined ? undefined : (priceEx / snapshot.priceEx) * snapshot.priceDiv,
    priceChaos: snapshot.priceChaos === undefined ? undefined : (priceEx / snapshot.priceEx) * snapshot.priceChaos,
  };
}

function backfilledSnapshot(snapshot: MarketSnapshot, capturedAt: string, priceEx: number, quantity?: number): MarketSnapshot {
  const volume24h = quantity && quantity > 0 ? quantity * priceEx : undefined;
  return {
    ...snapshot,
    capturedAt,
    priceEx,
    ...convertPrice(snapshot, priceEx),
    volume1h: undefined,
    volume24h,
    supply: quantity && quantity > 0 ? quantity : undefined,
    demand: quantity && quantity > 0 ? Math.round(quantity * 0.7) : undefined,
    confidence: Math.max(0.1, Math.min(snapshot.confidence, 0.85)),
    sourcePriceFields: {
      ...snapshot.sourcePriceFields,
      BackfillHistoryPrice: priceEx,
      BackfillHistoryQuantity: quantity ?? null,
    },
    history: [{
      time: capturedAt,
      priceEx,
      quantity,
    }],
  };
}

function summarizeHour(snapshotHourValue: string, snapshots: MarketSnapshot[]): HistoryBackfillHour {
  const prices = snapshots.map((snapshot) => snapshot.priceEx).filter((price) => Number.isFinite(price));
  return {
    snapshotHour: snapshotHourValue,
    snapshotCount: snapshots.length,
    assetCount: new Set(snapshots.map((snapshot) => `${snapshot.sourceId}:${snapshot.assetId}`)).size,
    sourceIds: [...new Set(snapshots.map((snapshot) => snapshot.sourceId))].sort(),
    minPriceEx: Math.min(...prices),
    maxPriceEx: Math.max(...prices),
    volumeProxyEx: snapshots.reduce((sum, snapshot) => sum + (snapshot.volume24h ?? 0), 0),
  };
}

function makeState(source: MarketState, snapshotHourValue: string, snapshots: MarketSnapshot[]): MarketState {
  const sourceIds = new Set(snapshots.map((snapshot) => snapshot.sourceId));
  return {
    refreshedAt: snapshotHourValue,
    league: source.league,
    realm: source.realm,
    sourceHealth: source.sourceHealth.filter((health) => sourceIds.has(health.sourceId)),
    snapshots,
    exchangeEdges: [],
    recipes: buildRecipeRulesFromSnapshots(snapshots),
    rawSamples: [],
    notes: [
      `Backfilled from cached asset history captured at ${source.refreshedAt}.`,
      "Exchange pair history is not reconstructed because cached source history only contains asset price points.",
    ],
  };
}

export function historyBackfillMaxHours(value: number | undefined): number {
  const parsed = Number(value ?? DEFAULT_MAX_HOURS);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_MAX_HOURS;
  }
  return Math.min(MAX_BACKFILL_HOURS, Math.max(1, Math.floor(parsed)));
}

export function parseHistoryBackfillWindow(options: Pick<HistoryBackfillOptions, "from" | "to">): { from: string; to: string } {
  const from = parseUtc(options.from, "--from");
  const to = parseUtc(options.to, "--to");
  if (compareIso(from, to) > 0) {
    throw new Error("--from must be before or equal to --to.");
  }
  return { from, to };
}

export function buildHistoryBackfillFromState(
  state: MarketState,
  options: HistoryBackfillOptions,
): HistoryBackfillBuildResult {
  const { from, to } = parseHistoryBackfillWindow(options);

  const league = options.league ?? state.league;
  const realm = options.realm ?? state.realm;
  const maxHours = historyBackfillMaxHours(options.maxHours);
  const snapshotsByHour = new Map<string, Map<string, MarketSnapshot>>();
  let candidateHistoryPoints = 0;

  for (const snapshot of state.snapshots) {
    if (snapshot.league !== league || snapshot.realm !== realm) {
      continue;
    }
    if (options.sourceId && snapshot.sourceId !== options.sourceId) {
      continue;
    }

    for (const point of snapshot.history ?? []) {
      const priceEx = Number(point.priceEx);
      if (!Number.isFinite(priceEx) || priceEx <= 0) {
        continue;
      }
      const capturedAt = parseUtc(point.time, "history point time");
      if (compareIso(capturedAt, from) < 0 || compareIso(capturedAt, to) > 0) {
        continue;
      }
      candidateHistoryPoints += 1;
      const hour = snapshotHour(capturedAt);
      const snapshotsForHour = snapshotsByHour.get(hour) ?? new Map<string, MarketSnapshot>();
      const assetKey = `${snapshot.sourceId}:${snapshot.assetId}`;
      const existing = snapshotsForHour.get(assetKey);
      if (!existing || compareIso(capturedAt, existing.capturedAt) >= 0) {
        snapshotsForHour.set(assetKey, backfilledSnapshot(snapshot, capturedAt, priceEx, point.quantity));
      }
      snapshotsByHour.set(hour, snapshotsForHour);
    }
  }

  const sortedHours = [...snapshotsByHour.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (sortedHours.length > maxHours) {
    throw new Error(`Backfill window produced ${sortedHours.length} hours, above the safety limit of ${maxHours}. Use a narrower window.`);
  }

  const states = sortedHours.map(([hour, snapshots]) =>
    makeState(
      state,
      hour,
      [...snapshots.values()].sort((a, b) => a.assetName.localeCompare(b.assetName) || a.assetId.localeCompare(b.assetId)),
    ),
  );
  const hours = states.map((hourState) => summarizeHour(hourState.refreshedAt, hourState.snapshots));
  const totalSnapshots = hours.reduce((sum, hour) => sum + hour.snapshotCount, 0);

  return {
    generatedAt: new Date().toISOString(),
    from,
    to,
    league,
    realm,
    sourceStateRefreshedAt: state.refreshedAt,
    maxHours,
    candidateHistoryPoints,
    totalSnapshots,
    hours,
    states,
    notes: [
      "Backfill is derived from cached asset history points and is safe to preview without database credentials.",
      "Use --persist-postgres to upsert reconstructed hourly asset snapshots into market_snapshots_hourly when DATABASE_URL is configured.",
      "Exchange pair history is not reconstructed by this command.",
    ],
  };
}
