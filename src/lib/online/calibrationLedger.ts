import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

export type TradeCalibrationReceipt = {
  kind: "trade";
  recordedAtUtc: string;
  league: string;
  recipeId: string;
  settlementAssetId: "divine" | "chaos" | "exalted";
  estimatedGold: number;
  actualGold: number;
  orderedInputQty: number;
  filledInputQty: number;
  expectedSellMinutes: number;
  actualSellMinutes: number;
  predictedQ50Roi: number;
  predictedQ10Roi: number;
  realizedNetRoi: number;
  hadOrphanLeg: boolean;
  note?: string;
};

export type ReforgeDropCalibrationReceipt = {
  kind: "reforge_drop";
  recordedAtUtc: string;
  league: string;
  poolId: string;
  inputAssetId: string;
  outputAssetId: string;
  batches: number;
  note?: string;
};

export type CalibrationReceipt = TradeCalibrationReceipt | ReforgeDropCalibrationReceipt;

export type CalibrationSummary = {
  generatedAtUtc: string;
  ledgerPath: string;
  tradeSampleCount: number;
  reforgeSampleCount: number;
  readiness: "uncalibrated" | "preliminary" | "calibrated";
  goldCalibration: {
    meanActualToEstimatedRatio: number;
    medianActualToEstimatedRatio: number;
    meanGoldError: number;
    recommendedMultiplier: number;
  };
  fillCalibration: {
    meanFillRate: number;
    fullFillRate: number;
    orphanLegRate: number;
  };
  timingAndReturnCalibration: {
    meanSellTimeRatio: number;
    meanSellMinutes: number;
    meanRoiBias: number; // realized - predQ50
    empiricalQ10BreachRate: number;
  };
  reforgeEmpiricalWeights: Record<string, Record<string, { count: number; empiricalProb: number }>>;
};

export function defaultCalibrationLedgerPath(cwd: string = process.cwd()): string {
  return path.join(cwd, "data", "calibration-receipts.jsonl");
}

export function appendCalibrationReceipt(
  receipt: CalibrationReceipt,
  ledgerPath: string = defaultCalibrationLedgerPath(),
): CalibrationReceipt {
  mkdirSync(path.dirname(ledgerPath), { recursive: true });
  appendFileSync(ledgerPath, `${JSON.stringify(receipt)}\n`, "utf8");
  return receipt;
}

