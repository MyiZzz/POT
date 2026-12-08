import { average, clamp, median, pctChange, round } from "@/lib/market/currencyUnits";
import { summarizeMarketAssets, type MarketAssetSummary } from "@/lib/market/browser";
import type { MarketState } from "@/lib/types";

export type QuantSignalFamily =
  | "trend_momentum"
  | "mean_reversion"
  | "volume_expansion"
  | "relative_strength"
  | "volatility_breakout"
  | "season_phase"
  | "cross_source_disagreement";

export type QuantSignalLabel =
  | "Watch"
  | "Accumulate Candidate"
  | "Avoid / Distribution Risk"
  | "Experimental";

type SeasonPhase = "early" | "mid" | "late";

export type MarketRegime = "expansion" | "mean_reverting" | "contraction" | "neutral";

export type MarketRegimeContext = {
  regime: MarketRegime;
  breadthUp: number;
  breadthDown: number;
  medianMomentum: number;
  medianRecentMomentum: number;
  sampleSize: number;
};

const MIN_REGIME_SAMPLE_SIZE = 20;

export function detectMarketRegime(assets: MarketAssetSummary[]): MarketRegimeContext {
  const fullMomentums: number[] = [];
  const recentMomentums: number[] = [];
  for (const asset of assets) {
    if (!(asset.priceEx > 0) || asset.confidence < 0.4) {
      continue;
    }
    const series = prices(asset);
    if (series.length < 2) {
      continue;
    }
    const full = pctChange(series[series.length - 1], series[0]);
    const recentStart = series[Math.max(0, series.length - 3)];
    const recent = pctChange(series[series.length - 1], recentStart);
    if (Number.isFinite(full) && Number.isFinite(recent)) {
      fullMomentums.push(full);
      recentMomentums.push(recent);
    }
  }
  const sampleSize = fullMomentums.length;
  if (sampleSize === 0) {
    return {
      regime: "neutral",
      breadthUp: 0,
      breadthDown: 0,
      medianMomentum: 0,
      medianRecentMomentum: 0,
      sampleSize: 0,
    };
  }
  const breadthUp = fullMomentums.filter((value) => value > 0.02).length / sampleSize;
  const breadthDown = fullMomentums.filter((value) => value < -0.02).length / sampleSize;
  const medianMomentum = median(fullMomentums);
  const medianRecentMomentum = median(recentMomentums);

  let regime: MarketRegime = "neutral";
  if (sampleSize >= MIN_REGIME_SAMPLE_SIZE) {
    if (breadthUp >= 0.62 && medianMomentum >= 0.12 && medianRecentMomentum >= 0.06) {
      regime = "expansion";
    } else if (breadthDown >= 0.5 && medianMomentum <= -0.03) {
      regime = "contraction";
    } else {
      regime = "mean_reverting";
    }
  }

  return {
    regime,
    breadthUp: round(breadthUp, 4),
    breadthDown: round(breadthDown, 4),
    medianMomentum: round(medianMomentum, 4),
    medianRecentMomentum: round(medianRecentMomentum, 4),
    sampleSize,
  };
}

type SourcePriceObservation = {
  sourceId: string;
  latestPrice: number;
  priorPrice: number | null;
  historyHours: number;
};

type SourceDisagreementProfile = {
  observations: SourcePriceObservation[];
  fallbackPrice: number;
};

type AssetLiquidityProfile = {
  liquidityAcceptable: 0 | 1;
  liquidityProxy: number;
  latestQuantity: number;
  averageQuantity: number;
  relativeLiquidity: number;
};

type SourceDisagreementClassification = "opportunity" | "risk" | "single_source" | "neutral";

type RelativeStrengthBenchmarks = {
  primary: MarketAssetSummary | undefined;
  divine: MarketAssetSummary | undefined;
  chaos: MarketAssetSummary | undefined;
  exalted: MarketAssetSummary | undefined;
};

export type QuantSignal = {
  id: string;
  assetKey: string;
  assetName: string;
  category: string;
  family: QuantSignalFamily;
  label: QuantSignalLabel;
  score: number;
  confidence: number;
  generatedAt: string;
  horizon: "short" | "medium" | "season";
  metrics: Record<string, number | string | null>;
  reasons: string[];
};

export type QuantSignalReport = {
  generatedAt: string;
  league: string;
  realm: string;
  signals: QuantSignal[];
  byLabel: Record<QuantSignalLabel, number>;
  byFamily: Record<QuantSignalFamily, number>;
  notes: string[];
};

export type QuantSignalReportOptions = {
  top?: number;
  category?: string;
  label?: QuantSignalLabel;
  assetLimit?: number;
};

export const QUANT_SIGNAL_FAMILIES: QuantSignalFamily[] = [
  "trend_momentum",
  "mean_reversion",
  "volume_expansion",
  "relative_strength",
  "volatility_breakout",
  "season_phase",
  "cross_source_disagreement",
];

export const QUANT_SIGNAL_LABELS: QuantSignalLabel[] = [
  "Watch",
  "Accumulate Candidate",
  "Avoid / Distribution Risk",
  "Experimental",
];

const QUANT_SIGNAL_LABEL_ALIASES: Record<string, QuantSignalLabel> = {
  watch: "Watch",
  accumulate: "Accumulate Candidate",
  accumulate_candidate: "Accumulate Candidate",
  "accumulate-candidate": "Accumulate Candidate",
  avoid: "Avoid / Distribution Risk",
  distribution_risk: "Avoid / Distribution Risk",
  "distribution-risk": "Avoid / Distribution Risk",
  avoid_distribution_risk: "Avoid / Distribution Risk",
  "avoid-distribution-risk": "Avoid / Distribution Risk",
  experimental: "Experimental",
};

export function parseQuantSignalLabel(value: string | null | undefined): QuantSignalLabel | undefined {
  const normalized = value?.trim();
  if (!normalized) {
    return undefined;
  }
  const exact = QUANT_SIGNAL_LABELS.find((label) => label === normalized);
  if (exact) {
    return exact;
  }
  return QUANT_SIGNAL_LABEL_ALIASES[normalized.toLowerCase()];
}

function stddev(values: number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const mean = average(values);
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
}

function rangeWidth(values: number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const avg = average(values);
  return avg > 0 ? (Math.max(...values) - Math.min(...values)) / avg : 0;
}

