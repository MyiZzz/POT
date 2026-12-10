import type { MarketSnapshot, MarketState } from "@/lib/types";
import {
  chooseOptimalSettlementCurrency,
  computeFreeGold,
  defaultDomainConfigDir,
  greedyScheduleBatches,
  legGoldCost,
  loadGoldFeeSchedule,
  loadRecipesDomainConfig,
  loadSeasonsDomainConfig,
  scheduleBatchesCvar95,
  type BatchScheduleCandidate,
  type GoldFeeScheduleConfig,
  type GoldRegime,
  type RecipesDomainConfig,
  type ScheduledBatchOrder,
} from "@/lib/online/goldScheduler";
import {
  buildOnlineFxEdges,
  findLowestFrictionFxRoutes,
  fitOnlineHuberFxNetwork,
  type OnlineFxAnomaly,
  type OnlineFxRouteOption,
} from "@/lib/online/huberFx";
import {
  defaultProductionModelDir,
  loadLgbmQuantileBundle,
  predictLgbmQuantiles,
  type LgbmQuantileBundle,
} from "@/lib/online/lgbmTree";
import {
  defaultCalibrationLedgerPath,
  readCalibrationReceipts,
  summarizeCalibrationReceipts,
  type CalibrationSummary,
} from "@/lib/online/calibrationLedger";
import {
  defaultEventsLedgerPath,
  readMarketEvents,
  summarizeMarketEvents,
} from "@/lib/online/eventMonitor";

export const CORE_CLEAN_RECIPE_FAMILIES = new Set([
  "delirium_emotion_3to1",
  "splinter_combine",
  "shard_combine",
]);

export type OnlineAdvisorMode = "strict_tail_gate" | "guided";
export type OnlineSchedulerKind = "cvar95_milp" | "greedy";

export type OnlineAdvisorOptions = {
  capitalEx?: number;
  goldBalance?: number;
  lockedGold?: number;
  reserveExitGold?: number;
  bufferGold?: number;
  hourlyGoldIncome?: number;
  prevRegime?: GoldRegime;
  mode?: OnlineAdvisorMode;
  scheduler?: OnlineSchedulerKind;
  maxOrders?: number;
  applyCalibrationMultiplier?: boolean;
  configDir?: string;
  modelDir?: string;
  calibrationLedgerPath?: string;
  eventsLedgerPath?: string;
  bundleOverride?: LgbmQuantileBundle;
  feeScheduleOverride?: GoldFeeScheduleConfig;
  recipesOverride?: RecipesDomainConfig;
};

export type EvaluatedRecipeCandidate = {
  recipeId: string;
  family: string;
  inputAssetId: string;
  inputAssetName: string;
  outputAssetId: string;
  outputAssetName: string;
  inputQty: number;
  outputQty: number;
  inputPriceEx: number;
  outputPriceEx: number;
  obsGrossSpread: number;
  predQ50: number;
  predQ10: number;
  riskAdjustedRoi: number;
  settlementAssetId: "divine" | "chaos" | "exalted";
  buyGoldPerBatch: number;
  sellGoldPerBatch: number;
  totalGoldPerBatch: number;
  madAnomalyFlag: boolean;
  gatedOutReason: string | null;
};

export type OnlineHourlyPlan = {
  generatedAtUtc: string;
  marketRefreshedAt: string;
  league: string;
  mode: OnlineAdvisorMode;
  modelId: string;
  clockDiscipline: string;
  account: {
    capitalEx: number;
    goldBalance: number;
    freeGoldBefore: number;
    freeGoldAfter: number;
    regime: GoldRegime;
    lambdaExPerGold: number;
    goldCalibrationMultiplier: number;
  };
  calibration: {
    readiness: CalibrationSummary["readiness"];
    tradeSampleCount: number;
    recommendedGoldMultiplier: number;
  };
  huberFx: {
    nodeCount: number;
    edgeCount: number;
    divineFairEx: number | null;
    chaosFairEx: number | null;
    hubDeviationsPct: Record<string, number>;
    topAnomalies: OnlineFxAnomaly[];
    sampleLowGoldRoutes: Array<{
      query: string;
      best: OnlineFxRouteOption;
      worst: OnlineFxRouteOption;
      goldSaved: number;
    }>;
  };
  recommendedOrders: ScheduledBatchOrder[];
  evaluatedCandidates: EvaluatedRecipeCandidate[];
  notes: string[];
};

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function stdDev(vals: number[]): number {
  if (vals.length < 2) return 0;
  const mu = mean(vals);
  const v = vals.reduce((acc, x) => acc + (x - mu) * (x - mu), 0) / vals.length;
  return Math.sqrt(Math.max(0, v));
}

