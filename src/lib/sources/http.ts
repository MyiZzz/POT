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

export function getUserAgent(): string {
  return process.env.POE2ARB_USER_AGENT || DEFAULT_USER_AGENT;
}

export function excerptJson(value: unknown, maxLength = 1400): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (!text) {
    return "";
  }
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJson<T>(url: string, retries = 2): Promise<FetchJsonResult<T>> {
  let lastError = "";
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": getUserAgent(),
          Accept: "application/json,text/plain,*/*",
        },
        signal: controller.signal,
      });
      const text = await response.text();
      clearTimeout(timeout);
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
      clearTimeout(timeout);
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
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

export async function fetchText(url: string, retries = 1): Promise<FetchJsonResult<string>> {
  let lastError = "";
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": getUserAgent(),
          Accept: "text/html,text/plain,*/*",
        },
        signal: controller.signal,
      });
      const text = await response.text();
      clearTimeout(timeout);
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
      clearTimeout(timeout);
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
      }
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
