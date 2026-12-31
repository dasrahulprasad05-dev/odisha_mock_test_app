import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { getEffectivePackPrice } from "@/lib/launch-offer";

export type PaymentConfig = {
  upiId: string;
  merchantName: string;
  priceInr: number;
  regularPriceInr: number;
  isOfferActive: boolean;
  offerEndsAt: string;
  planDays: number;
  hasCustomQrImage: boolean;
  configured: boolean;
};

export function getPaymentConfig(nowMs = Date.now()): PaymentConfig {
  const upiId = (process.env.PAYMENT_UPI_ID ?? "").trim() || "9040786464@axl";
  const merchantName = (process.env.PAYMENT_MERCHANT_NAME ?? "Exam Odia").trim() || "Exam Odia";
  const rawPrice = Number(process.env.PAYMENT_PACK_PRICE_INR ?? "99");
  const pricing = getEffectivePackPrice(rawPrice, nowMs);
  const rawDays = Number(process.env.PAYMENT_PACK_DAYS ?? "180");
  const planDays = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 730 ? rawDays : 180;
  const customQrPath = path.join(process.cwd(), "public", "payment-qr.png");
  const hasCustomQrImage = fs.existsSync(customQrPath);

  return {
    upiId,
    merchantName,
    priceInr: pricing.priceInr,
    regularPriceInr: pricing.regularPriceInr,
    isOfferActive: pricing.isOfferActive,
    offerEndsAt: pricing.offerEndsAt,
    planDays,
    hasCustomQrImage,
    configured: Boolean(upiId || hasCustomQrImage),
  };
}

export function normalizeUtr(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export function isValidUtr(normalizedUtr: string): boolean {
  return /^[A-Z0-9]{12,24}$/.test(normalizedUtr);
}

export function buildUpiUri(config: PaymentConfig, note?: string): string {
  const params = new URLSearchParams({
    pa: config.upiId,
    pn: config.merchantName,
    am: String(config.priceInr),
    cu: "INR",
  });
  if (note) params.set("tn", note.slice(0, 50));
  return `upi://pay?${params.toString()}`;
}

export async function generateUpiQrBuffer(config: PaymentConfig, note?: string): Promise<Buffer> {
  const uri = buildUpiUri(config, note);
  return QRCode.toBuffer(uri, {
    type: "png",
    width: 640,
    margin: 3,
    errorCorrectionLevel: "M",
    color: { dark: "#171625", light: "#FFFFFF" },
  });
}
