import { NextRequest, NextResponse } from "next/server";
import {
  defaultEventsLedgerPath,
  extractMarketEventFromText,
  readMarketEvents,
  recordMarketEvent,
  summarizeMarketEvents,
} from "@/lib/online/eventMonitor";

export async function GET() {
  const ledgerPath = defaultEventsLedgerPath();
  const events = readMarketEvents(ledgerPath);
  const summary = summarizeMarketEvents(events, ledgerPath);
  return NextResponse.json({ ok: true, summary });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < 4) {
    return NextResponse.json({ ok: false, error: "Field 'text' must be at least 4 characters." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title : undefined;
  const source = typeof body.source === "string" ? body.source : "manual_console";
  const ledgerPath = defaultEventsLedgerPath();

  const extracted = extractMarketEventFromText({ text, title, source });
  const { event, deduplicated } = recordMarketEvent(extracted, ledgerPath);
  const summary = summarizeMarketEvents(readMarketEvents(ledgerPath), ledgerPath);

  return NextResponse.json(
    { ok: true, deduplicated, event, summary },
    { status: deduplicated ? 200 : 201 },
  );
}
