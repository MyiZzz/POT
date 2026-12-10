import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { defaultDomainConfigDir, loadRecipesDomainConfig } from "@/lib/online/goldScheduler";

export type EventDirection =
  | "rule_change_freeze"
  | "supply_down"
  | "supply_up"
  | "demand_up"
  | "demand_down"
  | "neutral_watch";

export type EventLexiconConfig = {
  schema_version: string;
  version: string;
  direction_patterns: Record<Exclude<EventDirection, "neutral_watch">, string[]>;
  category_keywords: Record<string, string[]>;
};

export type ExtractedMarketEvent = {
  eventId: string;
  contentHash: string;
  firstKnownUtc: string;
  source: string;
  title: string;
  excerpt: string;
  effectiveWindow: "immediate" | "upcoming_patch" | "unknown";
  direction: EventDirection;
  triggerHardFreeze: boolean;
  confidence: number;
  matchedKeywords: string[];
  affectedCategories: string[];
  affectedAssetIds: string[];
  impactedRecipeIds: string[];
};

export type EventMonitorSummary = {
  generatedAtUtc: string;
  ledgerPath: string;
  totalEvents: number;
  activeFreezeAlerts: ExtractedMarketEvent[];
  recentEvents: ExtractedMarketEvent[];
};

type CatalogAssetEntry = {
  asset_id: string;
  name: string;
  category: string;
};

let cachedLexicon: EventLexiconConfig | null = null;
let cachedCatalogAssets: CatalogAssetEntry[] | null = null;

export function defaultEventsLedgerPath(cwd: string = process.cwd()): string {
  return path.join(cwd, "data", "events-ledger.jsonl");
}

export function loadEventLexicon(configDir: string = defaultDomainConfigDir()): EventLexiconConfig {
  if (cachedLexicon && configDir === defaultDomainConfigDir()) return cachedLexicon;
  const parsed = JSON.parse(readFileSync(path.join(configDir, "event_lexicon.v1.json"), "utf8")) as EventLexiconConfig;
  if (configDir === defaultDomainConfigDir()) cachedLexicon = parsed;
  return parsed;
}

function loadCatalogAssets(configDir: string = defaultDomainConfigDir()): CatalogAssetEntry[] {
  if (cachedCatalogAssets && configDir === defaultDomainConfigDir()) return cachedCatalogAssets;
  const p = path.join(configDir, "currency_exchange_catalog.v1.json");
  if (!existsSync(p)) return [];
  const raw = JSON.parse(readFileSync(p, "utf8")) as { assets?: CatalogAssetEntry[] };
  const assets = (raw.assets ?? []).filter((a) => a.asset_id && a.name && a.name.length >= 5);
  if (configDir === defaultDomainConfigDir()) cachedCatalogAssets = assets;
  return assets;
}

/**
 * Method #21: Extract structured market shock / rule-change events from raw patch notes or KOL text.
 * Deduplicates via SHA-256 content hash and stamps strict system `firstKnownUtc` (anti-lookahead).
 */
