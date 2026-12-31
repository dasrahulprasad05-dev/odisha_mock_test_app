import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual, createCipheriv, createDecipheriv } from "node:crypto";
import { cookies } from "next/headers";
import { getPaymentConfig } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const scrypt = (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) => new Promise<Buffer>((resolve, reject) => {
  scryptCallback(password, salt, keylen, options, (error, result) => error ? reject(error) : resolve(result));
});
export const SESSION_COOKIE = "odisha_prep_session";
const SESSION_DAYS = 7;
const DEFAULT_SCRYPT_COST = 16384;
const SCRYPT_PARAMS = { r: 8, p: 1, maxmem: 96 * 1024 * 1024 };

export type Actor = { id: string; email: string; displayName: string; role: "STUDENT" | "ADMIN"; mfaVerifiedAt: Date | null };

export async function requireActor() {
  const actor = await getActor();
  return actor ? { actor, response: null } : { actor: null, response: NextResponse.json({ error: "Sign in to continue." }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
}

export async function requireAdmin() {
  const auth = await requireActor();
  if (auth.response) return auth;
  if (auth.actor.role !== "ADMIN") return { actor: null, response: NextResponse.json({ error: "Administrator access is required." }, { status: 403, headers: { "Cache-Control": "no-store" } }) };
  return auth;
}

export async function requireRecentAdminMfa() {
  const auth = await requireAdmin();
  if (auth.response) return auth;
  if (!auth.actor.mfaVerifiedAt || Date.now() - auth.actor.mfaVerifiedAt.getTime() > 10 * 60_000) return { actor: null, response: NextResponse.json({ error: "For safety, sign in again with your administrator verification code before changing access." }, { status: 403, headers: { "Cache-Control": "no-store" } }) };
  return auth;
}

const actorActivePackMap = new WeakMap<Actor, boolean>();

export async function actorHasActivePack(actor: Actor) {
  if (actor.role !== "STUDENT") return true;
  return actorActivePackMap.get(actor) ?? (await hasActivePack(actor.id));
}

export async function requireStudentPack() {
  const auth = await requireActor();
  if (auth.response) return auth;
  if (!(await actorHasActivePack(auth.actor))) {
    const { priceInr } = getPaymentConfig();
    return { actor: null, response: NextResponse.json({ error: `Your test pack is not active yet. Pay ₹${priceInr} on the Payment page to unlock all mock tests.` }, { status: 403, headers: { "Cache-Control": "no-store" } }) };
  }
  return auth;
}

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("replace-with-")) throw new Error("Set a unique AUTH_SECRET of at least 32 characters before using authentication.");
  return createHash("sha256").update(secret).digest();
}

export function hashOpaqueToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function hashThrottleKey(value: string) { return createHmac("sha256", secretKey()).update(value).digest("hex"); }

export function clientAddress(request: Request) {
  const platformIp =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (platformIp || "unknown").slice(0, 80);
}

