import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiOriginIsSame,
  authThrottleKey,
  clientAddress,
  findBlockedThrottles,
  hashOpaqueToken,
  hashPassword,
  readJsonLimited,
  recordThrottleFailure,
  SESSION_COOKIE,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ResetSchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: z.string().min(6).max(128),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > 4_000) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 4_000);
  } catch (error) {
    return NextResponse.json(
      { error: "Check your new password and try again." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = ResetSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Use a valid reset link and a password of at least 6 characters." },
      { status: 400 },
    );
  }

  try {
    const ip = clientAddress(request);
    const ipKey = await authThrottleKey(`reset-ip:${ip}`);
    const blocked = await findBlockedThrottles([ipKey]);
    if (blocked.size > 0) {
      return NextResponse.json({ error: "Too many attempts. Wait a little and try again." }, { status: 429 });
    }

    const tokenHash = hashOpaqueToken(parsed.data.token);
    const now = new Date();
    const record = await prisma.emailToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, disabledAt: true } } },
    });

    if (
      !record ||
      record.purpose !== "PASSWORD_RESET" ||
      record.usedAt !== null ||
      record.expiresAt <= now ||
      record.user.disabledAt
    ) {
      await recordThrottleFailure(ipKey, 15, 30 * 60_000, 30 * 60_000);
      return NextResponse.json(
        { error: "This reset link is invalid or has expired. Request a new password reset link." },
        { status: 400 },
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!claimed.count) return false;

      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      });
      await tx.session.deleteMany({
        where: { userId: record.userId },
      });
      await tx.auditEvent.create({
        data: {
          actorId: record.userId,
          action: "PASSWORD_RESET",
          entityType: "User",
          entityId: record.userId,
        },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json(
        { error: "This reset link has already been used. Request a new password reset link." },
        { status: 400 },
      );
    }

    const response = NextResponse.json(
      { ok: true, redirectTo: "/login?reset=1" },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.delete(SESSION_COOKIE);
    return response;
  } catch (error) {
    console.error("Reset password error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Could not reset password right now. Try again shortly." },
      { status: 500 },
    );
  }
}
