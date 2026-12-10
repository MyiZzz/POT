import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import {
  appendCalibrationReceipt,
  calibrationReportMarkdown,
  defaultCalibrationLedgerPath,
  readCalibrationReceipts,
  summarizeCalibrationReceipts,
  type CalibrationReceipt,
} from "@/lib/online/calibrationLedger";
import { DEFAULT_LEAGUE } from "@/lib/types";

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }

  const ledgerPath = defaultCalibrationLedgerPath();
  const receipts = readCalibrationReceipts(ledgerPath);
  const summary = summarizeCalibrationReceipts(receipts, ledgerPath);

  if (format === "markdown") {
    return apiReportResponse(calibrationReportMarkdown(summary), "calibration-report.md");
  }

  return NextResponse.json({
    ok: true,
    summary,
    recentReceipts: receipts.slice(-20),
  });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const kind = body.kind === "reforge_drop" ? "reforge_drop" : "trade";
  const league = typeof body.league === "string" && body.league.trim() ? body.league.trim() : DEFAULT_LEAGUE;
  const recordedAtUtc = new Date().toISOString();
  const ledgerPath = defaultCalibrationLedgerPath();

  let receipt: CalibrationReceipt;
  if (kind === "reforge_drop") {
    const poolId = String(body.poolId ?? "").trim();
    const inputAssetId = String(body.inputAssetId ?? "").trim();
    const outputAssetId = String(body.outputAssetId ?? "").trim();
    const batches = Math.max(1, Math.floor(Number(body.batches ?? 1)));
    if (!poolId || !inputAssetId || !outputAssetId) {
      return NextResponse.json(
        { ok: false, error: "reforge_drop requires poolId, inputAssetId, and outputAssetId." },
        { status: 400 },
      );
    }
    receipt = {
      kind: "reforge_drop",
      recordedAtUtc,
      league,
      poolId,
      inputAssetId,
      outputAssetId,
      batches,
      ...(typeof body.note === "string" && body.note.trim() ? { note: body.note.trim() } : {}),
    };
  } else {
    const recipeId = String(body.recipeId ?? "").trim();
    const estimatedGold = Number(body.estimatedGold);
    const actualGold = Number(body.actualGold);
    const orderedInputQty = Number(body.orderedInputQty);
    const filledInputQty = Number(body.filledInputQty);
    const realizedNetRoi = Number(body.realizedNetRoi);
    if (
      !recipeId ||
      !Number.isFinite(estimatedGold) ||
      !Number.isFinite(actualGold) ||
      !Number.isFinite(orderedInputQty) ||
      !Number.isFinite(filledInputQty) ||
      !Number.isFinite(realizedNetRoi)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "trade receipt requires recipeId, estimatedGold, actualGold, orderedInputQty, filledInputQty, and realizedNetRoi.",
        },
        { status: 400 },
      );
    }
    const settleRaw = String(body.settlementAssetId ?? "divine").toLowerCase();
    const settlementAssetId = settleRaw === "chaos" || settleRaw === "exalted" ? settleRaw : "divine";
    receipt = {
      kind: "trade",
      recordedAtUtc,
      league,
      recipeId,
      settlementAssetId,
      estimatedGold,
      actualGold,
      orderedInputQty,
      filledInputQty,
      expectedSellMinutes: Number.isFinite(Number(body.expectedSellMinutes)) ? Number(body.expectedSellMinutes) : 60,
      actualSellMinutes: Number.isFinite(Number(body.actualSellMinutes)) ? Number(body.actualSellMinutes) : 60,
      predictedQ50Roi: Number.isFinite(Number(body.predictedQ50Roi)) ? Number(body.predictedQ50Roi) : 0,
      predictedQ10Roi: Number.isFinite(Number(body.predictedQ10Roi)) ? Number(body.predictedQ10Roi) : -0.05,
      realizedNetRoi,
      hadOrphanLeg: Boolean(body.hadOrphanLeg),
      ...(typeof body.note === "string" && body.note.trim() ? { note: body.note.trim() } : {}),
    };
  }

  appendCalibrationReceipt(receipt, ledgerPath);
  const summary = summarizeCalibrationReceipts(readCalibrationReceipts(ledgerPath), ledgerPath);
  return NextResponse.json({ ok: true, receipt, summary }, { status: 201 });
}
