import { NextRequest, NextResponse } from "next/server";
import { fetchOfficialPoe2PatchEvents } from "@/lib/online/patchFetcher";

export async function POST(request: NextRequest) {
  let count = 10;
  try {
    const body = (await request.json()) as { count?: number };
    if (typeof body?.count === "number" && Number.isFinite(body.count)) {
      count = body.count;
    }
  } catch {
    // Allow empty POST body
  }

  const result = await fetchOfficialPoe2PatchEvents({ count });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
