import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { actorHasActivePack, apiOriginIsSame, getActor, readJsonLimited, requireStudentPack } from "@/lib/auth";
import {
  getSubjectCatalog,
  gradeAndSubmitAttempt,
  loadChapterTestQuestions,
  startOrResumeAttempt,
  type SubjectName,
} from "@/lib/test-engine";

export async function handleChapterCatalog(subject: SubjectName) {
  const actor = await getActor();
  const isAdmin = actor?.role === "ADMIN";
  const { chapters } = await getSubjectCatalog(subject, isAdmin);
  return NextResponse.json(
    {
      status: chapters.length ? "READY" : "UNPUBLISHED",
      chapters,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const PREVIEW_QUESTION_LIMIT = 5;

export async function handleChapterQuestions(
  request: NextRequest,
  subject: SubjectName,
  validChapters: number[],
) {
  const actor = await getActor();

  const chapterNo = Number(request.nextUrl.searchParams.get("chapter"));
  if (!Number.isInteger(chapterNo) || !validChapters.includes(chapterNo)) {
    return NextResponse.json({ error: `Choose a valid ${subject} chapter.` }, { status: 400 });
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
  const isAdmin = actor?.role === "ADMIN";
  const hasPack = actor ? await actorHasActivePack(actor) : false;
  const loaded = await loadChapterTestQuestions(subject, chapterNo, isAdmin);
  if (!loaded) {
    return NextResponse.json(
      { error: "This chapter is not published yet. Ask an administrator to publish it." },
      { status: 404 },
    );
  }

  if (!hasPack || !actor) {
    const previewQuestions = loaded.questions.slice(0, PREVIEW_QUESTION_LIMIT);
    return NextResponse.json(
      {
        preview: true,
        previewLimit: previewQuestions.length,
        totalQuestions: loaded.questions.length,
        attemptId: `preview-${loaded.test.id}`,
        testId: loaded.test.id,
        chapterNo,
        title: loaded.test.chapter ?? loaded.test.title,
        durationMinutes: loaded.test.durationMins,
        secondsLeft: loaded.test.durationMins * 60,
        resumed: false,
        savedAnswers: {},
        questions: previewQuestions,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const attempt = await startOrResumeAttempt({
    studentId: actor.id,
    testId: loaded.test.id,
    defaultDurationSeconds: loaded.test.durationMins * 60,
    requestedDurationSeconds: parsedDuration,
    resume,
  });

  return NextResponse.json(
    {
      preview: false,
      totalQuestions: loaded.questions.length,
      attemptId: attempt.attemptId,
      testId: loaded.test.id,
      chapterNo,
      title: loaded.test.chapter ?? loaded.test.title,
      durationMinutes: attempt.durationSeconds / 60,
      secondsLeft: attempt.secondsLeft,
      resumed: attempt.resumed,
      savedAnswers: attempt.savedAnswers,
      questions: loaded.questions,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const ChapterSubmissionSchema = z.object({
  attemptId: z.string().cuid(),
  chapterNo: z.number().int().min(1).max(50),
  questionIds: z.array(z.string().min(4).max(80)).min(1).max(500),
  answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
});

export async function handleChapterSubmit(
  request: NextRequest,
  subject: SubjectName,
  validChapters: number[],
) {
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

  const parsed = ChapterSubmissionSchema.safeParse(raw);
  if (
    !parsed.success ||
    !validChapters.includes(parsed.data.chapterNo) ||
    new Set(parsed.data.questionIds).size !== parsed.data.questionIds.length
  ) {
    return NextResponse.json({ error: "Check the test and try submitting again." }, { status: 400 });
  }

  const isAdmin = auth.actor.role === "ADMIN";
  const loaded = await loadChapterTestQuestions(subject, parsed.data.chapterNo, isAdmin);
  if (!loaded || loaded.questions.length !== parsed.data.questionIds.length) {
    return NextResponse.json({ error: "This chapter test could not be verified." }, { status: 400 });
  }

  const expectedIds = new Set(loaded.questions.map((q) => q.id));
  if (parsed.data.questionIds.some((id) => !expectedIds.has(id))) {
    return NextResponse.json({ error: "This chapter test could not be verified." }, { status: 400 });
  }

  const result = await gradeAndSubmitAttempt({
    attemptId: parsed.data.attemptId,
    studentId: auth.actor.id,
    expectedTestId: loaded.test.id,
    questionIds: parsed.data.questionIds,
    clientAnswers: parsed.data.answers,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.payload, { headers: { "Cache-Control": "no-store" } });
}
