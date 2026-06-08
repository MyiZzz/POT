import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { fetchText, rawSampleFromFetch } from "@/lib/sources/http";
import type { SourceHealth } from "@/lib/types";

const ENDPOINT = "https://poe2db.tw/us/Reforging_Bench";

function makeHealth(context: SourceContext, status: SourceHealth["status"], sampleItemCount: number, errorMessage?: string): SourceHealth {
  return {
    sourceId: "poe2db",
    status,
    lastCheckedAt: context.capturedAt,
    lastSuccessAt: status === "ok" ? context.capturedAt : undefined,
    lastFailureAt: status === "ok" ? undefined : context.capturedAt,
    freshnessMinutes: null,
    rateLimitPolicy: "Static reference fetch only; recipe generation uses local conservative naming rules",
    sampleItemCount,
    endpoint: ENDPOINT,
    errorMessage,
  };
}

export const poe2DbAdapter: SourceAdapter = {
  id: "poe2db",

  async validate(context: SourceContext): Promise<SourceHealth> {
    const result = await fetchText(ENDPOINT);
    if (!result.ok) {
      return makeHealth(context, "degraded", 0, result.errorMessage || "PoE2DB page unavailable");
    }
    return makeHealth(context, "ok", 1);
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const result = await fetchText(ENDPOINT);
    return {
      health: result.ok ? makeHealth(context, "ok", 1) : makeHealth(context, "degraded", 0, result.errorMessage),
      snapshots: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [rawSampleFromFetch("poe2db", result, context.capturedAt)],
      notes: [
        "PoE2DB is used as a static recipe reference. The scanner only generates 3:1 candidates from clear adjacent naming families and requires manual in-game verification.",
      ],
    };
  },
};
