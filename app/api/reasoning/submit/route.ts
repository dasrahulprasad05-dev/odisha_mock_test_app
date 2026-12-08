import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireStudentPack } from "@/lib/auth";
import { gradeAndSubmitAttempt, loadReasoningTestQuestions, type ReasoningMode } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

const SubmissionSchema = z.object({
  attemptId: z.string().cuid(),
  mode: z.enum(["chapter", "full", "expected"]),
  chapterNo: z.number().int().min(1).max(28).optional(),
  questionIds: z.array(z.string().min(4).max(80)).min(1).max(100),
  answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 64_000) {
    return NextResponse.json({ error: "That submission is too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await readJsonLimited(request, 64_000);
  } catch (error) {
    return NextResponse.json(
      { error: "That submission could not be read." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = SubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check your answers and try again." }, { status: 400 });
  }

  const submission = parsed.data;
  if (new Set(submission.questionIds).size !== submission.questionIds.length) {
    return NextResponse.json({ error: "This test contains a repeated question." }, { status: 400 });
  }

  const isAdmin = auth.actor.role === "ADMIN";
  const loaded = await loadReasoningTestQuestions(submission.mode as ReasoningMode, submission.chapterNo, isAdmin);
  if (!loaded) {
    return NextResponse.json({ error: "This test could not be verified." }, { status: 400 });
  }
  const allowedIds = new Set(loaded.questions.map((q) => q.id));
  if (submission.questionIds.some((id) => !allowedIds.has(id))) {
    return NextResponse.json({ error: "This test could not be verified." }, { status: 400 });
  }

  const result = await gradeAndSubmitAttempt({
    attemptId: submission.attemptId,
    studentId: auth.actor.id,
    questionIds: submission.questionIds,
    clientAnswers: submission.answers,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.payload, { headers: { "Cache-Control": "no-store" } });
}