export function extractMarketEventFromText(
  params: {
    text: string;
    title?: string;
    source?: string;
    firstKnownUtc?: string;
    configDir?: string;
  },
): ExtractedMarketEvent {
  const configDir = params.configDir ?? defaultDomainConfigDir();
  const lexicon = loadEventLexicon(configDir);
  const recipesCfg = loadRecipesDomainConfig(configDir);
  const catalogAssets = loadCatalogAssets(configDir);

  const rawText = params.text.trim();
  const title = (params.title?.trim() || rawText.split(/\r?\n/)[0] || "Untitled Event").slice(0, 140);
  const source = (params.source?.trim() || "manual_paste").slice(0, 64);
  const combined = `${title}\n${rawText}`.toLowerCase();
  const contentHash = createHash("sha256").update(combined).digest("hex").slice(0, 16);
  const firstKnownUtc = params.firstKnownUtc ?? new Date().toISOString();

  // 1. Classify direction & matched keywords
  const dirOrder: Array<Exclude<EventDirection, "neutral_watch">> = [
    "rule_change_freeze",
    "supply_down",
    "supply_up",
    "demand_up",
    "demand_down",
  ];
  const matchedKeywords: string[] = [];
  const dirScores = new Map<EventDirection, number>();

  for (const dir of dirOrder) {
    const pats = lexicon.direction_patterns[dir] ?? [];
    let hits = 0;
    for (const pat of pats) {
      if (combined.includes(pat.toLowerCase())) {
        hits += 1;
        matchedKeywords.push(pat);
      }
    }
    if (hits > 0) dirScores.set(dir, hits);
  }

  let direction: EventDirection = "neutral_watch";
  if ((dirScores.get("rule_change_freeze") ?? 0) > 0) {
    direction = "rule_change_freeze";
  } else {
    let bestScore = 0;
    for (const [d, sc] of dirScores.entries()) {
      if (sc > bestScore) {
        bestScore = sc;
        direction = d;
      }
    }
  }

  // 2. Match categories
  const affectedCategories = new Set<string>();
  for (const [cat, kws] of Object.entries(lexicon.category_keywords)) {
    for (const kw of kws) {
      if (combined.includes(kw.toLowerCase())) {
        affectedCategories.add(cat);
        break;
      }
    }
  }

  // 3. Match concrete asset names from 661-asset Currency Exchange catalog
  const affectedAssetIds = new Set<string>();
  for (const asset of catalogAssets) {
    if (combined.includes(asset.name.toLowerCase())) {
      affectedAssetIds.add(asset.asset_id);
      affectedCategories.add(asset.category);
    }
  }

  // 4. Propagate to 1-hop deterministic recipe graph
  const impactedRecipeIds = new Set<string>();
  for (const rec of recipesCfg.deterministic_recipes) {
    const recAssetIds = new Set<string>();
    for (const i of rec.inputs) {
      recAssetIds.add(i.asset_id);
      for (const al of i.aliases ?? []) recAssetIds.add(al);
      if (combined.includes(i.name.toLowerCase())) affectedAssetIds.add(i.asset_id);
    }
    for (const o of rec.outputs) {
      recAssetIds.add(o.asset_id);
      for (const al of o.aliases ?? []) recAssetIds.add(al);
      if (combined.includes(o.name.toLowerCase())) affectedAssetIds.add(o.asset_id);
    }
    const touchesAsset = Array.from(recAssetIds).some((id) => affectedAssetIds.has(id));
    const touchesCat =
      (rec.family === "delirium_emotion_3to1" && affectedCategories.has("delirium")) ||
      (rec.family === "splinter_combine" && (affectedCategories.has("breach") || affectedCategories.has("delirium"))) ||
      (rec.family === "shard_combine" && affectedCategories.has("currency"));
    if (touchesAsset || touchesCat) {
      impactedRecipeIds.add(rec.id);
    }
  }

  const effectiveWindow: ExtractedMarketEvent["effectiveWindow"] =
    combined.includes("next week") || combined.includes("upcoming") || combined.includes("next patch") || combined.includes("下周")
      ? "upcoming_patch"
      : combined.includes("deployed") || combined.includes("live now") || combined.includes("hotfix") || combined.includes("已上线")
        ? "immediate"
        : "unknown";

  const triggerHardFreeze =
    direction === "rule_change_freeze" && (impactedRecipeIds.size > 0 || affectedCategories.size > 0 || matchedKeywords.length >= 2);
  const confidence = Math.min(0.98, Number((0.45 + 0.12 * matchedKeywords.length + 0.08 * affectedAssetIds.size).toFixed(2)));

  return {
    eventId: `evt_${contentHash}`,
    contentHash,
    firstKnownUtc,
    source,
    title,
    excerpt: rawText.slice(0, 280),
    effectiveWindow,
    direction,
    triggerHardFreeze,
    confidence,
    matchedKeywords: Array.from(new Set(matchedKeywords)).slice(0, 12),
    affectedCategories: Array.from(affectedCategories).sort(),
    affectedAssetIds: Array.from(affectedAssetIds).sort().slice(0, 20),
    impactedRecipeIds: Array.from(impactedRecipeIds).sort(),
  };
}

export function readMarketEvents(ledgerPath: string = defaultEventsLedgerPath()): ExtractedMarketEvent[] {
  if (!existsSync(ledgerPath)) return [];
  const raw = readFileSync(ledgerPath, "utf8");
  const seen = new Set<string>();
  const out: ExtractedMarketEvent[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const ev = JSON.parse(trimmed) as ExtractedMarketEvent;
      if (ev && ev.contentHash && !seen.has(ev.contentHash)) {
        seen.add(ev.contentHash);
        out.push(ev);
      }
    } catch {
      // Ignore malformed lines
    }
  }
  return out;
}

export function recordMarketEvent(
  event: ExtractedMarketEvent,
  ledgerPath: string = defaultEventsLedgerPath(),
): { event: ExtractedMarketEvent; deduplicated: boolean } {
  const existing = readMarketEvents(ledgerPath);
  const dup = existing.find((e) => e.contentHash === event.contentHash);
  if (dup) {
    return { event: dup, deduplicated: true };
  }
  mkdirSync(path.dirname(ledgerPath), { recursive: true });
  appendFileSync(ledgerPath, `${JSON.stringify(event)}\n`, "utf8");
  return { event, deduplicated: false };
}

export function summarizeMarketEvents(
  events: readonly ExtractedMarketEvent[],
  ledgerPath: string = defaultEventsLedgerPath(),
  freezeLookbackHours = 24,
): EventMonitorSummary {
  const nowMs = Date.now();
  const cutoff = nowMs - freezeLookbackHours * 3_600_000;
  const activeFreezeAlerts = events.filter(
    (e) => e.triggerHardFreeze && (Date.parse(e.firstKnownUtc) || 0) >= cutoff,
  );
  return {
    generatedAtUtc: new Date().toISOString(),
    ledgerPath,
    totalEvents: events.length,
    activeFreezeAlerts,
    recentEvents: [...events].reverse().slice(0, 20),
  };
}
