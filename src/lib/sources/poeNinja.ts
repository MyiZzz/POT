import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { fetchJson, rawSampleFromFetch } from "@/lib/sources/http";
import type { MarketSnapshot, SourceHealth } from "@/lib/types";

type NinjaLine = {
  currencyTypeName?: string;
  name?: string;
  detailsId?: string;
  chaosEquivalent?: number;
  divineEquivalent?: number;
  exaltedValue?: number;
  count?: number;
  receive?: { value?: number };
  pay?: { value?: number };
};

type NinjaResponse = {
  lines?: NinjaLine[];
  currencyDetails?: unknown[];
};

const CANDIDATE_ENDPOINTS = [
  "https://poe.ninja/poe2/api/economy/exchange/current/overview",
  "https://poe.ninja/poe2/api/economy/stash/current/item/overview",
];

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

function normalizeNinjaLine(line: NinjaLine, context: SourceContext): MarketSnapshot | null {
  const name = line.currencyTypeName || line.name;
  const assetId = line.detailsId || name?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const priceEx = Number(line.exaltedValue ?? line.receive?.value ?? line.pay?.value);
  if (!name || !assetId || !Number.isFinite(priceEx) || priceEx <= 0) {
    return null;
  }
  return {
    sourceId: "poe_ninja",
    league: context.league,
    realm: context.realm,
    capturedAt: context.capturedAt,
    assetId,
    assetName: name,
    category: "currency",
    priceEx,
    priceChaos: line.chaosEquivalent,
    priceDiv: line.divineEquivalent,
    volume24h: line.count ? line.count * priceEx : undefined,
    supply: line.count,
    confidence: line.count ? Math.min(0.85, 0.25 + Math.log10(line.count + 1) / 4) : 0.35,
    sourcePriceFields: {
      exaltedValue: line.exaltedValue ?? null,
      chaosEquivalent: line.chaosEquivalent ?? null,
      divineEquivalent: line.divineEquivalent ?? null,
      count: line.count ?? null,
    },
  };
}

export const poeNinjaAdapter: SourceAdapter = {
  id: "poe_ninja",

  async validate(context: SourceContext): Promise<SourceHealth> {
    const errors: string[] = [];
    for (const endpoint of CANDIDATE_ENDPOINTS) {
      const result = await fetchJson<NinjaResponse>(endpoint);
      if (result.ok) {
        const count = result.data?.lines?.length ?? 0;
        return makeHealth(context, count > 0 ? "ok" : "degraded", endpoint, count, count > 0 ? undefined : "Endpoint returned no lines.");
      }
      errors.push(`${endpoint}: ${result.errorMessage || result.status}`);
    }
    return makeHealth(context, "degraded", CANDIDATE_ENDPOINTS.join(", "), 0, errors.join(" | "));
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const rawSamples = [];
    const snapshots: MarketSnapshot[] = [];
    const errors: string[] = [];
    for (const endpoint of CANDIDATE_ENDPOINTS) {
      const result = await fetchJson<NinjaResponse>(endpoint);
      rawSamples.push(rawSampleFromFetch("poe_ninja", result, context.capturedAt));
      if (!result.ok || !result.data) {
        errors.push(`${endpoint}: ${result.errorMessage || result.status}`);
        continue;
      }
      for (const line of result.data.lines ?? []) {
        const snapshot = normalizeNinjaLine(line, context);
        if (snapshot) {
          snapshots.push(snapshot);
        }
      }
    }

    return {
      health: snapshots.length
        ? makeHealth(context, "ok", CANDIDATE_ENDPOINTS[0], snapshots.length)
        : makeHealth(context, "degraded", CANDIDATE_ENDPOINTS.join(", "), 0, errors.join(" | ") || "No usable poe.ninja data."),
      snapshots,
      exchangeEdges: [],
      recipes: [],
      rawSamples,
      notes: snapshots.length ? [] : ["poe.ninja candidate endpoints are unavailable or undocumented; source kept degraded."],
    };
  },
};