function historicalPercentile(values: number[], current: number): number {
  if (values.length === 0) {
    return 0.5;
  }
  const lower = values.filter((value) => value < current).length;
  const equal = values.filter((value) => value === current).length;
  return clamp((lower + equal * 0.5) / values.length, 0, 1);
}

function trailingDirectionalRun(values: number[], direction: "up" | "down"): number {
  let run = 0;
  for (let index = values.length - 1; index > 0; index -= 1) {
    const moved = direction === "up"
      ? values[index] > values[index - 1]
      : values[index] < values[index - 1];
    if (!moved) {
      break;
    }
    run += 1;
  }
  return run;
}

function priceHistory(asset: MarketAssetSummary): MarketAssetSummary["history"] {
  const values = asset.history.filter((point) => Number.isFinite(point.priceEx) && point.priceEx > 0);
  return values.length ? values : [{ time: asset.latestCapturedAt, priceEx: asset.priceEx }];
}

function sortedPriceHistory(asset: MarketAssetSummary): MarketAssetSummary["history"] {
  const values = priceHistory(asset);
  if (values.length <= 1) {
    return values;
  }
  const timed = values.map((point) => ({ point, ms: Date.parse(point.time) }));
  let sorted = true;
  for (let i = 1; i < timed.length; i += 1) {
    if (timed[i].ms < timed[i - 1].ms) {
      sorted = false;
      break;
    }
  }
  if (sorted) {
    return values;
  }
  timed.sort((a, b) => a.ms - b.ms);
  return timed.map((entry) => entry.point);
}

function prices(asset: MarketAssetSummary): number[] {
  return priceHistory(asset).map((point) => point.priceEx);
}

function momentumForAsset(asset: MarketAssetSummary | undefined): number | null {
  if (!asset) {
    return null;
  }
  const series = prices(asset);
  return pctChange(series[series.length - 1], series[0]);
}

function quantities(asset: MarketAssetSummary): number[] {
  return asset.history
    .map((point) => point.quantity ?? 0)
    .filter((value) => Number.isFinite(value) && value > 0);
}

function assetLiquidityProfile(asset: MarketAssetSummary, price: number): AssetLiquidityProfile {
  const qty = quantities(asset);
  const latestQuantity = qty[qty.length - 1] ?? asset.supply ?? 0;
  const averageQuantity = qty.length ? average(qty) : latestQuantity;
  const relativeLiquidity = averageQuantity > 0 ? latestQuantity / averageQuantity : 0;
  const liquidityProxy = Math.max(asset.volume24h ?? 0, latestQuantity * price, (asset.supply ?? 0) * price);
  const liquidityAcceptable = asset.confidence >= 0.4
    && liquidityProxy > 0
    && (relativeLiquidity >= 0.35 || latestQuantity >= 10)
    ? 1
    : 0;
  return {
    liquidityAcceptable,
    liquidityProxy,
    latestQuantity,
    averageQuantity,
    relativeLiquidity,
  };
}

function normalizedText(...values: string[]): string {
  return values.join(" ").toLowerCase();
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function findAssetByName(assets: MarketAssetSummary[], assetName: string): MarketAssetSummary | undefined {
  const normalized = normalizeName(assetName);
  return assets.find((asset) => normalizeName(asset.assetName) === normalized);
}

function relativeStrengthBenchmarks(assets: MarketAssetSummary[]): RelativeStrengthBenchmarks {
  const divine = findAssetByName(assets, "Divine Orb");
  const chaos = findAssetByName(assets, "Chaos Orb");
  const exalted = findAssetByName(assets, "Exalted Orb");
  return {
    primary: divine ?? chaos ?? exalted,
    divine,
    chaos,
    exalted,
  };
}

function sourceComparisonKey(assetName: string, category: string): string {
  return `${normalizeName(assetName)}:${category}`;
}

function snapshotPriceObservation(snapshot: MarketState["snapshots"][number]): SourcePriceObservation {
  const capturedAt = Date.parse(snapshot.capturedAt);
  const validHistory: { priceEx: number; ms: number }[] = [];
  let ordered = true;
  let lastMs = -Infinity;
  for (const point of snapshot.history ?? []) {
    if (Number.isFinite(point.priceEx) && point.priceEx > 0) {
      const ms = Date.parse(point.time);
      if (ms < lastMs) {
        ordered = false;
      }
      lastMs = ms;
      validHistory.push({ priceEx: point.priceEx, ms });
    }
  }
  if (!ordered) {
    validHistory.sort((a, b) => a.ms - b.ms);
  }
  let priorPrice: number | null = null;
  for (const entry of validHistory) {
    if (Number.isFinite(entry.ms) && (!Number.isFinite(capturedAt) || entry.ms < capturedAt)) {
      priorPrice = entry.priceEx;
      break;
    }
  }
  const start = validHistory[0]?.ms ?? Number.NaN;
  const historyHours = validHistory.length === 0 ? 0
    : !Number.isFinite(start) || !Number.isFinite(capturedAt) ? Math.max(0, validHistory.length - 1)
    : Math.max(0, (capturedAt - start) / (60 * 60 * 1000));
  return { sourceId: snapshot.sourceId, latestPrice: snapshot.priceEx, priorPrice, historyHours };
}

function buildSourcePriceIndex(state: MarketState): Map<string, SourcePriceObservation[]> {
  const index = new Map<string, SourcePriceObservation[]>();
  for (const snapshot of state.snapshots) {
    if (!Number.isFinite(snapshot.priceEx) || snapshot.priceEx <= 0) {
      continue;
    }
    const key = sourceComparisonKey(snapshot.assetName, snapshot.category);
    const observations = index.get(key) ?? [];
    observations.push(snapshotPriceObservation(snapshot));
    index.set(key, observations);
  }
  return index;
}

function sourceProfileForAsset(
  asset: MarketAssetSummary,
  sourcePriceIndex: Map<string, SourcePriceObservation[]>,
): SourceDisagreementProfile {
  return {
    observations: sourcePriceIndex.get(sourceComparisonKey(asset.assetName, asset.category)) ?? [],
    fallbackPrice: asset.priceEx,
  };
}

function elapsedHours(points: MarketAssetSummary["history"]): number {
  if (points.length < 2) {
    return 0;
  }
  const start = Date.parse(points[0].time);
  const end = Date.parse(points[points.length - 1].time);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return Math.max(0, points.length - 1);
  }
  return Math.max(0, (end - start) / (60 * 60 * 1000));
}

