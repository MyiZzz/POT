import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractMarketEventFromText,
  readMarketEvents,
  recordMarketEvent,
  summarizeMarketEvents,
} from "@/lib/online/eventMonitor";
import { buildOnlineHourlyPlan } from "@/lib/online/hourlyAdvisor";
import type { MarketSnapshot, MarketState } from "@/lib/types";

describe("Method #21 External Patch/KOL Event NLP Monitor & #24 Rule-Change Freeze", () => {
  it("extracts rule-change freeze events, maps 1-hop recipes, and deduplicates by SHA-256", () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "pot-evt-test-"));
    const ledger = path.join(tmp, "events.jsonl");
    try {
      const ev = extractMarketEventFromText({
        title: "0.5.5c Hotfix Deployed",
        source: "ggg_patch_notes",
        text: "Hotfix deployed: Reforging Bench gold cost increased for Breach Splinter and Liquid Despair 3:1 recipes.",
      });

      expect(ev.direction).toBe("rule_change_freeze");
      expect(ev.triggerHardFreeze).toBe(true);
      expect(ev.effectiveWindow).toBe("immediate");
      expect(ev.affectedAssetIds).toContain("breach-splinter");
      expect(ev.affectedAssetIds).toContain("liquid-despair");
      expect(ev.impactedRecipeIds).toContain("splinter:breach-300-to-1");
      expect(ev.impactedRecipeIds).toContain("delirium:despair-to-fear");

      const first = recordMarketEvent(ev, ledger);
      const second = recordMarketEvent(ev, ledger);
      expect(first.deduplicated).toBe(false);
      expect(second.deduplicated).toBe(true);
      expect(readMarketEvents(ledger).length).toBe(1);

      const summary = summarizeMarketEvents(readMarketEvents(ledger), ledger);
      expect(summary.activeFreezeAlerts.length).toBe(1);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("blocks impacted recipes automatically inside buildOnlineHourlyPlan when a #21 freeze alert is active", () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "pot-evt-freeze-"));
    const eventsLedger = path.join(tmp, "events.jsonl");
    const calLedger = path.join(tmp, "cal.jsonl");
    try {
      const freezeEv = extractMarketEventFromText({
        title: "Breachstone Recipe Hotfix",
        source: "ggg_patch_notes",
        text: "Currency Exchange gold fee and Breach Splinter 300:1 recipe changed in hotfix deployed.",
      });
      recordMarketEvent(freezeEv, eventsLedger);

      const startMs = Date.parse("2026-09-05T00:00:00.000Z");
      const makeSnap = (assetId: string, assetName: string, category: string, priceEx: number): MarketSnapshot => ({
        sourceId: "poe2scout",
        league: "Forbidden Rites",
        realm: "poe2",
        capturedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
        assetId,
        assetName,
        category,
        priceEx,
        volume1h: priceEx * 500,
        confidence: 0.95,
        sourcePriceFields: { currentPrice: priceEx },
        history: Array.from({ length: 48 }, (_, i) => ({
          time: new Date(startMs + i * 3_600_000).toISOString(),
          priceEx,
          quantity: 500,
        })),
      });

      const state: MarketState = {
        refreshedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
        league: "Forbidden Rites",
        realm: "poe2",
        sourceHealth: [],
        snapshots: [
          makeSnap("exalted", "Exalted Orb", "currency", 1),
          makeSnap("chaos", "Chaos Orb", "currency", 15),
          makeSnap("divine", "Divine Orb", "currency", 200),
          makeSnap("breach-splinter", "Breach Splinter", "breach", 0.5),
          makeSnap("breachstone", "Breachstone", "fragments", 240),
        ],
        exchangeEdges: [],
        recipes: [],
        rawSamples: [],
        notes: [],
      };

      const plan = buildOnlineHourlyPlan(state, {
        capitalEx: 1000,
        goldBalance: 200_000,
        calibrationLedgerPath: calLedger,
        eventsLedgerPath: eventsLedger,
      });

      const breachCand = plan.evaluatedCandidates.find((c) => c.recipeId === "splinter:breach-300-to-1");
      expect(breachCand?.gatedOutReason).toBe("method_21_rule_change_freeze");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
