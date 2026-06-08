import { describe, expect, it } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { isMarketStateFresh, marketStateAgeMinutes, shouldPersistMarketStateToPostgres } from "@/lib/refresh/marketCache";

function stateAt(refreshedAt: string) {
  return { ...fixtureMarketState, refreshedAt };
}

describe("market refresh cache", () => {
  it("treats market state inside the cooldown window as fresh", () => {
    const state = stateAt("2026-06-09T00:30:00.000Z");
    const now = new Date("2026-06-09T01:00:00.000Z");

    expect(marketStateAgeMinutes(state, now)).toBe(30);
    expect(isMarketStateFresh(state, 60, now)).toBe(true);
  });

  it("treats market state at the cooldown boundary as stale", () => {
    const state = stateAt("2026-06-09T00:00:00.000Z");
    const now = new Date("2026-06-09T01:00:00.000Z");

    expect(marketStateAgeMinutes(state, now)).toBe(60);
    expect(isMarketStateFresh(state, 60, now)).toBe(false);
  });

  it("treats invalid refresh timestamps as stale", () => {
    expect(isMarketStateFresh(stateAt("not-a-date"), 60, new Date("2026-06-09T01:00:00.000Z"))).toBe(false);
  });

  it("only auto-persists to Postgres when a database is configured", () => {
    expect(shouldPersistMarketStateToPostgres("auto", false)).toBe(false);
    expect(shouldPersistMarketStateToPostgres("auto", true)).toBe(true);
    expect(shouldPersistMarketStateToPostgres("disabled", true)).toBe(false);
    expect(shouldPersistMarketStateToPostgres("required", false)).toBe(true);
  });
});
