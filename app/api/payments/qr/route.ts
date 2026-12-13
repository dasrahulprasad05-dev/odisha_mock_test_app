import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { generateUpiQrBuffer, getPaymentConfig } from "@/lib/payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const config = getPaymentConfig();
  const download = request.nextUrl.searchParams.get("download") === "1";

  let pngBuffer: Buffer | null = null;
  if (config.hasCustomQrImage) {
    const customPath = path.join(process.cwd(), "public", "payment-qr.png");
    pngBuffer = fs.readFileSync(customPath);
  } else if (config.upiId) {
    pngBuffer = await generateUpiQrBuffer(config, `${config.merchantName} 6M Pack`);
  }

  if (!pngBuffer) {
    return NextResponse.json({ error: "Payment QR code is not configured yet." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      ...(download ? { "Content-Disposition": 'attachment; filename="ExamOdia-UPI-QR.png"' } : {}),
    },
  });
}
