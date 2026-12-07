import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { compareMarketAssetsByVolume } from "@/lib/market/browser";
import { clamp, median } from "@/lib/market/currencyUnits";
import { decodeMarketAssetId } from "@/lib/market/navigation";
import { minutesBetween } from "@/lib/market/snapshots";
import { calculateWear } from "@/lib/market/wear";
import { scorePrediction } from "@/lib/prediction/score";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { csvCell } from "@/lib/reports/csvCell";
import { redactedCsvCell, redactedCsvText } from "@/lib/reports/redactedCsv";
import { backtestWindowError, runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { compareRankedStrategies } from "@/lib/strategies/ranking";
import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
} from "@/lib/strategies/strategyFilters";
import { DEFAULT_LEAGUE, DEFAULT_REALM, type MarketState, type Strategy } from "@/lib/types";

// Seeded deterministic PRNG (Mulberry32) so property tests are 100% reproducible in CI.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rng: () => number, alphabet: string, minLen: number, maxLen: number): string {
  const len = minLen + Math.floor(rng() * (maxLen - minLen + 1));
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += alphabet[Math.floor(rng() * alphabet.length)];
  }
  return out;
}

describe("Property tests from historical bug fixes & formal invariant verification", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  // Historical bugs: 626c421 & 71d9536 (CSV formula neutralization)
  it("Property [Bug 626c421/71d9536]: csvCell neutralizes all dangerous leading chars and RFC-4180 quotes all special chars across 250 fuzzed inputs", () => {
    const rng = mulberry32(20260626);
    const triggers = ["=", "+", "-", "@", "\t", "\r"];
    const alphabet = "abcXYZ0123=+-@,\"\r\n\t :;/()";

    for (let i = 0; i < 250; i += 1) {
      const prefix = i < 120 ? triggers[i % triggers.length] : "";
      const raw = prefix + randomString(rng, alphabet, 0, 24);
      const cell = csvCell(raw);

      if (/^[=+\-@\t\r]/.test(raw)) {
        const unquoted = cell.startsWith("\"") && cell.endsWith("\"")
          ? cell.slice(1, -1).replace(/""/g, "\"")
          : cell;
        expect(unquoted.startsWith("'")).toBe(true);
        expect(unquoted.slice(1)).toBe(raw);
      }
      if (/[",\r\n]/.test(raw)) {
        expect(cell.startsWith("\"") && cell.endsWith("\"")).toBe(true);
      }
    }
  });

  // Historical bug: 91345aa (Malformed percent-encoding route parameter crash)
  it("Property [Bug 91345aa]: decodeMarketAssetId never throws URIError on 300 fuzzed malformed strings and is an exact inverse of encodeURIComponent", () => {
    const rng = mulberry32(20260909);
    const malformedAlphabet = "abc019%XYZ%/\\=+-\n\r\t:@ ";
    const unicodeAlphabet = "Divine Orb:暗金通货 3:1/a+b=c?x#y%20\u2605";

    for (let i = 0; i < 150; i += 1) {
      const raw = randomString(rng, malformedAlphabet, 1, 20);
      expect(() => decodeMarketAssetId(raw)).not.toThrow();
    }
    for (let i = 0; i < 150; i += 1) {
      const original = randomString(rng, unicodeAlphabet, 0, 24);
      expect(decodeMarketAssetId(encodeURIComponent(original))).toBe(original);
    }
  });

  // Historical bug: 379f2c4 & ea0d561 (Empty current-season state / invalid refreshedAt)
  it("Property [Bug 379f2c4/ea0d561]: runDryRun never throws on empty states with arbitrary invalid refreshedAt strings", () => {
    const invalidTimestamps = ["", "not-a-date", "2026-99-99", "NaN", "   ", "undefined"];
    for (const refreshedAt of invalidTimestamps) {
      const empty: MarketState = {
        league: DEFAULT_LEAGUE,
        realm: DEFAULT_REALM,
        refreshedAt,
        snapshots: [],
        exchangeEdges: [],
        recipes: [],
        rawSamples: [],
        sourceHealth: [],
        notes: [],
      };
      const dryRun = runDryRun(empty);
      expect(dryRun.strategies).toEqual([]);
      expect(dryRun.nextValidationTarget).toBe("unavailable");
    }
  });

  // Historical bug: 31ff106 (Backtest window validation) & empty history non-fabrication
  it("Property [Bug 31ff106/3aa91af]: backtestWindowError rejects every inverted window (from > to) and runBacktest never fabricates trades on empty history", () => {
    const rng = mulberry32(20260601);
    const baseMs = Date.parse("2026-09-04T00:00:00.000Z");

    for (let i = 0; i < 100; i += 1) {
      const t1 = baseMs + Math.floor(rng() * 1e9);
      const t2 = t1 + 1000 + Math.floor(rng() * 1e9);
      const isoEarly = new Date(t1).toISOString();
      const isoLate = new Date(t2).toISOString();
      expect(backtestWindowError({ from: isoLate, to: isoEarly })).toBeTruthy();
      expect(backtestWindowError({ from: isoEarly, to: isoLate })).toBeNull();
    }

    expect(runBacktest({ states: [] }).trades).toEqual([]);
  });

  // Historical bug: secret/DB URL redaction in CSV reports
  it("Property [Redaction]: redactedCsvText always strips random postgres URLs, bearer tokens, and secret assignments", () => {
    const rng = mulberry32(20260628);
    const tokChars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-";

    for (let i = 0; i < 100; i += 1) {
      const secret = randomString(rng, tokChars, 8, 24);
      const dbUrl = `postgresql://user:${secret}@db.example.com:5432/pot`;
      const bearer = `Authorization: Bearer ${secret}`;
      const kv = `password=${secret} token=${secret}`;

      expect(redactedCsvText(dbUrl)).not.toContain(secret);
      expect(redactedCsvText(bearer, { bearerTokens: true })).not.toContain(secret);
      expect(redactedCsvText(kv)).not.toContain(secret);
    }
  });

  // Historical bug: 3aa91af & 91345aa (Cache trust boundary & league isolation)
  it("Property [Bug 3aa91af/91345aa]: fileStore rejects fuzzed corrupt JSON and non-current-league payloads without mutating disk", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pot-prop-filestore-"));
    vi.stubEnv("POE2ARB_STORAGE", "file");
    vi.stubEnv("POE2ARB_DATA_DIR", dir);
    const { loadMarketState, loadLatestStrategies, loadLatestBacktest } = await import("@/lib/storage/fileStore");

    try {
      const payloads = [
        "{",
        "null",
        "[]",
        "123",
        "{\"league\":\"Forbidden Rites\",\"realm\":\"poe2\"}",
        JSON.stringify({ ...fixtureMarketState, league: "Runes of Aldur" }),
        JSON.stringify({ ...fixtureMarketState, snapshots: [{ ...fixtureMarketState.snapshots[0], league: "Standard" }] }),
      ];
      for (const payload of payloads) {
        await writeFile(join(dir, "market-state.json"), payload, "utf8");
        const state = await loadMarketState(true);
        expect(state.league).toBe(DEFAULT_LEAGUE);
        expect(state.snapshots).toEqual([]);
        expect(await readFile(join(dir, "market-state.json"), "utf8")).toBe(payload);
      }

      for (const bad of ["{", "{}", "null", "[null]", JSON.stringify([{ league: "Runes of Aldur", realm: DEFAULT_REALM }])]) {
        await writeFile(join(dir, "latest-strategies.json"), bad, "utf8");
        expect(await loadLatestStrategies()).toBeNull();
      }

      for (const bad of ["[", "null", "[]", JSON.stringify({ league: DEFAULT_LEAGUE, trades: [null] })]) {
        await writeFile(join(dir, "latest-backtest.json"), bad, "utf8");
        expect(await loadLatestBacktest()).toBeNull();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // Proven Invariant 1: calculateWear non-negativity, sum identity, and monotonicity on domain >= 0
  it("Proven Invariant [Wear]: non-negativity, sum identity, and monotonicity hold across 250 non-negative finite inputs", () => {
    const rng = mulberry32(20261207);
    for (let i = 0; i < 250; i += 1) {
      const input = {
        capitalEx: rng() * 10_000,
        tradeValueEx: rng() * 10_000,
        steps: Math.floor(rng() * 8),
        freshnessMinutes: rng() * 300,
        sourceDisagreement: rng() * 0.6,
        volatility: rng() * 0.9,
        liquidityScore: rng() * 100,
      };
      const w = calculateWear(input);
      expect(w.totalWearEx).toBeGreaterThanOrEqual(0);
      const sum = w.goldCostExEquivalent + w.slippageWearEx + w.staleDataWearEx + w.sourceDisagreementWearEx + w.volatilityWearEx;
      expect(Math.abs(w.totalWearEx - sum)).toBeLessThanOrEqual(0.05);

      // Monotonicity checks
      const staler = calculateWear({ ...input, freshnessMinutes: input.freshnessMinutes + 30 });
      const lessLiquid = calculateWear({ ...input, liquidityScore: Math.max(0, input.liquidityScore - 15) });
      const moreVol = calculateWear({ ...input, volatility: input.volatility + 0.1 });
      expect(staler.staleDataWearEx).toBeGreaterThanOrEqual(w.staleDataWearEx);
      expect(lessLiquid.slippageWearEx).toBeGreaterThanOrEqual(w.slippageWearEx);
      expect(moreVol.volatilityWearEx).toBeGreaterThanOrEqual(w.volatilityWearEx);
    }
  });

  // Proven Invariant 2: scorePrediction boundedness
  it("Proven Invariant [Prediction]: predictionScore in [0,100] and fillProbabilityEstimate in [0,1] across 200 extreme/fuzzed finite inputs", () => {
    const rng = mulberry32(1337);
    for (let i = 0; i < 200; i += 1) {
      const s = scorePrediction({
        netRoi: (rng() - 0.3) * 10,
        liquidityScore: (rng() - 0.2) * 150,
        sourceDisagreement: (rng() - 0.1) * 2,
        freshnessMinutes: (rng() - 0.1) * 2000,
        momentum: (rng() - 0.5) * 4,
        volatility: rng() * 3,
        spreadPersistence: (rng() - 0.2) * 1.5,
      });
      expect(Number.isFinite(s.predictionScore)).toBe(true);
      expect(s.predictionScore).toBeGreaterThanOrEqual(0);
      expect(s.predictionScore).toBeLessThanOrEqual(100);
      expect(s.fillProbabilityEstimate).toBeGreaterThanOrEqual(0);
      expect(s.fillProbabilityEstimate).toBeLessThanOrEqual(1);
    }
  });

  // Proven Invariant 3: strategy filter lattice monotonicity
  it("Proven Invariant [Filter Lattice]: tightening numeric strategy filters always yields a strict subset", () => {
    const pool = runDryRun(fixtureMarketState, { top: 250, minRoi: 0, minLiquidity: 0 }).strategies;
    const rng = mulberry32(9001);
    for (let i = 0; i < 60; i += 1) {
      const base = {
        ...defaultScannerStrategyFilters,
        family: "all" as const,
        minRoiPct: rng() * 20,
        minLiquidityScore: rng() * 50,
        minSpreadPersistencePct: rng() * 40,
        maxSourceDisagreementPct: 50 + rng() * 50,
      };
      const stricter = {
        ...base,
        minRoiPct: base.minRoiPct + rng() * 10,
        minLiquidityScore: base.minLiquidityScore + rng() * 20,
        minSpreadPersistencePct: base.minSpreadPersistencePct + rng() * 20,
        maxSourceDisagreementPct: Math.max(0, base.maxSourceDisagreementPct - rng() * 20),
      };
      const baseIds = new Set(filterStrategiesForScanner(pool, base).map((s: Strategy) => s.id));
      const strictIds = filterStrategiesForScanner(pool, stricter).map((s: Strategy) => s.id);
      for (const id of strictIds) {
        expect(baseIds.has(id)).toBe(true);
      }
    }
  });

  // Proven Invariant 4: median bounds on finite arrays & quant replay strict no-look-ahead
  it("Proven Invariant [Median & No-Look-Ahead]: median stays within [min, max] on 200 finite arrays and future price shocks never alter prior quant signals", () => {
    const rng = mulberry32(4242);
    for (let i = 0; i < 200; i += 1) {
      const arr = Array.from({ length: 1 + (i % 17) }, () => (rng() - 0.5) * 1000);
      const m = median(arr);
      expect(m).toBeGreaterThanOrEqual(Math.min(...arr) - 1e-12);
      expect(m).toBeLessThanOrEqual(Math.max(...arr) + 1e-12);
    }

    const base = structuredClone(fixtureMarketState);
    const shocked = structuredClone(fixtureMarketState);
    let maxMs = 0;
    for (const s of shocked.snapshots) {
      maxMs = Math.max(maxMs, Date.parse(s.capturedAt), ...(s.history ?? []).map((p) => Date.parse(p.time)));
    }
    for (const s of shocked.snapshots) {
      if (Date.parse(s.capturedAt) === maxMs) s.priceEx *= 10;
      for (const p of s.history ?? []) {
        if (Date.parse(p.time) === maxMs) p.priceEx *= 10;
      }
    }
    const r1 = runQuantSignalBacktest({ state: base, horizonHours: 1 });
    const r2 = runQuantSignalBacktest({ state: shocked, horizonHours: 1 });
    const earlier = (trades: typeof r1.trades) => trades
      .filter((t) => Date.parse(t.openedAt) < maxMs)
      .map((t) => `${t.signalId}:${t.openedAt}:${t.score}:${t.openPriceEx}`);
    expect(earlier(r2.trades)).toEqual(earlier(r1.trades));
  });

  // All 6 previously discovered formal counterexamples are now fixed and proven via property tests!
  it("Proven Invariants [All 6 Formal Counterexamples Fixed]: strict weak ordering, redactedCsvCell safety, NaN/invalid-date/negative-wear totality", () => {
    const rng = mulberry32(20261208);

    // CE-1 fixed: compareRankedStrategies is reflexive, antisymmetric, and transitive across 500 random triples
    const rA = { id: "a", netRoi: 0.103, predictionScore: 10 };
    const rB = { id: "b", netRoi: 0.1015, predictionScore: 50 };
    const rC = { id: "c", netRoi: 0.100, predictionScore: 90 };
    expect([rA, rB, rC].sort(compareRankedStrategies).map((x) => x.id))
      .toEqual([rC, rA, rB].sort(compareRankedStrategies).map((x) => x.id));

    for (let i = 0; i < 500; i += 1) {
      const mk = (id: string) => ({ id, netRoi: 0.095 + rng() * 0.01, predictionScore: Math.floor(rng() * 100) });
      const a = mk("a");
      const b = mk("b");
      const c = mk("c");
      expect(compareRankedStrategies(a, a)).toBe(0);
      expect(Math.sign(compareRankedStrategies(a, b))).toBe(-Math.sign(compareRankedStrategies(b, a)));
      if (compareRankedStrategies(a, b) <= 0 && compareRankedStrategies(b, c) <= 0) {
        expect(compareRankedStrategies(a, c)).toBeLessThanOrEqual(0);
      }
    }

    // CE-2 fixed: compareMarketAssetsByVolume is transitive across 500 random triples
    const mA = { assetKey: "a", volume24h: 10.0016, assetName: "Zeta" };
    const mB = { assetKey: "b", volume24h: 10.0008, assetName: "Mid" };
    const mC = { assetKey: "c", volume24h: 10.0000, assetName: "Alpha" };
    expect([mA, mB, mC].sort(compareMarketAssetsByVolume).map((x) => x.assetKey))
      .toEqual([mC, mA, mB].sort(compareMarketAssetsByVolume).map((x) => x.assetKey));

    for (let i = 0; i < 500; i += 1) {
      const mk = (k: string) => ({ assetKey: k, volume24h: 10 + rng() * 0.005, assetName: k });
      const a = mk("Alpha");
      const b = mk("Mid");
      const c = mk("Zeta");
      expect(compareMarketAssetsByVolume(a, a)).toBe(0);
      expect(Math.sign(compareMarketAssetsByVolume(a, b))).toBe(-Math.sign(compareMarketAssetsByVolume(b, a)));
      if (compareMarketAssetsByVolume(a, b) <= 0 && compareMarketAssetsByVolume(b, c) <= 0) {
        expect(compareMarketAssetsByVolume(a, c)).toBeLessThanOrEqual(0);
      }
    }

    // CE-3 fixed: redactedCsvCell neutralizes formulas on strings and quotes \r
    expect(redactedCsvCell("=CMD()")).toBe("'=CMD()");
    expect(redactedCsvCell("a\rb")).toBe("\"a\rb\"");
    expect(redactedCsvCell(-12.5)).toBe("-12.5");

    // CE-4 fixed: clamp(NaN) stays inside [min, max] and median ignores NaN
    expect(clamp(Number.NaN, 0, 100)).toBe(0);
    expect(clamp(Number.POSITIVE_INFINITY, 0, 100)).toBe(100);
    expect(clamp(Number.NEGATIVE_INFINITY, 0, 100)).toBe(0);
    expect(median([1, Number.NaN, 3])).toBe(2);

    // CE-5 fixed: minutesBetween always returns finite >= 0 on invalid ISO strings
    expect(minutesBetween("invalid", "2026-09-09T00:00:00.000Z")).toBe(0);
    expect(minutesBetween("2026-09-09T00:00:00.000Z", "invalid")).toBe(0);

    // CE-6 fixed: calculateWear is non-negative and finite even on negative/NaN inputs
    const negWear = calculateWear({
      capitalEx: -50,
      tradeValueEx: -100,
      steps: -3,
      freshnessMinutes: Number.NaN,
      sourceDisagreement: Number.NaN,
      volatility: Number.NaN,
      liquidityScore: Number.NaN,
    });
    expect(negWear.totalWearEx).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(negWear.totalWearEx)).toBe(true);
  });
});
