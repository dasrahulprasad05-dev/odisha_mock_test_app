import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiOriginIsSame,
  authThrottleKey,
  clientAddress,
  findBlockedThrottles,
  readJsonLimited,
  recordThrottleFailure,
} from "@/lib/auth";
import { issueStudentVerificationEmail } from "@/lib/email-verification";
import { getRequestBaseUrl, isMailerConfigured } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ResendSchema = z.object({
  email: z.string().trim().email().max(254),
});

const GENERIC_RESEND_MSG =
  "If an unverified student account exists for that email, we sent a fresh verification link. Check your inbox and Spam/Junk folder.";

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  if (!isMailerConfigured()) {
    return NextResponse.json(
      { error: "Email verification service is not configured yet. Add RESEND_API_KEY and MAIL_FROM in server environment variables." },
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

  const parsed = ResendSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const ip = clientAddress(request);

  try {
    const [ipKey, emailKey] = await Promise.all([
      authThrottleKey(`resend-verify-ip:${ip}`),
      authThrottleKey(`resend-verify-email:${ip}:${email}`),
    ]);
    const blocked = await findBlockedThrottles([ipKey, emailKey]);
    if (blocked.size > 0) {
      return NextResponse.json({ error: "Too many verification email requests. Wait a little and try again." }, { status: 429 });
    }

    await Promise.all([
      recordThrottleFailure(ipKey, 15, 30 * 60_000, 30 * 60_000),
      recordThrottleFailure(emailKey, 4, 15 * 60_000, 15 * 60_000),
    ]);

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true, role: true, disabledAt: true, emailVerifiedAt: true },
    });

    if (user && user.role === "STUDENT" && !user.disabledAt && !user.emailVerifiedAt) {
      const sendResult = await issueStudentVerificationEmail({
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        baseUrl: getRequestBaseUrl(request),
      });
      if (!sendResult.sent) {
        console.error("Resend verification email error:", sendResult.error ?? sendResult.reason);
        return NextResponse.json(
          { error: "Could not send verification email right now. Please try again shortly." },
          { status: 502 },
        );
      }
    }

    return NextResponse.json({ ok: true, message: GENERIC_RESEND_MSG }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Resend verification error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Verification service is temporarily unavailable." },
      { status: 500 },
    );
  }
}
