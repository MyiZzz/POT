"use client";

import { useState } from "react";
import type { CalibrationSummary } from "@/lib/online/calibrationLedger";
import type { EventMonitorSummary } from "@/lib/online/eventMonitor";
import type { OnlineAdvisorMode, OnlineHourlyPlan } from "@/lib/online/hourlyAdvisor";

type OnlineAdvisorPanelProps = {
  initialPlan: OnlineHourlyPlan;
  initialCalibration: CalibrationSummary;
  initialEvents: EventMonitorSummary;
};

export function OnlineAdvisorPanel({
  initialPlan,
  initialCalibration,
  initialEvents,
}: OnlineAdvisorPanelProps) {
  const [plan, setPlan] = useState<OnlineHourlyPlan>(initialPlan);
  const [calibration, setCalibration] = useState<CalibrationSummary>(initialCalibration);
  const [events, setEvents] = useState<EventMonitorSummary>(initialEvents);

  // Account controls
  const [capitalEx, setCapitalEx] = useState(String(initialPlan.account.capitalEx));
  const [goldBalance, setGoldBalance] = useState(String(initialPlan.account.goldBalance));
  const [mode, setMode] = useState<OnlineAdvisorMode>(initialPlan.mode);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Method #28 Trade Receipt form
  const [recipeId, setRecipeId] = useState(
    initialPlan.recommendedOrders[0]?.recipeId ?? "delirium:despair-to-fear",
  );
  const [settlementAssetId, setSettlementAssetId] = useState<"divine" | "chaos" | "exalted">("divine");
  const [estGold, setEstGold] = useState("1500");
  const [actualGold, setActualGold] = useState("1600");
  const [orderedQty, setOrderedQty] = useState("9");
  const [filledQty, setFilledQty] = useState("9");
  const [actualSellMinutes, setActualSellMinutes] = useState("45");
  const [predQ50, setPredQ50] = useState("0.22");
  const [predQ10, setPredQ10] = useState("0.02");
  const [realizedRoi, setRealizedRoi] = useState("0.19");
  const [hadOrphanLeg, setHadOrphanLeg] = useState(false);
  const [receiptNote, setReceiptNote] = useState("");
  const [submittingReceipt, setSubmittingReceipt] = useState(false);

  // Method #21 External Event NLP form
  const [eventTitle, setEventTitle] = useState("");
  const [eventSource, setEventSource] = useState("ggg_patch_notes");
  const [eventText, setEventText] = useState("");
  const [submittingEvent, setSubmittingEvent] = useState(false);
  const [fetchingPatches, setFetchingPatches] = useState(false);

  async function recomputePlan() {
    setLoadingPlan(true);
    setStatusMessage(null);
    try {
      const qs = new URLSearchParams({
        capitalEx: String(Number(capitalEx) || 1000),
        goldBalance: String(Number(goldBalance) || 150000),
        mode,
        format: "json",
      });
      const res = await fetch(`/api/online/plan?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to recompute online plan");
      const data = (await res.json()) as OnlineHourlyPlan & { ok: boolean };
      setPlan(data);
      setStatusMessage("Updated hourly plan using Stage 3 LightGBM + #4 Huber FX + #16-#19 Gold Scheduler.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to recompute plan");
    } finally {
      setLoadingPlan(false);
    }
  }

  async function submitTradeReceipt(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReceipt(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/online/calibration", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "trade",
          league: plan.league,
          recipeId,
          settlementAssetId,
          estimatedGold: Number(estGold),
          actualGold: Number(actualGold),
          orderedInputQty: Number(orderedQty),
          filledInputQty: Number(filledQty),
          expectedSellMinutes: 60,
          actualSellMinutes: Number(actualSellMinutes),
          predictedQ50Roi: Number(predQ50),
          predictedQ10Roi: Number(predQ10),
          realizedNetRoi: Number(realizedRoi),
          hadOrphanLeg,
          note: receiptNote,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; summary?: CalibrationSummary };
      if (!res.ok || !data.ok || !data.summary) {
        throw new Error(data.error ?? "Failed to save calibration receipt");
      }
      setCalibration(data.summary);
      setReceiptNote("");
      setStatusMessage(
        `Saved Method #28 receipt (${data.summary.tradeSampleCount} total, multiplier ${data.summary.goldCalibration.recommendedMultiplier}x).`,
      );
      await recomputePlan();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to save receipt");
    } finally {
      setSubmittingReceipt(false);
    }
  }

  async function submitMarketEvent(e: React.FormEvent) {
    e.preventDefault();
    if (eventText.trim().length < 4) return;
    setSubmittingEvent(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/online/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: eventTitle || undefined,
          source: eventSource,
          text: eventText,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        deduplicated?: boolean;
        error?: string;
        summary?: EventMonitorSummary;
      };
      if (!res.ok || !data.ok || !data.summary) {
        throw new Error(data.error ?? "Failed to ingest market event");
      }
      setEvents(data.summary);
      setEventTitle("");
      setEventText("");
      setStatusMessage(
        data.deduplicated
          ? "Event already recorded (deduplicated by SHA-256 content hash)."
          : "Method #21 event extracted & stamped with strict firstKnownUtc.",
      );
      await recomputePlan();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to ingest event");
    } finally {
      setSubmittingEvent(false);
    }
  }

  async function fetchOfficialPatches() {
    setFetchingPatches(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/online/events/fetch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ count: 10 }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        fetchedCount?: number;
        newlyRecordedCount?: number;
        errorMessage?: string;
        summary?: EventMonitorSummary;
      };
      if (!data.ok || !data.summary) {
        throw new Error(data.errorMessage ?? "Failed to fetch official PoE2 patch announcements");
      }
      setEvents(data.summary);
      setStatusMessage(
        `Fetched ${data.fetchedCount ?? 0} official PoE2 announcements (${data.newlyRecordedCount ?? 0} new).`,
      );
      await recomputePlan();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to fetch patch notes");
    } finally {
      setFetchingPatches(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      {/* Account & Model Controls */}
      <section className="panel" style={{ padding: "1.25rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "1rem", alignItems: "end" }}>
          <div>
            <span className="eyebrow">ROUTE A ONLINE INFERENCE ENGINE</span>
            <h1 style={{ margin: "0.25rem 0 0", fontSize: "1.5rem" }}>
              Hourly Plan · Method #12 LightGBM + #16-#19 Gold + #4 Huber FX
            </h1>
            <p style={{ margin: "0.35rem 0 0", color: "var(--muted)", fontSize: "0.875rem" }}>
              Model <code>{plan.modelId}</code> · Snapshot <code>{plan.marketRefreshedAt}</code> · Strict{" "}
              <code>B_(t-1) -&gt; B_(t+1)</code> clock
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "end" }}>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem", color: "var(--muted)" }}>
              Capital (Ex)
              <input
                type="number"
                value={capitalEx}
                onChange={(e) => setCapitalEx(e.target.value)}
                style={{ padding: "0.45rem 0.6rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)", width: "7rem" }}
              />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem", color: "var(--muted)" }}>
              Gold Balance
              <input
                type="number"
                value={goldBalance}
                onChange={(e) => setGoldBalance(e.target.value)}
                style={{ padding: "0.45rem 0.6rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)", width: "8.5rem" }}
              />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem", color: "var(--muted)" }}>
              Gating Mode
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as OnlineAdvisorMode)}
                style={{ padding: "0.45rem 0.6rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }}
              >
                <option value="strict_tail_gate">strict_tail_gate (93% WR)</option>
                <option value="guided">guided (higher volume)</option>
              </select>
            </label>
            <button
              type="button"
              onClick={recomputePlan}
              disabled={loadingPlan}
              className="iconButton"
              style={{ height: "2.25rem", padding: "0 1rem" }}
            >
              {loadingPlan ? "Computing..." : "Recompute Plan"}
            </button>
          </div>
        </div>

        {statusMessage ? (
          <p style={{ marginTop: "0.75rem", padding: "0.5rem 0.75rem", background: "var(--surface-2)", borderLeft: "3px solid var(--gold)", fontSize: "0.85rem" }}>
            {statusMessage}
          </p>
        ) : null}

        {events.activeFreezeAlerts.length > 0 ? (
          <div style={{ marginTop: "0.75rem", padding: "0.65rem 0.85rem", background: "oklch(0.24 0.08 26 / 0.45)", border: "1px solid var(--red)", borderRadius: "8px", fontSize: "0.85rem" }}>
            <strong>Method #21 / #24 Active Rule-Change Freeze Alert ({events.activeFreezeAlerts.length}):</strong>{" "}
            {events.activeFreezeAlerts.map((a) => `${a.title} [${a.impactedRecipeIds.join(", ") || "general"}]`).join(" · ")}
          </div>
        ) : null}

        {/* KPI Strip */}
        <div className="kpiGrid" style={{ marginTop: "1rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.75rem" }}>
          <div style={{ padding: "0.75rem", background: "var(--surface-2)", borderRadius: "8px", border: "1px solid var(--line)" }}>
            <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>GOLD REGIME / LAMBDA</div>
            <strong style={{ fontSize: "1.1rem", color: plan.account.regime === "tight" ? "var(--red)" : "var(--gold)" }}>
              {plan.account.regime.toUpperCase()} ({plan.account.lambdaExPerGold})
            </strong>
          </div>
          <div style={{ padding: "0.75rem", background: "var(--surface-2)", borderRadius: "8px", border: "1px solid var(--line)" }}>
            <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>FREE GOLD (BEFORE -&gt; AFTER)</div>
            <strong style={{ fontSize: "1.1rem" }}>
              {plan.account.freeGoldBefore.toLocaleString()} -&gt; {plan.account.freeGoldAfter.toLocaleString()}
            </strong>
          </div>
          <div style={{ padding: "0.75rem", background: "var(--surface-2)", borderRadius: "8px", border: "1px solid var(--line)" }}>
            <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>HUBER FX FAIR (DIV / CHAOS)</div>
            <strong style={{ fontSize: "1.1rem" }}>
              {plan.huberFx.divineFairEx ? `${plan.huberFx.divineFairEx.toFixed(1)}` : "n/a"} /{" "}
              {plan.huberFx.chaosFairEx ? `${plan.huberFx.chaosFairEx.toFixed(2)}` : "n/a"} Ex
            </strong>
          </div>
          <div style={{ padding: "0.75rem", background: "var(--surface-2)", borderRadius: "8px", border: "1px solid var(--line)" }}>
            <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>#28 CALIBRATION ({calibration.readiness.toUpperCase()})</div>
            <strong style={{ fontSize: "1.1rem", color: calibration.readiness === "calibrated" ? "var(--green)" : "var(--warning)" }}>
              {calibration.tradeSampleCount} receipts ({calibration.goldCalibration.recommendedMultiplier}x)
            </strong>
          </div>
        </div>
      </section>

      {/* Recommended Batch Orders */}
      <section className="panel" style={{ padding: "1.25rem" }}>
        <h2 style={{ margin: "0 0 0.75rem", fontSize: "1.1rem" }}>
          1. Recommended Manual Batch Orders ({plan.recommendedOrders.length})
        </h2>
        {plan.recommendedOrders.length === 0 ? (
          <p style={{ color: "var(--muted)", margin: 0 }}>
            No clean recipes passed strict q50/q10 tail gates &amp; gold constraints at this snapshot. Hold Divine/Chaos consumption basket.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="dataTable" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "0.5rem" }}>Recipe</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Batches</th>
                  <th style={{ textAlign: "left", padding: "0.5rem" }}>Settle In</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Capital (Ex)</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Est. Gold</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Pred q50</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Pred q10</th>
                  <th style={{ textAlign: "right", padding: "0.5rem" }}>Exp. Profit (Ex)</th>
                </tr>
              </thead>
              <tbody>
                {plan.recommendedOrders.map((o) => (
                  <tr key={o.id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td style={{ padding: "0.5rem" }}><code>{o.recipeId}</code></td>
                    <td style={{ textAlign: "right", padding: "0.5rem" }}>{o.batchesAllocated}</td>
                    <td style={{ padding: "0.5rem", color: "var(--gold)", fontWeight: 700 }}>{o.settlementAssetId}</td>
                    <td style={{ textAlign: "right", padding: "0.5rem" }}>{o.totalCapitalEx.toFixed(1)}</td>
                    <td style={{ textAlign: "right", padding: "0.5rem" }}>{o.totalGoldCost.toLocaleString()}</td>
                    <td style={{ textAlign: "right", padding: "0.5rem", color: "var(--green)" }}>{(o.predQ50 * 100).toFixed(1)}%</td>
                    <td style={{ textAlign: "right", padding: "0.5rem" }}>{(o.predQ10 * 100).toFixed(1)}%</td>
                    <td style={{ textAlign: "right", padding: "0.5rem", color: "var(--green-hot)" }}>+{o.totalExpectedProfitEx.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Low-Gold Huber FX Routing + All Clean Recipes Diagnostics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "1.25rem" }}>
        <section className="panel" style={{ padding: "1.25rem" }}>
          <h2 style={{ margin: "0 0 0.75rem", fontSize: "1.05rem" }}>
            2. Method #4 Low-Gold FX Hub Routing ({plan.huberFx.nodeCount} nodes)
          </h2>
          {plan.huberFx.sampleLowGoldRoutes.length === 0 ? (
            <p style={{ color: "var(--muted)", margin: 0 }}>No bilateral routes in cache yet.</p>
          ) : (
            <table className="dataTable" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "0.4rem" }}>Query</th>
                  <th style={{ textAlign: "left", padding: "0.4rem" }}>Best Path</th>
                  <th style={{ textAlign: "right", padding: "0.4rem" }}>Gold Saved</th>
                </tr>
              </thead>
              <tbody>
                {plan.huberFx.sampleLowGoldRoutes.map((r) => (
                  <tr key={r.query} style={{ borderTop: "1px solid var(--line)" }}>
                    <td style={{ padding: "0.4rem" }}><code>{r.query}</code></td>
                    <td style={{ padding: "0.4rem" }}><code>{r.best.path.join(" -> ")}</code></td>
                    <td style={{ textAlign: "right", padding: "0.4rem", color: "var(--green)" }}>{r.goldSaved.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel" style={{ padding: "1.25rem" }}>
          <h2 style={{ margin: "0 0 0.75rem", fontSize: "1.05rem" }}>
            3. Evaluated Clean Recipes ({plan.evaluatedCandidates.length})
          </h2>
          <div style={{ maxHeight: "260px", overflowY: "auto" }}>
            <table className="dataTable" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "0.35rem" }}>Recipe</th>
                  <th style={{ textAlign: "right", padding: "0.35rem" }}>q50 / q10</th>
                  <th style={{ textAlign: "left", padding: "0.35rem" }}>Gate Status</th>
                </tr>
              </thead>
              <tbody>
                {plan.evaluatedCandidates.map((c) => (
                  <tr key={c.recipeId} style={{ borderTop: "1px solid var(--line)" }}>
                    <td style={{ padding: "0.35rem" }}><code>{c.recipeId}</code></td>
                    <td style={{ textAlign: "right", padding: "0.35rem" }}>
                      {(c.predQ50 * 100).toFixed(1)}% / {(c.predQ10 * 100).toFixed(1)}%
                    </td>
                    <td style={{ padding: "0.35rem", color: c.gatedOutReason ? "var(--muted)" : "var(--green)" }}>
                      {c.gatedOutReason ?? "PASS"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Method #28 Live Calibration + Method #21 External Event NLP Monitor */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "1.25rem" }}>
        <section className="panel" style={{ padding: "1.25rem" }}>
          <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>
            4. Method #28 Small-Ticket Live Calibration Log
          </h2>
          <p style={{ margin: "0 0 0.75rem", color: "var(--muted)", fontSize: "0.8rem" }}>
            Mean Fill: <strong>{(calibration.fillCalibration.meanFillRate * 100).toFixed(1)}%</strong> · Orphan Rate:{" "}
            <strong>{(calibration.fillCalibration.orphanLegRate * 100).toFixed(1)}%</strong> · q10 Breach:{" "}
            <strong>{(calibration.timingAndReturnCalibration.empiricalQ10BreachRate * 100).toFixed(1)}%</strong>
          </p>
          <form onSubmit={submitTradeReceipt} style={{ display: "grid", gap: "0.6rem", fontSize: "0.82rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.5rem" }}>
              <input value={recipeId} onChange={(e) => setRecipeId(e.target.value)} placeholder="Recipe ID" style={{ padding: "0.45rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} />
              <select value={settlementAssetId} onChange={(e) => setSettlementAssetId(e.target.value as "divine" | "chaos" | "exalted")} style={{ padding: "0.45rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }}>
                <option value="divine">divine</option>
                <option value="chaos">chaos</option>
                <option value="exalted">exalted</option>
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.5rem" }}>
              <label>Est Gold<input type="number" value={estGold} onChange={(e) => setEstGold(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Actual Gold<input type="number" value={actualGold} onChange={(e) => setActualGold(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Ord Qty<input type="number" value={orderedQty} onChange={(e) => setOrderedQty(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Fill Qty<input type="number" value={filledQty} onChange={(e) => setFilledQty(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.5rem" }}>
              <label>Sell Min<input type="number" value={actualSellMinutes} onChange={(e) => setActualSellMinutes(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Pred q50<input type="number" step="0.01" value={predQ50} onChange={(e) => setPredQ50(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Pred q10<input type="number" step="0.01" value={predQ10} onChange={(e) => setPredQ10(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
              <label>Real ROI<input type="number" step="0.01" value={realizedRoi} onChange={(e) => setRealizedRoi(e.target.value)} style={{ width: "100%", padding: "0.35rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} /></label>
            </div>
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
              <label style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                <input type="checkbox" checked={hadOrphanLeg} onChange={(e) => setHadOrphanLeg(e.target.checked)} />
                Orphan Leg
              </label>
              <input value={receiptNote} onChange={(e) => setReceiptNote(e.target.value)} placeholder="Optional note" style={{ flex: 1, padding: "0.35rem 0.5rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} />
              <button type="submit" disabled={submittingReceipt} className="iconButton" style={{ padding: "0.4rem 0.85rem" }}>
                {submittingReceipt ? "Saving..." : "Log Receipt"}
              </button>
            </div>
          </form>
        </section>

        <section className="panel" style={{ padding: "1.25rem" }}>
          <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>
            5. Method #21 Patch / KOL NLP Event Monitor ({events.totalEvents})
          </h2>
          <p style={{ margin: "0 0 0.75rem", color: "var(--muted)", fontSize: "0.8rem" }}>
            Paste patch notes, hotfix announcements, or KOL posts to extract affected items, 1-hop recipe impact, and automatic #24 freeze triggers.
          </p>
          <form onSubmit={submitMarketEvent} style={{ display: "grid", gap: "0.55rem", fontSize: "0.82rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.5rem" }}>
              <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Title (e.g. 0.5.5c Hotfix)" style={{ padding: "0.45rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }} />
              <select value={eventSource} onChange={(e) => setEventSource(e.target.value)} style={{ padding: "0.45rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)" }}>
                <option value="ggg_patch_notes">ggg_patch_notes</option>
                <option value="kol_youtube_x">kol_youtube_x</option>
                <option value="reddit_forum">reddit_forum</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              placeholder="Paste patch/KOL text (e.g. Reforging Bench gold cost increased for Breach Splinter 300:1)..."
              style={{ width: "100%", padding: "0.45rem", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "6px", color: "var(--ink)", fontFamily: "inherit" }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={fetchOfficialPatches}
                disabled={fetchingPatches}
                className="iconButton"
                style={{ padding: "0.4rem 0.85rem" }}
              >
                {fetchingPatches ? "Fetching PoE2 News..." : "Fetch Official PoE2 Patches"}
              </button>
              <button type="submit" disabled={submittingEvent} className="iconButton" style={{ padding: "0.4rem 0.9rem" }}>
                {submittingEvent ? "Analyzing..." : "Extract & Record Event"}
              </button>
            </div>
          </form>

          {events.recentEvents.length > 0 ? (
            <ul style={{ margin: "0.75rem 0 0", paddingLeft: "1.1rem", fontSize: "0.78rem", display: "grid", gap: "0.35rem" }}>
              {events.recentEvents.slice(0, 4).map((ev) => (
                <li key={ev.eventId}>
                  <strong>[{ev.direction}]</strong> {ev.title}
                  {ev.triggerHardFreeze ? <span style={{ color: "var(--red)", fontWeight: 700 }}> (FREEZE)</span> : null}{" "}
                  {ev.impactedRecipeIds.length > 0 ? <code>{ev.impactedRecipeIds.join(", ")}</code> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>
    </div>
  );
}
