import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { fetchJson, rawSampleFromFetch } from "@/lib/sources/http";
import type { MarketSnapshot, SourceHealth } from "@/lib/types";

type NinjaNumber = number | string | null;

type NinjaLine = {
  id?: string;
  currencyTypeName?: string;
  name?: string;
  detailsId?: string;
  chaosEquivalent?: NinjaNumber;
  divineEquivalent?: NinjaNumber;
  exaltedValue?: NinjaNumber;
  count?: NinjaNumber;
  receive?: { value?: NinjaNumber };
  pay?: { value?: NinjaNumber };
  primaryValue?: NinjaNumber;
  volumePrimaryValue?: NinjaNumber;
  maxVolumeRate?: NinjaNumber;
};

type NinjaItem = {
  id?: string;
  name?: string;
  detailsId?: string;
  category?: string;
  image?: string;
};

type NinjaResponse = {
  lines?: NinjaLine[];
  items?: NinjaItem[];
  core?: {
    primary?: string;
    secondary?: string;
    rates?: Record<string, NinjaNumber>;
  };
  currencyDetails?: unknown[];
};

type RecordArrayShapeResult<T> = {
  items: T[];
  malformed: boolean;
  ignoredRows: number;
};

const EXCHANGE_ENDPOINT = "https://poe.ninja/poe2/api/economy/exchange/current/overview";

function exchangeEndpoint(context: SourceContext): string {
  const params = new URLSearchParams({
    league: context.league,
    type: "Currency",
  });
  return `${EXCHANGE_ENDPOINT}?${params.toString()}`;
}

function makeHealth(context: SourceContext, status: SourceHealth["status"], endpoint: string, sampleItemCount = 0, errorMessage?: string): SourceHealth {
  return {
    sourceId: "poe_ninja",
    status,
    lastCheckedAt: context.capturedAt,
    lastSuccessAt: status === "ok" ? context.capturedAt : undefined,
    lastFailureAt: status === "ok" ? undefined : context.capturedAt,
    freshnessMinutes: status === "ok" ? 0 : null,
    rateLimitPolicy: "User-Agent, 2 retries, exponential backoff, local file cache; endpoint disabled on 400/404",
    sampleItemCount,
    endpoint,
    errorMessage,
  };
}

function expectedRecordArray<T extends object>(value: unknown): RecordArrayShapeResult<T> {
  if (!Array.isArray(value)) {
    return {
      items: [],
      malformed: value !== undefined && value !== null,
      ignoredRows: 0,
    };
  }
  const items = value.filter((item): item is T => Boolean(item) && typeof item === "object");
  return {
    items,
    malformed: false,
    ignoredRows: value.length - items.length,
  };
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstNonNegativeNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    const parsed = finiteNumber(value);
    if (parsed !== null && parsed >= 0) {
      return parsed;
    }
  }
  return undefined;
}

