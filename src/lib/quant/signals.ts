import { round } from "@/lib/market/currencyUnits";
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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function stddev(values: number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const mean = average(values);
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
}

function pctChange(current: number, prior: number): number {
  return prior > 0 ? (current - prior) / prior : 0;
}

function prices(asset: MarketAssetSummary): number[] {
  const values = asset.history.map((point) => point.priceEx).filter((value) => Number.isFinite(value) && value > 0);
  return values.length ? values : [asset.priceEx];
}

function quantities(asset: MarketAssetSummary): number[] {
  return asset.history
    .map((point) => point.quantity ?? 0)
    .filter((value) => Number.isFinite(value) && value > 0);
}

function normalizedText(...values: string[]): string {
  return values.join(" ").toLowerCase();
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function sourceComparisonKey(assetName: string, category: string): string {
  return `${normalizeName(assetName)}:${category}`;
}

function buildSourcePriceIndex(state: MarketState): Map<string, number[]> {
  const index = new Map<string, number[]>();
  for (const snapshot of state.snapshots) {
    if (!Number.isFinite(snapshot.priceEx) || snapshot.priceEx <= 0) {
      continue;
    }
    const key = sourceComparisonKey(snapshot.assetName, snapshot.category);
    const prices = index.get(key) ?? [];
    prices.push(snapshot.priceEx);
    index.set(key, prices);
  }
  return index;
}

function sourcePricesForAsset(asset: MarketAssetSummary, sourcePriceIndex: Map<string, number[]>): number[] {
  return sourcePriceIndex.get(sourceComparisonKey(asset.assetName, asset.category)) ?? [asset.priceEx];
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

function trendSignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const series = prices(asset);
  const current = series[series.length - 1];
  const first = series[0];
  const momentum = pctChange(current, first);
  const shortAverage = average(series.slice(-3));
  const longAverage = average(series);
  const maSpread = pctChange(shortAverage, longAverage);
  const score = 50 + momentum * 180 + maSpread * 120 + asset.confidence * 10;
  const label: QuantSignalLabel = momentum > 0.12 && maSpread > 0.03 ? "Accumulate Candidate" : momentum < -0.1 ? "Avoid / Distribution Risk" : "Watch";
  return baseSignal(asset, "trend_momentum", label, score, asset.confidence, generatedAt, "medium", {
    momentum,
    shortAverage,
    longAverage,
    maSpread,
  }, [
    `Price moved ${round(momentum * 100, 2)}% across available history.`,
    `Short average is ${round(maSpread * 100, 2)}% versus the full-window average.`,
  ]);
}

function meanReversionSignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const series = prices(asset);
  const current = series[series.length - 1];
  const mean = average(series);
  const deviation = stddev(series);
  const zScore = deviation > 0 ? (current - mean) / deviation : 0;
  const score = 50 - zScore * 18 + asset.confidence * 8;
  const label: QuantSignalLabel = zScore < -1.15 && asset.confidence > 0.4 ? "Accumulate Candidate" : zScore > 1.4 ? "Avoid / Distribution Risk" : "Watch";
  return baseSignal(asset, "mean_reversion", label, score, asset.confidence, generatedAt, "medium", {
    zScore,
    mean,
    deviation,
    current,
  }, [
    `Current price is ${round(zScore, 2)} standard deviations from the available mean.`,
    label === "Accumulate Candidate" ? "Mean-reversion candidate remains liquidity-gated." : "No strong mean-reversion edge without better persistence.",
  ]);
}

function volumeExpansionSignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const series = prices(asset);
  const qty = quantities(asset);
  const priceMomentum = pctChange(series[series.length - 1], series[0]);
  const latestQuantity = qty[qty.length - 1] ?? asset.supply ?? 0;
  const avgQuantity = qty.length ? average(qty) : latestQuantity;
  const volumeExpansion = avgQuantity > 0 ? (latestQuantity - avgQuantity) / avgQuantity : 0;
  const score = 45 + volumeExpansion * 80 + Math.max(0, priceMomentum) * 90;
  const label: QuantSignalLabel = volumeExpansion > 0.18 && priceMomentum >= 0 ? "Watch" : volumeExpansion < -0.35 ? "Avoid / Distribution Risk" : "Experimental";
  return baseSignal(asset, "volume_expansion", label, score, asset.confidence, generatedAt, "short", {
    priceMomentum,
    latestQuantity,
    averageQuantity: avgQuantity,
    volumeExpansion,
  }, [
    `Latest quantity proxy is ${round(volumeExpansion * 100, 2)}% versus its available average.`,
    priceMomentum >= 0 ? "Volume expansion is aligned with stable or rising price." : "Volume behavior conflicts with price momentum.",
  ]);
}

function relativeStrengthSignal(asset: MarketAssetSummary, benchmark: MarketAssetSummary | undefined, generatedAt: string): QuantSignal {
  const series = prices(asset);
  const assetMomentum = pctChange(series[series.length - 1], series[0]);
  const benchmarkSeries = benchmark ? prices(benchmark) : [1, 1];
  const benchmarkMomentum = pctChange(benchmarkSeries[benchmarkSeries.length - 1], benchmarkSeries[0]);
  const relativeStrength = assetMomentum - benchmarkMomentum;
  const score = 50 + relativeStrength * 170 + asset.confidence * 8;
  const label: QuantSignalLabel = relativeStrength > 0.1 ? "Watch" : relativeStrength < -0.16 ? "Avoid / Distribution Risk" : "Experimental";
  return baseSignal(asset, "relative_strength", label, score, asset.confidence, generatedAt, "medium", {
    assetMomentum,
    benchmarkAsset: benchmark?.assetName ?? "none",
    benchmarkMomentum,
    relativeStrength,
  }, [
    `Relative strength is ${round(relativeStrength * 100, 2)} percentage points versus ${benchmark?.assetName ?? "the benchmark"}.`,
    "This distinguishes nominal Exalted moves from purchasing-power movement.",
  ]);
}

function volatilitySignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const series = prices(asset);
  const returns = series.slice(1).map((value, index) => pctChange(value, series[index]));
  const priorReturns = returns.slice(0, -1);
  const volatility = stddev(returns);
  const priorVolatility = stddev(priorReturns);
  const latestMove = returns[returns.length - 1] ?? 0;
  const compression = priorVolatility < 0.025 && priorReturns.length >= 3 ? 1 : 0;
  const breakout = compression && Math.abs(latestMove) > 0.04 ? 1 : 0;
  const score = breakout ? 78 : compression ? 64 : Math.max(20, 70 - volatility * 350);
  const label: QuantSignalLabel = breakout ? "Watch" : volatility > 0.16 ? "Avoid / Distribution Risk" : "Experimental";
  return baseSignal(asset, "volatility_breakout", label, score, asset.confidence, generatedAt, "short", {
    volatility,
    priorVolatility,
    latestMove,
    compression,
    breakout,
  }, [
    `Available return volatility is ${round(volatility * 100, 2)}%.`,
    breakout ? "Breakout after compression needs follow-through confirmation." : "Volatility signal is exploratory until more history exists.",
  ]);
}

function seasonPhaseSignal(asset: MarketAssetSummary, generatedAt: string): QuantSignal {
  const category = asset.category.toLowerCase();
  const demandDriver = seasonDemandDriver(asset);
  const isSeasonSensitive = demandDriver !== null;
  const series = prices(asset);
  const momentum = pctChange(series[series.length - 1], series[0]);
  const score = isSeasonSensitive ? 58 + momentum * 90 : 46 + momentum * 40;
  const label: QuantSignalLabel = isSeasonSensitive && momentum > 0.04 ? "Watch" : momentum < -0.18 ? "Avoid / Distribution Risk" : "Experimental";
  return baseSignal(asset, "season_phase", label, score, asset.confidence, generatedAt, "season", {
    category,
    demandDriver: demandDriver ?? "none",
    seasonSensitive: isSeasonSensitive ? 1 : 0,
    momentum,
  }, [
    demandDriver ? `Season demand driver: ${demandDriver.replace(/_/g, " ")}.` : "Category has no strong season-phase rule yet.",
    "Season-phase logic is conservative until full league history is in Postgres.",
  ]);
}

