import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { fetchText, rawSampleFromFetch } from "@/lib/sources/http";
import type { SourceHealth } from "@/lib/types";

const ENDPOINT = "https://poe2db.tw/us/Reforging_Bench";
const MISSING_REFERENCE_MESSAGE = "PoE2DB reference page did not contain reforging bench evidence.";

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

function hasReforgingReferenceEvidence(text: string | undefined): boolean {
  if (!text) {
    return false;
  }
  const normalized = text.toLowerCase().replace(/[_-]+/g, " ");
  return normalized.includes("reforging") && (normalized.includes("bench") || normalized.includes("3 to 1") || normalized.includes("3:1"));
}

export const poe2DbAdapter: SourceAdapter = {
  id: "poe2db",

  async validate(context: SourceContext): Promise<SourceHealth> {
    const result = await fetchText(ENDPOINT);
    if (!result.ok) {
      return makeHealth(context, "degraded", 0, result.errorMessage || "PoE2DB page unavailable");
    }
    if (!hasReforgingReferenceEvidence(result.data)) {
      return makeHealth(context, "degraded", 0, MISSING_REFERENCE_MESSAGE);
    }
    return makeHealth(context, "ok", 1);
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const result = await fetchText(ENDPOINT);
    const hasEvidence = result.ok && hasReforgingReferenceEvidence(result.data);
    return {
      health: hasEvidence
        ? makeHealth(context, "ok", 1)
        : makeHealth(context, "degraded", 0, result.errorMessage || MISSING_REFERENCE_MESSAGE),
      snapshots: [],
      exchangeEdges: [],
      recipes: [],
      rawSamples: [rawSampleFromFetch("poe2db", result, context.capturedAt)],
      notes: [
        ...(hasEvidence ? [] : [`${MISSING_REFERENCE_MESSAGE} Recipe rules remain conservative local hypotheses.`]),
        "PoE2DB is used as a static recipe reference. The scanner only generates 3:1 candidates from clear adjacent naming families and requires manual in-game verification.",
      ],
    };
  },
};
