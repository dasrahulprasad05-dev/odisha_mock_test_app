import { NextRequest, NextResponse } from "next/server";
import { getMathBank, publicMathQuestion, selectMathQuestions } from "@/lib/math-bank";
import { requireStudentPack } from "@/lib/auth";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  const chapterNo = Number(request.nextUrl.searchParams.get("chapter"));
  if (!Number.isInteger(chapterNo) || chapterNo < 1 || chapterNo > 4) return NextResponse.json({ error: "Choose a valid Math chapter." }, { status: 400 });
  const bank = await getMathBank();
  const questions = selectMathQuestions(bank, chapterNo);
  if (questions.length !== 300) return NextResponse.json({ error: "Questions are not available for this chapter." }, { status: 404 });
  const chapter = bank.chapters.find((item) => item.chapterNo === chapterNo)!;
  return NextResponse.json({ chapterNo, title: chapter.chapter, durationMinutes: 225, questions: questions.map(publicMathQuestion) }, { headers: { "Cache-Control": "no-store" } });
}