export async function readJsonLimited(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.body) throw new SyntaxError("Empty request body");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RangeError("Request body is too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: DEFAULT_SCRYPT_COST, ...SCRYPT_PARAMS });
  return `scrypt$${DEFAULT_SCRYPT_COST}$8$1$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, n, r, p, saltText, hashText] = encoded.split("$");
  if (algorithm !== "scrypt" || (n !== "16384" && n !== "32768") || r !== "8" || p !== "1" || !saltText || !hashText) return false;
  try {
    const expected = Buffer.from(hashText, "base64url");
    const actual = await scrypt(password, Buffer.from(saltText, "base64url"), expected.length, { N: Number(n), ...SCRYPT_PARAMS });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

export function encryptTotpSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

function decryptTotpSecret(encoded: string) {
  const [ivText, tagText, ciphertextText] = encoded.split(".");
  if (!ivText || !tagText || !ciphertextText) throw new Error("Invalid encrypted administrator MFA secret.");
  const decipher = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextText, "base64url")), decipher.final()]).toString("utf8");
}

function decodeBase32(value: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let buffer = 0;
  const bytes: number[] = [];
  for (const char of value.toUpperCase().replace(/=+$/, "")) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid administrator MFA secret.");
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); buffer &= (1 << bits) - 1; }
  }
  return Buffer.from(bytes);
}

export function verifyTotp(secret: string, token: string, now = Date.now()) {
  if (!/^\d{6}$/.test(token)) return null;
  const key = decodeBase32(secret);
  const current = Math.floor(now / 30_000);
  for (const counter of [current, current - 1, current + 1]) {
    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(BigInt(counter));
    const digest = createHmac("sha1", key).update(message).digest();
    const offset = digest[digest.length - 1] & 0x0f;
    const binary = digest.readUInt32BE(offset) & 0x7fffffff;
    const expected = String(binary % 1_000_000).padStart(6, "0");
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return counter;
  }
  return null;
}

export function decryptAdminTotpSecret(encrypted: string) { return decryptTotpSecret(encrypted); }

export function prepareSessionData(mfaVerified = false) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return {
    token,
    tokenHash: hashOpaqueToken(token),
    expiresAt,
    mfaVerifiedAt: mfaVerified ? new Date() : null,
  };
}

export async function createSession(userId: string, mfaVerified = false) {
  const prepared = prepareSessionData(mfaVerified);
  await prisma.session.create({
    data: {
      tokenHash: prepared.tokenHash,
      userId,
      expiresAt: prepared.expiresAt,
      mfaVerifiedAt: prepared.mfaVerifiedAt,
    },
  });
  return { token: prepared.token, expiresAt: prepared.expiresAt };
}

export async function getActor(): Promise<Actor | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashOpaqueToken(token) },
    select: {
      id: true,
      expiresAt: true,
      mfaVerifiedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          disabledAt: true,
          emailVerifiedAt: true,
          accessGrants: {
            where: { status: "ACTIVE", startsAt: { lte: now }, expiresAt: { gt: now } },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt <= now) {
    if (session) await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (session.user.disabledAt || (session.user.role === "STUDENT" && session.user.emailVerifiedAt === null)) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  const actor: Actor = {
    id: session.user.id,
    email: session.user.email,
    displayName: session.user.displayName,
    role: session.user.role,
    mfaVerifiedAt: session.mfaVerifiedAt,
  };
  actorActivePackMap.set(actor, session.user.accessGrants.length > 0);
  return actor;
}

export function summarizeGrants(grants: Array<{ status: string; startsAt: Date; expiresAt: Date }>, now = new Date()) {
  const active = grants.find((grant) => grant.status === "ACTIVE" && grant.startsAt <= now && grant.expiresAt > now);
  if (active) {
    return { active: true, status: active.status, expiresAt: active.expiresAt.toISOString() };
  }
  const latest = grants[0];
  return { active: false, status: latest?.status ?? null, expiresAt: latest?.expiresAt.toISOString() ?? null };
}

export async function getPackSummary(userId: string) {
  const now = new Date();
  const active = await prisma.accessGrant.findFirst({
    where: { studentId: userId, status: "ACTIVE", startsAt: { lte: now }, expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
    select: { status: true, startsAt: true, expiresAt: true },
  });
  if (active) {
    return { active: true, status: active.status, expiresAt: active.expiresAt.toISOString() };
  }
  const latest = await prisma.accessGrant.findFirst({
    where: { studentId: userId },
    orderBy: { createdAt: "desc" },
    select: { status: true, expiresAt: true },
  });
  return { active: false, status: latest?.status ?? null, expiresAt: latest?.expiresAt.toISOString() ?? null };
}

export async function hasActivePack(userId: string) {
  const now = new Date();
  return Boolean(await prisma.accessGrant.findFirst({ where: { studentId: userId, status: "ACTIVE", startsAt: { lte: now }, expiresAt: { gt: now } }, select: { id: true } }));
}

export function apiOriginIsSame(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    const originHost = new URL(origin).host;
    const allowedHosts = new Set<string>([new URL(request.url).host]);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    if (forwardedHost) allowedHosts.add(forwardedHost);
    const hostHeader = request.headers.get("host")?.trim();
    if (hostHeader) allowedHosts.add(hostHeader);
    if (process.env.APP_URL) {
      try { allowedHosts.add(new URL(process.env.APP_URL).host); } catch { /* Ignore invalid APP_URL. */ }
    }
    return allowedHosts.has(originHost);
  } catch { return false; }
}

export async function authThrottleKey(scope: string) { return hashThrottleKey(scope); }

export async function throttleBlocked(key: string) {
  const record = await prisma.authThrottle.findUnique({ where: { key }, select: { blockedUntil: true } });
  return Boolean(record?.blockedUntil && record.blockedUntil > new Date());
}

export async function findBlockedThrottles(keys: string[]) {
  const records = await prisma.authThrottle.findMany({
    where: { key: { in: keys }, blockedUntil: { gt: new Date() } },
    select: { key: true },
  });
  return new Set(records.map((r) => r.key));
}

export async function recordThrottleFailure(key: string, limit: number, windowMs: number, blockMs: number) {
  const now = new Date();
  const existing = await prisma.authThrottle.findUnique({ where: { key } });
  const record = !existing || existing.windowStartedAt.getTime() + windowMs <= now.getTime()
    ? await prisma.authThrottle.upsert({ where: { key }, create: { key, failures: 1, windowStartedAt: now }, update: { failures: 1, windowStartedAt: now, blockedUntil: null } })
    : await prisma.authThrottle.update({ where: { key }, data: { failures: { increment: 1 } } });
  if (record.failures >= limit) await prisma.authThrottle.update({ where: { key }, data: { blockedUntil: new Date(now.getTime() + blockMs) } });
}

export async function clearThrottle(key: string) { await prisma.authThrottle.deleteMany({ where: { key } }); }

export async function cleanupExpiredAuthRecords() {
  const now = new Date();
  const staleWindow = new Date(now.getTime() - 24 * 60 * 60_000);
  await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.emailToken.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.authThrottle.deleteMany({
      where: {
        OR: [
          { blockedUntil: { lte: now } },
          { blockedUntil: null, windowStartedAt: { lte: staleWindow } },
        ],
      },
    }),
  ]);
}