function clip(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function extractSeries(snap: MarketSnapshot): { prices: number[]; vols: number[] } {
  const hist = [...(snap.history ?? [])]
    .filter((pt) => Number.isFinite(pt.priceEx) && pt.priceEx > 0)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const prices = hist.map((h) => h.priceEx);
  const vols = hist.map((h) =>
    Number.isFinite(h.quantity) && (h.quantity ?? 0) > 0
      ? (h.quantity as number) * h.priceEx
      : snap.volume1h ?? (snap.volume24h ? snap.volume24h / 24 : 200),
  );
  if (prices.length === 0 || Math.abs(prices[prices.length - 1] - snap.priceEx) / Math.max(snap.priceEx, 1e-6) > 1e-4) {
    if (Number.isFinite(snap.priceEx) && snap.priceEx > 0) {
      prices.push(snap.priceEx);
      vols.push(snap.volume1h ?? (snap.volume24h ? snap.volume24h / 24 : 200));
    }
  }
  return { prices, vols };
}

/**
 * Method #22 online MAD anomaly check on a single asset's trailing hourly series (strictly causal <= latest bar).
 */
export function detectAssetMadAnomaly(prices: readonly number[], vols: readonly number[]): boolean {
  const n = prices.length;
  if (n < 12) return false;
  const logRets: number[] = [];
  for (let i = Math.max(1, n - 72); i < n; i += 1) {
    if (prices[i] > 0 && prices[i - 1] > 0) {
      logRets.push(Math.log(prices[i] / prices[i - 1]));
    }
  }
  if (logRets.length < 8) return false;
  const latestRet = logRets[logRets.length - 1];
  const prevRets = logRets.slice(0, -1);
  const medRet = median(prevRets);
  const madRet = Math.max(median(prevRets.map((r) => Math.abs(r - medRet))), 0.005);
  const retZ = Math.abs(latestRet - medRet) / (1.4826 * madRet);

  const recentVols = vols.slice(Math.max(0, n - 72), n).map((v) => Math.log1p(Math.max(0, v)));
  let volZ = 0;
  if (recentVols.length >= 8) {
    const latestLv = recentVols[recentVols.length - 1];
    const prevLv = recentVols.slice(0, -1);
    const medLv = median(prevLv);
    const madLv = Math.max(median(prevLv.map((v) => Math.abs(v - medLv))), 0.15);
    volZ = Math.abs(latestLv - medLv) / (1.4826 * madLv);
  }
  return retZ >= 4.0 || (retZ >= 3.0 && volZ >= 3.5);
}

function hourlyVolatility(prices: readonly number[]): number {
  const n = prices.length;
  if (n < 4) return 0.05;
  const rets: number[] = [];
  for (let i = Math.max(1, n - 24); i < n; i += 1) {
    if (prices[i] > 0 && prices[i - 1] > 0) {
      rets.push(Math.log(prices[i] / prices[i - 1]));
    }
  }
  return clip(stdDev(rets), 0.005, 0.5);
}

function safeLogRet(prices: readonly number[], lag: number): number {
  const n = prices.length;
  if (n <= lag) return 0;
  const a = prices[n - 1];
  const b = prices[n - 1 - lag];
  if (!(a > 0 && b > 0)) return 0;
  return clip(Math.log(a / b), -1.5, 1.5);
}

function resolveSnapshotByAliases(
  byId: Map<string, MarketSnapshot>,
  byName: Map<string, MarketSnapshot>,
  assetId: string,
  aliases: readonly string[] | undefined,
  name: string,
): MarketSnapshot | null {
  const direct = byId.get(assetId.toLowerCase());
  if (direct) return direct;
  for (const al of aliases ?? []) {
    const hit = byId.get(al.toLowerCase());
    if (hit) return hit;
  }
  const byNm = byName.get(name.toLowerCase());
  if (byNm) return byNm;
  return null;
}

/**
 * Run the full Route A online hourly pipeline:
 *   #4 Huber FX valuation & low-gold hub routing
 *   #22 MAD black-swan guard
 *   #12 LightGBM q50/q10 zero-dependency JSON tree scoring (30 causal features)
 *   #16/#17/#18/#19 Gold fee + hysteresis regime + dual-efficiency batch scheduler
 *   #28 Calibration multiplier integration
 */
export function buildOnlineHourlyPlan(
  state: MarketState,
  options: OnlineAdvisorOptions = {},
): OnlineHourlyPlan {
  const mode: OnlineAdvisorMode = options.mode ?? "strict_tail_gate";
  const capitalEx = options.capitalEx ?? 1000;
  const goldBalance = options.goldBalance ?? 150_000;
  const lockedGold = options.lockedGold ?? 0;
  const reserveExitGold = options.reserveExitGold ?? 25_000;
  const bufferGold = options.bufferGold ?? 15_000;
  const hourlyGoldIncome = options.hourlyGoldIncome ?? 50_000 / 24;
  const configDir = options.configDir ?? defaultDomainConfigDir();

  const bundle = options.bundleOverride ?? loadLgbmQuantileBundle(options.modelDir ?? defaultProductionModelDir());
  const schedulerKind: OnlineSchedulerKind = options.scheduler ?? "cvar95_milp";
  const feeSchedule = options.feeScheduleOverride ?? loadGoldFeeSchedule(configDir);
  const recipesCfg = options.recipesOverride ?? loadRecipesDomainConfig(configDir);
  const seasonsCfg = loadSeasonsDomainConfig(configDir);

  const ledgerPath = options.calibrationLedgerPath ?? defaultCalibrationLedgerPath();
  const calSummary = summarizeCalibrationReceipts(readCalibrationReceipts(ledgerPath), ledgerPath);
  const eventsPath = options.eventsLedgerPath ?? defaultEventsLedgerPath();
  const eventSummary = summarizeMarketEvents(readMarketEvents(eventsPath), eventsPath);
  const frozenRecipeIds = new Set<string>();
  for (const alert of eventSummary.activeFreezeAlerts) {
    for (const rid of alert.impactedRecipeIds) frozenRecipeIds.add(rid);
  }
  const goldCalMult =
    options.applyCalibrationMultiplier !== false && calSummary.tradeSampleCount >= 5
      ? calSummary.goldCalibration.recommendedMultiplier
      : 1.0;

  // 1. Method #4 Huber FX valuation on live exchangeEdges
  const fxEdges = buildOnlineFxEdges(state.exchangeEdges, 10);
  const fxFit = fitOnlineHuberFxNetwork(fxEdges, { anchorId: "exalted", topAnomalies: 8 });

  // Index snapshots by assetId & normalized name
  const byId = new Map<string, MarketSnapshot>();
  const byName = new Map<string, MarketSnapshot>();
  for (const s of state.snapshots) {
    const kId = s.assetId.toLowerCase();
    const prev = byId.get(kId);
    if (!prev || s.confidence > prev.confidence) byId.set(kId, s);
    byName.set(s.assetName.toLowerCase(), s);
  }

  const divinePriceEx =
    fxFit.fairPricesEx.divine ?? byId.get("divine")?.priceEx ?? byName.get("divine orb")?.priceEx ?? 200;
  const chaosPriceEx =
    fxFit.fairPricesEx.chaos ?? byId.get("chaos")?.priceEx ?? byName.get("chaos orb")?.priceEx ?? 15;

  // Estimate days since league launch
  const refTimeMs = Date.parse(state.refreshedAt) || Date.now();
  const matchedSeason = seasonsCfg.seasons.find(
    (s) => s.league.toLowerCase() === state.league.toLowerCase() || s.slug.toLowerCase() === state.league.toLowerCase(),
  );
  const launchIso = matchedSeason?.launch_utc ?? matchedSeason?.start_utc;
  const daysSinceLaunch = launchIso
    ? clip((refTimeMs - Date.parse(launchIso)) / 86_400_000, 1, 180)
    : 30;
  const phaseNum = daysSinceLaunch < 7 ? 0 : daysSinceLaunch < 35 ? 1 : 2;
  const dtRef = new Date(refTimeMs);
  const hod = dtRef.getUTCHours();
  const dow = (dtRef.getUTCDay() + 6) % 7; // Monday=0 matching Python weekday()

  // 2. Resolve core clean recipes & compute spreads + 1-hop chain graph features
  const cleanRecipes = recipesCfg.deterministic_recipes.filter((r) => CORE_CLEAN_RECIPE_FAMILIES.has(r.family));
  type ResolvedLive = {
    cfg: (typeof cleanRecipes)[number];
    inSnap: MarketSnapshot;
    outSnap: MarketSnapshot;
    inSeries: { prices: number[]; vols: number[] };
    outSeries: { prices: number[]; vols: number[] };
    obsSpread: number;
    spreadHistory: number[];
    inAnomaly: boolean;
    outAnomaly: boolean;
  };

  const resolved: ResolvedLive[] = [];
  for (const rec of cleanRecipes) {
    const inp = rec.inputs[0];
    const out = rec.outputs[0];
    if (!inp || !out) continue;
    const inSnap = resolveSnapshotByAliases(byId, byName, inp.asset_id, inp.aliases, inp.name);
    const outSnap = resolveSnapshotByAliases(byId, byName, out.asset_id, out.aliases, out.name);
    if (!inSnap || !outSnap || !(inSnap.priceEx > 0) || !(outSnap.priceEx > 0)) continue;

    const inSeries = extractSeries(inSnap);
    const outSeries = extractSeries(outSnap);
    const obsSpread = (outSnap.priceEx * out.qty - inSnap.priceEx * inp.qty) / (inSnap.priceEx * inp.qty);

    const len = Math.min(inSeries.prices.length, outSeries.prices.length);
    const spreadHist: number[] = [];
    for (let k = Math.max(0, len - 24); k < len; k += 1) {
      const pi = inSeries.prices[inSeries.prices.length - len + k];
      const po = outSeries.prices[outSeries.prices.length - len + k];
      if (pi > 0 && po > 0) {
        const s = (po * out.qty - pi * inp.qty) / (pi * inp.qty);
        if (Number.isFinite(s) && s > -0.95 && s < 5.0) spreadHist.push(s);
      }
    }

    resolved.push({
      cfg: rec,
      inSnap,
      outSnap,
      inSeries,
      outSeries,
      obsSpread,
      spreadHistory: spreadHist,
      inAnomaly: detectAssetMadAnomaly(inSeries.prices, inSeries.vols),
      outAnomaly: detectAssetMadAnomaly(outSeries.prices, outSeries.vols),
    });
  }

  // Family median spreads & 1-hop chain lookups
  const famSpreads = new Map<string, number[]>();
  const byOutputId = new Map<string, ResolvedLive>();
  const byInputId = new Map<string, ResolvedLive>();
  for (const r of resolved) {
    if (Number.isFinite(r.obsSpread) && r.obsSpread > -0.95 && r.obsSpread < 5.0) {
      const list = famSpreads.get(r.cfg.family) ?? [];
      list.push(r.obsSpread);
      famSpreads.set(r.cfg.family, list);
    }
    byOutputId.set(r.outSnap.assetId.toLowerCase(), r);
    byInputId.set(r.inSnap.assetId.toLowerCase(), r);
  }

  // Gating thresholds matching Stage 6 winning variants + Method #24 Rule #6 late-season taper
  const eosCapMult = daysSinceLaunch >= 75 ? 0.5 : daysSinceLaunch >= 55 ? 0.75 : 1.0;
  const q10TailWeight = mode === "strict_tail_gate" ? 0.4 : 0.25;
  const baseMinQ50 = mode === "strict_tail_gate" ? 0.03 : 0.015;
  const minPredQ50 = daysSinceLaunch >= 75 ? Math.max(baseMinQ50, 0.05) : daysSinceLaunch >= 55 ? Math.max(baseMinQ50, 0.04) : baseMinQ50;
  const minPredQ10 = mode === "strict_tail_gate" ? -0.06 : -0.15;

  // Approximate 24h basket return from Divine/Chaos/Exalted history
  const divHist = byId.get("divine") ? extractSeries(byId.get("divine")!).prices : [];
  const chaosHist = byId.get("chaos") ? extractSeries(byId.get("chaos")!).prices : [];
  const basketRet24h = clip(0.5 * safeLogRet(divHist, 24) + 0.3 * safeLogRet(chaosHist, 24), -1, 1);

  const ewmaW12 = Array.from({ length: 12 }, (_, idx) => Math.exp(-(11 - idx) / 4));
  const ewmaW12Sum = ewmaW12.reduce((a, b) => a + b, 0);

  const evaluatedCandidates: EvaluatedRecipeCandidate[] = [];
  const scheduleCandidates: BatchScheduleCandidate[] = [];

  for (const r of resolved) {
    const inp = r.cfg.inputs[0];
    const out = r.cfg.outputs[0];
    const vIn = r.inSeries.vols[r.inSeries.vols.length - 1] ?? 0;
    const vOut = r.outSeries.vols[r.outSeries.vols.length - 1] ?? 0;
    const lvIn = Math.log1p(Math.max(0, vIn));
    const lvOut = Math.log1p(Math.max(0, vOut));

    // Causal Day-Ahead proxy ratio: 24h-ago log-vol minus current log-vol (zero when < 25h history)
    const daRatioIn =
      r.inSeries.vols.length > 24
        ? clip(Math.log1p(Math.max(0, r.inSeries.vols[r.inSeries.vols.length - 24])) - lvIn, -3, 3)
        : 0;
    const daRatioOut =
      r.outSeries.vols.length > 24
        ? clip(Math.log1p(Math.max(0, r.outSeries.vols[r.outSeries.vols.length - 24])) - lvOut, -3, 3)
        : 0;

    const unitInEx = r.inSnap.priceEx * inp.qty;
    const unitOutEx = r.outSnap.priceEx * out.qty;
    const buyGold = legGoldCost(feeSchedule, {
      payAssetId: "exalted",
      payQty: unitInEx,
      payCategory: "currency",
      payPriceEx: 1,
      receiveAssetId: r.inSnap.assetId,
      receiveQty: inp.qty,
      receiveCategory: r.inSnap.category,
      receivePriceEx: r.inSnap.priceEx,
      calibrationMultiplier: goldCalMult,
    });
    const optSettle = chooseOptimalSettlementCurrency(
      feeSchedule,
      unitOutEx,
      divinePriceEx,
      chaosPriceEx,
      goldCalMult,
    );

    const sHist = r.spreadHistory;
    const sZ24 =
      sHist.length >= 4 ? clip((r.obsSpread - mean(sHist)) / Math.max(stdDev(sHist), 0.01), -6, 6) : 0;
    const sChg6 = sHist.length >= 7 ? r.obsSpread - sHist[sHist.length - 7] : 0;

    // 5 Stage 6 causal features (strictly <= latest bar)
    const s12 = Array.from({ length: 12 }, (_, idx) => {
      const pos = sHist.length - 12 + idx;
      return pos >= 0 ? sHist[pos] : r.obsSpread;
    });
    const ewma12 = s12.reduce((acc, val, idx) => acc + val * ewmaW12[idx], 0) / ewmaW12Sum;
    const spreadEwmaRatio12h = clip((r.obsSpread + 0.05) / Math.max(ewma12 + 0.05, 0.02), 0.1, 5.0);
    const posStreak24h = sHist.length > 0 ? sHist.filter((s) => s > 0.05).length / sHist.length : 0;

    const vLen = Math.min(r.inSeries.vols.length, r.outSeries.vols.length);
    const vMin24: number[] = [];
    for (let k = Math.max(0, vLen - 24); k < vLen; k += 1) {
      vMin24.push(Math.min(r.inSeries.vols[r.inSeries.vols.length - vLen + k] ?? 0, r.outSeries.vols[r.outSeries.vols.length - vLen + k] ?? 0));
    }
    const volStab24h = clip(Math.min(vIn, vOut) / Math.max(median(vMin24), 50), 0.05, 5.0);
    const obsGrossProfit = Math.max(unitOutEx - unitInEx, 1.0);
    const goldToProfitRatio = clip(Math.log1p((buyGold + optSettle.sellGoldCost) / obsGrossProfit), 0, 12);

    const upPeer = byOutputId.get(r.inSnap.assetId.toLowerCase());
    const dnPeer = byInputId.get(r.outSnap.assetId.toLowerCase());
    const famMed = median(famSpreads.get(r.cfg.family) ?? [r.obsSpread]);

    const features35: number[] = [
      r.obsSpread,
      sZ24,
      sChg6,
      safeLogRet(r.inSeries.prices, 6),
      safeLogRet(r.inSeries.prices, 24),
      safeLogRet(r.outSeries.prices, 6),
      safeLogRet(r.outSeries.prices, 24),
      lvIn,
      lvOut,
      lvIn - lvOut,
      hourlyVolatility(r.inSeries.prices),
      hourlyVolatility(r.outSeries.prices),
      daRatioIn,
      daRatioOut,
      buyGold / Math.max(unitInEx, 1e-6),
      optSettle.sellGoldCost / Math.max(unitOutEx, 1e-6),
      Math.log1p(inp.qty),
      daysSinceLaunch,
      phaseNum,
      Math.sin((2 * Math.PI * hod) / 24),
      Math.cos((2 * Math.PI * hod) / 24),
      Math.sin((2 * Math.PI * dow) / 7),
      Math.cos((2 * Math.PI * dow) / 7),
      r.inAnomaly ? 1 : 0,
      r.outAnomaly ? 1 : 0,
      upPeer ? upPeer.obsSpread : 0,
      dnPeer ? dnPeer.obsSpread : 0,
      famMed,
      r.cfg.family === "delirium_emotion_3to1" ? 1 : 0,
      r.cfg.family === "splinter_combine" ? 1 : 0,
      spreadEwmaRatio12h,
      posStreak24h,
      volStab24h,
      basketRet24h,
      goldToProfitRatio,
    ];
    const features = bundle.manifest.feature_names.length <= 30 ? features35.slice(0, 30) : features35;

    const { predQ50, predQ10 } = predictLgbmQuantiles(bundle, features);
    const riskAdjRoi = predQ50 + q10TailWeight * Math.min(0, predQ10);
    const madFlag = r.inAnomaly || r.outAnomaly;

    let gatedOutReason: string | null = null;
    if (frozenRecipeIds.has(r.cfg.id)) gatedOutReason = "method_21_rule_change_freeze";
    else if (r.obsSpread <= 0.01) gatedOutReason = "negative_or_flat_spread_use_method_3_buy_finished";
    else if (r.obsSpread > 2.5) gatedOutReason = "extreme_spread_outlier_gt_250pct";
    else if (Math.min(vIn, vOut) < 50) gatedOutReason = "hourly_volume_below_50_ex";
    else if (madFlag) gatedOutReason = "method_22_mad_anomaly_guard";
    else if (predQ50 < minPredQ50) gatedOutReason = `pred_q50_below_${(minPredQ50 * 100).toFixed(1)}pct`;
    else if (predQ10 < minPredQ10) gatedOutReason = `pred_q10_tail_below_${(minPredQ10 * 100).toFixed(1)}pct`;
    else if (riskAdjRoi <= 0) gatedOutReason = "non_positive_risk_adjusted_roi";

    const totalGoldBatch = buyGold + optSettle.sellGoldCost;
    evaluatedCandidates.push({
      recipeId: r.cfg.id,
      family: r.cfg.family,
      inputAssetId: r.inSnap.assetId,
      inputAssetName: r.inSnap.assetName,
      outputAssetId: r.outSnap.assetId,
      outputAssetName: r.outSnap.assetName,
      inputQty: inp.qty,
      outputQty: out.qty,
      inputPriceEx: Number(r.inSnap.priceEx.toFixed(4)),
      outputPriceEx: Number(r.outSnap.priceEx.toFixed(4)),
      obsGrossSpread: Number(r.obsSpread.toFixed(4)),
      predQ50: Number(predQ50.toFixed(4)),
      predQ10: Number(predQ10.toFixed(4)),
      riskAdjustedRoi: Number(riskAdjRoi.toFixed(4)),
      settlementAssetId: optSettle.settlementAssetId,
      buyGoldPerBatch: buyGold,
      sellGoldPerBatch: optSettle.sellGoldCost,
      totalGoldPerBatch: totalGoldBatch,
      madAnomalyFlag: madFlag,
      gatedOutReason,
    });

    if (!gatedOutReason) {
      const capPerBatch = unitInEx * 1.03; // conservative 3% buy slippage reserve
      const maxByVol = Math.max(1, Math.floor((Math.min(vIn, vOut) * 0.12) / Math.max(unitInEx, 1e-6)));
      let maxByCap = Math.max(0, Math.floor((capitalEx * 0.25 * eosCapMult) / Math.max(capPerBatch, 1e-6)));

      // Method #24 Rule #6: 14d worst joint 1H jump stress-backsolved single-trade cap (<= 2.5% equity per jump)
      if (r.inSeries.prices.length >= 24 && r.outSeries.prices.length >= 24) {
        const inJumps: number[] = [];
        for (let k = Math.max(1, r.inSeries.prices.length - 336); k < r.inSeries.prices.length; k += 1) {
          inJumps.push(Math.max(0, Math.log(r.inSeries.prices[k] / Math.max(r.inSeries.prices[k - 1], 1e-9))));
        }
        const outDrops: number[] = [];
        for (let k = Math.max(1, r.outSeries.prices.length - 336); k < r.outSeries.prices.length; k += 1) {
          outDrops.push(Math.max(0, -Math.log(r.outSeries.prices[k] / Math.max(r.outSeries.prices[k - 1], 1e-9))));
        }
        inJumps.sort((a, b) => a - b);
        outDrops.sort((a, b) => a - b);
        const p99In = inJumps[Math.min(inJumps.length - 1, Math.floor(inJumps.length * 0.99))] ?? 0.05;
        const p99Out = outDrops[Math.min(outDrops.length - 1, Math.floor(outDrops.length * 0.99))] ?? 0.05;
        const worstJumpFrac = clip(p99In + p99Out, 0.08, 0.8);
        const stressCapBatches = Math.max(1, Math.floor((capitalEx * 0.025) / worstJumpFrac / Math.max(capPerBatch, 1e-6)));
        maxByCap = Math.min(maxByCap, stressCapBatches);
      }

      const maxBatches = Math.min(6, maxByVol, maxByCap);
      if (maxBatches >= 1) {
        scheduleCandidates.push({
          id: r.cfg.id,
          recipeId: r.cfg.id,
          family: r.cfg.family,
          inputAssetId: r.inSnap.assetId,
          outputAssetId: r.outSnap.assetId,
          settlementAssetId: optSettle.settlementAssetId,
          maxBatches,
          capitalPerBatchEx: capPerBatch,
          expectedProfitPerBatchEx: capPerBatch * riskAdjRoi,
          goldPerBatch: totalGoldBatch,
          predQ50: Number(predQ50.toFixed(4)),
          predQ10: Number(predQ10.toFixed(4)),
        });
      }
    }
  }

  evaluatedCandidates.sort((a, b) => b.riskAdjustedRoi - a.riskAdjustedRoi);

  // 3. Method #20 CVaR-95% Optimizer (default) or Method #17/#18/#19 Greedy Scheduler
  const goldState = {
    balanceGold: goldBalance,
    lockedGold,
    reserveExitGold,
    bufferGold,
    hourlyGoldIncome,
  };
  const freeGoldBefore = computeFreeGold(goldState);
  const scheduled =
    schedulerKind === "cvar95_milp"
      ? scheduleBatchesCvar95(scheduleCandidates, {
          availableCapitalEx: capitalEx * 0.25 * eosCapMult,
          goldState,
          initialRegime: options.prevRegime ?? "transition",
          gammaCvar: 0.5,
          maxTotalBatches: 8,
          maxOrders: options.maxOrders ?? 6,
        })
      : greedyScheduleBatches(scheduleCandidates, {
          availableCapitalEx: capitalEx * eosCapMult,
          goldState,
          initialRegime: options.prevRegime ?? "transition",
          maxOrders: options.maxOrders ?? 6,
        });

  // 4. Sample low-gold FX routes using current shadow price lambda_t
  const routeQueries: Array<[string, string, number]> = [
    ["divine", "chaos", 5],
    ["omen-of-light", "divine", 2],
    ["breachstone", "breach-splinter", 3],
  ];
  const sampleLowGoldRoutes: OnlineHourlyPlan["huberFx"]["sampleLowGoldRoutes"] = [];
  for (const [fromId, toId, qty] of routeQueries) {
    const opts = findLowestFrictionFxRoutes(fxFit, fromId, toId, qty, feeSchedule, {
      lambdaExPerGold: Math.max(scheduled.finalLambdaExPerGold, 0.001),
      goldCalibrationMultiplier: goldCalMult,
    });
    if (opts.length >= 2) {
      const best = opts[0];
      const worst = opts[opts.length - 1];
      sampleLowGoldRoutes.push({
        query: `${qty}x ${fromId} -> ${toId}`,
        best,
        worst,
        goldSaved: worst.totalGold - best.totalGold,
      });
    }
  }

  const notes: string[] = [
    "Manual-only decision plan: strictly obeys 1H lag clock (observe <= B_{t-1}, execute at B_{t+1}).",
    "Keep idle working capital in Divine/Chaos consumption basket rather than Exalted cash to avoid league inflation drag.",
  ];
  if (calSummary.readiness === "uncalibrated") {
    notes.push(
      "Method #28 calibration status is UNCALIBRATED (<5 receipts): execute 1-2 small test tickets first and log actual gold/fill/sell-time via `npm run cli -- calibration log`.",
    );
  }
  if (fxFit.nodeCount === 0) {
    notes.push("No bilateral exchangeEdges in current cache; run `npm run collector:local:up` or refresh market data to enable Method #4 FX routing.");
  }

  return {
    generatedAtUtc: new Date().toISOString(),
    marketRefreshedAt: state.refreshedAt,
    league: state.league,
    mode,
    modelId: bundle.manifest.model_id,
    clockDiscipline: "observe <= B_{t-1}; manual execution target B_{t+1}",
    account: {
      capitalEx,
      goldBalance,
      freeGoldBefore,
      freeGoldAfter: scheduled.remainingFreeGold,
      regime: scheduled.finalRegime,
      lambdaExPerGold: scheduled.finalLambdaExPerGold,
      goldCalibrationMultiplier: goldCalMult,
    },
    calibration: {
      readiness: calSummary.readiness,
      tradeSampleCount: calSummary.tradeSampleCount,
      recommendedGoldMultiplier: calSummary.goldCalibration.recommendedMultiplier,
    },
    huberFx: {
      nodeCount: fxFit.nodeCount,
      edgeCount: fxFit.edgeCount,
      divineFairEx: fxFit.fairPricesEx.divine ?? null,
      chaosFairEx: fxFit.fairPricesEx.chaos ?? null,
      hubDeviationsPct: fxFit.hubDeviationsPct,
      topAnomalies: fxFit.topAnomalies.slice(0, 5),
      sampleLowGoldRoutes,
    },
    recommendedOrders: scheduled.orders,
    evaluatedCandidates,
    notes,
  };
}

export function onlineHourlyPlanMarkdown(plan: OnlineHourlyPlan): string {
  const lines = [
    `# POT Online Hourly Plan (\`${plan.modelId}\`, mode=\`${plan.mode}\`)`,
    "",
    `- Generated UTC: \`${plan.generatedAtUtc}\` | Market Snapshot: \`${plan.marketRefreshedAt}\` | League: **${plan.league}**`,
    `- Account: Capital \`${plan.account.capitalEx} Ex\` | Free Gold \`${plan.account.freeGoldBefore.toLocaleString()} -> ${plan.account.freeGoldAfter.toLocaleString()}\` | Regime: **${plan.account.regime}** (\`lambda = ${plan.account.lambdaExPerGold} Ex/Gold\`)`,
    `- Method #28 Calibration: **${plan.calibration.readiness}** (${plan.calibration.tradeSampleCount} receipts, gold multiplier \`${plan.account.goldCalibrationMultiplier}x\`)`,
    "",
    "## 1. Recommended Manual Batch Orders (`#12` LightGBM + `#16-#19` Gold Scheduler + `#22` MAD Guard)",
    "",
  ];

  if (plan.recommendedOrders.length === 0) {
    lines.push("_No recipes passed strict q50/q10 tail gates and gold constraints at this hour. Hold Divine/Chaos basket._");
  } else {
    lines.push(
      "| Recipe | Batches | Buy Input | Settle Output In | Capital (Ex) | Est. Gold | Pred q50 | Pred q10 | Exp. Profit (Ex) | Mode |",
      "| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    );
    for (const o of plan.recommendedOrders) {
      lines.push(
        `| \`${o.recipeId}\` | ${o.batchesAllocated} | \`${o.inputAssetId}\` | **${o.settlementAssetId}** | ${o.totalCapitalEx.toFixed(1)} | ${o.totalGoldCost.toLocaleString()} | ${(o.predQ50 * 100).toFixed(1)}% | ${(o.predQ10 * 100).toFixed(1)}% | +${o.totalExpectedProfitEx.toFixed(1)} | \`${o.rankingMode}\` |`,
      );
    }
  }

  lines.push(
    "",
    "## 2. Method #4 Huber FX Network & Low-Gold Hub Routing",
    `- Connected Graph: \`${plan.huberFx.nodeCount}\` nodes, \`${plan.huberFx.edgeCount}\` pairs | Huber Fair: \`Divine = ${plan.huberFx.divineFairEx ?? "n/a"} Ex\`, \`Chaos = ${plan.huberFx.chaosFairEx ?? "n/a"} Ex\``,
  );
  if (plan.huberFx.sampleLowGoldRoutes.length > 0) {
    lines.push("", "| Query | Lowest-Friction Path | Gold | Worst Path Gold | Gold Saved |", "| --- | --- | ---: | ---: | ---: |");
    for (const r of plan.huberFx.sampleLowGoldRoutes) {
      lines.push(
        `| \`${r.query}\` | \`${r.best.path.join(" -> ")}\` | ${r.best.totalGold.toLocaleString()} | ${r.worst.totalGold.toLocaleString()} | ${r.goldSaved.toLocaleString()} |`,
      );
    }
  }

  lines.push(
    "",
    "## 3. All Evaluated Clean Recipes (Including Gated-Out Diagnostics)",
    "",
    "| Recipe | Obs Spread | Pred q50 | Pred q10 | Risk-Adj | Settle | Gold/Batch | Status |",
    "| --- | ---: | ---: | ---: | ---: | --- | ---: | --- |",
  );
  for (const c of plan.evaluatedCandidates) {
    lines.push(
      `| \`${c.recipeId}\` | ${(c.obsGrossSpread * 100).toFixed(1)}% | ${(c.predQ50 * 100).toFixed(1)}% | ${(c.predQ10 * 100).toFixed(1)}% | ${(c.riskAdjustedRoi * 100).toFixed(1)}% | ${c.settlementAssetId} | ${c.totalGoldPerBatch.toLocaleString()} | ${c.gatedOutReason ?? "PASS"} |`,
    );
  }

  lines.push("", "## Notes");
  for (const n of plan.notes) lines.push(`- ${n}`);
  return lines.join("\n");
}