export function readCalibrationReceipts(ledgerPath: string = defaultCalibrationLedgerPath()): CalibrationReceipt[] {
  if (!existsSync(ledgerPath)) return [];
  const raw = readFileSync(ledgerPath, "utf8");
  const out: CalibrationReceipt[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as CalibrationReceipt;
      if (parsed && (parsed.kind === "trade" || parsed.kind === "reforge_drop")) {
        out.push(parsed);
      }
    } catch {
      // Ignore malformed trailing lines safely
    }
  }
  return out;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Method #28: Compute empirical calibration multipliers from real small-ticket trade receipts
 * (gold fee delta, queue/partial fill rate, time-to-sell & ROI bias, plus optional Method #2 drop weights).
 */
export function summarizeCalibrationReceipts(
  receipts: readonly CalibrationReceipt[],
  ledgerPath: string = defaultCalibrationLedgerPath(),
): CalibrationSummary {
  const trades = receipts.filter((r): r is TradeCalibrationReceipt => r.kind === "trade");
  const reforges = receipts.filter((r): r is ReforgeDropCalibrationReceipt => r.kind === "reforge_drop");

  const goldRatios = trades
    .filter((t) => t.estimatedGold > 0 && t.actualGold >= 0)
    .map((t) => t.actualGold / t.estimatedGold);
  const goldErrors = trades.map((t) => t.actualGold - t.estimatedGold);

  const fillRates = trades
    .filter((t) => t.orderedInputQty > 0)
    .map((t) => Math.min(1, Math.max(0, t.filledInputQty / t.orderedInputQty)));
  const fullFills = fillRates.filter((r) => r >= 0.999).length;
  const orphans = trades.filter((t) => t.hadOrphanLeg).length;

  const sellTimeRatios = trades
    .filter((t) => t.expectedSellMinutes > 0 && t.actualSellMinutes >= 0)
    .map((t) => t.actualSellMinutes / t.expectedSellMinutes);
  const roiBiases = trades.map((t) => t.realizedNetRoi - t.predictedQ50Roi);
  const q10Breaches = trades.filter((t) => t.realizedNetRoi < t.predictedQ10Roi).length;

  const readiness: CalibrationSummary["readiness"] =
    trades.length >= 20 ? "calibrated" : trades.length >= 5 ? "preliminary" : "uncalibrated";

  // Shrink multiplier smoothly toward 1.0 when sample size is small (empirical Bayes shrinkage, prior n0 = 10)
  const rawMedianGoldRatio = goldRatios.length > 0 ? median(goldRatios) : 1.0;
  const n0 = 10;
  const shrunkGoldMult =
    goldRatios.length > 0 ? (n0 * 1.0 + goldRatios.length * rawMedianGoldRatio) / (n0 + goldRatios.length) : 1.0;

  const reforgeEmpiricalWeights: CalibrationSummary["reforgeEmpiricalWeights"] = {};
  const poolTotals = new Map<string, Map<string, number>>();
  for (const rf of reforges) {
    const counts = poolTotals.get(rf.poolId) ?? new Map<string, number>();
    counts.set(rf.outputAssetId, (counts.get(rf.outputAssetId) ?? 0) + Math.max(1, rf.batches));
    poolTotals.set(rf.poolId, counts);
  }
  for (const [poolId, counts] of poolTotals.entries()) {
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    const rec: Record<string, { count: number; empiricalProb: number }> = {};
    for (const [aid, cnt] of counts.entries()) {
      rec[aid] = { count: cnt, empiricalProb: Number((cnt / Math.max(total, 1)).toFixed(4)) };
    }
    reforgeEmpiricalWeights[poolId] = rec;
  }

  return {
    generatedAtUtc: new Date().toISOString(),
    ledgerPath,
    tradeSampleCount: trades.length,
    reforgeSampleCount: reforges.reduce((acc, r) => acc + Math.max(1, r.batches), 0),
    readiness,
    goldCalibration: {
      meanActualToEstimatedRatio: Number((goldRatios.length > 0 ? mean(goldRatios) : 1).toFixed(4)),
      medianActualToEstimatedRatio: Number(rawMedianGoldRatio.toFixed(4)),
      meanGoldError: Number(mean(goldErrors).toFixed(1)),
      recommendedMultiplier: Number(Math.min(2.5, Math.max(0.4, shrunkGoldMult)).toFixed(4)),
    },
    fillCalibration: {
      meanFillRate: Number((fillRates.length > 0 ? mean(fillRates) : 1).toFixed(4)),
      fullFillRate: Number((fillRates.length > 0 ? fullFills / fillRates.length : 1).toFixed(4)),
      orphanLegRate: Number((trades.length > 0 ? orphans / trades.length : 0).toFixed(4)),
    },
    timingAndReturnCalibration: {
      meanSellTimeRatio: Number((sellTimeRatios.length > 0 ? mean(sellTimeRatios) : 1).toFixed(4)),
      meanSellMinutes: Number(mean(trades.map((t) => t.actualSellMinutes)).toFixed(1)),
      meanRoiBias: Number(mean(roiBiases).toFixed(4)),
      empiricalQ10BreachRate: Number((trades.length > 0 ? q10Breaches / trades.length : 0).toFixed(4)),
    },
    reforgeEmpiricalWeights,
  };
}

export function calibrationReportMarkdown(summary: CalibrationSummary): string {
  const lines = [
    "# Method #28 Live Small-Ticket Calibration Report",
    "",
    `- Generated UTC: \`${summary.generatedAtUtc}\``,
    `- Ledger: \`${summary.ledgerPath}\``,
    `- Status: **${summary.readiness}** (${summary.tradeSampleCount} trade receipts, ${summary.reforgeSampleCount} reforge drops)`,
    "",
    "## 1. Gold Fee Calibration (Estimated vs Actual)",
    `- Mean Actual / Est Ratio: \`${summary.goldCalibration.meanActualToEstimatedRatio}\``,
    `- Median Actual / Est Ratio: \`${summary.goldCalibration.medianActualToEstimatedRatio}\``,
    `- Mean Gold Delta: \`${summary.goldCalibration.meanGoldError > 0 ? "+" : ""}${summary.goldCalibration.meanGoldError}\` Gold`,
    `- Recommended Shrunk Multiplier: \`${summary.goldCalibration.recommendedMultiplier}x\``,
    "",
    "## 2. Queue & Partial Fill Calibration",
    `- Mean Fill Rate: \`${(summary.fillCalibration.meanFillRate * 100).toFixed(1)}%\``,
    `- Full-Fill Rate: \`${(summary.fillCalibration.fullFillRate * 100).toFixed(1)}%\``,
    `- Orphan-Leg Rate: \`${(summary.fillCalibration.orphanLegRate * 100).toFixed(1)}%\``,
    "",
    "## 3. Sell Timing & Quantile Return Calibration",
    `- Mean Actual Sell Time: \`${summary.timingAndReturnCalibration.meanSellMinutes} min\` (Actual/Est ratio \`${summary.timingAndReturnCalibration.meanSellTimeRatio}x\`)`,
    `- Mean ROI Bias (Realized - Pred q50): \`${(summary.timingAndReturnCalibration.meanRoiBias * 100).toFixed(2)}%\``,
    `- Empirical q10 Tail Breach Rate: \`${(summary.timingAndReturnCalibration.empiricalQ10BreachRate * 100).toFixed(1)}%\` (target <= 10-12%)`,
  ];

  const poolIds = Object.keys(summary.reforgeEmpiricalWeights);
  if (poolIds.length > 0) {
    lines.push("", "## 4. Method #2 Reforging Bench Empirical Drop Weights");
    for (const pid of poolIds) {
      lines.push(`- **${pid}**:`);
      const entries = Object.entries(summary.reforgeEmpiricalWeights[pid]).sort((a, b) => b[1].count - a[1].count);
      for (const [aid, stat] of entries) {
        lines.push(`  - \`${aid}\`: ${stat.count} drops (${(stat.empiricalProb * 100).toFixed(1)}%)`);
      }
    }
  }
  return lines.join("\n");
}
