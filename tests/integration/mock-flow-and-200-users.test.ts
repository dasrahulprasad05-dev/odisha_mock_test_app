import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { before, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPaymentConfig } from "@/lib/payments";

process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? "integration-test-secret-key-32-chars-minimum";
process.env.DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://user:pass@localhost:5432/testdb";

const cookieContext = new AsyncLocalStorage<string>();

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: (name: string) => {
        if (name !== "odisha_prep_session") return undefined;
        const val = cookieContext.getStore();
        return val ? { value: val } : undefined;
      },
    }),
  },
});

const tokenMap = new Map<string, string>();

type MemTest = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  exam: string;
  subject: string;
  chapter: string | null;
  category: "FULL_LENGTH" | "CHAPTER_WISE";
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  durationMins: number;
  totalMarks: number;
  negativeMarks: number;
  publishedAt: Date | null;
};

type MemQuestion = {
  id: string;
  testId: string;
  position: number;
  section: string | null;
  prompt: string;
  focusWord: string | null;
  explanation: string;
  isOriginal: boolean;
  marks: number;
  options: Array<{ id: string; label: string; text: string; isCorrect: boolean }>;
  media: Array<{ storageKey: string; mimeType: string; altText: string; position: number; data: Buffer | null }>;
};

type MemAttempt = {
  id: string;
  studentId: string;
  testId: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED";
  startedAt: Date;
  durationSeconds: number;
  submittedAt: Date | null;
  score: number | null;
  correctCount: number | null;
  wrongCount: number | null;
  blankCount: number | null;
  answers: Array<{ questionId: string; optionId: string; option: { label: string } }>;
};

function makeCuidLike(prefix: string, idx: number) {
  return `cm${prefix}${String(idx).padStart(20, "0")}`.slice(0, 25);
}

