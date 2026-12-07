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
const LOCAL_FILE_CACHE_MIN_BYTES = 64 * 1024;

type LocalJsonCacheEntry = {
  fullPath: string;
  mtimeMs: number;
  ctimeMs: number;
  ino: number;
  size: number;
  value: unknown;
};

const localJsonCache = new Map<string, LocalJsonCacheEntry>();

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

async function readBlobJsonFile(fileName: string): Promise<unknown> {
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
    return JSON.parse(text) as unknown;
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

async function readFileJsonFile(fileName: string): Promise<unknown> {
  const fullPath = path.join(getDataDir(), fileName);
  try {
    const stats = await fs.stat(fullPath);
    if (stats.isFile() && stats.size >= LOCAL_FILE_CACHE_MIN_BYTES) {
      const cached = localJsonCache.get(fullPath);
      if (
        cached
        && cached.mtimeMs === stats.mtimeMs
        && cached.ctimeMs === stats.ctimeMs
        && cached.ino === stats.ino
        && cached.size === stats.size
      ) {
        return cached.value;
      }
    }
    const text = await fs.readFile(fullPath, "utf8");
    const parsed = JSON.parse(text) as unknown;
    if (stats.isFile() && stats.size >= LOCAL_FILE_CACHE_MIN_BYTES) {
      localJsonCache.set(fullPath, {
        fullPath,
        mtimeMs: stats.mtimeMs,
        ctimeMs: stats.ctimeMs,
        ino: stats.ino,
        size: stats.size,
        value: parsed,
      });
    } else {
      localJsonCache.delete(fullPath);
    }
    return parsed;
  } catch (error) {
    localJsonCache.delete(fullPath);
    if (error instanceof SyntaxError) {
      return null;
    }
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function readJsonFile(fileName: string): Promise<unknown> {
  if (shouldUseBlobStorage()) {
    const blobValue = await readBlobJsonFile(fileName);
    if (blobValue !== null) {
      return blobValue;
    }
    if (process.env.POE2ARB_STORAGE === "blob") {
      return null;
    }
  }

  return readFileJsonFile(fileName);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCurrentLeagueRow(value: unknown): boolean {
  return isRecord(value) && value.league === DEFAULT_LEAGUE && value.realm === DEFAULT_REALM;
}

function isValidMarketState(value: unknown): value is MarketState {
  if (!isRecord(value)) {
    return false;
  }
  if (value.league !== DEFAULT_LEAGUE || value.realm !== DEFAULT_REALM) {
    return false;
  }
  if (
    !Array.isArray(value.snapshots)
    || !Array.isArray(value.exchangeEdges)
    || !Array.isArray(value.recipes)
    || !Array.isArray(value.rawSamples)
    || !Array.isArray(value.sourceHealth)
    || !Array.isArray(value.notes)
  ) {
    return false;
  }
  return value.snapshots.every(isCurrentLeagueRow) && value.exchangeEdges.every(isCurrentLeagueRow);
}

function isValidStrategyArray(value: unknown): value is Strategy[] {
  return Array.isArray(value) && value.every(isCurrentLeagueRow);
}

function isValidBacktestResult(value: unknown): value is BacktestResult {
  return isRecord(value)
    && value.league === DEFAULT_LEAGUE
    && Array.isArray(value.trades)
    && value.trades.every(isRecord);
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
    localJsonCache.delete(targetPath);
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function loadMarketState(allowEmpty = true): Promise<MarketState> {
  const state = await readJsonFile(STATE_FILE);
  if (isValidMarketState(state)) {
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
  const strategies = await readJsonFile(STRATEGIES_FILE);
  return isValidStrategyArray(strategies) ? strategies : null;
}

export async function saveLatestStrategies(strategies: Strategy[]): Promise<void> {
  await writeJsonFile(STRATEGIES_FILE, strategies);
}

export async function loadLatestBacktest(): Promise<BacktestResult | null> {
  const result = await readJsonFile(BACKTEST_FILE);
  return isValidBacktestResult(result) ? result : null;
}

export async function saveLatestBacktest(result: BacktestResult): Promise<void> {
  await writeJsonFile(BACKTEST_FILE, result);
}