function observedMarketAgeHours(state: MarketState): number {
  const latest = Date.parse(state.refreshedAt);
  if (!Number.isFinite(latest)) {
    return 0;
  }
  const observedTimes = state.snapshots.flatMap((snapshot) => [
    snapshot.capturedAt,
    ...(snapshot.history ?? []).map((point) => point.time),
  ]);
  const earliest = observedTimes
    .map((time) => Date.parse(time))
    .filter((time) => Number.isFinite(time))
    .reduce((min, time) => Math.min(min, time), latest);
  return Math.max(0, (latest - earliest) / (60 * 60 * 1000));
}

function seasonPhaseFromAge(ageHours: number): SeasonPhase {
  if (ageHours < 72) {
    return "early";
  }
  if (ageHours < 24 * 21) {
    return "mid";
  }
  return "late";
}

function seasonDemandDriver(asset: MarketAssetSummary): string | null {
  const text = normalizedText(asset.category, asset.assetId, asset.assetName);
  if (/\b(omen|omens|ritual)\b/.test(text)) {
    return "omen_ritual";
  }
  if (/\b(rune|runes)\b/.test(text)) {
    return "rune";
  }
  if (/\b(essence|essences|perfect)\b/.test(text)) {
    return "essence_or_perfect_currency";
  }
  if (/\b(currency|exalted|divine|chaos|vaal)\b/.test(text)) {
    return "base_currency";
  }
  if (/\b(fragment|fragments|breach)\b/.test(text)) {
    return "fragment_or_breach";
  }
  if (/\b(catalyst|catalysts|delirium)\b/.test(text)) {
    return "catalyst_or_delirium";
  }
  if (/\b(gem|gems|uncut|lineage)\b/.test(text)) {
    return "gem_demand";
  }
  if (/\b(unique|accessory|weapon|armou?r|flask|jewel)\b/.test(text) && asset.priceEx >= 100) {
    return "high_end_unique";
  }
  return null;
}

function seasonPhaseBias(demandDriver: string | null, seasonPhase: SeasonPhase): number {
  if (!demandDriver) {
    return 0;
  }
  const biases: Record<SeasonPhase, Record<string, number>> = {
    early: {
      base_currency: 0.1,
      gem_demand: 0.08,
      rune: 0.06,
      essence_or_perfect_currency: 0.04,
      omen_ritual: 0.03,
      fragment_or_breach: 0.02,
      catalyst_or_delirium: 0.01,
      high_end_unique: -0.02,
    },
    mid: {
      essence_or_perfect_currency: 0.1,
      rune: 0.08,
      catalyst_or_delirium: 0.07,
      fragment_or_breach: 0.06,
      omen_ritual: 0.05,
      gem_demand: 0.04,
      high_end_unique: 0.03,
      base_currency: 0.02,
    },
    late: {
      high_end_unique: 0.12,
      omen_ritual: 0.1,
      essence_or_perfect_currency: 0.08,
      catalyst_or_delirium: 0.07,
      fragment_or_breach: 0.06,
      rune: 0.03,
      gem_demand: 0.02,
      base_currency: -0.02,
    },
  };
  return biases[seasonPhase][demandDriver] ?? 0;
}

function signalId(asset: MarketAssetSummary, family: QuantSignalFamily): string {
  return `${family}:${asset.assetKey}`.toLowerCase().replace(/[^a-z0-9:]+/g, "-");
}

function baseSignal(
  asset: MarketAssetSummary,
  family: QuantSignalFamily,
  label: QuantSignalLabel,
  score: number,
  confidence: number,
  generatedAt: string,
  horizon: QuantSignal["horizon"],
  metrics: QuantSignal["metrics"],
  reasons: string[],
): QuantSignal {
  return {
    id: signalId(asset, family),
    assetKey: asset.assetKey,
    assetName: asset.assetName,
    category: asset.category,
    family,
    label,
    score: Math.round(clamp(score, 0, 100)),
    confidence: round(clamp(confidence, 0, 1), 3),
    generatedAt,
    horizon,
    metrics,
    reasons,
  };
}

function windowedMomentum(points: MarketAssetSummary["history"], windowHours: number): {
  momentum: number;
  observedHours: number;
} {
  if (points.length < 2) {
    return { momentum: 0, observedHours: 0 };
  }
  const latest = points[points.length - 1];
  const latestTime = Date.parse(latest.time);
  if (!Number.isFinite(latestTime)) {
    const first = points[0];
    return {
      momentum: pctChange(latest.priceEx, first.priceEx),
      observedHours: Math.max(0, points.length - 1),
    };
  }
  const targetTime = latestTime - windowHours * 60 * 60 * 1000;
  const prior = [...points].reverse().find((point) => {
    const time = Date.parse(point.time);
    return Number.isFinite(time) && time <= targetTime;
  }) ?? points[0];
  const priorTime = Date.parse(prior.time);
  return {
    momentum: pctChange(latest.priceEx, prior.priceEx),
    observedHours: Number.isFinite(priorTime) ? Math.max(0, (latestTime - priorTime) / (60 * 60 * 1000)) : Math.max(0, points.length - 1),
  };
}

