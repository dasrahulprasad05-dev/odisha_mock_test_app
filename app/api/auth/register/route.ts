import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, authThrottleKey, clientAddress, createSession, hashPassword, readJsonLimited, recordThrottleFailure, throttleBlocked, SESSION_COOKIE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const Form = z.object({ displayName: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254), password: z.string().min(12).max(128) });

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let raw: unknown;
  try { raw = await readJsonLimited(request, 10_000); } catch (error) { return NextResponse.json({ error: "Check the form and try again." }, { status: error instanceof RangeError ? 413 : 400 }); }

  try {
    const ip = clientAddress(request);
    const failThrottle = await authThrottleKey(`register-fail:${ip}`);
    const burstThrottle = await authThrottleKey(`register-burst:${ip}`);
    if (await throttleBlocked(failThrottle) || await throttleBlocked(burstThrottle)) {
      return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });
    }
    const parsed = Form.safeParse(raw);
    if (!parsed.success) {
      await recordThrottleFailure(failThrottle, 12, 30 * 60_000, 30 * 60_000);
      return NextResponse.json({ error: "Enter your name, a valid email, and a password of at least 12 characters." }, { status: 400 });
    }
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.create({ data: { displayName: parsed.data.displayName.trim(), email, passwordHash: await hashPassword(parsed.data.password), role: "STUDENT" }, select: { id: true } });
    await recordThrottleFailure(burstThrottle, 25, 60 * 60_000, 15 * 60_000);
    const session = await createSession(user.id);
    const response = NextResponse.json({ ok: true, redirectTo: "/" }, { status: 201, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: session.expiresAt });
    return response;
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
