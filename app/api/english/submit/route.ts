import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEnglishBank, selectEnglishQuestions } from "@/lib/english-bank";
import { apiOriginIsSame, requireStudentPack } from "@/lib/auth";

export const dynamic = "force-dynamic";

const Submission = z.object({
  chapterNo: z.number().int().min(1).max(7),
  questionIds: z.array(z.string().regex(/^english-ch0[1-7]-q\d{3}$/)).length(300),
  answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  if (Number(request.headers.get("content-length") ?? 0) > 100_000) return NextResponse.json({ error: "That submission is too large." }, { status: 413 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "That submission could not be read." }, { status: 400 }); }
  const parsed = Submission.safeParse(body);
  if (!parsed.success || new Set(parsed.data.questionIds).size !== 300) return NextResponse.json({ error: "Check the test and try submitting again." }, { status: 400 });

  const bank = await getEnglishBank();
  const allowed = selectEnglishQuestions(bank, parsed.data.chapterNo);
  if (allowed.length !== 300 || allowed.some((question, index) => question.id !== parsed.data.questionIds[index])) {
    return NextResponse.json({ error: "This chapter test could not be verified." }, { status: 400 });
  }
  const review = allowed.map((question) => {
    const selected = parsed.data.answers[question.id] ?? null;
    const correctOption = question.options.find((option) => option.isCorrect);
    return {
      id: question.id,
      position: question.position,
      prompt: question.prompt,
      focusWord: question.focusWord,
      options: question.options.map(({ label, text }) => ({ label, text })),
      selected,
      correct: Boolean(selected && selected === correctOption?.label),
      correctAnswer: correctOption?.label ?? null,
      clue: question.explanation,
    };
  });
  const correctCount = review.filter((question) => question.correct).length;
  const answeredCount = review.filter((question) => question.selected).length;
  return NextResponse.json({
    total: review.length,
    answeredCount,
    correctCount,
    incorrectCount: answeredCount - correctCount,
    unansweredCount: review.length - answeredCount,
    scorePercent: Math.round((correctCount / review.length) * 100),
    review,
  }, { headers: { "Cache-Control": "no-store" } });
}