function trendSignal(asset: MarketAssetSummary, generatedAt: string, regimeContext: MarketRegimeContext): QuantSignal {
  const history = sortedPriceHistory(asset);
  const series = history.map((point) => point.priceEx);
  const current = series[series.length - 1];
  const first = series[0];
  const priorSeries = series.slice(0, -1);
  const hourlyWindow = windowedMomentum(history, 24);
  const dailyWindow = windowedMomentum(history, 24 * 7);
  const priorHigh = priorSeries.length ? Math.max(...priorSeries) : current;
  const momentum = pctChange(current, first);
  const shortAverage = average(series.slice(-3));
  const priorShortAverage = average(series.length >= 4 ? series.slice(-4, -1) : priorSeries);
  const longAverage = average(series);
  const maSpread = pctChange(shortAverage, longAverage);
  const shortAverageSlope = pctChange(shortAverage, priorShortAverage);
  const breakoutAboveRecentHigh = current > priorHigh ? 1 : 0;
  const breakoutPct = breakoutAboveRecentHigh ? pctChange(current, priorHigh) : 0;
  const higherCloseRun = trailingDirectionalRun(series, "up");
  const lowerCloseRun = trailingDirectionalRun(series, "down");
  const liquidity = assetLiquidityProfile(asset, current);
  const regime = regimeContext.regime;

  let score = 50
    + momentum * 180
    + hourlyWindow.momentum * 60
    + dailyWindow.momentum * 40
    + maSpread * 120
    + shortAverageSlope * 80
    + breakoutAboveRecentHigh * 8
    + Math.min(higherCloseRun, 5) * 2
    - Math.min(lowerCloseRun, 5) * 2
    + asset.confidence * 10;

  let label: QuantSignalLabel = momentum > 0.12 && maSpread > 0.03
    ? "Accumulate Candidate"
    : momentum < -0.1
      ? "Avoid / Distribution Risk"
      : "Watch";
  let regimeNote = "Market regime is neutral; baseline trend thresholds apply.";

  if (regime === "expansion") {
    if (momentum > 0.08 && lowerCloseRun === 0 && shortAverageSlope > 0) {
      score += 10;
    }
    if (label === "Accumulate Candidate" && (!liquidity.liquidityAcceptable || lowerCloseRun > 0 || shortAverageSlope <= 0 || asset.confidence < 0.5)) {
      label = "Watch";
      score -= 8;
    } else if (label === "Avoid / Distribution Risk" && !(momentum < -0.18 && lowerCloseRun >= 2)) {
      label = "Watch";
    }
    regimeNote = "Expansion regime favors liquid trend continuation with rising short average.";
  } else if (regime === "mean_reverting" || regime === "contraction") {
    if (momentum > 0.35 && maSpread > 0.06) {
      // Across 94-104d league histories, sharp 7d pumps in non-expansion markets strongly mean-revert.
      label = "Avoid / Distribution Risk";
      score = Math.min(88, 60 + momentum * 30);
    } else if (momentum > 0.12) {
      score -= 18;
      const freshLiquidBreakout = momentum <= 0.28
        && maSpread > 0.03
        && breakoutAboveRecentHigh === 1
        && higherCloseRun >= 2
        && liquidity.liquidityAcceptable === 1
        && asset.confidence >= 0.75;
      label = freshLiquidBreakout ? "Watch" : "Experimental";
    } else if (momentum < -0.1) {
      // Oversold pullback in mean-reverting/contracting market: let mean_reversion own the long signal.
      label = "Experimental";
    } else if (label === "Watch") {
      label = "Experimental";
    }
    regimeNote = `Regime (${regime}) dampens late trend chasing and flags parabolic 7d pumps as distribution risk.`;
  }

  return baseSignal(asset, "trend_momentum", label, score, asset.confidence, generatedAt, "medium", {
    momentum,
    nHourTrendWindowHours: 24,
    nHourMomentum: hourlyWindow.momentum,
    nHourObservedHours: hourlyWindow.observedHours,
    nDayTrendWindowDays: 7,
    nDayMomentum: dailyWindow.momentum,
    nDayObservedHours: dailyWindow.observedHours,
    shortAverage,
    priorShortAverage,
    shortAverageSlope,
    longAverage,
    maSpread,
    priorHigh,
    breakoutAboveRecentHigh,
    breakoutPct,
    higherCloseRun,
    lowerCloseRun,
    marketRegime: regime,
  }, [
    `Price moved ${round(momentum * 100, 2)}% across available history.`,
    `24h trend is ${round(hourlyWindow.momentum * 100, 2)}% across ${round(hourlyWindow.observedHours, 1)} observed hour(s).`,
    `7d trend is ${round(dailyWindow.momentum * 100, 2)}% across ${round(dailyWindow.observedHours, 1)} observed hour(s).`,
    `Short average is ${round(maSpread * 100, 2)}% versus the full-window average.`,
    breakoutAboveRecentHigh
      ? `Recent-high breakout is ${round(breakoutPct * 100, 2)}% above the prior high.`
      : "No recent-high breakout is visible yet.",
    `Trailing close run is ${higherCloseRun} higher and ${lowerCloseRun} lower window(s).`,
    regimeNote,
  ]);
}

function meanReversionSignal(asset: MarketAssetSummary, generatedAt: string, regimeContext: MarketRegimeContext): QuantSignal {
  const series = prices(asset);
  const current = series[series.length - 1];
  const priorSeries = series.slice(0, -1);
  const mean = average(series);
  const deviation = stddev(series);
  const zScore = deviation > 0 ? (current - mean) / deviation : 0;
  const distanceFromMovingAverage = pctChange(current, mean);
  const percentile = historicalPercentile(priorSeries.length ? priorSeries : series, current);
  const liquidity = assetLiquidityProfile(asset, current);
  const lowPriceSignal = zScore < -1.15 || percentile <= 0.2 ? 1 : 0;
  const regime = regimeContext.regime;

  let score = 50
    - zScore * 18
    + (0.35 - percentile) * 40
    + (liquidity.liquidityAcceptable ? asset.confidence * 8 : -12);
  let label: QuantSignalLabel = lowPriceSignal && liquidity.liquidityAcceptable
    ? "Accumulate Candidate"
    : zScore > 1.4 && percentile >= 0.8 ? "Avoid / Distribution Risk" : "Watch";
  let regimeNote = "Market regime is neutral; baseline mean-reversion thresholds apply.";

  if (regime === "expansion") {
    if (lowPriceSignal && liquidity.liquidityAcceptable && zScore <= -1.35 && asset.confidence >= 0.6) {
      label = "Watch";
    } else if (lowPriceSignal) {
      score -= 12;
      label = "Experimental";
    } else if (label === "Avoid / Distribution Risk" && !(zScore > 1.8 && percentile >= 0.88)) {
      label = "Watch";
    } else if (label === "Watch") {
      label = "Experimental";
    }
    regimeNote = "Expansion regime keeps only deep liquid dips as Watch to avoid obsolete falling items.";
  } else if (regime === "mean_reverting" || regime === "contraction") {
    if (lowPriceSignal && liquidity.liquidityAcceptable) {
      score += 18;
      label = asset.confidence >= 0.5 ? "Accumulate Candidate" : "Watch";
    } else if (zScore <= -0.75 && percentile <= 0.3 && liquidity.liquidityAcceptable && asset.confidence >= 0.5) {
      score += 12;
      label = "Watch";
    } else if (zScore >= 1.15 && percentile >= 0.78) {
      score += 14;
      label = "Avoid / Distribution Risk";
    } else {
      label = "Experimental";
    }
    regimeNote = `Regime (${regime}) prioritizes liquid oversold mean-reversion setups and overbought fades.`;
  }

  return baseSignal(asset, "mean_reversion", label, score, asset.confidence, generatedAt, "medium", {
    zScore,
    mean,
    deviation,
    current,
    distanceFromMovingAverage,
    historicalPercentile: percentile,
    lowPriceSignal,
    liquidityAcceptable: liquidity.liquidityAcceptable,
    liquidityProxy: liquidity.liquidityProxy,
    latestQuantity: liquidity.latestQuantity,
    averageQuantity: liquidity.averageQuantity,
    relativeLiquidity: liquidity.relativeLiquidity,
    marketRegime: regime,
  }, [
    `Current price is ${round(zScore, 2)} standard deviations from the available mean.`,
    `Historical percentile is ${round(percentile * 100, 1)}% with distance from average at ${round(distanceFromMovingAverage * 100, 2)}%.`,
    liquidity.liquidityAcceptable
      ? `Liquidity gate is acceptable with relative liquidity ${round(liquidity.relativeLiquidity * 100, 1)}%.`
      : "Liquidity gate rejected the low-price setup.",
    regimeNote,
  ]);
}

