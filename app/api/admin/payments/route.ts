import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { grantStudentAccessTx } from "@/lib/access-grants";
import { apiOriginIsSame, readJsonLimited, requireAdmin, requireRecentAdminMfa } from "@/lib/auth";
import { getRequestBaseUrl, sendPackApprovedEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ReviewSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    requestId: z.string().cuid(),
    days: z.number().int().min(1).max(730).optional(),
  }),
  z.object({
    action: z.literal("decline"),
    requestId: z.string().cuid(),
    reason: z.string().trim().max(300).optional(),
  }),
]);

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const requests = await prisma.accessRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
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
      student: { select: { id: true, displayName: true, email: true } },
    },
  });

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;
  return NextResponse.json({ requests, pendingCount }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireRecentAdminMfa();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 4000);
  } catch (error) {
    return NextResponse.json(
      { error: "Check the payment action and try again." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = ReviewSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid payment review action." }, { status: 400 });
  }

  const existing = await prisma.accessRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: {
      id: true,
      studentId: true,
      transactionRef: true,
      planDays: true,
      status: true,
      note: true,
      student: { select: { id: true, email: true, displayName: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Payment request was not found." }, { status: 404 });
  }
  if (existing.status !== "PENDING") {
    return NextResponse.json({ error: "This payment request has already been reviewed." }, { status: 409 });
  }

  const now = new Date();
  if (parsed.data.action === "decline") {
    const declineReason = parsed.data.reason;
    try {
      await prisma.$transaction(async (tx) => {
        const updated = await tx.accessRequest.updateMany({
          where: { id: existing.id, status: "PENDING" },
          data: {
            status: "DECLINED",
            reviewedById: auth.actor.id,
            reviewedAt: now,
            ...(declineReason ? { note: declineReason } : {}),
          },
        });
        if (updated.count === 0) throw new Error("ALREADY_REVIEWED");
        await tx.auditEvent.create({
          data: {
            actorId: auth.actor.id,
            action: "PAYMENT_DECLINED",
            entityType: "AccessRequest",
            entityId: existing.id,
            details: {
              studentId: existing.studentId,
              transactionRef: existing.transactionRef,
              reason: declineReason ?? null,
            },
          },
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === "ALREADY_REVIEWED") {
        return NextResponse.json({ error: "This payment request has already been reviewed." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ ok: true, status: "DECLINED" });
  }

  const grantDays = parsed.data.days ?? existing.planDays;
  let grantResult: { created: Awaited<ReturnType<typeof grantStudentAccessTx>>["created"]; extended: boolean };
  try {
    grantResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.accessRequest.updateMany({
        where: { id: existing.id, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedById: auth.actor.id,
          reviewedAt: now,
        },
      });
      if (updated.count === 0) throw new Error("ALREADY_REVIEWED");
      return grantStudentAccessTx(tx, {
        studentId: existing.studentId,
        adminId: auth.actor.id,
        days: grantDays,
        requestId: existing.id,
        now,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ALREADY_REVIEWED") {
      return NextResponse.json({ error: "This payment request has already been reviewed." }, { status: 409 });
    }
    throw error;
  }
  const { created: grant, extended } = grantResult;

  const emailResult = await sendPackApprovedEmail({
    to: existing.student.email,
    displayName: existing.student.displayName,
    days: grantDays,
    expiresAt: grant.expiresAt,
    extended,
    appUrl: getRequestBaseUrl(request),
  });
  if (!emailResult.sent && emailResult.reason === "PROVIDER_ERROR") {
    console.error("Pack approval email failed:", emailResult.error);
  }

  return NextResponse.json({
    ok: true,
    status: "APPROVED",
    grant,
    emailSent: emailResult.sent,
    emailReason: emailResult.sent ? null : emailResult.reason,
  });
}
