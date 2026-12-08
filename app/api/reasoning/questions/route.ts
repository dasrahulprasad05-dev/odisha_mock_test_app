import { NextRequest, NextResponse } from "next/server";
import { requireStudentPack } from "@/lib/auth";
import { loadReasoningTestQuestions, startOrResumeAttempt, type ReasoningMode } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  const params = request.nextUrl.searchParams;
  const rawMode = params.get("mode") ?? "chapter";
  if (!(["chapter", "full", "expected"] as string[]).includes(rawMode)) {
    return NextResponse.json({ error: "Choose a valid test type." }, { status: 400 });
  }
  const mode = rawMode as ReasoningMode;
  const rawChapter = params.get("chapter");
  const chapterNo = rawChapter ? Number(rawChapter) : undefined;
  if (rawChapter && (!Number.isInteger(chapterNo) || chapterNo! < 1 || chapterNo! > 28)) {
    return NextResponse.json({ error: "Choose a valid chapter." }, { status: 400 });
  }
  const rawDuration = params.get("durationSeconds");
  const parsedDuration = rawDuration ? Number(rawDuration) : undefined;
  if (
    rawDuration !== null &&
    (!Number.isInteger(parsedDuration) || parsedDuration! < 1 || parsedDuration! > 86_400)
  ) {
    return NextResponse.json({ error: "Choose a valid test duration (1 to 86,400 seconds)." }, { status: 400 });
  }
  const resume = params.get("resume") === "1";

  const isAdmin = auth.actor.role === "ADMIN";
  const loaded = await loadReasoningTestQuestions(mode, chapterNo, isAdmin);
  if (!loaded) {
    return NextResponse.json(
      { error: "This test is not published yet. Ask an administrator to publish it." },
      { status: 404 },
    );
  }

  const defaultDurationSeconds = (mode === "expected" ? 35 : mode === "chapter" ? 60 : 75) * 60;
  const attempt = await startOrResumeAttempt({
    studentId: auth.actor.id,
    testId: loaded.test.id,
    defaultDurationSeconds,
    requestedDurationSeconds: parsedDuration,
    resume,
  });

  const title =
    mode === "chapter"
      ? `${loaded.test.chapter ?? loaded.test.title} practice`
      : mode === "full"
        ? "Full reasoning mock"
        : "Most expected practice";

  return NextResponse.json(
    {
      attemptId: attempt.attemptId,
      testId: loaded.test.id,
      mode,
      chapterNo,
      title,
      durationMinutes: attempt.durationSeconds / 60,
      secondsLeft: attempt.secondsLeft,
      resumed: attempt.resumed,
      savedAnswers: attempt.savedAnswers,
      questions: loaded.questions,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
