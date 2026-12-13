import { NextRequest, NextResponse } from "next/server";
import {
  authThrottleKey,
  clientAddress,
  createSession,
  findBlockedThrottles,
  hashOpaqueToken,
  recordThrottleFailure,
  SESSION_COOKIE,
} from "@/lib/auth";
import { getRequestBaseUrl } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const baseUrl = getRequestBaseUrl(request);
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";

  if (token.length < 20 || token.length > 200) {
    return NextResponse.redirect(new URL("/verify-email?status=invalid", baseUrl));
  }

  try {
    const ip = clientAddress(request);
    const ipKey = await authThrottleKey(`verify-ip:${ip}`);
    const blocked = await findBlockedThrottles([ipKey]);
    if (blocked.size > 0) {
      return NextResponse.redirect(new URL("/verify-email?status=rate-limited", baseUrl));
    }

    const tokenHash = hashOpaqueToken(token);
    const now = new Date();
    const record = await prisma.emailToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, role: true, disabledAt: true, emailVerifiedAt: true } } },
    });

    if (
      !record ||
      record.purpose !== "EMAIL_VERIFICATION" ||
      record.usedAt !== null ||
      record.expiresAt <= now ||
      record.user.disabledAt ||
      record.user.role !== "STUDENT"
    ) {
      await recordThrottleFailure(ipKey, 20, 30 * 60_000, 30 * 60_000);
      return NextResponse.redirect(new URL("/verify-email?status=invalid", baseUrl));
    }

    const verified = await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!claimed.count) return false;

      await tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: record.user.emailVerifiedAt ?? now },
      });
      await tx.emailToken.deleteMany({
        where: { userId: record.userId, purpose: "EMAIL_VERIFICATION", usedAt: null },
      });
      await tx.auditEvent.create({
        data: {
          actorId: record.userId,
          action: "EMAIL_VERIFIED",
          entityType: "User",
          entityId: record.userId,
        },
      });
      return true;
    });

    if (!verified) {
      return NextResponse.redirect(new URL("/verify-email?status=invalid", baseUrl));
    }

    const session = await createSession(record.userId, false);
    const response = NextResponse.redirect(new URL("/?verified=1", baseUrl));
    response.cookies.set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: session.expiresAt,
    });
    return response;
  } catch (error) {
    console.error("Verify email error:", error instanceof Error ? error.message : error);
    return NextResponse.redirect(new URL("/verify-email?status=error", baseUrl));
  }
}