function crossSourceSignal(asset: MarketAssetSummary, generatedAt: string, pricesBySource: number[]): QuantSignal {
  const min = Math.min(...pricesBySource);
  const max = Math.max(...pricesBySource);
  const midpoint = (min + max) / 2;
  const disagreement = midpoint > 0 && pricesBySource.length > 1 ? (max - min) / midpoint : 0;
  const score = 42 + disagreement * 150 + asset.sourceCount * 5;
  const label: QuantSignalLabel = disagreement > 0.18 ? "Experimental" : disagreement > 0.08 ? "Watch" : "Experimental";
  return baseSignal(asset, "cross_source_disagreement", label, score, asset.confidence, generatedAt, "short", {
    sourceCount: asset.sourceCount,
    minSourcePrice: min,
    maxSourcePrice: max,
    disagreement,
  }, [
    `Source disagreement is ${round(disagreement * 100, 2)}%.`,
    disagreement > 0 ? "Divergence is both opportunity and risk; require persistence before action." : "Only one source estimate is available.",
  ]);
}

function signalForFamilies(
  asset: MarketAssetSummary,
  state: MarketState,
  benchmark: MarketAssetSummary | undefined,
  sourcePriceIndex: Map<string, number[]>,
): QuantSignal[] {
  return [
    trendSignal(asset, state.refreshedAt),
    meanReversionSignal(asset, state.refreshedAt),
    volumeExpansionSignal(asset, state.refreshedAt),
    relativeStrengthSignal(asset, benchmark, state.refreshedAt),
    volatilitySignal(asset, state.refreshedAt),
    seasonPhaseSignal(asset, state.refreshedAt),
    crossSourceSignal(asset, state.refreshedAt, sourcePricesForAsset(asset, sourcePriceIndex)),
  ];
}

export function buildQuantSignalsForAsset(state: MarketState, assetKey: string): QuantSignal[] {
  const assets = summarizeMarketAssets(state).filter((asset) => asset.priceEx > 0);
  const asset = assets.find((candidate) => candidate.assetKey === assetKey);
  if (!asset) {
    return [];
  }
  const categoryAssets = assets.filter((candidate) => candidate.category === asset.category);
  const benchmark =
    categoryAssets.find((candidate) => candidate.assetName === "Divine Orb") ??
    categoryAssets.find((candidate) => candidate.assetName === "Chaos Orb") ??
    assets.find((candidate) => candidate.assetName === "Divine Orb") ??
    assets.find((candidate) => candidate.assetName === "Chaos Orb");
  const sourcePriceIndex = buildSourcePriceIndex(state);
  return signalForFamilies(asset, state, benchmark, sourcePriceIndex).sort((a, b) => b.score - a.score);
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

export function buildQuantSignalReport(state: MarketState, options: QuantSignalReportOptions = {}): QuantSignalReport {
  const assetLimit = boundedLimit(options.assetLimit, 120);
  const assets = summarizeMarketAssets(state)
    .filter((asset) => (options.category ? asset.category === options.category : true))
    .filter((asset) => asset.priceEx > 0)
    .slice(0, assetLimit);
  const benchmark = assets.find((asset) => asset.assetName === "Divine Orb") ?? assets.find((asset) => asset.assetName === "Chaos Orb");
  const sourcePriceIndex = buildSourcePriceIndex(state);
  const allSignals = assets
    .flatMap((asset) => signalForFamilies(asset, state, benchmark, sourcePriceIndex))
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
