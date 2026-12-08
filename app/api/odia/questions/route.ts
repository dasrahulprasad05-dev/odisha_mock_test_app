import { NextRequest, NextResponse } from "next/server";
import { requireStudentPack } from "@/lib/auth";
import { getOdiaBank, publicOdiaQuestion, selectOdiaQuestions } from "@/lib/odia-bank";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  const chapterNo = Number(request.nextUrl.searchParams.get("chapter"));
  if (!Number.isInteger(chapterNo) || chapterNo < 1 || chapterNo > 3) return NextResponse.json({ error: "Choose a valid Odia chapter." }, { status: 400 });
  const bank = await getOdiaBank();
  const questions = selectOdiaQuestions(bank, chapterNo);
  if (questions.length !== 300) return NextResponse.json({ error: "Questions are not available for this chapter." }, { status: 404 });
  const chapter = bank.chapters.find((item) => item.chapterNo === chapterNo)!;
  return NextResponse.json({ chapterNo, title: chapter.chapter, durationMinutes: 225, questions: questions.map(publicOdiaQuestion) }, { headers: { "Cache-Control": "no-store" } });
}
