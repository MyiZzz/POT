import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

const getBlobMock = vi.fn();
const putBlobMock = vi.fn();

vi.mock("@vercel/blob", () => ({
  get: getBlobMock,
  put: putBlobMock,
}));

describe("file storage", () => {
  const originalStorage = process.env.POE2ARB_STORAGE;
  const originalBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const originalBlobStore = process.env.BLOB_STORE_ID;
  const originalBlobReadTimeout = process.env.POE2ARB_BLOB_READ_TIMEOUT_MS;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
    getBlobMock.mockReset();
    putBlobMock.mockReset();

    if (originalStorage === undefined) {
      delete process.env.POE2ARB_STORAGE;
    } else {
      process.env.POE2ARB_STORAGE = originalStorage;
    }
    if (originalBlobToken === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN;
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = originalBlobToken;
    }
    if (originalBlobStore === undefined) {
      delete process.env.BLOB_STORE_ID;
    } else {
      process.env.BLOB_STORE_ID = originalBlobStore;
    }
    if (originalBlobReadTimeout === undefined) {
      delete process.env.POE2ARB_BLOB_READ_TIMEOUT_MS;
    } else {
      process.env.POE2ARB_BLOB_READ_TIMEOUT_MS = originalBlobReadTimeout;
    }
  });

  it("aborts slow blob reads before falling back to fixture data", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.POE2ARB_STORAGE = "blob";
    process.env.BLOB_READ_WRITE_TOKEN = "configured";
    process.env.POE2ARB_BLOB_READ_TIMEOUT_MS = "25";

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
    });
    expect(getBlobMock).toHaveBeenCalledWith("pot-cache/market-state.json", expect.objectContaining({
      access: "private",
      useCache: false,
      abortSignal: expect.any(AbortSignal),
    }));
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
    process.env.POE2ARB_STORAGE = "file";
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
});