function normalizeNinjaLine(line: NinjaLine, context: SourceContext, itemsById: Map<string, NinjaItem>, rates: Record<string, NinjaNumber>): MarketSnapshot | null {
  const item = line.id ? itemsById.get(line.id) : undefined;
  const name = line.currencyTypeName || line.name || item?.name;
  const assetId = line.detailsId || item?.detailsId || line.id || name?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const primaryValue = finiteNumber(line.primaryValue);
  const exaltedRate = finiteNumber(rates.exalted);
  const priceEx = finiteNumber(line.exaltedValue ?? line.receive?.value ?? line.pay?.value ?? (
    primaryValue !== null && exaltedRate !== null ? primaryValue * exaltedRate : undefined
  ));
  if (!name || !assetId || priceEx === null || priceEx <= 0) {
    return null;
  }
  const priceDiv = finiteNumber(line.divineEquivalent ?? (primaryValue !== null && primaryValue > 0 ? primaryValue : undefined));
  const chaosRate = finiteNumber(rates.chaos);
  const priceChaos = finiteNumber(line.chaosEquivalent ?? (
    primaryValue !== null && primaryValue > 0 && chaosRate !== null ? primaryValue * chaosRate : undefined
  ));
  const supply = firstNonNegativeNumber(line.count, line.volumePrimaryValue);
  return {
    sourceId: "poe_ninja",
    league: context.league,
    realm: context.realm,
    capturedAt: context.capturedAt,
    assetId,
    assetName: name,
    category: item?.category?.toLowerCase() || "currency",
    iconUrl: item?.image ? `https://poe.ninja${item.image}` : undefined,
    priceEx,
    priceChaos: priceChaos !== null && priceChaos > 0 ? priceChaos : undefined,
    priceDiv: priceDiv !== null && priceDiv > 0 ? priceDiv : undefined,
    volume24h: supply ? supply * priceEx : undefined,
    supply,
    confidence: supply ? Math.min(0.85, 0.25 + Math.log10(supply + 1) / 4) : 0.35,
    sourcePriceFields: {
      exaltedValue: line.exaltedValue ?? null,
      chaosEquivalent: line.chaosEquivalent ?? null,
      divineEquivalent: line.divineEquivalent ?? null,
      count: line.count ?? null,
      primaryValue: line.primaryValue ?? null,
      volumePrimaryValue: line.volumePrimaryValue ?? null,
      maxVolumeRate: line.maxVolumeRate ?? null,
    },
  };
}

export const poeNinjaAdapter: SourceAdapter = {
  id: "poe_ninja",

  async validate(context: SourceContext): Promise<SourceHealth> {
    const endpoint = exchangeEndpoint(context);
    const result = await fetchJson<NinjaResponse>(endpoint);
    if (result.ok) {
      const lines = expectedRecordArray<NinjaLine>(result.data?.lines);
      if (lines.malformed) {
        return makeHealth(context, "degraded", endpoint, 0, "Endpoint returned a non-array lines field.");
      }
      const count = lines.items.length;
      return makeHealth(context, count > 0 ? "ok" : "degraded", endpoint, count, count > 0 ? undefined : "Endpoint returned no lines.");
    }
    return makeHealth(context, "degraded", endpoint, 0, result.errorMessage || String(result.status));
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const rawSamples = [];
    const snapshots: MarketSnapshot[] = [];
    const notes: string[] = [];
    const endpoint = exchangeEndpoint(context);
    const result = await fetchJson<NinjaResponse>(endpoint);
    rawSamples.push(rawSampleFromFetch("poe_ninja", result, context.capturedAt));
    if (result.ok && result.data) {
      const itemRows = expectedRecordArray<NinjaItem>(result.data.items);
      const lineRows = expectedRecordArray<NinjaLine>(result.data.lines);
      if (itemRows.malformed) {
        notes.push("poe.ninja exchange overview returned a non-array items field; item metadata lookup skipped.");
      }
      if (itemRows.ignoredRows > 0) {
        notes.push(`poe.ninja exchange overview ignored ${itemRows.ignoredRows} item rows that were not objects.`);
      }
      if (lineRows.malformed) {
        notes.push("poe.ninja exchange overview returned a non-array lines field; currency rows skipped.");
      }
      if (lineRows.ignoredRows > 0) {
        notes.push(`poe.ninja exchange overview ignored ${lineRows.ignoredRows} line rows that were not objects.`);
      }
      const itemsById = new Map(itemRows.items.flatMap((item) => item.id ? [[item.id, item] as const] : []));
      for (const line of lineRows.items) {
        const snapshot = normalizeNinjaLine(line, context, itemsById, result.data.core?.rates ?? {});
        if (snapshot) {
          snapshots.push(snapshot);
        }
      }
    }

    return {
      health: snapshots.length
        ? makeHealth(context, notes.length ? "degraded" : "ok", endpoint, snapshots.length, notes.join("; ") || undefined)
        : makeHealth(context, "degraded", endpoint, 0, result.errorMessage || String(result.status) || "No usable poe.ninja data."),
      snapshots,
      exchangeEdges: [],
      recipes: [],
      rawSamples,
      notes: snapshots.length ? notes : [...notes, "poe.ninja exchange overview is unavailable or returned no usable currency rows; source kept degraded."],
    };
  },
};
