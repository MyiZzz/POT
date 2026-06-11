import { promises as fs } from "fs";
import { get, put } from "@vercel/blob";
import path from "path";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import type { BacktestResult, MarketState, Strategy } from "@/lib/types";

const STATE_FILE = "market-state.json";
const STRATEGIES_FILE = "latest-strategies.json";
const BACKTEST_FILE = "latest-backtest.json";
const BLOB_PREFIX = "pot-cache";

export function shouldUseBlobStorage(): boolean {
  if (process.env.POE2ARB_STORAGE === "file") {
    return false;
  }
  return process.env.POE2ARB_STORAGE === "blob" || Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function blobPath(fileName: string): string {
  return `${BLOB_PREFIX}/${fileName}`;
}

export function getDataDir(): string {
  return path.join(process.cwd(), "data");
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
}

async function readJsonFile<T>(fileName: string): Promise<T | null> {
  if (shouldUseBlobStorage()) {
    const result = await get(blobPath(fileName), { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) {
      return null;
    }
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as T;
  }

  try {
    const text = await fs.readFile(path.join(process.cwd(), "data", fileName), "utf8");
    return JSON.parse(text) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return null;
    }
    throw error;
  }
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
  await fs.writeFile(path.join(process.cwd(), "data", fileName), body, "utf8");
}

export async function loadMarketState(allowFixture = true): Promise<MarketState> {
  const state = await readJsonFile<MarketState>(STATE_FILE);
  if (state) {
    return state;
  }
  return allowFixture ? fixtureMarketState : Promise.reject(new Error("No market state exists. Run data refresh first."));
}

export async function saveMarketState(state: MarketState): Promise<void> {
  await writeJsonFile(STATE_FILE, state);
}

export async function loadLatestStrategies(): Promise<Strategy[] | null> {
  return readJsonFile<Strategy[]>(STRATEGIES_FILE);
}

export async function saveLatestStrategies(strategies: Strategy[]): Promise<void> {
  await writeJsonFile(STRATEGIES_FILE, strategies);
}

export async function loadLatestBacktest(): Promise<BacktestResult | null> {
  return readJsonFile<BacktestResult>(BACKTEST_FILE);
}

export async function saveLatestBacktest(result: BacktestResult): Promise<void> {
  await writeJsonFile(BACKTEST_FILE, result);
}
