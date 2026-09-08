import { promises as fs } from "fs";
import { get, put } from "@vercel/blob";
import path from "path";
import { DEFAULT_LEAGUE, DEFAULT_REALM } from "@/lib/types";
import type { BacktestResult, MarketState, Strategy } from "@/lib/types";

const STATE_FILE = "market-state.json";
const STRATEGIES_FILE = "latest-strategies.json";
const BACKTEST_FILE = "latest-backtest.json";
const BLOB_PREFIX = "pot-cache";
export const DEFAULT_BLOB_READ_TIMEOUT_MS = 2500;
const MAX_BLOB_READ_TIMEOUT_MS = 10_000;

export type FileCacheTempFile = {
  relativePath: string;
  bytes: number;
  modifiedAt: string;
};

export function shouldUseBlobStorage(): boolean {
  if (process.env.POE2ARB_STORAGE === "file") {
    return false;
  }
  if (process.env.POE2ARB_STORAGE === "blob") {
    return true;
  }
  return process.env.VERCEL === "1" && Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function blobPath(fileName: string): string {
  return `${BLOB_PREFIX}/${fileName}`;
}

export function blobReadTimeoutMs(envValue = process.env.POE2ARB_BLOB_READ_TIMEOUT_MS): number {
  const parsed = Number(envValue);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(MAX_BLOB_READ_TIMEOUT_MS, Math.floor(parsed))
    : DEFAULT_BLOB_READ_TIMEOUT_MS;
}

export function getDataDir(): string {
  return process.env.POE2ARB_DATA_DIR || path.join(process.cwd(), "data");
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
}

export async function listFileCacheTempFiles(rootDir = process.cwd()): Promise<FileCacheTempFile[]> {
  const dataDir = path.join(rootDir, "data");
  try {
    const entries = await fs.readdir(dataDir, { withFileTypes: true });
    const tempFiles = entries
      .filter((entry) => entry.isFile() && entry.name.startsWith(".") && entry.name.endsWith(".tmp"))
      .sort((left, right) => left.name.localeCompare(right.name));
    return Promise.all(tempFiles.map(async (entry) => {
      const fullPath = path.join(dataDir, entry.name);
      const stats = await fs.stat(fullPath);
      return {
        relativePath: path.join("data", entry.name).replace(/\\/g, "/"),
        bytes: stats.size,
        modifiedAt: stats.mtime.toISOString(),
      };
    }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function warnBlobReadFallback(fileName: string, reason: string): void {
  console.warn(`Vercel Blob read for ${fileName} ${reason}; falling back to file cache.`);
}

async function readBlobJsonFile<T>(fileName: string): Promise<T | null> {
  const timeoutMs = blobReadTimeoutMs();
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), timeoutMs);

  try {
    const result = await get(blobPath(fileName), {
      access: "private",
      useCache: false,
      abortSignal: abortController.signal,
    });
    if (!result || result.statusCode !== 200) {
      return null;
    }
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as T;
  } catch (error) {
    if (isAbortError(error)) {
      warnBlobReadFallback(fileName, `timed out after ${timeoutMs}ms`);
      return null;
    }
    const message = error instanceof Error ? error.message : String(error);
    warnBlobReadFallback(fileName, `failed (${message})`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function readFileJsonFile<T>(fileName: string): Promise<T | null> {
  try {
    const text = await fs.readFile(path.join(getDataDir(), fileName), "utf8");
    return JSON.parse(text) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function readJsonFile<T>(fileName: string): Promise<T | null> {
  if (shouldUseBlobStorage()) {
    const blobValue = await readBlobJsonFile<T>(fileName);
    if (blobValue) {
      return blobValue;
    }
    if (process.env.POE2ARB_STORAGE === "blob") {
      return null;
    }
  }

  return readFileJsonFile<T>(fileName);
}

async function writeJsonFile(fileName: string, value: unknown): Promise<void> {
  const body = `${JSON.stringify(value, null, 2)}\n`;
  if (shouldUseBlobStorage()) {
    await put(blobPath(fileName), body, {
      access: "private",
      allowOverwrite: true,
      contentType: "application/json; charset=utf-8",
    });
    return;
  }

  await ensureDataDir();
  const targetPath = path.join(getDataDir(), fileName);
  const tempPath = path.join(getDataDir(), `.${fileName}.${process.pid}.${Date.now()}.tmp`);
  try {
    await fs.writeFile(tempPath, body, "utf8");
    await fs.rename(tempPath, targetPath);
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function loadMarketState(allowEmpty = true): Promise<MarketState> {
  const state = await readJsonFile<MarketState>(STATE_FILE);
  if (state?.league === DEFAULT_LEAGUE && state.realm === DEFAULT_REALM
    && [...state.snapshots, ...state.exchangeEdges].every((row) => row.league === DEFAULT_LEAGUE && row.realm === DEFAULT_REALM)) {
    return state;
  }
  if (!allowEmpty) {
    throw new Error(`No market state exists for ${DEFAULT_LEAGUE}. Run data refresh first.`);
  }
  return {
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    refreshedAt: "",
    snapshots: [],
    exchangeEdges: [],
    recipes: [],
    rawSamples: [],
    sourceHealth: [],
    notes: [`No market data available for ${DEFAULT_LEAGUE}. Run data refresh first.`],
  };
}

export async function saveMarketState(state: MarketState): Promise<void> {
  await writeJsonFile(STATE_FILE, state);
}

export async function loadLatestStrategies(): Promise<Strategy[] | null> {
  const strategies = await readJsonFile<Strategy[]>(STRATEGIES_FILE);
  return strategies?.every((strategy) => strategy.league === DEFAULT_LEAGUE && strategy.realm === DEFAULT_REALM) ? strategies : null;
}

export async function saveLatestStrategies(strategies: Strategy[]): Promise<void> {
  await writeJsonFile(STRATEGIES_FILE, strategies);
}

export async function loadLatestBacktest(): Promise<BacktestResult | null> {
  const result = await readJsonFile<BacktestResult>(BACKTEST_FILE);
  return result?.league === DEFAULT_LEAGUE ? result : null;
}

export async function saveLatestBacktest(result: BacktestResult): Promise<void> {
  await writeJsonFile(BACKTEST_FILE, result);
}
