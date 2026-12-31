import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  actorHasActivePack,
  apiOriginIsSame,
  authThrottleKey,
  getActor,
  readJsonLimited,
  recordThrottleFailure,
  requireActor,
  throttleBlocked,
} from "@/lib/auth";
import { getPaymentConfig, isValidUtr, normalizeUtr } from "@/lib/payments";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ClaimSchema = z.object({
  email: z.string().trim().email().max(254),
  payerName: z.string().trim().min(2).max(80),
  transactionRef: z.string().trim().min(6).max(60),
  note: z.string().trim().max(500).optional(),
});

export async function GET() {
  const config = getPaymentConfig();
  const actor = await getActor();

  const plan = {
    priceInr: config.priceInr,
    regularPriceInr: config.regularPriceInr,
    isOfferActive: config.isOfferActive,
    offerEndsAt: config.offerEndsAt,
    planDays: config.planDays,
    merchantName: config.merchantName,
    upiId: config.upiId,
    hasQr: config.configured,
  };

  if (!actor) {
    return NextResponse.json({ plan, user: null, requests: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const [packActive, requests] = await Promise.all([
    actorHasActivePack(actor),
    prisma.accessRequest.findMany({
      where: { studentId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        payerName: true,
        transactionRef: true,
        amountInr: true,
        planDays: true,
        note: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
      },
    }),
  ]);

  return NextResponse.json(
    {
      plan,
      user: {
        id: actor.id,
        email: actor.email,
        displayName: actor.displayName,
        role: actor.role,
        packActive,
      },
      requests,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ status: "red", error: "Request could not be verified." }, { status: 403 });
  }

  const auth = await requireActor();
  if (auth.response) return auth.response;
  if (auth.actor.role !== "STUDENT") {
    return NextResponse.json(
      { status: "red", error: "Switch to a student account to submit a payment claim." },
      { status: 403 },
    );
  }

  if (Number(request.headers.get("content-length") ?? 0) > 10_000) {
    return NextResponse.json({ status: "red", error: "Payment submission is too large." }, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 10_000);
  } catch (error) {
    return NextResponse.json(
      { status: "red", error: "Check your payment details and try again." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const throttleKey = await authThrottleKey(`payment-utr:${auth.actor.id}`);
  if (await throttleBlocked(throttleKey)) {
    return NextResponse.json(
      { status: "red", error: "Too many repeated attempts. Please wait 30 minutes or contact Support." },
      { status: 429 },
    );
  }

  const parsed = ClaimSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { status: "red", error: "Enter a valid email, payer name, and your 12-digit UTR number." },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  if (normalizedEmail !== auth.actor.email.toLowerCase()) {
    await recordThrottleFailure(throttleKey, 8, 30 * 60_000, 30 * 60_000);
    return NextResponse.json(
      {
        status: "red",
        code: "EMAIL_MISMATCH",
        error: `Entered email does not match your signed-in account (${auth.actor.email}).`,
      },
      { status: 409 },
    );
  }

  const normalizedUtr = normalizeUtr(parsed.data.transactionRef);
  if (!isValidUtr(normalizedUtr)) {
    await recordThrottleFailure(throttleKey, 8, 30 * 60_000, 30 * 60_000);
    return NextResponse.json(
      {
        status: "red",
        code: "INVALID_UTR",
        error: "Invalid UTR format. Enter the 12-digit UPI UTR / reference number from your payment receipt.",
      },
      { status: 400 },
    );
  }

  if (await actorHasActivePack(auth.actor)) {
    return NextResponse.json(
      {
        status: "red",
        code: "ALREADY_ACTIVE",
        error: "Your 6-month test pack is already active. Duplicate payment is not needed.",
      },
      { status: 409 },
    );
  }

  const existingPending = await prisma.accessRequest.findFirst({
    where: { studentId: auth.actor.id, status: "PENDING" },
    select: { id: true, transactionRef: true },
  });
  if (existingPending) {
    return NextResponse.json(
      {
        status: "red",
        code: "ALREADY_PENDING",
        error: `Duplicate email request: UTR ${existingPending.transactionRef} is already pending verification for this email.`,
      },
      { status: 409 },
    );
  }

  const existingUtr = await prisma.accessRequest.findUnique({
    where: { transactionRef: normalizedUtr },
    select: { id: true },
  });
  if (existingUtr) {
    await recordThrottleFailure(throttleKey, 8, 30 * 60_000, 30 * 60_000);
    return NextResponse.json(
      {
        status: "red",
        code: "DUPLICATE_UTR",
        error: `Duplicate UTR detected: ${normalizedUtr} has already been submitted and cannot be reused.`,
      },
      { status: 409 },
    );
  }

  const config = getPaymentConfig();
  try {
    const created = await prisma.$transaction(async (tx) => {
      const reqRecord = await tx.accessRequest.create({
        data: {
          studentId: auth.actor.id,
          payerName: parsed.data.payerName,
          transactionRef: normalizedUtr,
          amountInr: config.priceInr,
          planDays: config.planDays,
          note: parsed.data.note || null,
          status: "PENDING",
        },
        select: {
          id: true,
          payerName: true,
          transactionRef: true,
          amountInr: true,
          planDays: true,
          note: true,
          status: true,
          createdAt: true,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: auth.actor.id,
          action: "PAYMENT_UTR_SUBMITTED",
          entityType: "AccessRequest",
          entityId: reqRecord.id,
          details: { transactionRef: normalizedUtr, amountInr: config.priceInr, planDays: config.planDays },
        },
      });
      return reqRecord;
    });

    return NextResponse.json(
      {
        status: "green",
        message: `UTR ${normalizedUtr} verified as unique and saved! Pending admin approval for ₹${config.priceInr} (${config.planDays} days).`,
        request: created,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if ((error as { code?: unknown })?.code === "P2002") {
      return NextResponse.json(
        {
          status: "red",
          code: "DUPLICATE_UTR",
          error: `Duplicate UTR detected: ${normalizedUtr} has already been submitted and cannot be reused.`,
        },
        { status: 409 },
      );
    }
    throw error;
  }
}