describe("integration: admin pending filter/publish, 200 concurrent students, & assets", async () => {
  const { hashOpaqueToken } = await import("@/lib/auth");
  const { invalidateTestCache } = await import("@/lib/server-cache");

  const stats = {
    sessionFindUnique: 0,
    accessGrantFindFirst: 0,
    testFindMany: 0,
    testFindFirst: 0,
    questionFindMany: 0,
    transactionCalls: 0,
    assetFindFirst: 0,
  };

  const memTests: MemTest[] = [
    {
      id: makeCuidLike("t1", 1),
      title: "Mixed Mock Test – 06",
      slug: "paper-1-mixed-06",
      description: "Mixed 06",
      exam: "Odisha Police Constable",
      subject: "Paper 1",
      chapter: "Mixed Mock Test – 06",
      category: "FULL_LENGTH",
      status: "DRAFT",
      durationMins: 120,
      totalMarks: 100,
      negativeMarks: 0.25,
      publishedAt: null,
    },
    {
      id: makeCuidLike("t2", 2),
      title: "Day 1 Mock Test (Paper 1)",
      slug: "day-01-paper-1",
      description: "Day 1",
      exam: "Odisha Police Constable",
      subject: "Paper 1",
      chapter: "Day 1 Mock Test",
      category: "FULL_LENGTH",
      status: "PUBLISHED",
      durationMins: 120,
      totalMarks: 100,
      negativeMarks: 0.25,
      publishedAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      id: makeCuidLike("t3", 3),
      title: "Math · Number System",
      slug: "math-ch01-number-system",
      description: "Number System",
      exam: "Odisha Police / OSSC / OSSSC",
      subject: "Math",
      chapter: "Number System",
      category: "CHAPTER_WISE",
      status: "PUBLISHED",
      durationMins: 225,
      totalMarks: 10,
      negativeMarks: 0,
      publishedAt: new Date("2026-12-01T00:00:00Z"),
    },
  ];

  const memQuestions: MemQuestion[] = [
    ...Array.from({ length: 100 }, (_, i) => {
      const qnum = i + 1;
      const qId = `paper-1-mixed-06-q${String(qnum).padStart(3, "0")}`;
      const section =
        qnum <= 20
          ? "Section A — GK"
          : qnum <= 40
            ? "Section B — Arithmetic"
            : qnum <= 60
              ? "Section C — Reasoning"
              : qnum <= 80
                ? "Section D — Odia"
                : "Section E — English";
      return {
        id: qId,
        testId: memTests[0].id,
        position: qnum,
        section,
        prompt: `Question ${qnum}\nପ୍ରଶ୍ନ ${qnum}`,
        focusWord: null,
        explanation: `Answer: (A) Opt A_${qnum}`,
        isOriginal: false,
        marks: 1,
        options: ["A", "B", "C", "D"].map((lbl) => ({
          id: `${qId}-opt-${lbl}`,
          label: lbl,
          text: `Opt ${lbl}_${qnum}`,
          isCorrect: lbl === "A",
        })),
        media:
          qnum === 81
            ? [
                {
                  storageKey: "question-images/full-mocks/mixed/mock-06-q081.png",
                  mimeType: "image/png",
                  altText: "Diagram Q81",
                  position: 0,
                  data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
                },
              ]
            : [],
      };
    }),
    ...Array.from({ length: 10 }, (_, i) => {
      const qnum = i + 1;
      const qId = `math-ch01-q${String(qnum).padStart(3, "0")}`;
      return {
        id: qId,
        testId: memTests[2].id,
        position: qnum,
        section: "Number System",
        prompt: `Math Question ${qnum}`,
        focusWord: null,
        explanation: `Clue ${qnum}`,
        isOriginal: false,
        marks: 1,
        options: ["A", "B", "C", "D"].map((lbl) => ({
          id: `${qId}-opt-${lbl}`,
          label: lbl,
          text: `Math Opt ${lbl}_${qnum}`,
          isCorrect: lbl === "B",
        })),
        media: [],
      };
    }),
  ];

  const users = new Map<
    string,
    {
      id: string;
      email: string;
      displayName: string;
      role: "ADMIN" | "STUDENT";
      disabledAt: Date | null;
      hasPack: boolean;
    }
  >();
  users.set("admin-1", {
    id: "admin-1",
    email: "admin@examodia.in",
    displayName: "Admin",
    role: "ADMIN",
    disabledAt: null,
    hasPack: true,
  });
  users.set("student-expired", {
    id: "student-expired",
    email: "expired@examodia.in",
    displayName: "Expired",
    role: "STUDENT",
    disabledAt: null,
    hasPack: false,
  });
  users.set("student-expired-2", {
    id: "student-expired-2",
    email: "expired2@examodia.in",
    displayName: "Expired 2",
    role: "STUDENT",
    disabledAt: null,
    hasPack: false,
  });
  for (let i = 1; i <= 200; i += 1) {
    const id = `student-${String(i).padStart(3, "0")}`;
    users.set(id, {
      id,
      email: `${id}@examodia.in`,
      displayName: `Student ${i}`,
      role: "STUDENT",
      disabledAt: null,
      hasPack: true,
    });
  }

  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date; mfaVerifiedAt: Date | null }>();
  const futureDate = new Date(Date.now() + 86_400_000);
  tokenMap.set("admin-token", "admin-session");
  sessions.set(hashOpaqueToken("admin-token"), {
    id: "sess-admin",
    userId: "admin-1",
    expiresAt: futureDate,
    mfaVerifiedAt: new Date(),
  });
  sessions.set(hashOpaqueToken("admin-stale-token"), {
    id: "sess-admin-stale",
    userId: "admin-1",
    expiresAt: futureDate,
    mfaVerifiedAt: new Date(Date.now() - 20 * 60_000),
  });
  sessions.set(hashOpaqueToken("expired-pack-token"), {
    id: "sess-expired",
    userId: "student-expired",
    expiresAt: futureDate,
    mfaVerifiedAt: null,
  });
  sessions.set(hashOpaqueToken("expired-pack-token-2"), {
    id: "sess-expired-2",
    userId: "student-expired-2",
    expiresAt: futureDate,
    mfaVerifiedAt: null,
  });
  users.set("student-expired-2", {
    id: "student-expired-2",
    email: "expired2@examodia.in",
    displayName: "Expired 2",
    role: "STUDENT",
    disabledAt: null,
    hasPack: false,
  });
  for (let i = 1; i <= 200; i += 1) {
    const token = `tok-${String(i).padStart(3, "0")}`;
    sessions.set(hashOpaqueToken(token), {
      id: `sess-${i}`,
      userId: `student-${String(i).padStart(3, "0")}`,
      expiresAt: futureDate,
      mfaVerifiedAt: null,
    });
  }

  const memAttempts = new Map<string, MemAttempt>();
  const memThrottles = new Map<string, { key: string; failures: number; windowStartedAt: Date; blockedUntil: Date | null }>();
  const memRequests: Array<{
    id: string;
    studentId: string;
    payerName: string;
    transactionRef: string;
    amountInr: number;
    planDays: number;
    note: string | null;
    status: "PENDING" | "APPROVED" | "DECLINED";
    reviewedById: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
  }> = [];
  const memGrants: Array<{ id: string; studentId: string; requestId?: string; status: "ACTIVE" | "SUSPENDED" | "REVOKED"; expiresAt: Date }> = [];
  let reqCounter = 1;
  const auditLogs: Array<{ action: string; entityId: string; details: unknown }> = [];
  let attemptCounter = 1;

  const mockPrisma = {
    session: {
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        stats.sessionFindUnique += 1;
        const sess = sessions.get(where.tokenHash);
        if (!sess) return null;
        const user = users.get(sess.userId);
        if (!user) return null;
        return {
          id: sess.id,
          expiresAt: sess.expiresAt,
          mfaVerifiedAt: sess.mfaVerifiedAt,
          user: {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            role: user.role,
            disabledAt: user.disabledAt,
            accessGrants: user.hasPack ? [{ id: `grant-${user.id}` }] : [],
          },
        };
      },
      delete: async () => ({}),
    },
    accessGrant: {
      findFirst: async ({ where }: { where?: { studentId?: string; status?: string; expiresAt?: { gt?: Date } } }) => {
        stats.accessGrantFindFirst += 1;
        return (
          memGrants.find(
            (g) =>
              (!where?.studentId || g.studentId === where.studentId) &&
              (!where?.status || g.status === where.status) &&
              (!where?.expiresAt?.gt || g.expiresAt > where.expiresAt.gt),
          ) ?? null
        );
      },
      updateMany: async ({ where, data }: { where: { studentId: string; status: string }; data: { status: "REVOKED" } }) => {
        let count = 0;
        for (const g of memGrants) {
          if (g.studentId === where.studentId && g.status === where.status) {
            g.status = data.status;
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }: { data: { studentId: string; requestId?: string; expiresAt: Date } }) => {
        const g = {
          id: makeCuidLike("grant", memGrants.length + 1),
          studentId: data.studentId,
          requestId: data.requestId,
          status: "ACTIVE" as const,
          expiresAt: data.expiresAt,
        };
        memGrants.push(g);
        const u = users.get(data.studentId);
        if (u) u.hasPack = true;
        return g;
      },
    },
    accessRequest: {
      findMany: async () =>
        memRequests.map((r) => {
          const st = users.get(r.studentId)!;
          return { ...r, student: { id: st.id, displayName: st.displayName, email: st.email } };
        }),
      findFirst: async ({ where }: { where: { studentId?: string; status?: string } }) =>
        memRequests.find((r) => (!where.studentId || r.studentId === where.studentId) && (!where.status || r.status === where.status)) ??
        null,
      findUnique: async ({ where }: { where: { id?: string; transactionRef?: string } }) => {
        const found = memRequests.find(
          (r) => (where.id && r.id === where.id) || (where.transactionRef && r.transactionRef === where.transactionRef),
        );
        if (!found) return null;
        const st = users.get(found.studentId)!;
        return { ...found, student: { id: st.id, email: st.displayName, displayName: st.displayName } };
      },
      create: async ({ data }: { data: { studentId: string; payerName: string; transactionRef: string; amountInr: number; planDays: number; note: string | null; status: "PENDING" } }) => {
        if (memRequests.some((r) => r.transactionRef === data.transactionRef)) {
          const err = new Error("Unique constraint failed") as Error & { code: string };
          err.code = "P2002";
          throw err;
        }
        const rec = {
          id: makeCuidLike("payreq", reqCounter++),
          ...data,
          reviewedById: null,
          reviewedAt: null,
          createdAt: new Date(),
        };
        memRequests.push(rec);
        return rec;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status: string };
        data: { status: "APPROVED" | "DECLINED"; reviewedById: string; reviewedAt: Date; note?: string };
      }) => {
        let count = 0;
        for (const r of memRequests) {
          if (r.id === where.id && r.status === where.status) {
            r.status = data.status;
            r.reviewedById = data.reviewedById;
            r.reviewedAt = data.reviewedAt;
            if (data.note) r.note = data.note;
            count += 1;
          }
        }
        return { count };
      },
    },
    authThrottle: {
      findUnique: async ({ where }: { where: { key: string } }) => memThrottles.get(where.key) ?? null,
      upsert: async ({ where, create, update }: { where: { key: string }; create: { key: string; failures: number; windowStartedAt: Date }; update: { failures: number; windowStartedAt: Date; blockedUntil: Date | null } }) => {
        const existing = memThrottles.get(where.key);
        const rec = existing
          ? { ...existing, ...update }
          : { key: create.key, failures: create.failures, windowStartedAt: create.windowStartedAt, blockedUntil: null };
        memThrottles.set(where.key, rec);
        return rec;
      },
      update: async ({ where, data }: { where: { key: string }; data: { failures?: { increment: number }; blockedUntil?: Date } }) => {
        const existing = memThrottles.get(where.key)!;
        if (data.failures?.increment) existing.failures += data.failures.increment;
        if (data.blockedUntil) existing.blockedUntil = data.blockedUntil;
        return existing;
      },
    },
    test: {
      findMany: async ({ where }: { where?: { status?: { in?: string[] }; subject?: string; category?: string } }) => {
        stats.testFindMany += 1;
        return memTests
          .filter(
            (t) =>
              (!where?.subject || t.subject === where.subject) &&
              (!where?.category || t.category === where.category) &&
              (!where?.status?.in || where.status.in.includes(t.status)),
          )
          .map((t) => ({
            ...t,
            _count: { questions: t.id === memTests[0].id ? 100 : 100, attempts: 0 },
          }));
      },
      findFirst: async ({ where }: { where: { slug?: string; subject?: string; status?: { in?: string[] } } }) => {
        stats.testFindFirst += 1;
        return (
          memTests.find(
            (t) =>
              (!where.slug || t.slug === where.slug) &&
              (!where.subject || t.subject === where.subject) &&
              (!where.status?.in || where.status.in.includes(t.status)),
          ) ?? null
        );
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { status?: string; subject?: string; id?: { in?: string[] } };
        data: { status: MemTest["status"]; publishedAt: Date | null };
      }) => {
        let count = 0;
        for (const t of memTests) {
          if (where.status && t.status !== where.status) continue;
          if (where.subject && t.subject !== where.subject) continue;
          if (where.id?.in && !where.id.in.includes(t.id)) continue;
          t.status = data.status;
          t.publishedAt = data.publishedAt;
          count += 1;
        }
        return { count };
      },
    },
    question: {
      findMany: async ({ where }: { where: { testId?: string; id?: { in?: string[] } } }) => {
        stats.questionFindMany += 1;
        const list = where.testId
          ? memQuestions.filter((q) => q.testId === where.testId)
          : where.id?.in
            ? memQuestions.filter((q) => where.id!.in!.includes(q.id))
            : memQuestions;
        return list.map((q) => ({
          ...q,
          test: { slug: memTests[0].slug },
        }));
      },
    },
    option: {
      findFirst: async ({ where }: { where: { questionId: string; label: string } }) => {
        const q = memQuestions.find((item) => item.id === where.questionId);
        const opt = q?.options.find((o) => o.label === where.label);
        return opt && q ? { id: opt.id, question: { testId: q.testId } } : null;
      },
    },
    attempt: {
      findFirst: async ({ where }: { where: { id?: string; studentId: string; testId?: string; status?: string } }) => {
        for (const a of memAttempts.values()) {
          if (where.id && a.id !== where.id) continue;
          if (a.studentId !== where.studentId) continue;
          if (where.testId && a.testId !== where.testId) continue;
          if (where.status && a.status !== where.status) continue;
          const test = memTests.find((t) => t.id === a.testId)!;
          return { ...a, test };
        }
        return null;
      },
      create: async ({ data }: { data: { studentId: string; testId: string; status: "IN_PROGRESS"; durationSeconds: number } }) => {
        const id = makeCuidLike("att", attemptCounter++);
        const created: MemAttempt = {
          id,
          studentId: data.studentId,
          testId: data.testId,
          status: data.status,
          startedAt: new Date(),
          durationSeconds: data.durationSeconds,
          submittedAt: null,
          score: null,
          correctCount: null,
          wrongCount: null,
          blankCount: null,
          answers: [],
        };
        memAttempts.set(id, created);
        return { id };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { studentId: string; testId: string; status: string };
        data: { status: MemAttempt["status"] };
      }) => {
        let count = 0;
        for (const a of memAttempts.values()) {
          if (a.studentId === where.studentId && a.testId === where.testId && a.status === where.status) {
            a.status = data.status;
            count += 1;
          }
        }
        return { count };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemAttempt>;
      }) => {
        const a = memAttempts.get(where.id)!;
        Object.assign(a, data);
        return a;
      },
      groupBy: async () => [],
    },
    attemptAnswer: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { attemptId_questionId: { attemptId: string; questionId: string } };
        create: { attemptId: string; questionId: string; optionId: string };
        update: { optionId: string };
      }) => {
        const a = memAttempts.get(where.attemptId_questionId.attemptId)!;
        const optLabel = update.optionId.split("-opt-")[1] ?? "A";
        const existing = a.answers.find((ans) => ans.questionId === where.attemptId_questionId.questionId);
        if (existing) {
          existing.optionId = update.optionId;
          existing.option = { label: optLabel };
        } else {
          a.answers.push({ questionId: create.questionId, optionId: create.optionId, option: { label: optLabel } });
        }
        return {};
      },
      deleteMany: async ({ where }: { where: { attemptId: string; questionId?: string } }) => {
        const a = memAttempts.get(where.attemptId);
        if (!a) return { count: 0 };
        const beforeCount = a.answers.length;
        a.answers = where.questionId ? a.answers.filter((ans) => ans.questionId !== where.questionId) : [];
        return { count: beforeCount - a.answers.length };
      },
      createMany: async ({ data }: { data: Array<{ attemptId: string; questionId: string; optionId: string }> }) => {
        for (const row of data) {
          const a = memAttempts.get(row.attemptId)!;
          a.answers.push({
            questionId: row.questionId,
            optionId: row.optionId,
            option: { label: row.optionId.split("-opt-")[1] ?? "A" },
          });
        }
        return { count: data.length };
      },
    },
    questionAsset: {
      findFirst: async ({ where }: { where: { storageKey: string; question?: unknown } }) => {
        if (where.question) return null;
        stats.assetFindFirst += 1;
        const asset = memQuestions[80]?.media[0];
        if (asset && asset.storageKey === where.storageKey) {
          return { data: asset.data, mimeType: asset.mimeType };
        }
        return null;
      },
    },
    auditEvent: {
      create: async ({ data }: { data: { action: string; entityId: string; details: unknown } }) => {
        auditLogs.push(data);
        return data;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
      stats.transactionCalls += 1;
      return fn(mockPrisma);
    },
  };

  before(() => {
    (globalThis as unknown as { prisma?: PrismaClient }).prisma = mockPrisma as unknown as PrismaClient;
    invalidateTestCache();
  });

  it("enforces admin MFA and publishes ONLY pending tests via /api/admin/tests", async () => {
    const adminRoute = await import("@/app/api/admin/tests/route");

    // 1. Unauthenticated -> 401
    const unauthReq = new NextRequest("https://examodia.vercel.app/api/admin/tests", {
      method: "POST",
      headers: { origin: "https://examodia.vercel.app" },
      body: JSON.stringify({ action: "publish-pending", subject: "Paper 1", testIds: [memTests[0].id] }),
    });
    const unauthRes = await cookieContext.run("", () => adminRoute.POST(unauthReq));
    assert.equal(unauthRes.status, 401);

    // 2. Stale MFA admin -> 403
    const staleReq = new NextRequest("https://examodia.vercel.app/api/admin/tests", {
      method: "POST",
      headers: { origin: "https://examodia.vercel.app" },
      body: JSON.stringify({ action: "publish-pending", subject: "Paper 1", testIds: [memTests[0].id] }),
    });
    const staleRes = await cookieContext.run("admin-stale-token", () => adminRoute.POST(staleReq));
    assert.equal(staleRes.status, 403);

    // 3. Fresh MFA admin publishes ONLY pending DRAFT test -> 200
    const okReq = new NextRequest("https://examodia.vercel.app/api/admin/tests", {
      method: "POST",
      headers: { origin: "https://examodia.vercel.app" },
      body: JSON.stringify({ action: "publish-pending", subject: "Paper 1", testIds: [memTests[0].id, memTests[1].id] }),
    });
    const okRes = await cookieContext.run("admin-token", () => adminRoute.POST(okReq));
    assert.equal(okRes.status, 200);
    const body = (await okRes.json()) as { ok: boolean; updatedCount: number };
    assert.equal(body.updatedCount, 1);
    assert.equal(memTests[0].status, "PUBLISHED");
    assert.equal(auditLogs.at(-1)?.action, "TESTS_PUBLISH_PENDING");
  });

  it("handles 200 concurrent students opening, answering, and submitting Paper 1 with singleflight caching", async () => {
    const { handleFullPaperQuestions, handleFullPaperSubmit } = await import("@/lib/full-mock-api");
    const answerRoute = await import("@/app/api/attempts/answer/route");

    // Guard check: expired student pack rejected -> 403
    const expiredRes = await cookieContext.run("expired-pack-token", () =>
      handleFullPaperQuestions(
        new NextRequest("https://examodia.vercel.app/api/paper-1/questions?slug=paper-1-mixed-06"),
        "Paper 1",
      ),
    );
    assert.equal(expiredRes.status, 403);

    // Reset counters before 200-user stampede
    stats.questionFindMany = 0;
    stats.accessGrantFindFirst = 0;
    stats.transactionCalls = 0;

    // 1. 200 students load Paper 1 simultaneously
    const loadResults = await Promise.all(
      Array.from({ length: 200 }, (_, i) => {
        const tok = `tok-${String(i + 1).padStart(3, "0")}`;
        const req = new NextRequest("https://examodia.vercel.app/api/paper-1/questions?slug=paper-1-mixed-06");
        return cookieContext.run(tok, () => handleFullPaperQuestions(req, "Paper 1"));
      }),
    );

    assert.equal(loadResults.every((r) => r.status === 200), true);
    const payloads = (await Promise.all(loadResults.map((r) => r.json()))) as Array<{
      attemptId: string;
      durationMinutes: number;
      questions: Array<{ id: string }>;
    }>;
    assert.equal(payloads.every((p) => p.durationMinutes === 120 && p.questions.length === 100), true);
    // Crucial Neon scaling assertion: 200 simultaneous test loads triggered ONLY 1 question-bank query & 0 extra grant queries!
    assert.equal(stats.questionFindMany, 1);
    assert.equal(stats.accessGrantFindFirst, 0);

    // 2. 200 students save answers concurrently via /api/attempts/answer
    const answerResults = await Promise.all(
      payloads.map((p, i) => {
        const tok = `tok-${String(i + 1).padStart(3, "0")}`;
        const label = i % 5 === 0 ? "B" : "A"; // 40 students pick wrong (B), 160 pick right (A) on Q1
        const req = new NextRequest("https://examodia.vercel.app/api/attempts/answer", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({ attemptId: p.attemptId, questionId: "paper-1-mixed-06-q001", label }),
        });
        return cookieContext.run(tok, () => answerRoute.POST(req));
      }),
    );
    assert.equal(answerResults.every((r) => r.status === 200), true);
    assert.equal(stats.accessGrantFindFirst, 0);

    // 3. 200 students submit concurrently with matching client state -> skips delete/createMany transactions!
    stats.transactionCalls = 0;
    const questionIds = payloads[0].questions.map((q) => q.id);
    const submitResults = await Promise.all(
      payloads.map((p, i) => {
        const tok = `tok-${String(i + 1).padStart(3, "0")}`;
        const label = i % 5 === 0 ? "B" : "A";
        const req = new NextRequest("https://examodia.vercel.app/api/paper-1/submit", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({
            attemptId: p.attemptId,
            slug: "paper-1-mixed-06",
            questionIds,
            answers: { "paper-1-mixed-06-q001": label },
          }),
        });
        return cookieContext.run(tok, () => handleFullPaperSubmit(req, "Paper 1"));
      }),
    );

    assert.equal(submitResults.every((r) => r.status === 200), true);
    const graded = (await Promise.all(submitResults.map((r) => r.json()))) as Array<{
      netScore: number;
      accuracyPercent: number;
      unansweredCount: number;
    }>;
    assert.equal(graded[0].netScore, -0.25); // student 0 picked B (wrong)
    assert.equal(graded[1].netScore, 1); // student 1 picked A (correct)
    assert.equal(graded[1].unansweredCount, 99);
    // Synced answers skipped heavy deleteMany+createMany transactions for all 200 submissions!
    assert.equal(stats.transactionCalls, 0);
  });

  it("enforces path allowlist and ETag 304 caching on /api/assets/[...path]", async () => {
    const assetRoute = await import("@/app/api/assets/[...path]/route");
    stats.assetFindFirst = 0;

    // 1. Disallowed path -> 404
    const badReq = new Request("https://examodia.vercel.app/api/assets/secret/key.png");
    const badRes = await cookieContext.run("tok-001", () =>
      assetRoute.GET(badReq, { params: Promise.resolve({ path: ["secret", "key.png"] }) }),
    );
    assert.equal(badRes.status, 404);
    assert.equal(stats.assetFindFirst, 0);

    // 2. Valid Reasoning mixed diagram PNG -> 200 + ETag + immutable cache
    const validKey = ["question-images", "full-mocks", "mixed", "mock-06-q081.png"];
    const okReq = new Request("https://examodia.vercel.app/api/assets/question-images/full-mocks/mixed/mock-06-q081.png");
    const okRes = await cookieContext.run("tok-001", () =>
      assetRoute.GET(okReq, { params: Promise.resolve({ path: validKey }) }),
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("cache-control"), "private, max-age=604800, immutable");
    const etag = okRes.headers.get("etag");
    assert.ok(etag);
    assert.equal(stats.assetFindFirst, 1);

    // 3. Revalidate with ETag -> 304 Not Modified without DB query
    const cachedReq = new Request("https://examodia.vercel.app/api/assets/question-images/full-mocks/mixed/mock-06-q081.png", {
      headers: { "if-none-match": etag },
    });
    const cachedRes = await cookieContext.run("tok-001", () =>
      assetRoute.GET(cachedReq, { params: Promise.resolve({ path: validKey }) }),
    );
    assert.equal(cachedRes.status, 304);
    assert.equal(stats.assetFindFirst, 1);

    // 4. Guest requesting non-preview full-mock asset is rejected with 401
    const guestAssetRes = await assetRoute.GET(okReq, { params: Promise.resolve({ path: validKey }) });
    assert.equal(guestAssetRes.status, 401);
  });

  it("allows 5-question chapter-wise preview without submit while keeping Paper 1 & 2 locked", async () => {
    const { handleChapterQuestions, handleChapterSubmit } = await import("@/lib/chapter-api");
    const { handleFullPaperQuestions } = await import("@/lib/full-mock-api");
    const attemptsBefore = memAttempts.size;

    // 1. Guest visitor gets 5-question preview of Math Ch 1 without creating DB attempts
    const guestReq = new NextRequest("https://examodia.vercel.app/api/math/questions?chapter=1");
    const guestRes = await handleChapterQuestions(guestReq, "Math", [1]);
    assert.equal(guestRes.status, 200);
    const guestBody = (await guestRes.json()) as {
      preview: boolean;
      previewLimit: number;
      totalQuestions: number;
      questions: Array<{ id: string }>;
    };
    assert.equal(guestBody.preview, true);
    assert.equal(guestBody.previewLimit, 5);
    assert.equal(guestBody.totalQuestions, 10);
    assert.equal(guestBody.questions.length, 5);
    assert.equal(memAttempts.size, attemptsBefore);

    // 2. Unapproved student gets 5-question preview of chapter test, NOT submit
    const unapprovedReq = new NextRequest("https://examodia.vercel.app/api/math/questions?chapter=1");
    const unapprovedRes = await cookieContext.run("expired-pack-token", () =>
      handleChapterQuestions(unapprovedReq, "Math", [1]),
    );
    assert.equal(unapprovedRes.status, 200);
    const unapprovedBody = (await unapprovedRes.json()) as { preview: boolean; questions: Array<{ id: string }> };
    assert.equal(unapprovedBody.preview, true);
    assert.equal(unapprovedBody.questions.length, 5);
    assert.equal(memAttempts.size, attemptsBefore);

    const submitBlockedReq = new NextRequest("https://examodia.vercel.app/api/math/submit", {
      method: "POST",
      headers: { origin: "https://examodia.vercel.app" },
      body: JSON.stringify({
        attemptId: makeCuidLike("p", 99),
        chapterNo: 1,
        questionIds: unapprovedBody.questions.map((q) => q.id),
        answers: { [unapprovedBody.questions[0].id]: "B" },
      }),
    });
    const submitBlockedRes = await cookieContext.run("expired-pack-token", () =>
      handleChapterSubmit(submitBlockedReq, "Math", [1]),
    );
    assert.equal(submitBlockedRes.status, 403);

    // 3. Paper 1 & Paper 2 full-length mocks stay strictly locked for guests & unapproved students
    const paper1GuestRes = await handleFullPaperQuestions(
      new NextRequest("https://examodia.vercel.app/api/paper-1/questions?slug=paper-1-mixed-06"),
      "Paper 1",
    );
    assert.equal(paper1GuestRes.status, 401);

    const paper1UnapprovedRes = await cookieContext.run("expired-pack-token", () =>
      handleFullPaperQuestions(
        new NextRequest("https://examodia.vercel.app/api/paper-1/questions?slug=paper-1-mixed-06"),
        "Paper 1",
      ),
    );
    assert.equal(paper1UnapprovedRes.status, 403);

    // 4. Approved student receives full 10 questions
    const fullRes = await cookieContext.run("tok-001", () =>
      handleChapterQuestions(new NextRequest("https://examodia.vercel.app/api/math/questions?chapter=1"), "Math", [1]),
    );
    assert.equal(fullRes.status, 200);
    const fullBody = (await fullRes.json()) as { preview: boolean; questions: Array<{ id: string }> };
    assert.equal(fullBody.preview, false);
    assert.equal(fullBody.questions.length, 10);
  });

  it("enforces unique UTR + email duplicate checks (red/green) and admin payment approval", async () => {
    const paymentsRoute = await import("@/app/api/payments/route");
    const adminPaymentsRoute = await import("@/app/api/admin/payments/route");

    // 1. Mismatched email -> 409 red EMAIL_MISMATCH
    const mismatchRes = await cookieContext.run("expired-pack-token", () =>
      paymentsRoute.POST(
        new NextRequest("https://examodia.vercel.app/api/payments", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({
            email: "someone-else@examodia.in",
            payerName: "Expired",
            transactionRef: "432198765432",
          }),
        }),
      ),
    );
    assert.equal(mismatchRes.status, 409);
    const mismatchBody = (await mismatchRes.json()) as { status: string; code: string };
    assert.equal(mismatchBody.status, "red");
    assert.equal(mismatchBody.code, "EMAIL_MISMATCH");

    // 2. Valid unique UTR + matching email -> 201 green PENDING
    const okRes = await cookieContext.run("expired-pack-token", () =>
      paymentsRoute.POST(
        new NextRequest("https://examodia.vercel.app/api/payments", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({
            email: "expired@examodia.in",
            payerName: "Expired Student",
            transactionRef: "4321 9876 5432",
          }),
        }),
      ),
    );
    assert.equal(okRes.status, 201);
    const okBody = (await okRes.json()) as { status: string; request: { id: string; transactionRef: string; amountInr: number; planDays: number } };
    assert.equal(okBody.status, "green");
    assert.equal(okBody.request.transactionRef, "432198765432");
    assert.equal(okBody.request.amountInr, getPaymentConfig().priceInr);
    assert.equal(okBody.request.planDays, 180);

    // 3. Same email trying second claim while pending -> 409 red ALREADY_PENDING
    const pendingRes = await cookieContext.run("expired-pack-token", () =>
      paymentsRoute.POST(
        new NextRequest("https://examodia.vercel.app/api/payments", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({
            email: "expired@examodia.in",
            payerName: "Expired Student",
            transactionRef: "999988887777",
          }),
        }),
      ),
    );
    assert.equal(pendingRes.status, 409);
    assert.equal(((await pendingRes.json()) as { code: string }).code, "ALREADY_PENDING");

    // 4. Another student trying to reuse same UTR -> 409 red DUPLICATE_UTR
    const dupUtrRes = await cookieContext.run("expired-pack-token-2", () =>
      paymentsRoute.POST(
        new NextRequest("https://examodia.vercel.app/api/payments", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({
            email: "expired2@examodia.in",
            payerName: "Cheater",
            transactionRef: "432198765432",
          }),
        }),
      ),
    );
    assert.equal(dupUtrRes.status, 409);
    assert.equal(((await dupUtrRes.json()) as { code: string }).code, "DUPLICATE_UTR");

    // 5. Admin with MFA approves payment -> activates 180-day pack
    const approveRes = await cookieContext.run("admin-token", () =>
      adminPaymentsRoute.POST(
        new NextRequest("https://examodia.vercel.app/api/admin/payments", {
          method: "POST",
          headers: { origin: "https://examodia.vercel.app" },
          body: JSON.stringify({ action: "approve", requestId: okBody.request.id }),
        }),
      ),
    );
    assert.equal(approveRes.status, 200);
    assert.equal(users.get("student-expired")?.hasPack, true);
  });
});