function volumeExpansionSignal(asset: MarketAssetSummary, generatedAt: string, regimeContext: MarketRegimeContext): QuantSignal {
  const series = prices(asset);
  const qty = quantities(asset);
  const priceMomentum = pctChange(series[series.length - 1], series[0]);
  const latestPriceMove = series.length >= 2 ? pctChange(series[series.length - 1], series[series.length - 2]) : 0;
  const latestQuantity = qty[qty.length - 1] ?? asset.supply ?? 0;
  const avgQuantity = qty.length ? average(qty) : latestQuantity;
  const priorAvgQuantity = qty.length >= 2 ? average(qty.slice(0, -1)) : avgQuantity;
  const volumeExpansion = avgQuantity > 0 ? (latestQuantity - avgQuantity) / avgQuantity : 0;
  const relativeVolume = priorAvgQuantity > 0 ? latestQuantity / priorAvgQuantity : 1;
  const priceIncreaseWithVolumeExpansion = volumeExpansion > 0.18 && priceMomentum > 0.02 ? 1 : 0;
  const stablePriceVolumeSpike = volumeExpansion > 0.35 && Math.abs(latestPriceMove) <= 0.02 ? 1 : 0;
  const volumeCollapseWarning = volumeExpansion < -0.35 || relativeVolume < 0.5 ? 1 : 0;
  const lowVolumeNoise = latestQuantity < 10 || avgQuantity < 10 || (asset.confidence < 0.35 && Math.abs(priceMomentum) > 0.05) ? 1 : 0;
  const regime = regimeContext.regime;

  let score = 45
    + volumeExpansion * 70
    + Math.max(0, priceMomentum) * 90
    + priceIncreaseWithVolumeExpansion * 8
    + stablePriceVolumeSpike * 6
    - volumeCollapseWarning * 18
    - lowVolumeNoise * 20;
  let label: QuantSignalLabel = volumeCollapseWarning
    ? "Avoid / Distribution Risk"
    : lowVolumeNoise ? "Experimental" : priceIncreaseWithVolumeExpansion || stablePriceVolumeSpike ? "Watch" : "Experimental";

  if (regime === "expansion" && !volumeCollapseWarning && !lowVolumeNoise) {
    if (priceIncreaseWithVolumeExpansion && asset.confidence >= 0.6) {
      score += 12;
      if (volumeExpansion > 0.3 && priceMomentum > 0.05 && asset.confidence >= 0.65) {
        label = "Accumulate Candidate";
      }
    } else if (stablePriceVolumeSpike && asset.confidence >= 0.6) {
      score += 8;
    }
  } else if (regime === "mean_reverting" && !volumeCollapseWarning && !lowVolumeNoise) {
    if (priceIncreaseWithVolumeExpansion && asset.confidence >= 0.65) {
      score += 8;
    }
  } else if (regime === "contraction" && !volumeCollapseWarning && !lowVolumeNoise) {
    // In a contracting market, quantity surges frequently reflect supply dumping rather than demand.
    score -= 10;
    if (label === "Watch" && !(priceIncreaseWithVolumeExpansion && priceMomentum > 0.08 && asset.confidence >= 0.72)) {
      label = "Experimental";
    }
  }

  return baseSignal(asset, "volume_expansion", label, score, asset.confidence, generatedAt, "short", {
    priceMomentum,
    latestPriceMove,
    latestQuantity,
    averageQuantity: avgQuantity,
    priorAverageQuantity: priorAvgQuantity,
    volumeExpansion,
    relativeVolume,
    priceIncreaseWithVolumeExpansion,
    stablePriceVolumeSpike,
    volumeCollapseWarning,
    lowVolumeNoise,
    marketRegime: regime,
  }, [
    `Latest quantity proxy is ${round(volumeExpansion * 100, 2)}% versus its available average.`,
    priceIncreaseWithVolumeExpansion ? "Price increase is confirmed by volume expansion." : "No confirmed price-and-volume expansion yet.",
    stablePriceVolumeSpike ? "Volume spike is occurring while price remains stable." : "No stable-price volume spike is visible.",
    volumeCollapseWarning ? "Volume collapse warning is active." : "No volume collapse warning is active.",
    lowVolumeNoise ? "Low-volume noise guard is active." : "Volume signal has enough quantity context for this fixture window.",
  ]);
}

function relativeStrengthMetric(assetMomentum: number, benchmark: MarketAssetSummary | undefined): {
  benchmarkMomentum: number | null;
  relativeStrength: number | null;
} {
  const benchmarkMomentum = momentumForAsset(benchmark);
  return {
    benchmarkMomentum,
    relativeStrength: typeof benchmarkMomentum === "number" ? assetMomentum - benchmarkMomentum : null,
  };
}

function relativeStrengthLensText(label: string, value: number | null): string {
  return `${label} ${typeof value === "number" ? `${round(value * 100, 2)}pp` : "unavailable"}`;
}

