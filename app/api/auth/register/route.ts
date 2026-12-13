import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiOriginIsSame,
  authThrottleKey,
  clientAddress,
  findBlockedThrottles,
  hashPassword,
  readJsonLimited,
  recordThrottleFailure,
} from "@/lib/auth";
import { issueStudentVerificationEmail } from "@/lib/email-verification";
import { getRequestBaseUrl, isMailerConfigured } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const Form = z.object({ displayName: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254), password: z.string().min(6).max(128) });

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (!isMailerConfigured()) {
    return NextResponse.json(
      { error: "Email verification service is temporarily unavailable. Check server email configuration." },
      { status: 503 },
    );
  }
  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let raw: unknown;
  try { raw = await readJsonLimited(request, 10_000); } catch (error) { return NextResponse.json({ error: "Check the form and try again." }, { status: error instanceof RangeError ? 413 : 400 }); }

  try {
    const ip = clientAddress(request);
    const [failThrottle, burstThrottle] = await Promise.all([
      authThrottleKey(`register-fail:${ip}`),
      authThrottleKey(`register-burst:${ip}`),
    ]);
    const blocked = await findBlockedThrottles([failThrottle, burstThrottle]);
    if (blocked.size > 0) {
      return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });
    }

    const parsed = Form.safeParse(raw);
    if (!parsed.success) {
      await recordThrottleFailure(failThrottle, 12, 30 * 60_000, 30 * 60_000);
      return NextResponse.json({ error: "Enter your name, a valid email, and a password of at least 6 characters." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);

    const user = await prisma.user.create({
      data: {
        displayName: parsed.data.displayName.trim(),
        email,
        passwordHash,
        role: "STUDENT",
        emailVerifiedAt: null,
      },
      select: { id: true, email: true, displayName: true, role: true },
    });

    const mailResult = await issueStudentVerificationEmail({
      userId: user.id,
      email: user.email,
      displayName: user.displayName,
      baseUrl: getRequestBaseUrl(request),
    });

    if (!mailResult.sent) {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      console.error("Registration verification email failed:", mailResult.error ?? mailResult.reason);
      return NextResponse.json(
        { error: "We could not send a verification email to that address. Please check the email address and try again." },
        { status: 502 },
      );
    }

    after(async () => {
      try {
        await recordThrottleFailure(burstThrottle, 25, 60 * 60_000, 15 * 60_000);
      } catch {
        /* Ignore background throttle update failures */
      }
    });

    return NextResponse.json(
      {
        ok: true,
        verificationRequired: true,
        email: user.email,
        message:
          "Verification link sent! Please check your email inbox and your Spam / Junk folder, then click Verify email to sign in automatically.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      try {
        const failThrottle = await authThrottleKey(`register-fail:${clientAddress(request)}`);
        await recordThrottleFailure(failThrottle, 12, 30 * 60_000, 30 * 60_000);
      } catch { /* Ignore throttle failure during error response */ }
      return NextResponse.json({ error: "We could not create this account. Try signing in or use another email." }, { status: 409 });
    }
    console.error("Register error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Registration service could not reach the database. Check server configuration." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
