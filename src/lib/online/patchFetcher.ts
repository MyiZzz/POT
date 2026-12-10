import { fetchJson } from "@/lib/sources/http";
import {
  defaultEventsLedgerPath,
  extractMarketEventFromText,
  readMarketEvents,
  recordMarketEvent,
  summarizeMarketEvents,
  type EventMonitorSummary,
  type ExtractedMarketEvent,
} from "@/lib/online/eventMonitor";

export const POE2_STEAM_APP_ID = 2694490;

type SteamNewsItem = {
  gid?: string;
  title?: string;
  url?: string;
  author?: string;
  contents?: string;
  feedlabel?: string;
  feedname?: string;
  date?: number;
};

type SteamNewsResponse = {
  appnews?: {
    appid?: number;
    newsitems?: SteamNewsItem[];
  };
};

export type PatchFetchResult = {
  ok: boolean;
  sourceUrl: string;
  fetchedCount: number;
  newlyRecordedCount: number;
  deduplicatedCount: number;
  events: ExtractedMarketEvent[];
  summary: EventMonitorSummary;
  errorMessage?: string;
};

/**
 * Method #21 Live Official PoE2 Patch/Announcement Fetcher via Steam Public Web API (AppID 2694490).
 * Strictly stamps system `firstKnownUtc` upon ingestion (anti-lookahead) and deduplicates via SHA-256.
 */
export async function fetchOfficialPoe2PatchEvents(options: {
  count?: number;
  ledgerPath?: string;
  configDir?: string;
} = {}): Promise<PatchFetchResult> {
  const count = Math.min(20, Math.max(1, Math.floor(options.count ?? 10)));
  const ledgerPath = options.ledgerPath ?? defaultEventsLedgerPath();
  const sourceUrl = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${POE2_STEAM_APP_ID}&count=${count}&maxlength=1400&format=json`;

  const res = await fetchJson<SteamNewsResponse>(sourceUrl);
  if (!res.ok || !res.data?.appnews?.newsitems) {
    const summary = summarizeMarketEvents(readMarketEvents(ledgerPath), ledgerPath);
    return {
      ok: false,
      sourceUrl,
      fetchedCount: 0,
      newlyRecordedCount: 0,
      deduplicatedCount: 0,
      events: [],
      summary,
      errorMessage: res.errorMessage ?? `Steam News API returned HTTP ${res.status}`,
    };
  }

  const items = res.data.appnews.newsitems;
  let newlyRecordedCount = 0;
  let deduplicatedCount = 0;
  const processed: ExtractedMarketEvent[] = [];

  for (const item of items) {
    const title = (item.title ?? "").trim();
    const contents = (item.contents ?? "").trim();
    if (!title && !contents) continue;
    const feed = item.feedname ?? item.feedlabel ?? "steam_poe2_news";
    const extracted = extractMarketEventFromText({
      title,
      text: `${title}\n${contents}`,
      source: `official_${feed}`.slice(0, 64),
      configDir: options.configDir,
    });
    const { event, deduplicated } = recordMarketEvent(extracted, ledgerPath);
    if (deduplicated) deduplicatedCount += 1;
    else newlyRecordedCount += 1;
    processed.push(event);
  }

  const summary = summarizeMarketEvents(readMarketEvents(ledgerPath), ledgerPath);
  return {
    ok: true,
    sourceUrl,
    fetchedCount: processed.length,
    newlyRecordedCount,
    deduplicatedCount,
    events: processed,
    summary,
  };
}
