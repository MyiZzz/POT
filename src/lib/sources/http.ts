import type { RawSample } from "@/lib/types";

export type FetchJsonResult<T> = {
  ok: boolean;
  status: number;
  url: string;
  data?: T;
  excerpt: string;
  errorMessage?: string;
};

const DEFAULT_USER_AGENT = "POT-MVP/0.1 contact:local-dev";
const DEFAULT_FETCH_TIMEOUT_MS = 20_000;
const DEFAULT_JSON_RETRIES = 2;
const DEFAULT_TEXT_RETRIES = 1;
const MIN_FETCH_TIMEOUT_MS = 1_000;
const MAX_FETCH_TIMEOUT_MS = 60_000;
const MIN_FETCH_RETRIES = 0;
const MAX_FETCH_RETRIES = 5;

export function getUserAgent(): string {
  return process.env.POE2ARB_USER_AGENT || DEFAULT_USER_AGENT;
}

function boundedIntegerFromEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function getFetchTimeoutMs(): number {
  return boundedIntegerFromEnv("POE2ARB_FETCH_TIMEOUT_MS", DEFAULT_FETCH_TIMEOUT_MS, MIN_FETCH_TIMEOUT_MS, MAX_FETCH_TIMEOUT_MS);
}

export function getFetchRetries(fallback: number): number {
  return boundedIntegerFromEnv("POE2ARB_FETCH_RETRIES", fallback, MIN_FETCH_RETRIES, MAX_FETCH_RETRIES);
}

export function excerptJson(value: unknown, maxLength = 1400): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (!text) {
    return "";
  }
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

export function expectedRecordArray<T extends object>(value: unknown): { items: T[]; malformed: boolean; ignoredRows: number } {
  const rows = Array.isArray(value) ? value : [];
  const items = rows.filter((item): item is T => Boolean(item) && typeof item === "object");
  return {
    items,
    malformed: value !== undefined && value !== null && !Array.isArray(value),
    ignoredRows: rows.length - items.length,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJson<T>(url: string, retries = getFetchRetries(DEFAULT_JSON_RETRIES), timeoutMs = getFetchTimeoutMs()): Promise<FetchJsonResult<T>> {
  let lastError = "";
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": getUserAgent(),
          Accept: "application/json,text/plain,*/*",
        },
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        lastError = `HTTP ${response.status}: ${text.slice(0, 240)}`;
        if (attempt < retries && response.status >= 500) {
          await sleep(400 * 2 ** attempt);
          continue;
        }
        return {
          ok: false,
          status: response.status,
          url,
          excerpt: text.slice(0, 1400),
          errorMessage: lastError,
        };
      }
      return {
        ok: true,
        status: response.status,
        url,
        data: JSON.parse(text) as T,
        excerpt: text.slice(0, 1400),
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    ok: false,
    status: 0,
    url,
    excerpt: "",
    errorMessage: lastError,
  };
}

export async function fetchText(url: string, retries = getFetchRetries(DEFAULT_TEXT_RETRIES), timeoutMs = getFetchTimeoutMs()): Promise<FetchJsonResult<string>> {
  let lastError = "";
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": getUserAgent(),
          Accept: "text/html,text/plain,*/*",
        },
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        lastError = `HTTP ${response.status}: ${text.slice(0, 240)}`;
        return {
          ok: false,
          status: response.status,
          url,
          excerpt: text.slice(0, 1400),
          errorMessage: lastError,
        };
      }
      return {
        ok: true,
        status: response.status,
        url,
        data: text,
        excerpt: text.slice(0, 1400),
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  return {
    ok: false,
    status: 0,
    url,
    excerpt: "",
    errorMessage: lastError,
  };
}

export function rawSampleFromFetch(sourceId: string, result: FetchJsonResult<unknown>, capturedAt: string): RawSample {
  return {
    sourceId,
    capturedAt,
    endpoint: result.url,
    statusCode: result.status || undefined,
    excerpt: result.ok ? result.excerpt : result.errorMessage || result.excerpt,
  };
}
