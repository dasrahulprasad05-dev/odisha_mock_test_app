import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getReasoningBank, selectReasoningQuestions, type TestMode } from "@/lib/reasoning-bank";
import { apiOriginIsSame, requireStudentPack } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SubmissionSchema = z.object({
  mode: z.enum(["chapter", "full", "expected"]),
  chapterNo: z.number().int().min(1).max(28).optional(),
  questionIds: z.array(z.string().regex(/^reasoning-ch\d{2}-q\d{3}$/)).min(1).max(100),
  answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 64_000) return NextResponse.json({ error: "That submission is too large." }, { status: 413 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "That submission could not be read." }, { status: 400 });
  }
  const parsed = SubmissionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check your answers and try again." }, { status: 400 });

  const submission = parsed.data;
  if (new Set(submission.questionIds).size !== submission.questionIds.length) {
    return NextResponse.json({ error: "This test contains a repeated question." }, { status: 400 });
  }
  const bank = await getReasoningBank();
  const allowed = selectReasoningQuestions(bank, submission.mode as TestMode, submission.chapterNo);
  const allowedById = new Map(allowed.map((question) => [question.id, question]));
  const submitted = submission.questionIds.map((id) => allowedById.get(id));
  if (submitted.some((question) => !question)) return NextResponse.json({ error: "This test could not be verified." }, { status: 400 });

  const review = submitted.map((question) => {
    const item = question!;
    const selected = submission.answers[item.id] ?? null;
    const correctOption = item.options.find((option) => option.isCorrect);
    return {
      id: item.id,
      chapterNo: item.chapterNo,
      position: item.position,
      prompt: item.prompt,
      source: item.source,
      options: item.options.map(({ label, text }) => ({ label, text })),
      media: item.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
      selected,
      correct: Boolean(selected && correctOption?.label === selected),
      correctAnswer: correctOption?.label ?? null,
      explanation: item.explanation,
    };
  });
  const correctCount = review.filter((item) => item.correct).length;
  const answeredCount = review.filter((item) => item.selected).length;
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
