import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiOriginIsSame,
  authThrottleKey,
  clientAddress,
  findBlockedThrottles,
  hashOpaqueToken,
  readJsonLimited,
  recordThrottleFailure,
} from "@/lib/auth";
import { getRequestBaseUrl, isMailerConfigured, sendPasswordResetEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RequestSchema = z.object({
  email: z.string().trim().email().max(254),
});

const RESET_TTL_MINUTES = 30;
const GENERIC_OK_MESSAGE = "If an account exists for that email, we have sent a password reset link.";

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  if (!isMailerConfigured()) {
    return NextResponse.json(
      { error: "Email service is not configured yet. Add RESEND_API_KEY and MAIL_FROM in server environment variables." },
      { status: 503 },
    );
  }
  if (Number(request.headers.get("content-length") ?? 0) > 4_000) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 4_000);
  } catch (error) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const ip = clientAddress(request);

  try {
    const [ipKey, emailKey] = await Promise.all([
      authThrottleKey(`forgot-ip:${ip}`),
      authThrottleKey(`forgot-email:${ip}:${email}`),
    ]);
    const blocked = await findBlockedThrottles([ipKey, emailKey]);
    if (blocked.size > 0) {
      return NextResponse.json({ error: "Too many reset requests. Wait a little and try again." }, { status: 429 });
    }

    await Promise.all([
      recordThrottleFailure(ipKey, 15, 60 * 60_000, 60 * 60_000),
      recordThrottleFailure(emailKey, 5, 30 * 60_000, 30 * 60_000),
    ]);

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true, disabledAt: true },
    });

    if (user && !user.disabledAt) {
      const token = randomBytes(32).toString("base64url");
      const tokenHash = hashOpaqueToken(token);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + RESET_TTL_MINUTES * 60_000);

      await prisma.$transaction([
        prisma.emailToken.deleteMany({
          where: {
            OR: [
              { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null },
              { expiresAt: { lte: now } },
            ],
          },
        }),
        prisma.emailToken.create({
          data: {
            userId: user.id,
            purpose: "PASSWORD_RESET",
            tokenHash,
            expiresAt,
          },
        }),
      ]);

      const resetUrl = `${getRequestBaseUrl(request)}/reset-password?token=${encodeURIComponent(token)}`;
      const sendResult = await sendPasswordResetEmail({
        to: user.email,
        displayName: user.displayName,
        resetUrl,
        expiresMinutes: RESET_TTL_MINUTES,
      });

      if (!sendResult.sent) {
        console.error("Password reset email error:", sendResult.error ?? sendResult.reason);
      }
    }

    return NextResponse.json(
      { ok: true, message: GENERIC_OK_MESSAGE },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Forgot password error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Password reset service is temporarily unavailable. Check server configuration." },
      { status: 500 },
    );
  }
}
