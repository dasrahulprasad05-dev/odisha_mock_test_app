import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, getActor, readJsonLimited, requireStudentPack } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  fullPaperDefaults,
  getFullPaperCatalog,
  gradeAndSubmitAttempt,
  loadFullPaperQuestions,
  startOrResumeAttempt,
  type FullPaperSubject,
} from "@/lib/test-engine";

export async function handleFullPaperCatalog(paper: FullPaperSubject) {
  const actor = await getActor();
  const isAdmin = actor?.role === "ADMIN";
  const defaults = fullPaperDefaults(paper);
  const { tests } = await getFullPaperCatalog(paper, isAdmin);

  if (!actor || !tests.length) {
    return NextResponse.json(
      {
        status: tests.length ? "READY" : "AWAITING_UPLOAD",
        scheme: defaults,
        tests: tests.map((test) => ({
          ...test,
          attemptsCount: 0,
          latestAttempt: null,
          activeAttempt: null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const testIds = tests.map((t) => t.id);
  const [submittedAttempts, inProgressAttempts] = await Promise.all([
    prisma.attempt.findMany({
      where: { studentId: actor.id, testId: { in: testIds }, status: "SUBMITTED" },
      orderBy: { submittedAt: "desc" },
      select: {
        id: true,
        testId: true,
        score: true,
        correctCount: true,
        wrongCount: true,
        blankCount: true,
        submittedAt: true,
      },
    }),
    prisma.attempt.findMany({
      where: { studentId: actor.id, testId: { in: testIds }, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        testId: true,
        startedAt: true,
        durationSeconds: true,
        _count: { select: { answers: true } },
      },
    }),
  ]);

  const countByTest = new Map<string, number>();
  const latestByTest = new Map<string, (typeof submittedAttempts)[number]>();
  for (const row of submittedAttempts) {
    countByTest.set(row.testId, (countByTest.get(row.testId) ?? 0) + 1);
    if (!latestByTest.has(row.testId)) {
      latestByTest.set(row.testId, row);
    }
  }

  const activeByTest = new Map<string, { id: string; answeredCount: number; secondsLeft: number }>();
  const nowMs = Date.now();
  for (const row of inProgressAttempts) {
    if (activeByTest.has(row.testId)) continue;
    const testMeta = tests.find((t) => t.id === row.testId);
    const totalDuration = row.durationSeconds ?? (testMeta?.durationMins ?? defaults.durationMins) * 60;
    const secondsLeft = Math.max(0, totalDuration - Math.floor((nowMs - row.startedAt.getTime()) / 1000));
    if (secondsLeft > 0) {
      activeByTest.set(row.testId, {
        id: row.id,
        answeredCount: row._count.answers,
        secondsLeft,
      });
    }
  }

  const enriched = tests.map((test) => {
    const latest = latestByTest.get(test.id);
    const correct = latest?.correctCount ?? 0;
    const wrong = latest?.wrongCount ?? 0;
    const blank = latest?.blankCount ?? 0;
    const attemptedQs = correct + wrong;
    const netScore = latest?.score ?? Number((correct * test.marksPerQuestion - wrong * test.negativeMarks).toFixed(2));
    const accuracyPercent = attemptedQs > 0 ? Math.round((correct / attemptedQs) * 100) : 0;
    const scorePercent = test.totalMarks > 0 ? Math.max(0, Math.round((netScore / test.totalMarks) * 100)) : 0;

    return {
      ...test,
      attemptsCount: countByTest.get(test.id) ?? 0,
      latestAttempt: latest
        ? {
            id: latest.id,
            netScore,
            maxMarks: test.totalMarks,
            scorePercent,
            accuracyPercent,
            correctCount: correct,
            wrongCount: wrong,
            blankCount: blank,
            submittedAt: (latest.submittedAt ?? new Date()).toISOString(),
          }
        : null,
      activeAttempt: activeByTest.get(test.id) ?? null,
    };
  });

  return NextResponse.json(
    {
      status: "READY",
      scheme: defaults,
      tests: enriched,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function handleFullPaperQuestions(request: NextRequest, paper: FullPaperSubject) {
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  const slug = request.nextUrl.searchParams.get("slug")?.trim() ?? "";
  if (!slug || slug.length > 120) {
    return NextResponse.json({ error: `Choose a valid ${paper} mock test.` }, { status: 400 });
  }

  const rawDuration = request.nextUrl.searchParams.get("durationSeconds");
  const parsedDuration = rawDuration ? Number(rawDuration) : undefined;
  if (
    rawDuration !== null &&
    (!Number.isInteger(parsedDuration) || parsedDuration! < 1 || parsedDuration! > 86_400)
  ) {
    return NextResponse.json({ error: "Choose a valid test duration (1 to 86,400 seconds)." }, { status: 400 });
  }

  const resume = request.nextUrl.searchParams.get("resume") === "1";
  const isAdmin = auth.actor.role === "ADMIN";
  const loaded = await loadFullPaperQuestions(paper, slug, isAdmin);
  if (!loaded) {
    return NextResponse.json(
      { error: `This ${paper} mock test is not published yet. Ask an administrator to publish it.` },
      { status: 404 },
    );
  }

  const attempt = await startOrResumeAttempt({
    studentId: auth.actor.id,
    testId: loaded.test.id,
    defaultDurationSeconds: loaded.test.durationMins * 60,
    requestedDurationSeconds: parsedDuration,
    resume,
  });

  return NextResponse.json(
    {
      attemptId: attempt.attemptId,
      testId: loaded.test.id,
      slug: loaded.test.slug,
      paper,
      title: loaded.test.title,
      durationMinutes: attempt.durationSeconds / 60,
      secondsLeft: attempt.secondsLeft,
      resumed: attempt.resumed,
      savedAnswers: attempt.savedAnswers,
      totalMarks: loaded.test.totalMarks,
      negativeMarks: loaded.test.negativeMarks,
      marksPerQuestion: loaded.test.marksPerQuestion,
      sections: loaded.sections,
      questions: loaded.questions,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const FullPaperSubmissionSchema = z.object({
  attemptId: z.string().cuid(),
  slug: z.string().min(3).max(120),
  questionIds: z.array(z.string().min(4).max(80)).min(1).max(300),
  answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
});

export async function handleFullPaperSubmit(request: NextRequest, paper: FullPaperSubject) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  if (Number(request.headers.get("content-length") ?? 0) > 128_000) {
    return NextResponse.json({ error: "That submission is too large." }, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 128_000);
  } catch (error) {
    return NextResponse.json(
      { error: "That submission could not be read." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = FullPaperSubmissionSchema.safeParse(raw);
  if (
    !parsed.success ||
    new Set(parsed.data.questionIds).size !== parsed.data.questionIds.length
  ) {
    return NextResponse.json({ error: "Check the test and try submitting again." }, { status: 400 });
  }

  const isAdmin = auth.actor.role === "ADMIN";
  const loaded = await loadFullPaperQuestions(paper, parsed.data.slug, isAdmin);
  if (!loaded || loaded.questions.length !== parsed.data.questionIds.length) {
    return NextResponse.json({ error: `This ${paper} mock test could not be verified.` }, { status: 400 });
  }

  const expectedIds = new Set(loaded.questions.map((q) => q.id));
  if (parsed.data.questionIds.some((id) => !expectedIds.has(id))) {
    return NextResponse.json({ error: `This ${paper} mock test could not be verified.` }, { status: 400 });
  }

  const result = await gradeAndSubmitAttempt({
    attemptId: parsed.data.attemptId,
    studentId: auth.actor.id,
    questionIds: parsed.data.questionIds,
    clientAnswers: parsed.data.answers,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.payload, { headers: { "Cache-Control": "no-store" } });
}
