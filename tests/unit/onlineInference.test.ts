import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendCalibrationReceipt,
  calibrationReportMarkdown,
  readCalibrationReceipts,
  summarizeCalibrationReceipts,
} from "@/lib/online/calibrationLedger";
import {
  chooseOptimalSettlementCurrency,
  computeFreeGold,
  evaluateGoldRegime,
  greedyScheduleBatches,
  legGoldCost,
  loadGoldFeeSchedule,
  scheduleBatchesCvar95,
} from "@/lib/online/goldScheduler";
import { buildOnlineHourlyPlan, detectAssetMadAnomaly, onlineHourlyPlanMarkdown } from "@/lib/online/hourlyAdvisor";
import { buildOnlineFxEdges, findLowestFrictionFxRoutes, fitOnlineHuberFxNetwork } from "@/lib/online/huberFx";
import {
  defaultStage3ModelDir,
  defaultStage6ModelDir,
  loadLgbmQuantileBundle,
  predictLgbmQuantiles,
  type LgbmGoldenFixture,
} from "@/lib/online/lgbmTree";
import type { ExchangeRateEdge, MarketSnapshot, MarketState } from "@/lib/types";

describe("Route A Online Inference Pipeline (#4, #12, #16-#19, #22, #28)", () => {
  it("matches Python LightGBM predictions within 1e-6 across all 50 golden fixtures", () => {
    const modelDir = defaultStage3ModelDir();
    const bundle = loadLgbmQuantileBundle(modelDir);
    const fixtures = JSON.parse(
      readFileSync(path.join(modelDir, "golden_fixtures.json"), "utf8"),
    ) as LgbmGoldenFixture[];

    expect(fixtures.length).toBe(50);
    expect(bundle.manifest.feature_names.length).toBe(30);

    let maxErrQ50 = 0;
    let maxErrQ10 = 0;
    for (const fx of fixtures) {
      const { predQ50, predQ10 } = predictLgbmQuantiles(bundle, fx.features);
      const e50 = Math.abs(predQ50 - fx.pred_q50);
      const e10 = Math.abs(predQ10 - fx.pred_q10);
      maxErrQ50 = Math.max(maxErrQ50, e50);
      maxErrQ10 = Math.max(maxErrQ10, e10);
      expect(e50, `q50 mismatch at fixture index ${fx.index}`).toBeLessThan(1e-6);
      expect(e10, `q10 mismatch at fixture index ${fx.index}`).toBeLessThan(1e-6);
    }
    expect(maxErrQ50).toBeLessThan(1e-6);
    expect(maxErrQ10).toBeLessThan(1e-6);
  });

  it("matches Stage 6 3-seed bagged + conformal q10 Python LightGBM v2 within 1e-6 across all 50 golden fixtures", () => {
    const modelDir = defaultStage6ModelDir();
    const bundle = loadLgbmQuantileBundle(modelDir);
    const fixtures = JSON.parse(
      readFileSync(path.join(modelDir, "golden_fixtures.json"), "utf8"),
    ) as LgbmGoldenFixture[];

    expect(bundle.manifest.model_id).toBe("stage6_lgbm_v2_bagged3_conformal");
    expect(bundle.manifest.feature_names.length).toBe(35);
    expect(bundle.modelsQ50.length).toBe(3);
    expect(fixtures.length).toBe(50);

    for (const fx of fixtures) {
      const { predQ50, predQ10 } = predictLgbmQuantiles(bundle, fx.features);
      expect(Math.abs(predQ50 - fx.pred_q50), `Stage6 q50 mismatch at ${fx.index}`).toBeLessThan(1e-6);
      expect(Math.abs(predQ10 - fx.pred_q10), `Stage6 q10 mismatch at ${fx.index}`).toBeLessThan(1e-6);
    }

    // Verify TypeScript Method #20 discrete CVaR-95% optimizer respects gold & favors cleaner tail
    const cvarPlan = scheduleBatchesCvar95(
      [
        {
          id: "risky",
          recipeId: "r_risky",
          family: "splinter_combine",
          inputAssetId: "breach-splinter",
          outputAssetId: "breachstone",
          settlementAssetId: "divine",
          maxBatches: 4,
          capitalPerBatchEx: 100,
          expectedProfitPerBatchEx: 25,
          goldPerBatch: 9_000,
          predQ50: 0.25,
          predQ10: -0.35, // severe downside tail
        },
        {
          id: "safe",
          recipeId: "r_safe",
          family: "delirium_emotion_3to1",
          inputAssetId: "liquid-despair",
          outputAssetId: "concentrated-liquid-fear",
          settlementAssetId: "divine",
          maxBatches: 4,
          capitalPerBatchEx: 100,
          expectedProfitPerBatchEx: 24,
          goldPerBatch: 1_500,
          predQ50: 0.24,
          predQ10: 0.08, // clean tail
        },
      ],
      {
        availableCapitalEx: 400,
        goldState: { balanceGold: 20_000, lockedGold: 0, reserveExitGold: 2_000, bufferGold: 2_000, hourlyGoldIncome: 1000 },
        gammaCvar: 0.5,
      },
    );
    expect(cvarPlan.orders[0]?.id).toBe("safe");
    expect(cvarPlan.orders[0]?.rankingMode).toBe("cvar95_milp");
    expect(cvarPlan.orders.reduce((acc, o) => acc + o.totalGoldCost, 0)).toBeLessThanOrEqual(16_000);
  });

  it("enforces Method #16 receive-side gold asymmetry and #17-#19 hysteresis + greedy switching", () => {
    const schedule = loadGoldFeeSchedule();

    // Buying 300 Breach Splinters vs receiving 1 Breachstone
    const buySplinters = legGoldCost(schedule, {
      payAssetId: "exalted",
      payQty: 300,
      payCategory: "currency",
      payPriceEx: 1,
      receiveAssetId: "breach-splinter",
      receiveQty: 300,
      receiveCategory: "breach",
      receivePriceEx: 1,
    });
    const buyBreachstone = legGoldCost(schedule, {
      payAssetId: "exalted",
      payQty: 300,
      payCategory: "currency",
      payPriceEx: 1,
      receiveAssetId: "breachstone",
      receiveQty: 1,
      receiveCategory: "fragments",
      receivePriceEx: 300,
    });
    expect(buySplinters).toBe(7500);
    expect(buyBreachstone).toBe(500);

    // Optimal settlement picks Divine over Exalted for 400 Ex proceeds
    const settle = chooseOptimalSettlementCurrency(schedule, 400, 200, 15);
    expect(settle.settlementAssetId).toBe("divine");
    expect(settle.sellGoldCost).toBeLessThan(2000);

    // Method #18 hysteresis prevents boundary chatter
    const stayTight = evaluateGoldRegime(18_000, 10_000, "tight");
    expect(stayTight.regime).toBe("tight");
    expect(stayTight.lambdaExPerGold).toBeGreaterThan(0);

    const stayAbundant = evaluateGoldRegime(38_000, 10_000, "abundant");
    expect(stayAbundant.regime).toBe("abundant");
    expect(stayAbundant.lambdaExPerGold).toBe(0);

    // Method #19 switches priority from A/K (abundant) to A/F (tight)
    const candidates = [
      {
        id: "high-cap-eff-heavy-gold",
        recipeId: "r1",
        family: "splinter_combine",
        inputAssetId: "breach-splinter",
        outputAssetId: "breachstone",
        settlementAssetId: "divine" as const,
        maxBatches: 2,
        capitalPerBatchEx: 100,
        expectedProfitPerBatchEx: 30, // A/K = 0.30, A/F = 0.0025
        goldPerBatch: 12_000,
        predQ50: 0.3,
        predQ10: 0.1,
      },
      {
        id: "high-gold-eff-light-gold",
        recipeId: "r2",
        family: "delirium_emotion_3to1",
        inputAssetId: "liquid-despair",
        outputAssetId: "concentrated-liquid-fear",
        settlementAssetId: "divine" as const,
        maxBatches: 2,
        capitalPerBatchEx: 200,
        expectedProfitPerBatchEx: 40, // A/K = 0.20, A/F = 0.04
        goldPerBatch: 1_000,
        predQ50: 0.2,
        predQ10: 0.08,
      },
    ];

    const abundantPlan = greedyScheduleBatches(candidates, {
      availableCapitalEx: 200,
      goldState: { balanceGold: 500_000, lockedGold: 0, reserveExitGold: 20_000, bufferGold: 10_000, hourlyGoldIncome: 2000 },
      initialRegime: "abundant",
    });
    expect(abundantPlan.orders[0]?.id).toBe("high-cap-eff-heavy-gold");

    const tightPlan = greedyScheduleBatches(candidates, {
      availableCapitalEx: 500,
      goldState: { balanceGold: 15_000, lockedGold: 0, reserveExitGold: 1_000, bufferGold: 1_000, hourlyGoldIncome: 500 },
      initialRegime: "tight",
    });
    expect(computeFreeGold({ balanceGold: 15_000, lockedGold: 0, reserveExitGold: 1_000, bufferGold: 1_000, hourlyGoldIncome: 500 })).toBe(13_000);
    expect(tightPlan.orders[0]?.id).toBe("high-gold-eff-light-gold");
  });

  it("recovers accurate Huber FX fair prices, flags outliers, and finds low-gold routes (Method #4)", () => {
    const schedule = loadGoldFeeSchedule();
    const baseEdge = {
      sourceId: "poe2scout",
      league: "Forbidden Rites",
      realm: "poe2" as const,
      capturedAt: "2026-09-08T12:00:00.000Z",
      confidence: 0.95,
    };
    const rawEdges: ExchangeRateEdge[] = [
      {
        ...baseEdge,
        fromAssetId: "divine",
        fromAssetName: "Divine Orb",
        fromCategory: "currency",
        toAssetId: "exalted",
        toAssetName: "Exalted Orb",
        toCategory: "currency",
        rate: 200,
        fromVolumeTraded: 1000,
        toVolumeTraded: 200_000,
        volumeEx: 200_000,
      },
      {
        ...baseEdge,
        fromAssetId: "chaos",
        fromAssetName: "Chaos Orb",
        fromCategory: "currency",
        toAssetId: "exalted",
        toAssetName: "Exalted Orb",
        toCategory: "currency",
        rate: 20,
        fromVolumeTraded: 5000,
        toVolumeTraded: 100_000,
        volumeEx: 100_000,
      },
      {
        ...baseEdge,
        fromAssetId: "divine",
        fromAssetName: "Divine Orb",
        fromCategory: "currency",
        toAssetId: "chaos",
        toAssetName: "Chaos Orb",
        toCategory: "currency",
        rate: 10,
        fromVolumeTraded: 2000,
        toVolumeTraded: 20_000,
        volumeEx: 400_000,
      },
      {
        ...baseEdge,
        fromAssetId: "omen-of-light",
        fromAssetName: "Omen of Light",
        fromCategory: "ritual",
        toAssetId: "divine",
        toAssetName: "Divine Orb",
        toCategory: "currency",
        rate: 2.5,
        fromVolumeTraded: 400,
        toVolumeTraded: 1000,
        volumeEx: 200_000,
      },
      // Corrupt thin edge: Omen of Light -> Exalted mispriced at 100 Ex instead of 500 Ex
      {
        ...baseEdge,
        fromAssetId: "omen-of-light",
        fromAssetName: "Omen of Light",
        fromCategory: "ritual",
        toAssetId: "exalted",
        toAssetName: "Exalted Orb",
        toCategory: "currency",
        rate: 100,
        fromVolumeTraded: 1,
        toVolumeTraded: 100,
        volumeEx: 100,
      },
    ];

    const directed = buildOnlineFxEdges(rawEdges, 10);
    const fit = fitOnlineHuberFxNetwork(directed, { anchorId: "exalted" });
    expect(fit.fairPricesEx.divine).toBeCloseTo(200, 0);
    expect(fit.fairPricesEx.chaos).toBeCloseTo(20, 0);
    expect(fit.fairPricesEx["omen-of-light"]).toBeCloseTo(500, 0);
    expect(fit.topAnomalies[0]?.fromId).toBe("omen-of-light");

    const routes = findLowestFrictionFxRoutes(fit, "divine", "chaos", 5, schedule, { lambdaExPerGold: 0.001 });
    expect(routes.length).toBeGreaterThanOrEqual(2);
    expect(routes[0].path).toEqual(["divine", "chaos"]);
    expect(routes[0].totalGold).toBeLessThan(routes[routes.length - 1].totalGold);
  });

  it("builds an end-to-end online hourly plan with #22 MAD guard and renders markdown", () => {
    const startMs = Date.parse("2026-09-05T00:00:00.000Z");
    const makeHistory = (basePrice: number, spikeLast = false) =>
      Array.from({ length: 48 }, (_, i) => ({
        time: new Date(startMs + i * 3_600_000).toISOString(),
        priceEx: spikeLast && i === 47 ? basePrice * 3.0 : basePrice * (1 + 0.01 * Math.sin(i / 4)),
        quantity: 200,
      }));

    // Verify MAD detector flags 3x spike but passes smooth series
    const smooth = makeHistory(100, false);
    const spiked = makeHistory(100, true);
    expect(detectAssetMadAnomaly(smooth.map((h) => h.priceEx), smooth.map((h) => h.priceEx * h.quantity))).toBe(false);
    expect(detectAssetMadAnomaly(spiked.map((h) => h.priceEx), spiked.map((h) => h.priceEx * h.quantity))).toBe(true);

    const makeSnap = (
      assetId: string,
      assetName: string,
      category: string,
      priceEx: number,
      spikeLast = false,
    ): MarketSnapshot => ({
      sourceId: "poe2scout",
      league: "Forbidden Rites",
      realm: "poe2",
      capturedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
      assetId,
      assetName,
      category,
      priceEx,
      volume1h: priceEx * 200,
      confidence: 0.95,
      sourcePriceFields: { currentPrice: priceEx },
      history: makeHistory(priceEx, spikeLast),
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
        // Healthy profitable recipe: 3x Despair (20 Ex = 60 Ex) -> 1x Fear (90 Ex, +50% spread)
        makeSnap("liquid-despair", "Liquid Despair", "delirium", 20),
        makeSnap("concentrated-liquid-fear", "Concentrated Liquid Fear", "delirium", 90),
        // Spiked recipe: Suffering -> Isolation has 3x MAD spike, must be blocked by #22!
        makeSnap("concentrated-liquid-suffering", "Concentrated Liquid Suffering", "delirium", 280),
        makeSnap("concentrated-liquid-isolation", "Concentrated Liquid Isolation", "delirium", 950, true),
      ],
      exchangeEdges: [
        {
          sourceId: "poe2scout",
          league: "Forbidden Rites",
          realm: "poe2",
          capturedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
          fromAssetId: "divine",
          fromAssetName: "Divine Orb",
          fromCategory: "currency",
          toAssetId: "exalted",
          toAssetName: "Exalted Orb",
          toCategory: "currency",
          rate: 200,
          fromVolumeTraded: 500,
          toVolumeTraded: 100_000,
          volumeEx: 100_000,
          confidence: 0.95,
        },
        {
          sourceId: "poe2scout",
          league: "Forbidden Rites",
          realm: "poe2",
          capturedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
          fromAssetId: "divine",
          fromAssetName: "Divine Orb",
          fromCategory: "currency",
          toAssetId: "chaos",
          toAssetName: "Chaos Orb",
          toCategory: "currency",
          rate: 13.33,
          fromVolumeTraded: 600,
          toVolumeTraded: 8000,
          volumeEx: 120_000,
          confidence: 0.95,
        },
        {
          sourceId: "poe2scout",
          league: "Forbidden Rites",
          realm: "poe2",
          capturedAt: new Date(startMs + 47 * 3_600_000).toISOString(),
          fromAssetId: "chaos",
          fromAssetName: "Chaos Orb",
          fromCategory: "currency",
          toAssetId: "exalted",
          toAssetName: "Exalted Orb",
          toCategory: "currency",
          rate: 15,
          fromVolumeTraded: 2000,
          toVolumeTraded: 30_000,
          volumeEx: 30_000,
          confidence: 0.95,
        },
      ],
      recipes: [],
      rawSamples: [],
      notes: [],
    };

    const tempDir = mkdtempSync(path.join(tmpdir(), "pot-online-plan-"));
    try {
      const plan = buildOnlineHourlyPlan(state, {
        capitalEx: 1000,
        goldBalance: 200_000,
        mode: "strict_tail_gate",
        calibrationLedgerPath: path.join(tempDir, "empty-cal.jsonl"),
      });

      expect(plan.modelId).toBe("stage6_lgbm_v2_bagged3_conformal");
      expect(plan.huberFx.divineFairEx).toBeCloseTo(200, 0);
      const isoCand = plan.evaluatedCandidates.find((c) => c.recipeId === "delirium:suffering-to-isolation");
      expect(isoCand?.madAnomalyFlag).toBe(true);
      expect(isoCand?.gatedOutReason).toBe("method_22_mad_anomaly_guard");

      const despairCand = plan.evaluatedCandidates.find((c) => c.recipeId === "delirium:despair-to-fear");
      expect(despairCand).toBeDefined();
      expect(despairCand?.madAnomalyFlag).toBe(false);

      const md = onlineHourlyPlanMarkdown(plan);
      expect(md).toContain("POT Online Hourly Plan");
      expect(md).toContain("Method #4 Huber FX Network");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("logs and summarizes Method #28 small-ticket trade & reforge calibration receipts", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "pot-cal-test-"));
    const ledger = path.join(tempDir, "calibration-receipts.jsonl");
    try {
      for (let i = 0; i < 6; i += 1) {
        appendCalibrationReceipt(
          {
            kind: "trade",
            recordedAtUtc: `2026-09-09T0${i}:00:00.000Z`,
            league: "Forbidden Rites",
            recipeId: "delirium:despair-to-fear",
            settlementAssetId: "divine",
            estimatedGold: 1000,
            actualGold: 1200, // 1.20x actual gold vs estimate
            orderedInputQty: 30,
            filledInputQty: i === 5 ? 24 : 30,
            expectedSellMinutes: 60,
            actualSellMinutes: 45,
            predictedQ50Roi: 0.2,
            predictedQ10Roi: 0.05,
            realizedNetRoi: i === 5 ? 0.02 : 0.18,
            hadOrphanLeg: i === 5,
          },
          ledger,
        );
      }
      appendCalibrationReceipt(
        {
          kind: "reforge_drop",
          recordedAtUtc: "2026-09-09T07:00:00.000Z",
          league: "Forbidden Rites",
          poolId: "essences_regular_3to1",
          inputAssetId: "essence-of-the-body",
          outputAssetId: "essence-of-haste",
          batches: 2,
        },
        ledger,
      );

      const receipts = readCalibrationReceipts(ledger);
      expect(receipts.length).toBe(7);

      const summary = summarizeCalibrationReceipts(receipts, ledger);
      expect(summary.readiness).toBe("preliminary");
      expect(summary.tradeSampleCount).toBe(6);
      expect(summary.goldCalibration.medianActualToEstimatedRatio).toBeCloseTo(1.2, 4);
      // Empirical Bayes shrunk toward 1.0: (10*1.0 + 6*1.2) / 16 = 1.075
      expect(summary.goldCalibration.recommendedMultiplier).toBeCloseTo(1.075, 3);
      expect(summary.fillCalibration.orphanLegRate).toBeCloseTo(1 / 6, 3);
      expect(summary.timingAndReturnCalibration.empiricalQ10BreachRate).toBeCloseTo(1 / 6, 3);
      expect(summary.reforgeEmpiricalWeights.essences_regular_3to1["essence-of-haste"]?.count).toBe(2);

      const md = calibrationReportMarkdown(summary);
      expect(md).toContain("Method #28 Live Small-Ticket Calibration Report");
      expect(md).toContain("1.075x");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
