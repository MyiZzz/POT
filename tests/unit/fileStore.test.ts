import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { runDryRun } from "@/lib/simulation/dryRun";

const getBlobMock = vi.fn();
const putBlobMock = vi.fn();

vi.mock("@vercel/blob", () => ({
  get: getBlobMock,
  put: putBlobMock,
}));

describe("file storage", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
    getBlobMock.mockReset();
    putBlobMock.mockReset();
    vi.unstubAllEnvs();
  });

  it("aborts slow blob reads and reports empty current-season data", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("POE2ARB_STORAGE", "blob");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "configured");
    vi.stubEnv("POE2ARB_BLOB_READ_TIMEOUT_MS", "25");

    getBlobMock.mockImplementation((_pathname: string, options: { abortSignal?: AbortSignal }) => (
      new Promise((_resolve, reject) => {
        options.abortSignal?.addEventListener("abort", () => {
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        });
      })
    ));

    const { loadMarketState } = await import("@/lib/storage/fileStore");
    const pendingState = loadMarketState(true);

    await vi.advanceTimersByTimeAsync(25);

    await expect(pendingState).resolves.toMatchObject({
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
      snapshots: [],
      exchangeEdges: [],
    });
    expect(getBlobMock).toHaveBeenCalledWith("pot-cache/market-state.json", expect.objectContaining({
      access: "private",
      useCache: false,
      abortSignal: expect.any(AbortSignal),
    }));
  });

  it("rejects old-season and mixed-season caches without changing their files", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "pot-season-cache-"));
    vi.stubEnv("POE2ARB_STORAGE", "file");
    vi.stubEnv("POE2ARB_DATA_DIR", tempRoot);
    try {
      const { loadMarketState, loadLatestBacktest, loadLatestStrategies } = await import("@/lib/storage/fileStore");
      const oldState = { ...fixtureMarketState, league: "Runes of Aldur" };
      const original = JSON.stringify(oldState);
      await writeFile(join(tempRoot, "market-state.json"), original);
      await writeFile(join(tempRoot, "latest-backtest.json"), JSON.stringify({ league: oldState.league }));
      await writeFile(join(tempRoot, "latest-strategies.json"), JSON.stringify([{ league: oldState.league }]));
      expect((await loadMarketState()).snapshots).toEqual([]);
      expect(runDryRun(await loadMarketState()).nextValidationTarget).toBe("unavailable");
      await expect(loadMarketState(false)).rejects.toThrow("Run data refresh first");
      expect(await loadLatestBacktest()).toBeNull();
      expect(await loadLatestStrategies()).toBeNull();
      expect(await readFile(join(tempRoot, "market-state.json"), "utf8")).toBe(original);
      await writeFile(join(tempRoot, "market-state.json"), JSON.stringify({
        ...fixtureMarketState,
        snapshots: [{ ...fixtureMarketState.snapshots[0], league: oldState.league }],
      }));
      expect((await loadMarketState()).snapshots).toEqual([]);
      await writeFile(join(tempRoot, "market-state.json"), JSON.stringify(fixtureMarketState));
      expect(await loadMarketState(false)).toEqual(fixtureMarketState);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("bounds blob read timeout environment values", async () => {
    const { DEFAULT_BLOB_READ_TIMEOUT_MS, blobReadTimeoutMs } = await import("@/lib/storage/fileStore");

    expect(blobReadTimeoutMs("999999")).toBe(10_000);
    expect(blobReadTimeoutMs("25.9")).toBe(25);
    expect(blobReadTimeoutMs("0")).toBe(DEFAULT_BLOB_READ_TIMEOUT_MS);
    expect(blobReadTimeoutMs("bad")).toBe(DEFAULT_BLOB_READ_TIMEOUT_MS);
  });

  it("writes local JSON through a temporary file before publishing the cache", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "pot-file-store-"));
    vi.stubEnv("POE2ARB_STORAGE", "file");
    vi.spyOn(process, "cwd").mockReturnValue(tempRoot);

    try {
      const { saveMarketState } = await import("@/lib/storage/fileStore");

      await saveMarketState(fixtureMarketState);

      const dataDir = join(tempRoot, "data");
      const files = await readdir(dataDir);
      const saved = JSON.parse(await readFile(join(dataDir, "market-state.json"), "utf8")) as typeof fixtureMarketState;

      expect(files).toEqual(["market-state.json"]);
      expect(saved.league).toBe(fixtureMarketState.league);
      expect(saved.snapshots.length).toBe(fixtureMarketState.snapshots.length);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("lists stale local cache temp files without touching cache files", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "pot-file-store-"));
    const dataDir = join(tempRoot, "data");

    try {
      const { listFileCacheTempFiles } = await import("@/lib/storage/fileStore");

      await expect(listFileCacheTempFiles(tempRoot)).resolves.toEqual([]);
      await mkdir(dataDir, { recursive: true });
      await writeFile(join(dataDir, ".market-state.json.123.456.tmp"), "stale", "utf8");
      await writeFile(join(dataDir, "market-state.json"), "{}", "utf8");
      await writeFile(join(dataDir, ".not-cache.txt"), "ignored", "utf8");

      const tempFiles = await listFileCacheTempFiles(tempRoot);

      expect(tempFiles).toHaveLength(1);
      expect(tempFiles[0]).toMatchObject({
        relativePath: "data/.market-state.json.123.456.tmp",
        bytes: 5,
      });
      expect(tempFiles[0].modifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      await expect(readdir(dataDir)).resolves.toEqual(expect.arrayContaining([
        ".market-state.json.123.456.tmp",
        "market-state.json",
      ]));
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("handles malformed JSON and structurally invalid caches safely without mutating files or swallowing unrelated FS errors", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "pot-corrupt-cache-"));
    vi.stubEnv("POE2ARB_STORAGE", "file");
    vi.stubEnv("POE2ARB_DATA_DIR", tempRoot);

    try {
      const { loadMarketState, loadLatestStrategies, loadLatestBacktest } = await import("@/lib/storage/fileStore");

      const truncated = "{\"league\":\"Forbidden Rites\",\"snapshots\":[";
      await writeFile(join(tempRoot, "market-state.json"), truncated, "utf8");
      const empty = await loadMarketState(true);
      expect(empty.league).toBe(fixtureMarketState.league);
      expect(empty.snapshots).toEqual([]);
      expect(await readFile(join(tempRoot, "market-state.json"), "utf8")).toBe(truncated);
      await expect(loadMarketState(false)).rejects.toThrow("Run data refresh first");

      for (const badState of [
        "null",
        "[]",
        JSON.stringify({ league: fixtureMarketState.league, realm: fixtureMarketState.realm, snapshots: [], exchangeEdges: [] }),
        JSON.stringify({ ...fixtureMarketState, snapshots: [null] }),
        JSON.stringify({ ...fixtureMarketState, recipes: null }),
      ]) {
        await writeFile(join(tempRoot, "market-state.json"), badState, "utf8");
        expect((await loadMarketState(true)).snapshots).toEqual([]);
      }

      for (const badStrategies of ["{bad", "{}", "42", JSON.stringify([null])]) {
        await writeFile(join(tempRoot, "latest-strategies.json"), badStrategies, "utf8");
        expect(await loadLatestStrategies()).toBeNull();
      }

      for (const badBacktest of [
        "[bad",
        "null",
        "[]",
        JSON.stringify({ league: fixtureMarketState.league }),
        JSON.stringify({ league: fixtureMarketState.league, trades: "invalid" }),
        JSON.stringify({ league: fixtureMarketState.league, trades: [null] }),
      ]) {
        await writeFile(join(tempRoot, "latest-backtest.json"), badBacktest, "utf8");
        expect(await loadLatestBacktest()).toBeNull();
      }

      // Unrelated FS errors (EISDIR) must still propagate rather than being swallowed.
      await rm(join(tempRoot, "market-state.json"), { force: true });
      await mkdir(join(tempRoot, "market-state.json"));
      await expect(loadMarketState(true)).rejects.toThrow(/EISDIR/);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
