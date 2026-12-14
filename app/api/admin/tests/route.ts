import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireAdmin, requireRecentAdminMfa } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { invalidateTestCache } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const tests = await prisma.test.findMany({
    orderBy: [{ subject: "asc" }, { slug: "asc" }],
    select: {
      id: true,
      title: true,
      slug: true,
      subject: true,
      chapter: true,
      category: true,
      status: true,
      durationMins: true,
      totalMarks: true,
      publishedAt: true,
      _count: { select: { questions: true, attempts: true } },
    },
  });

  return NextResponse.json({ tests }, { headers: { "Cache-Control": "no-store" } });
}

const UpdateTestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set-status"),
    testId: z.string().cuid(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  }),
  z.object({
    action: z.literal("publish-subject"),
    subject: z.enum([
      "English",
      "Math",
      "Odia",
      "Reasoning",
      "Computer",
      "GK",
      "Physics",
      "Computer (Communication Constable)",
      "Paper 1",
      "Paper 2",
      "ALL",
    ]),
    status: z.enum(["DRAFT", "PUBLISHED"]),
  }),
  z.object({
    action: z.literal("publish-pending"),
    subject: z
      .enum([
        "English",
        "Math",
        "Odia",
        "Reasoning",
        "Computer",
        "GK",
        "Physics",
        "Computer (Communication Constable)",
        "Paper 1",
        "Paper 2",
        "ALL",
      ])
      .optional()
      .default("ALL"),
    testIds: z.array(z.string().cuid()).max(250).optional(),
  }),
]);

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireRecentAdminMfa();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 4000);
  } catch (error) {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = UpdateTestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid test status action." }, { status: 400 });
  }

  const now = new Date();
  if (parsed.data.action === "set-status") {
    const { testId, status } = parsed.data;
    const test = await prisma.test.findUnique({ where: { id: testId }, select: { id: true } });
    if (!test) return NextResponse.json({ error: "Test not found." }, { status: 404 });
    await prisma.$transaction([
      prisma.test.update({
        where: { id: testId },
        data: { status, publishedAt: status === "PUBLISHED" ? now : null },
      }),
      prisma.auditEvent.create({
        data: {
          actorId: auth.actor.id,
          action: `TEST_${status}`,
          entityType: "Test",
          entityId: testId,
        },
      }),
    ]);
    invalidateTestCache();
    return NextResponse.json({ ok: true });
  }

  if (parsed.data.action === "publish-pending") {
    const { subject, testIds } = parsed.data;
    const where = {
      status: "DRAFT" as const,
      ...(subject !== "ALL" ? { subject } : {}),
      ...(testIds?.length ? { id: { in: testIds } } : {}),
    };
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.test.updateMany({
        where,
        data: { status: "PUBLISHED", publishedAt: now },
      });
      await tx.auditEvent.create({
        data: {
          actorId: auth.actor.id,
          action: "TESTS_PUBLISH_PENDING",
          entityType: "Test",
          entityId: subject,
          details: { count: updated.count },
        },
      });
      return updated;
    });
    invalidateTestCache();
    return NextResponse.json({ ok: true, updatedCount: result.count });
  }

  const { subject, status } = parsed.data;
  const where = subject === "ALL" ? { status: { not: "ARCHIVED" as const } } : { subject, status: { not: "ARCHIVED" as const } };
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.test.updateMany({
      where,
      data: { status, publishedAt: status === "PUBLISHED" ? now : null },
    });
    await tx.auditEvent.create({
      data: {
        actorId: auth.actor.id,
        action: `TESTS_BULK_${status}`,
        entityType: "Test",
        entityId: subject,
        details: { count: updated.count },
      },
    });
    return updated;
  });

  invalidateTestCache();
  return NextResponse.json({ ok: true, updatedCount: result.count });
}
