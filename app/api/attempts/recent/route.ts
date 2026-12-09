import { NextRequest, NextResponse } from "next/server";
import { requireActor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { chapterNoFromSlug, type SubjectName } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireActor();
  if (auth.response) return auth.response;

  const subject = request.nextUrl.searchParams.get("subject");
  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? "20");
  const take = Number.isInteger(limitRaw) && limitRaw >= 1 && limitRaw <= 50 ? limitRaw : 20;

  const [submitted, inProgress] = await Promise.all([
    prisma.attempt.findMany({
      where: {
        studentId: auth.actor.id,
        status: "SUBMITTED",
        ...(subject ? { test: { subject } } : {}),
      },
      orderBy: { submittedAt: "desc" },
      take,
      select: {
        id: true,
        submittedAt: true,
        correctCount: true,
        wrongCount: true,
        blankCount: true,
        score: true,
        test: {
          select: {
            slug: true,
            title: true,
            subject: true,
            category: true,
            chapter: true,
            totalMarks: true,
          },
        },
      },
    }),
    prisma.attempt.findMany({
      where: {
        studentId: auth.actor.id,
        status: "IN_PROGRESS",
        ...(subject ? { test: { subject } } : {}),
      },
      orderBy: { startedAt: "desc" },
      take: 5,
      select: {
        id: true,
        startedAt: true,
        durationSeconds: true,
        _count: { select: { answers: true } },
        test: {
          select: {
            slug: true,
            title: true,
            subject: true,
            category: true,
            chapter: true,
            durationMins: true,
            totalMarks: true,
          },
        },
      },
    }),
  ]);

  const attempts = submitted.map((row) => {
    const correct = row.correctCount ?? 0;
    const wrong = row.wrongCount ?? 0;
    const blank = row.blankCount ?? 0;
    const total = correct + wrong + blank || row.test.totalMarks;
    const attemptedQs = correct + wrong;
    const accuracyPercent = attemptedQs > 0 ? Math.round((correct / attemptedQs) * 100) : 0;
    const netScore = row.score ?? correct;
    const maxMarks = row.test.totalMarks || total;
    const scorePercent =
      row.test.category === "FULL_LENGTH" && maxMarks > 0
        ? Math.max(0, Math.round((netScore / maxMarks) * 100))
        : total
          ? Math.round((correct / total) * 100)
          : 0;
    const mode =
      row.test.category === "FULL_LENGTH"
        ? "full"
        : row.test.category === "MOST_EXPECTED"
          ? "expected"
          : "chapter";
    return {
      id: row.id,
      slug: row.test.slug,
      title: row.test.chapter ?? row.test.title,
      subject: row.test.subject,
      mode,
      score: netScore,
      maxMarks,
      scorePercent,
      accuracyPercent,
      correctCount: correct,
      wrongCount: wrong,
      blankCount: blank,
      total,
      completedAt: (row.submittedAt ?? new Date()).toISOString(),
    };
  });

  const active = inProgress
    .map((row) => {
      const totalDuration = row.durationSeconds ?? row.test.durationMins * 60;
      const elapsed = Math.floor((Date.now() - row.startedAt.getTime()) / 1000);
      const secondsLeft = Math.max(0, totalDuration - elapsed);
      if (secondsLeft <= 0) return null;
      const chapterNo =
        row.test.subject === "Paper 1" || row.test.subject === "Paper 2"
          ? null
          : chapterNoFromSlug(row.test.subject as SubjectName, row.test.slug);
      return {
        id: row.id,
        slug: row.test.slug,
        subject: row.test.subject,
        title: row.test.chapter ?? row.test.title,
        category: row.test.category,
        chapterNo,
        answeredCount: row._count.answers,
        totalMarks: row.test.totalMarks,
        secondsLeft,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return NextResponse.json({ attempts, inProgress: active }, { headers: { "Cache-Control": "no-store" } });
}
