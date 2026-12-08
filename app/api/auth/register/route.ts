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
  const parsed = Form.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Enter your name, a valid email, and a password of at least 12 characters." }, { status: 400 });
  const ip = clientAddress(request);
  const throttle = await authThrottleKey(`register:${ip}`);
  if (await throttleBlocked(throttle)) return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });
  await recordThrottleFailure(throttle, 8, 60 * 60_000, 60 * 60_000);
  const email = parsed.data.email.toLowerCase();
  try {
    const user = await prisma.user.create({ data: { displayName: parsed.data.displayName.trim(), email, passwordHash: await hashPassword(parsed.data.password), role: "STUDENT" }, select: { id: true } });
    const session = await createSession(user.id);
    const response = NextResponse.json({ ok: true, redirectTo: "/reasoning" }, { status: 201, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: session.expiresAt });
    return response;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "We could not create this account. Try signing in or use another email." }, { status: 409 });
    throw error;
  }
}