function relativeStrengthSignal(
  asset: MarketAssetSummary,
  benchmarks: RelativeStrengthBenchmarks,
  generatedAt: string,
  regimeContext: MarketRegimeContext,
): QuantSignal {
  const series = prices(asset);
  const assetMomentum = pctChange(series[series.length - 1], series[0]);
  const primaryMomentum = momentumForAsset(benchmarks.primary);
  const relativeStrength = typeof primaryMomentum === "number" ? assetMomentum - primaryMomentum : assetMomentum;
  const divine = relativeStrengthMetric(assetMomentum, benchmarks.divine);
  const chaos = relativeStrengthMetric(assetMomentum, benchmarks.chaos);
  const exalted = relativeStrengthMetric(assetMomentum, benchmarks.exalted);
  const purchasingPowerRelativeStrength =
    divine.relativeStrength ?? chaos.relativeStrength ?? exalted.relativeStrength ?? relativeStrength;
  const availableBaseCurrencyBenchmarks = [benchmarks.divine, benchmarks.chaos, benchmarks.exalted]
    .filter(Boolean).length;
  const regime = regimeContext.regime;

  let score = 50 + purchasingPowerRelativeStrength * 170 + asset.confidence * 8;
  let label: QuantSignalLabel = purchasingPowerRelativeStrength > 0.1
    ? "Watch"
    : purchasingPowerRelativeStrength < -0.16 ? "Avoid / Distribution Risk" : "Experimental";

  if (regime === "expansion") {
    if (purchasingPowerRelativeStrength > 0.2 && assetMomentum > 0.15 && asset.confidence >= 0.65) {
      score += 10;
      label = "Accumulate Candidate";
    } else if (purchasingPowerRelativeStrength > 0.1 && asset.confidence >= 0.55) {
      score += 6;
    } else if (label === "Avoid / Distribution Risk" && purchasingPowerRelativeStrength > -0.3) {
      label = "Experimental";
    }
  } else if (regime === "mean_reverting" || regime === "contraction") {
    if (purchasingPowerRelativeStrength > 0.5 && assetMomentum > 0.35) {
      label = "Avoid / Distribution Risk";
      score = Math.min(score, 66);
    } else if (purchasingPowerRelativeStrength > 0.1) {
      score -= 14;
      label = "Experimental";
    }
  }

  return baseSignal(asset, "relative_strength", label, score, asset.confidence, generatedAt, "medium", {
    assetMomentum,
    nominalExaltedMomentum: assetMomentum,
    benchmarkAsset: benchmarks.primary?.assetName ?? "none",
    benchmarkMomentum: primaryMomentum ?? 0,
    relativeStrength,
    purchasingPowerRelativeStrength,
    divineMomentum: divine.benchmarkMomentum,
    chaosMomentum: chaos.benchmarkMomentum,
    exaltedMomentum: exalted.benchmarkMomentum,
    relativeStrengthVsDivine: divine.relativeStrength,
    relativeStrengthVsChaos: chaos.relativeStrength,
    relativeStrengthVsExalted: exalted.relativeStrength,
    availableBaseCurrencyBenchmarks,
    marketRegime: regime,
  }, [
    `Relative strength is ${round(relativeStrength * 100, 2)} percentage points versus ${benchmarks.primary?.assetName ?? "the benchmark"}.`,
    `Base-currency lenses: ${relativeStrengthLensText("Divine", divine.relativeStrength)}, ${relativeStrengthLensText("Chaos", chaos.relativeStrength)}, ${relativeStrengthLensText("Exalted", exalted.relativeStrength)}.`,
    "This distinguishes nominal Exalted moves from purchasing-power movement.",
  ]);
}

function trailingCompressionRun(returns: number[], moveThreshold: number): number {
  let run = 0;
  for (let index = returns.length - 1; index >= 0; index -= 1) {
    if (Math.abs(returns[index]) > moveThreshold) {
      break;
    }
    run += 1;
  }
  return run;
}

function volatilitySignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const history = priceHistory(asset);
  const series = history.map((point) => point.priceEx);
  const returns = series.slice(1).map((value, index) => pctChange(value, series[index]));
  const priorReturns = returns.slice(0, -1);
  const volatility = stddev(returns);
  const priorVolatility = stddev(priorReturns);
  const latestMove = returns[returns.length - 1] ?? 0;
  const priorSeries = series.slice(0, -1);
  const fullRangeWidth = rangeWidth(series);
  const priorRangeWidth = rangeWidth(priorSeries);
  const compressionRun = trailingCompressionRun(priorReturns, 0.012);
  const compressionPersistence = priorReturns.length > 0 ? compressionRun / priorReturns.length : 0;
  const rangeCompression = fullRangeWidth > 0 ? clamp(1 - priorRangeWidth / fullRangeWidth, 0, 1) : 0;
  const compression = priorReturns.length >= 3 && priorVolatility < 0.025 && (compressionRun >= 3 || priorRangeWidth < 0.025) ? 1 : 0;
  const breakout = compression && Math.abs(latestMove) > 0.04 ? 1 : 0;
  const highVolatilityRisk = volatility > 0.16 ? clamp((volatility - 0.16) / 0.2, 0, 1) : 0;
  const priorEndIndex = Math.max(0, history.length - 2);
  const compressionStartIndex = Math.max(0, priorEndIndex - compressionRun);
  const compressionWindowHours = elapsedHours(history.slice(compressionStartIndex, priorEndIndex + 1));
  const breakoutDirection = breakout ? latestMove > 0 ? "up" : "down" : "none";
  const score = breakout
    ? 72 + Math.min(Math.abs(latestMove), 0.2) * 100 + compressionPersistence * 8 + rangeCompression * 6 - highVolatilityRisk * 15
    : compression
      ? 58 + compressionPersistence * 12 + rangeCompression * 8 + asset.confidence * 4
      : Math.max(20, 70 - volatility * 350 - highVolatilityRisk * 20);
  const label: QuantSignalLabel = highVolatilityRisk > 0.35 && !breakout
    ? "Avoid / Distribution Risk"
    : breakout
      ? "Watch"
      : "Experimental";
  return baseSignal(asset, "volatility_breakout", label, score, asset.confidence, generatedAt, "short", {
    volatility,
    priorVolatility,
    latestMove,
    compression,
    breakout,
    compressionRun,
    compressionPersistence,
    compressionWindowHours: round(compressionWindowHours, 2),
    priorRangeWidth,
    fullRangeWidth,
    rangeCompression,
    breakoutDirection,
    highVolatilityRisk,
  }, [
    `Available return volatility is ${round(volatility * 100, 2)}%.`,
    compression
      ? `Compression persisted for ${compressionRun} return windows across about ${round(compressionWindowHours, 1)} hours.`
      : "No durable compression window is visible in available history.",
    highVolatilityRisk > 0
      ? `High-volatility risk penalty is ${round(highVolatilityRisk * 100, 2)}%.`
      : breakout
        ? `Breakout after compression is ${breakoutDirection}.`
        : "Volatility signal is exploratory until more history exists.",
  ]);
}

