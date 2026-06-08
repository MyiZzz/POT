import { NextResponse } from "next/server";
import { getIngestionStatus } from "@/lib/ingestion/status";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getIngestionStatus());
}
