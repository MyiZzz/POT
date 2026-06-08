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
  const alpha = 0.45;
  const ewma = prices.reduce((previous, price) => previous * (1 - alpha) + price * alpha, prices[0]);
  const positiveCount = returns.filter((value) => value >= -0.005).length;

  return {
    momentum: first > 0 ? (last - first) / first : 0,
    volatility: Math.sqrt(variance),
    ewma,
    spreadPersistence: clamp(positiveCount / returns.length, 0, 1),
  };
}
