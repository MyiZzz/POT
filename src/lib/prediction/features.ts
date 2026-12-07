import { clamp } from "@/lib/market/currencyUnits";
import { priceSeries } from "@/lib/market/snapshots";
import type { MarketSnapshot } from "@/lib/types";

export type PriceFeatures = {
  momentum: number;
  volatility: number;
  ewma: number;
  spreadPersistence: number;
};

export function computePriceFeatures(snapshot: MarketSnapshot): PriceFeatures {
  const series = priceSeries(snapshot);
  if (series.length < 2) {
    return {
      momentum: 0,
      volatility: 0.1,
      ewma: snapshot.priceEx,
      spreadPersistence: 0.5,
    };
  }

  const prices = series.map((point) => point.priceEx);
  const first = prices[0];
  const last = prices[prices.length - 1];
  const returns = prices.slice(1).map((price, index) => (price - prices[index]) / prices[index]);
  const meanReturn = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - meanReturn) ** 2, 0) / returns.length;
  const volatility = Math.sqrt(variance);
  const alpha = 0.45;
  const ewma = prices.reduce((previous, price) => previous * (1 - alpha) + price * alpha, prices[0]);

  // Persistence combines anti-whipsaw transition stability, non-collapse retention, and calm volatility.
  let stableTransitions = 0;
  for (let index = 1; index < returns.length; index += 1) {
    const previous = returns[index - 1];
    const current = returns[index];
    const sharpReversal = (previous > 0.01 && current < -0.01) || (previous < -0.01 && current > 0.01);
    if (!sharpReversal) {
      stableTransitions += 1;
    }
  }
  const transitionStability = returns.length > 1 ? stableTransitions / (returns.length - 1) : 0.5;
  const retentionRatio = returns.filter((value) => value >= -0.015).length / returns.length;
  const volatilityStability = clamp(1 - volatility / 0.25, 0, 1);
  const spreadPersistence = clamp(transitionStability * 0.45 + retentionRatio * 0.35 + volatilityStability * 0.2, 0, 1);

  return {
    momentum: first > 0 ? (last - first) / first : 0,
    volatility,
    ewma,
    spreadPersistence,
  };
}
