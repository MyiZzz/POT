import { describe, expect, it } from "vitest";
import { runBacktest } from "@/lib/simulation/backtest";

describe("fixture backtest", () => {
  it("produces bounded replay metrics without network access", () => {
    const result = runBacktest({ capitalEx: 1000 });

    expect(result.strategiesGenerated).toBeGreaterThan(0);
    expect(result.equityCurve.length).toBeGreaterThan(1);
    expect(result.winRate).toBeGreaterThanOrEqual(0);
    expect(result.winRate).toBeLessThanOrEqual(1);
    expect(result.maxDrawdown).toBeGreaterThanOrEqual(0);
    expect(result.falsePositiveRateProxy).toBeGreaterThanOrEqual(0);
    expect(result.falsePositiveRateProxy).toBeLessThanOrEqual(1);
  });
});
