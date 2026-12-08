import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMathBank, selectMathQuestions } from "@/lib/math-bank";
import { apiOriginIsSame, requireStudentPack } from "@/lib/auth";
export const dynamic = "force-dynamic";
const Submission = z.object({ chapterNo: z.number().int().min(1).max(4), questionIds: z.array(z.string().regex(/^math-ch0[1-4]-q\d{3}$/)).length(300), answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])) });
export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  if (Number(request.headers.get("content-length") ?? 0) > 100_000) return NextResponse.json({ error: "That submission is too large." }, { status: 413 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "That submission could not be read." }, { status: 400 }); }
  const parsed = Submission.safeParse(body);
  if (!parsed.success || new Set(parsed.data.questionIds).size !== 300) return NextResponse.json({ error: "Check the test and try submitting again." }, { status: 400 });
  const allowed = selectMathQuestions(await getMathBank(), parsed.data.chapterNo);
  if (allowed.length !== 300 || allowed.some((question, index) => question.id !== parsed.data.questionIds[index])) return NextResponse.json({ error: "This chapter test could not be verified." }, { status: 400 });
  const review = allowed.map((question) => {
    const selected = parsed.data.answers[question.id] ?? null;
    return { id: question.id, position: question.position, prompt: question.prompt, options: question.options.map(({ label, text }) => ({ label, text })), selected, correct: Boolean(selected && selected === question.answer), correctAnswer: question.answer, clue: question.explanation };
  });
  const correctCount = review.filter((question) => question.correct).length;
  const answeredCount = review.filter((question) => question.selected).length;
  return NextResponse.json({ total: 300, answeredCount, correctCount, incorrectCount: answeredCount - correctCount, unansweredCount: 300 - answeredCount, scorePercent: Math.round(correctCount / 3), review }, { headers: { "Cache-Control": "no-store" } });
}
