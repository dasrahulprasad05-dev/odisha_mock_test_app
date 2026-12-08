import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, authThrottleKey, cleanupExpiredAuthRecords, clearThrottle, clientAddress, createSession, decryptAdminTotpSecret, hashPassword, readJsonLimited, recordThrottleFailure, throttleBlocked, verifyPassword, verifyTotp, SESSION_COOKIE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const Form = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128), totpCode: z.string().max(12).optional() });
const DUMMY_HASH = hashPassword("odisha-prep-invalid-login-dummy-password");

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
    const pairKey = await authThrottleKey(`login-pair:${ip}:${email}`);
    const ipKey = await authThrottleKey(`login-ip:${ip}`);
    if (await throttleBlocked(pairKey) || await throttleBlocked(ipKey)) return NextResponse.json({ error: "Too many sign-in attempts. Wait a little and try again." }, { status: 429 });
    const user = await prisma.user.findUnique({ where: { email } });
    const passwordValid = await verifyPassword(parsed.data.password, user?.passwordHash ?? await DUMMY_HASH);
    let mfaCounter: number | null = null;
    if (user?.role === "ADMIN" && user.totpSecretEncrypted && parsed.data.totpCode) {
      try { mfaCounter = verifyTotp(decryptAdminTotpSecret(user.totpSecretEncrypted), parsed.data.totpCode); } catch { mfaCounter = null; }
    }
    if (!user || !passwordValid || user.disabledAt || (user.role === "ADMIN" && mfaCounter === null)) {
      await Promise.all([recordThrottleFailure(pairKey, 6, 15 * 60_000, 15 * 60_000), recordThrottleFailure(ipKey, 30, 15 * 60_000, 15 * 60_000)]);
      return NextResponse.json({ error: "Email, password, or verification code is incorrect." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (user.role === "ADMIN") {
      const consumed = await prisma.user.updateMany({ where: { id: user.id, lastTotpCounter: { lt: mfaCounter! } }, data: { lastTotpCounter: mfaCounter! } });
      if (!consumed.count) {
        await Promise.all([recordThrottleFailure(pairKey, 6, 15 * 60_000, 15 * 60_000), recordThrottleFailure(ipKey, 30, 15 * 60_000, 15 * 60_000)]);
        return NextResponse.json({ error: "That verification code has already been used. Wait for a new code." }, { status: 401 });
      }
    }
    await Promise.all([clearThrottle(pairKey), clearThrottle(ipKey)]);
    if (Math.random() < 0.05) {
      void cleanupExpiredAuthRecords().catch(() => undefined);
    }
    const session = await createSession(user.id, user.role === "ADMIN");
    const response = NextResponse.json({ ok: true, role: user.role, redirectTo: user.role === "ADMIN" ? "/admin" : "/" }, { headers: { "Cache-Control": "no-store" } });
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