function seasonPhaseSignal(
  asset: MarketAssetSummary,
  state: MarketState,
  benchmark: MarketAssetSummary | undefined,
  observedAgeHours: number,
  regimeContext: MarketRegimeContext,
): QuantSignal {
  const category = asset.category.toLowerCase();
  const demandDriver = seasonDemandDriver(asset);
  const isSeasonSensitive = demandDriver !== null;
  const seasonPhase = seasonPhaseFromAge(observedAgeHours);
  const phaseBias = seasonPhaseBias(demandDriver, seasonPhase);
  const series = prices(asset);
  const momentum = pctChange(series[series.length - 1], series[0]);
  const benchmarkSeries = benchmark ? prices(benchmark) : [1, 1];
  const baseCurrencyMomentum = pctChange(benchmarkSeries[benchmarkSeries.length - 1], benchmarkSeries[0]);
  const purchasingPowerMomentum = momentum - baseCurrencyMomentum;
  const regime = regimeContext.regime;

  let score = isSeasonSensitive
    ? 54 + momentum * 55 + purchasingPowerMomentum * 70 + phaseBias * 100 + asset.confidence * 8
    : 44 + purchasingPowerMomentum * 35 + asset.confidence * 5;
  let label: QuantSignalLabel = purchasingPowerMomentum < -0.18
    ? "Avoid / Distribution Risk"
    : isSeasonSensitive && purchasingPowerMomentum > 0.16 && phaseBias >= 0.05 && asset.confidence > 0.45
      ? "Accumulate Candidate"
      : isSeasonSensitive && purchasingPowerMomentum > 0.03
        ? "Watch"
        : "Experimental";

  if (regime === "expansion") {
    if (isSeasonSensitive && purchasingPowerMomentum > 0.08 && purchasingPowerMomentum <= 0.45) {
      score += 6;
    } else if (purchasingPowerMomentum > 0.55) {
      // Avoid chasing vertical spikes even during expansion.
      label = "Experimental";
      score -= 12;
    }
    if (label === "Avoid / Distribution Risk" && purchasingPowerMomentum > -0.3) {
      label = "Experimental";
    }
  } else if (regime === "mean_reverting" || regime === "contraction") {
    // Across 94-104d mature histories, chasing season_phase positive momentum severely underperforms.
    score -= 18;
    if (purchasingPowerMomentum > 0.45 && momentum > 0.35) {
      label = "Avoid / Distribution Risk";
    } else if (label === "Accumulate Candidate" || label === "Watch") {
      label = "Experimental";
    }
  }

  return baseSignal(asset, "season_phase", label, score, asset.confidence, state.refreshedAt, "season", {
    category,
    demandDriver: demandDriver ?? "none",
    seasonSensitive: isSeasonSensitive ? 1 : 0,
    seasonPhase,
    observedAgeHours: round(observedAgeHours, 2),
    phaseBias,
    momentum,
    baseCurrencyBenchmark: benchmark?.assetName ?? "none",
    baseCurrencyMomentum,
    purchasingPowerMomentum,
    marketRegime: regime,
  }, [
    demandDriver ? `Season demand driver: ${demandDriver.replace(/_/g, " ")} during observed ${seasonPhase} league context.` : "Category has no strong season-phase rule yet.",
    `Purchasing-power momentum is ${round(purchasingPowerMomentum * 100, 2)} percentage points versus ${benchmark?.assetName ?? "the base-currency benchmark"}.`,
    `Observed market history spans ${round(observedAgeHours, 1)} hours; full league phase confidence improves once Postgres history is configured.`,
  ]);
}

function sourceDisagreement(prices: number[]): { min: number; max: number; disagreement: number } {
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const midpoint = (min + max) / 2;
  return {
    min,
    max,
    disagreement: midpoint > 0 && prices.length > 1 ? (max - min) / midpoint : 0,
  };
}

function sourceDisagreementClassification(
  sourcePriceCount: number,
  disagreement: number,
  disagreementChange: number,
  persistentDisagreement: number,
  liquidityAcceptable: number,
): SourceDisagreementClassification {
  if (sourcePriceCount < 2) {
    return "single_source";
  }
  if (disagreement <= 0.08) {
    return "neutral";
  }
  if (
    persistentDisagreement
    && liquidityAcceptable
    && !(disagreement > 0.24 && disagreementChange > 0.05)
  ) {
    return "opportunity";
  }
  return "risk";
}

