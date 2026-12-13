import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  apiOriginIsSame,
  authThrottleKey,
  cleanupExpiredAuthRecords,
  clearThrottle,
  clientAddress,
  createSession,
  decryptAdminTotpSecret,
  readJsonLimited,
  recordThrottleFailure,
  SESSION_COOKIE,
  summarizeGrants,
  verifyPassword,
  verifyTotp,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const Form = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128), totpCode: z.string().max(12).optional() });
const DUMMY_HASH = `scrypt$16384$8$1$${"A".repeat(22)}$${"A".repeat(86)}`;

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let raw: unknown;
  try { raw = await readJsonLimited(request, 10_000); } catch (error) { return NextResponse.json({ error: "Check your details and try again." }, { status: error instanceof RangeError ? 413 : 400 }); }
  const parsed = Form.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Check your details and try again." }, { status: 400 });

  try {
    const email = parsed.data.email.toLowerCase();
    const ip = clientAddress(request);
    const [pairKey, ipKey] = await Promise.all([
      authThrottleKey(`login-pair:${ip}:${email}`),
      authThrottleKey(`login-ip:${ip}`),
    ]);

    const now = new Date();
    const [throttleRecords, user] = await Promise.all([
      prisma.authThrottle.findMany({
        where: { key: { in: [pairKey, ipKey] } },
        select: { key: true, blockedUntil: true },
      }),
      prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          passwordHash: true,
          disabledAt: true,
          emailVerifiedAt: true,
          totpSecretEncrypted: true,
          accessGrants: {
            orderBy: { createdAt: "desc" },
            take: 5,
            select: { status: true, startsAt: true, expiresAt: true },
          },
        },
      }),
    ]);

    if (throttleRecords.some((row) => row.blockedUntil && row.blockedUntil > now)) {
      return NextResponse.json({ error: "Too many sign-in attempts. Wait a little and try again." }, { status: 429 });
    }

    const passwordValid = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
    let mfaCounter: number | null = null;
    if (user?.role === "ADMIN" && user.totpSecretEncrypted && parsed.data.totpCode) {
      try { mfaCounter = verifyTotp(decryptAdminTotpSecret(user.totpSecretEncrypted), parsed.data.totpCode); } catch { mfaCounter = null; }
    }
    if (!user || !passwordValid || user.disabledAt || (user.role === "ADMIN" && mfaCounter === null)) {
      await Promise.all([
        recordThrottleFailure(pairKey, 6, 15 * 60_000, 15 * 60_000),
        recordThrottleFailure(ipKey, 30, 15 * 60_000, 15 * 60_000),
      ]);
      return NextResponse.json({ error: "Email, password, or verification code is incorrect." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (user.role === "ADMIN") {
      const consumed = await prisma.user.updateMany({ where: { id: user.id, lastTotpCounter: { lt: mfaCounter! } }, data: { lastTotpCounter: mfaCounter! } });
      if (!consumed.count) {
        await Promise.all([
          recordThrottleFailure(pairKey, 6, 15 * 60_000, 15 * 60_000),
          recordThrottleFailure(ipKey, 30, 15 * 60_000, 15 * 60_000),
        ]);
        return NextResponse.json({ error: "That verification code has already been used. Wait for a new code." }, { status: 401 });
      }
    } else if (!user.emailVerifiedAt) {
      return NextResponse.json(
        {
          error:
            "Please verify your email address before accessing Exam Odia. Check your inbox and Spam / Junk folder for the verification link.",
          code: "EMAIL_NOT_VERIFIED",
          email: user.email,
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const session = await createSession(user.id, user.role === "ADMIN");
    const shouldCleanup = Math.random() < 0.05;
    if (throttleRecords.length || shouldCleanup) {
      after(async () => {
        try {
          if (throttleRecords.length) {
            await Promise.all([clearThrottle(pairKey), clearThrottle(ipKey)]);
          }
          if (shouldCleanup) {
            await cleanupExpiredAuthRecords();
          }
        } catch {
          /* Ignore background auth cleanup failures */
        }
      });
    }

    const pack =
      user.role === "ADMIN"
        ? { active: true, status: "ADMIN", expiresAt: null }
        : summarizeGrants(user.accessGrants, now);

    const response = NextResponse.json(
      {
        ok: true,
        role: user.role,
        redirectTo: user.role === "ADMIN" ? "/admin" : "/dashboard",
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          pack,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: session.expiresAt });
    return response;
  } catch (error) {
    console.error("Login error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Sign-in service could not reach the database or server config. Check Vercel Environment Variables and redeploy." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
