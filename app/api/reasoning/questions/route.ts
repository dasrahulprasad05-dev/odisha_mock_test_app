import { NextRequest, NextResponse } from "next/server";
import { getReasoningBank, publicQuestion, selectReasoningQuestions, type TestMode } from "@/lib/reasoning-bank";
import { requireStudentPack } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  const params = request.nextUrl.searchParams;
  const rawMode = params.get("mode") ?? "chapter";
  if (!(["chapter", "full", "expected"] as string[]).includes(rawMode)) {
    return NextResponse.json({ error: "Choose a valid test type." }, { status: 400 });
  }
  const mode = rawMode as TestMode;
  const rawChapter = params.get("chapter");
  const chapterNo = rawChapter ? Number(rawChapter) : undefined;
  if (rawChapter && (!Number.isInteger(chapterNo) || chapterNo! < 1 || chapterNo! > 28)) {
    return NextResponse.json({ error: "Choose a valid chapter." }, { status: 400 });
  }
  const bank = await getReasoningBank();
  const questions = selectReasoningQuestions(bank, mode, chapterNo);
  if (!questions.length) return NextResponse.json({ error: "Questions are not available for this test." }, { status: 404 });
  const chapter = mode === "chapter" ? bank.chapters.find((item) => item.chapterNo === chapterNo)?.chapter : undefined;
  const title = mode === "chapter" ? `${chapter} practice` : mode === "full" ? "Full reasoning mock" : "Most expected practice";
  return NextResponse.json({ mode, chapterNo, title, durationMinutes: mode === "expected" ? 35 : mode === "chapter" ? 60 : 75, questions: questions.map(publicQuestion) }, {
    headers: { "Cache-Control": "no-store" },
  });
}