function crossSourceSignal(asset: MarketAssetSummary, generatedAt: string, profile: SourceDisagreementProfile): QuantSignal {
  const observations = profile.observations.length
    ? profile.observations
    : [{ sourceId: asset.sourceId, latestPrice: profile.fallbackPrice, priorPrice: null, historyHours: 0 }];
  const latestPrices = observations.map((observation) => observation.latestPrice);
  const priorPrices = observations
    .map((observation) => observation.priorPrice)
    .filter((price): price is number => price !== null && Number.isFinite(price) && price > 0);
  const current = sourceDisagreement(latestPrices);
  const prior = priorPrices.length >= 2 ? sourceDisagreement(priorPrices) : { min: 0, max: 0, disagreement: 0 };
  const disagreementChange = prior.disagreement > 0 ? current.disagreement - prior.disagreement : 0;
  const persistentDisagreement = current.disagreement > 0.08 && prior.disagreement > 0.08 ? 1 : 0;
  const divergenceTrend = persistentDisagreement
    ? disagreementChange > 0.025
      ? "widening"
      : disagreementChange < -0.025
        ? "narrowing"
        : "stable"
    : current.disagreement > 0
      ? "unverified"
      : "none";
  const maxHistoryHours = Math.max(0, ...observations.map((observation) => observation.historyHours));
  const historySourceCount = priorPrices.length;
  const liquidity = assetLiquidityProfile(asset, asset.priceEx);
  const classification = sourceDisagreementClassification(
    latestPrices.length,
    current.disagreement,
    disagreementChange,
    persistentDisagreement,
    liquidity.liquidityAcceptable,
  );
  const sourceDisagreementOpportunity = classification === "opportunity" ? 1 : 0;
  const sourceDisagreementRisk = classification === "risk" ? 1 : 0;
  const score = 40
    + current.disagreement * 120
    + persistentDisagreement * 16
    + Math.max(0, disagreementChange) * 80
    + sourceDisagreementOpportunity * 16
    - sourceDisagreementRisk * 6
    + asset.sourceCount * 4
    + asset.confidence * 4;
  const label: QuantSignalLabel = classification === "risk"
    ? "Avoid / Distribution Risk"
    : classification === "opportunity" && current.disagreement > 0.12
      ? "Watch"
      : "Experimental";
  return baseSignal(asset, "cross_source_disagreement", label, score, asset.confidence, generatedAt, "short", {
    sourceCount: asset.sourceCount,
    observedSourcePrices: latestPrices.length,
    historySourceCount,
    minSourcePrice: current.min,
    maxSourcePrice: current.max,
    disagreement: current.disagreement,
    priorDisagreement: prior.disagreement,
    disagreementChange,
    persistentDisagreement,
    divergenceTrend,
    sourceDisagreementClassification: classification,
    sourceDisagreementOpportunity,
    sourceDisagreementRisk,
    liquidityAcceptable: liquidity.liquidityAcceptable,
    liquidityProxy: liquidity.liquidityProxy,
    latestQuantity: liquidity.latestQuantity,
    averageQuantity: liquidity.averageQuantity,
    relativeLiquidity: liquidity.relativeLiquidity,
    maxHistoryHours: round(maxHistoryHours, 2),
  }, [
    `Source disagreement is ${round(current.disagreement * 100, 2)}% across ${latestPrices.length} source estimate(s).`,
    persistentDisagreement
      ? `Divergence persisted across ${historySourceCount} source histories and is ${divergenceTrend}.`
      : "Divergence is unverified by source history; require persistence before action.",
    current.disagreement > 0
      ? `Cross-source classification is ${classification} because liquidity is ${liquidity.liquidityAcceptable ? "acceptable" : "thin"} and persistence is ${persistentDisagreement ? "confirmed" : "unconfirmed"}.`
      : "Only one source estimate is available.",
  ]);
}

function signalForFamilies(
  asset: MarketAssetSummary,
  state: MarketState,
  benchmarks: RelativeStrengthBenchmarks,
  sourcePriceIndex: Map<string, SourcePriceObservation[]>,
  observedAgeHours = observedMarketAgeHours(state),
  regimeContext: MarketRegimeContext = {
    regime: "neutral",
    breadthUp: 0,
    breadthDown: 0,
    medianMomentum: 0,
    medianRecentMomentum: 0,
    sampleSize: 0,
  },
): QuantSignal[] {
  return [
    trendSignal(asset, state.refreshedAt, regimeContext),
    meanReversionSignal(asset, state.refreshedAt, regimeContext),
    volumeExpansionSignal(asset, state.refreshedAt, regimeContext),
    relativeStrengthSignal(asset, benchmarks, state.refreshedAt, regimeContext),
    volatilitySignal(asset, state.refreshedAt),
    seasonPhaseSignal(asset, state, benchmarks.primary, observedAgeHours, regimeContext),
    crossSourceSignal(asset, state.refreshedAt, sourceProfileForAsset(asset, sourcePriceIndex)),
  ];
}

export function buildQuantSignalsForAsset(state: MarketState, assetKey: string): QuantSignal[] {
  const assets = summarizeMarketAssets(state).filter((asset) => asset.priceEx > 0);
  const asset = assets.find((candidate) => candidate.assetKey === assetKey);
  if (!asset) {
    return [];
  }
  const benchmarks = relativeStrengthBenchmarks(assets);
  const sourcePriceIndex = buildSourcePriceIndex(state);
  const regimeContext = detectMarketRegime(assets);
  return signalForFamilies(asset, state, benchmarks, sourcePriceIndex, observedMarketAgeHours(state), regimeContext)
    .sort((a, b) => b.score - a.score);
}

function countsBy<T extends string>(values: T[], all: readonly T[]): Record<T, number> {
  return Object.fromEntries(all.map((key) => [key, values.filter((value) => value === key).length])) as Record<T, number>;
}

function boundedLimit(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

export function buildQuantSignalReport(state: MarketState, options: QuantSignalReportOptions = {}, marketAssets = summarizeMarketAssets(state)): QuantSignalReport {
  const assetLimit = boundedLimit(options.assetLimit, 120);
  const allAssets = marketAssets
    .filter((asset) => asset.priceEx > 0);
  const benchmarks = relativeStrengthBenchmarks(allAssets);
  const regimeContext = detectMarketRegime(allAssets);
  const assets = allAssets
    .filter((asset) => (options.category ? asset.category === options.category : true))
    .slice(0, assetLimit);
  const sourcePriceIndex = buildSourcePriceIndex(state);
  const observedAgeHours = observedMarketAgeHours(state);
  const allSignals = assets
    .flatMap((asset) => signalForFamilies(asset, state, benchmarks, sourcePriceIndex, observedAgeHours, regimeContext))
    .filter((signal) => (options.label ? signal.label === options.label : true))
    .sort((a, b) => {
      const labelWeight = (label: QuantSignalLabel) => label === "Accumulate Candidate" ? 3 : label === "Watch" ? 2 : label === "Avoid / Distribution Risk" ? 1 : 0;
      const labelDelta = labelWeight(b.label) - labelWeight(a.label);
      if (labelDelta !== 0) {
        return labelDelta;
      }
      return b.score - a.score;
    });
  const limit = boundedLimit(options.top, 120);
  const familyRepresentatives = QUANT_SIGNAL_FAMILIES.flatMap((family) => {
    const signal = allSignals.find((candidate) => candidate.family === family);
    return signal ? [signal] : [];
  });
  const selected = new Map<string, QuantSignal>();
  for (const signal of familyRepresentatives) {
    if (selected.size < limit) {
      selected.set(signal.id, signal);
    }
  }
  for (const signal of allSignals) {
    if (selected.size >= limit) {
      break;
    }
    selected.set(signal.id, signal);
  }
  const signals = [...selected.values()];

  return {
    generatedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    signals,
    byLabel: countsBy(signals.map((signal) => signal.label), QUANT_SIGNAL_LABELS),
    byFamily: countsBy(signals.map((signal) => signal.family), QUANT_SIGNAL_FAMILIES),
    notes: [
      "Quant signals are explainable research labels, not trade instructions.",
      "Signals use available cache history until Postgres league history is configured.",
    ],
  };
}
