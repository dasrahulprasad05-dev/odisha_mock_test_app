import assert from "node:assert/strict";
import { before, describe, it, mock } from "node:test";
import { NextRequest, NextResponse } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";

process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? "email-verify-test-secret-key-32-chars-min";
process.env.DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://user:pass@localhost:5432/testdb";
process.env.RESEND_API_KEY = "re_test_mock_key_123456";
process.env.MAIL_FROM = "Exam Odia <noreply@examodia.online>";
process.env.MAIL_REPLY_TO = "examodiaofficial@gmail.com";

mock.module("next/server", {
  namedExports: {
    NextRequest,
    NextResponse,
    after: (fn: () => unknown) => {
      Promise.resolve(fn()).catch(() => undefined);
    },
  },
});

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({ get: () => undefined }),
  },
});

type MemUser = {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: "STUDENT" | "ADMIN";
  disabledAt: Date | null;
  emailVerifiedAt: Date | null;
  totpSecretEncrypted: string | null;
  lastTotpCounter: number;
  accessGrants: Array<{ status: string; startsAt: Date; expiresAt: Date }>;
};

type MemEmailToken = {
  id: string;
  userId: string;
  purpose: "PASSWORD_RESET" | "EMAIL_VERIFICATION";
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
};

describe("integration: student email verification & admin exemption", async () => {
  const usersById = new Map<string, MemUser>();
  const emailTokens = new Map<string, MemEmailToken>();
  const sessions: Array<{ id: string; userId: string; tokenHash: string }> = [];
  const sentEmails: Array<{ to: string[]; from: string; reply_to?: string; subject: string; html: string }> = [];
  let idSeq = 1;

  const mockPrisma = {
    authThrottle: {
      findMany: async () => [],
      findUnique: async () => null,
      upsert: async ({ create }: { create: { key: string } }) => ({ key: create.key, failures: 1, windowStartedAt: new Date(), blockedUntil: null }),
      update: async () => ({ failures: 1 }),
      deleteMany: async () => ({ count: 0 }),
    },
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.id) return usersById.get(where.id) ?? null;
        if (where.email) {
          return [...usersById.values()].find((u) => u.email === where.email) ?? null;
        }
        return null;
      },
      create: async ({ data }: { data: Omit<MemUser, "id" | "totpSecretEncrypted" | "lastTotpCounter" | "disabledAt"> }) => {
        const dup = [...usersById.values()].some((u) => u.email === data.email);
        if (dup) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        const created: MemUser = {
          id: `user-${idSeq++}`,
          email: data.email,
          displayName: data.displayName,
          passwordHash: data.passwordHash,
          role: data.role,
          disabledAt: null,
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          totpSecretEncrypted: null,
          lastTotpCounter: 0,
          accessGrants: [],
        };
        usersById.set(created.id, created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<MemUser> }) => {
        const u = usersById.get(where.id)!;
        Object.assign(u, data);
        return u;
      },
      updateMany: async ({ where, data }: { where: { id: string; lastTotpCounter?: { lt: number } }; data: Partial<MemUser> }) => {
        const u = usersById.get(where.id);
        if (!u) return { count: 0 };
        if (where.lastTotpCounter && !(u.lastTotpCounter < where.lastTotpCounter.lt)) return { count: 0 };
        Object.assign(u, data);
        return { count: 1 };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        usersById.delete(where.id);
        return {};
      },
    },
    accessGrant: {
      findFirst: async () => null,
    },
    emailToken: {
      deleteMany: async ({ where }: { where: { OR?: Array<{ userId?: string; purpose?: string; usedAt?: null; expiresAt?: { lte: Date } }>; userId?: string; purpose?: string; usedAt?: null } }) => {
        let count = 0;
        for (const [k, t] of emailTokens.entries()) {
          const matchDirect = where.userId && t.userId === where.userId && (!where.purpose || t.purpose === where.purpose) && (where.usedAt === undefined || t.usedAt === where.usedAt);
          const matchOr = where.OR?.some((cond) =>
            cond.expiresAt?.lte ? t.expiresAt <= cond.expiresAt.lte : cond.userId === t.userId && cond.purpose === t.purpose && t.usedAt === cond.usedAt,
          );
          if (matchDirect || matchOr) {
            emailTokens.delete(k);
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }: { data: Omit<MemEmailToken, "id" | "usedAt"> }) => {
        const tok: MemEmailToken = { id: `et-${idSeq++}`, usedAt: null, ...data };
        emailTokens.set(tok.tokenHash, tok);
        return tok;
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        const tok = emailTokens.get(where.tokenHash);
        if (!tok) return null;
        return { ...tok, user: usersById.get(tok.userId)! };
      },
      updateMany: async ({ where, data }: { where: { id: string; usedAt: null; expiresAt: { gt: Date } }; data: { usedAt: Date } }) => {
        for (const tok of emailTokens.values()) {
          if (tok.id === where.id && tok.usedAt === null && tok.expiresAt > where.expiresAt.gt) {
            tok.usedAt = data.usedAt;
            return { count: 1 };
          }
        }
        return { count: 0 };
      },
    },
    session: {
      create: async ({ data }: { data: { userId: string; tokenHash: string } }) => {
        sessions.push({ id: `sess-${sessions.length + 1}`, userId: data.userId, tokenHash: data.tokenHash });
        return {};
      },
      deleteMany: async () => ({ count: 0 }),
    },
    auditEvent: {
      create: async () => ({}),
    },
    $transaction: async <T>(arg: Promise<T>[] | ((tx: unknown) => Promise<T>)) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg(mockPrisma);
    },
  };

  mock.module("@/lib/prisma", {
    namedExports: {
      prisma: mockPrisma as unknown as PrismaClient,
    },
  });

  const { encryptTotpSecret, hashPassword } = await import("@/lib/auth");

  // Intercept Resend email POST calls in memory.
  before(() => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "https://api.resend.com/emails") {
        const body = JSON.parse(String(init?.body ?? "{}")) as (typeof sentEmails)[number];
        sentEmails.push(body);
        return new Response(JSON.stringify({ id: `msg-${sentEmails.length}` }), { status: 200 });
      }
      return origFetch(input, init);
    }) as typeof fetch;
  });

  it("blocks unverified student login, auto-signs in upon clicking verify link to home page, and exempts admin", async () => {
    const registerRoute = await import("@/app/api/auth/register/route");
    const loginRoute = await import("@/app/api/auth/login/route");
    const resendRoute = await import("@/app/api/auth/resend-verification/route");
    const verifyRoute = await import("@/app/api/auth/verify-email/route");

    // 1. Register new student -> returns verificationRequired, sets NO session cookie, sends Resend email
    const regRes = await registerRoute.POST(
      new NextRequest("https://www.examodia.online/api/auth/register", {
        method: "POST",
        headers: {
          origin: "https://www.examodia.online",
          "x-forwarded-proto": "https",
          "x-forwarded-host": "www.examodia.online",
        },
        body: JSON.stringify({
          displayName: "Asha Student",
          email: "asha@example.com",
          password: "password123",
        }),
      }),
    );
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as { ok: boolean; verificationRequired: boolean; email: string };
    assert.equal(regBody.ok, true);
    assert.equal(regBody.verificationRequired, true);
    assert.equal(regRes.cookies.get("odisha_prep_session"), undefined);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].from, "Exam Odia <noreply@examodia.online>");
    assert.equal(sentEmails[0].reply_to, "examodiaofficial@gmail.com");

    const firstTokenMatch = sentEmails[0].html.match(/\/api\/auth\/verify-email\?token=([^"&]+)/);
    assert.ok(firstTokenMatch);

    // 2. Student login before verification -> 403 EMAIL_NOT_VERIFIED
    const blockedLogin = await loginRoute.POST(
      new NextRequest("https://www.examodia.online/api/auth/login", {
        method: "POST",
        headers: { origin: "https://www.examodia.online" },
        body: JSON.stringify({ email: "asha@example.com", password: "password123" }),
      }),
    );
    assert.equal(blockedLogin.status, 403);
    const blockedBody = (await blockedLogin.json()) as { code: string };
    assert.equal(blockedBody.code, "EMAIL_NOT_VERIFIED");
    assert.equal(blockedLogin.cookies.get("odisha_prep_session"), undefined);

    // 3. Resend verification sends a new email and rotates old token
    const resendRes = await resendRoute.POST(
      new NextRequest("https://www.examodia.online/api/auth/resend-verification", {
        method: "POST",
        headers: {
          origin: "https://www.examodia.online",
          "x-forwarded-proto": "https",
          "x-forwarded-host": "www.examodia.online",
        },
        body: JSON.stringify({ email: "asha@example.com" }),
      }),
    );
    assert.equal(resendRes.status, 200);
    assert.equal(sentEmails.length, 2);

    // Old link is invalidated and redirects to /verify-email?status=invalid
    const staleVerify = await verifyRoute.GET(
      new NextRequest(`https://www.examodia.online/api/auth/verify-email?token=${firstTokenMatch[1]}`, {
        headers: { "x-forwarded-proto": "https", "x-forwarded-host": "www.examodia.online" },
      }),
    );
    assert.equal(staleVerify.status, 307);
    assert.ok(staleVerify.headers.get("location")?.includes("/verify-email?status=invalid"));

    // 4. Clicking fresh verify link activates user, sets session cookie, and redirects to home page /?verified=1
    const secondTokenMatch = sentEmails[1].html.match(/\/api\/auth\/verify-email\?token=([^"&]+)/);
    assert.ok(secondTokenMatch);
    const okVerify = await verifyRoute.GET(
      new NextRequest(`https://www.examodia.online/api/auth/verify-email?token=${secondTokenMatch[1]}`, {
        headers: { "x-forwarded-proto": "https", "x-forwarded-host": "www.examodia.online" },
      }),
    );
    assert.equal(okVerify.status, 307);
    assert.equal(okVerify.headers.get("location"), "https://www.examodia.online/?verified=1");
    assert.ok(okVerify.cookies.get("odisha_prep_session")?.value);

    // 5. Verified student can now log in normally
    const okLogin = await loginRoute.POST(
      new NextRequest("https://www.examodia.online/api/auth/login", {
        method: "POST",
        headers: { origin: "https://www.examodia.online" },
        body: JSON.stringify({ email: "asha@example.com", password: "password123" }),
      }),
    );
    assert.equal(okLogin.status, 200);

    // 6. Admin with emailVerifiedAt = null is NEVER blocked by student email verification
    const totpSecret = "JBSWY3DPEHPK3PXP";
    const { verifyTotp } = await import("@/lib/auth");
    // Compute valid 6-digit TOTP using current counter via brute? Simpler: createHmac directly:
    const { createHmac } = await import("node:crypto");
    const counter = Math.floor(Date.now() / 30_000);
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter));
    const key = Buffer.from("Hello!\xde\xad\xbe\xef", "latin1");
    const hmac = createHmac("sha1", key).update(msg).digest();
    const off = hmac[hmac.length - 1] & 0x0f;
    const code = String((hmac.readUInt32BE(off) & 0x7fffffff) % 1_000_000).padStart(6, "0");
    assert.ok(verifyTotp(totpSecret, code) !== null);

    usersById.set("admin-test", {
      id: "admin-test",
      email: "admin@examodia.online",
      displayName: "Admin",
      passwordHash: await hashPassword("adminpass123"),
      role: "ADMIN",
      disabledAt: null,
      emailVerifiedAt: null,
      totpSecretEncrypted: encryptTotpSecret(totpSecret),
      lastTotpCounter: 0,
      accessGrants: [],
    });
    const adminLogin = await loginRoute.POST(
      new NextRequest("https://www.examodia.online/api/auth/login", {
        method: "POST",
        headers: { origin: "https://www.examodia.online" },
        body: JSON.stringify({ email: "admin@examodia.online", password: "adminpass123", totpCode: code }),
      }),
    );
    assert.equal(adminLogin.status, 200);
  });
});
