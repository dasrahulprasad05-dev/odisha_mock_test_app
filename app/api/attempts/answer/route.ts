import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireStudentPack } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadTestOptionMap } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

const SaveAnswerSchema = z.object({
  attemptId: z.string().cuid(),
  questionId: z.string().min(4).max(80),
  label: z.enum(["A", "B", "C", "D"]).nullable(),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 2048);
  } catch (error) {
    return NextResponse.json(
      { error: "Answer could not be saved." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = SaveAnswerSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid answer data." }, { status: 400 });
  }

  if (parsed.data.label === null) {
    const attempt = await prisma.attempt.findFirst({
      where: { id: parsed.data.attemptId, studentId: auth.actor.id, status: "IN_PROGRESS" },
      select: { id: true },
    });
    if (!attempt) {
      return NextResponse.json({ error: "Active attempt not found." }, { status: 404 });
    }
    await prisma.attemptAnswer.deleteMany({
      where: { attemptId: attempt.id, questionId: parsed.data.questionId },
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const attempt = await prisma.attempt.findFirst({
    where: { id: parsed.data.attemptId, studentId: auth.actor.id, status: "IN_PROGRESS" },
    select: { id: true, testId: true },
  });
  if (!attempt) {
    return NextResponse.json({ error: "Active attempt not found." }, { status: 404 });
  }

  const optionMap = await loadTestOptionMap(attempt.testId);
  let optionId = optionMap.get(`${parsed.data.questionId}:${parsed.data.label}`) ?? null;
  if (!optionId) {
    const option = await prisma.option.findFirst({
      where: { questionId: parsed.data.questionId, label: parsed.data.label },
      select: { id: true, question: { select: { testId: true } } },
    });
    if (!option || option.question.testId !== attempt.testId) {
      return NextResponse.json({ error: "Selected option was not found." }, { status: 400 });
    }
    optionId = option.id;
  }

  await prisma.attemptAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId: attempt.id,
        questionId: parsed.data.questionId,
      },
    },
    create: {
      attemptId: attempt.id,
      questionId: parsed.data.questionId,
      optionId,
    },
    update: {
      optionId,
    },
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
