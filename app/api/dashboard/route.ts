import { NextResponse } from "next/server";
import { getActor, getPackSummary } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { chapterNoFromSlug, type SubjectName } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

const CHAPTER_SUBJECTS: SubjectName[] = ["Reasoning", "English", "Math", "Odia", "Computer"];

function testHref(subject: string, category: string, slug: string): string {
  if (subject === "Paper 1") return "/paper-1";
  if (subject === "Paper 2") return "/paper-2";
  if (subject === "Reasoning") return "/reasoning";
  const base = `/${subject.toLowerCase()}`;
  if (category === "CHAPTER_WISE") {
    const chNo = chapterNoFromSlug(subject as SubjectName, slug);
    if (chNo) return `${base}?chapter=${chNo}`;
  }
  return base;
}

export async function GET() {
  const actor = await getActor();
  if (!actor) {
    return NextResponse.json({ error: "Sign in to view your dashboard." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const allowedStatuses = actor.role === "ADMIN" ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);

  const [pack, tests, submittedAttempts, activeAttempts] = await Promise.all([
    actor.role === "ADMIN"
      ? Promise.resolve({ active: true, status: "ADMIN", expiresAt: null })
      : getPackSummary(actor.id),
    prisma.test.findMany({
      where: { status: { in: [...allowedStatuses] } },
      orderBy: [{ subject: "asc" }, { slug: "asc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        subject: true,
        chapter: true,
        category: true,
        durationMins: true,
        totalMarks: true,
        negativeMarks: true,
        _count: { select: { questions: true } },
      },
    }),
    prisma.attempt.findMany({
      where: { studentId: actor.id, status: "SUBMITTED" },
      orderBy: { submittedAt: "desc" },
      select: {
        id: true,
        testId: true,
        score: true,
        correctCount: true,
        wrongCount: true,
        blankCount: true,
        submittedAt: true,
      },
    }),
    prisma.attempt.findMany({
      where: { studentId: actor.id, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        testId: true,
        startedAt: true,
        durationSeconds: true,
        _count: { select: { answers: true } },
      },
    }),
  ]);

  const attemptsByTest = new Map<string, typeof submittedAttempts>();
  for (const row of submittedAttempts) {
    const list = attemptsByTest.get(row.testId) ?? [];
    list.push(row);
    attemptsByTest.set(row.testId, list);
  }

  const activeByTest = new Map<string, { id: string; answeredCount: number; secondsLeft: number }>();
  const nowMs = Date.now();
  const testById = new Map(tests.map((t) => [t.id, t]));
  for (const row of activeAttempts) {
    if (activeByTest.has(row.testId)) continue;
    const test = testById.get(row.testId);
    if (!test) continue;
    const totalSecs = row.durationSeconds ?? test.durationMins * 60;
    const secondsLeft = Math.max(0, totalSecs - Math.floor((nowMs - row.startedAt.getTime()) / 1000));
    if (secondsLeft > 0) {
      activeByTest.set(row.testId, {
        id: row.id,
        answeredCount: row._count.answers,
        secondsLeft,
      });
    }
  }

  const testRows = tests.map((test) => {
    const history = attemptsByTest.get(test.id) ?? [];
    const latest = history[0] ?? null;
    const questionCount = test._count.questions || test.totalMarks;
    const maxMarks = test.totalMarks || questionCount;
    const marksPerQuestion =
      questionCount > 0 && maxMarks > 0 ? Number((maxMarks / questionCount).toFixed(2)) : 1;

    let latestAttempt = null;
    if (latest) {
      const correct = latest.correctCount ?? 0;
      const wrong = latest.wrongCount ?? 0;
      const blank = latest.blankCount ?? 0;
      const totalQs = correct + wrong + blank || questionCount;
      const answeredQs = correct + wrong;
      const netScore = latest.score ?? Number((correct * marksPerQuestion - wrong * (test.negativeMarks || 0)).toFixed(2));
      const accuracyPercent = answeredQs > 0 ? Math.round((correct / answeredQs) * 100) : 0;
      const scorePercent =
        test.category === "FULL_LENGTH" && maxMarks > 0
          ? Math.max(0, Math.round((netScore / maxMarks) * 100))
          : totalQs > 0
            ? Math.round((correct / totalQs) * 100)
            : 0;
      latestAttempt = {
        id: latest.id,
        netScore: Number(netScore.toFixed(2)),
        maxMarks,
        scorePercent,
        accuracyPercent,
        correctCount: correct,
        wrongCount: wrong,
        blankCount: blank,
        totalQuestions: totalQs,
        submittedAt: (latest.submittedAt ?? new Date()).toISOString(),
      };
    }

    return {
      testId: test.id,
      slug: test.slug,
      title: test.chapter ?? test.title,
      fullTitle: test.title,
      subject: test.subject,
      category: test.category,
      durationMins: test.durationMins,
      questionCount,
      maxMarks,
      marksPerQuestion,
      negativeMarks: test.negativeMarks,
      attemptsCount: history.length,
      latestAttempt,
      activeAttempt: activeByTest.get(test.id) ?? null,
      href: testHref(test.subject, test.category, test.slug),
    };
  });

  const chapterTests = testRows.filter((t) => t.category === "CHAPTER_WISE");
  const fullLengthTests = testRows.filter((t) => t.category === "FULL_LENGTH");

  const attemptedChapters = chapterTests.filter((t) => t.latestAttempt !== null);
  const attemptedFull = fullLengthTests.filter((t) => t.latestAttempt !== null);
  const allAttempted = [...attemptedChapters, ...attemptedFull];

  const sumAccuracy = (items: typeof testRows) => {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    for (const item of items) {
      if (!item.latestAttempt) continue;
      correct += item.latestAttempt.correctCount;
      wrong += item.latestAttempt.wrongCount;
      blank += item.latestAttempt.blankCount;
    }
    const answered = correct + wrong;
    const total = answered + blank;
    return {
      correct,
      wrong,
      blank,
      accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
      attemptRatePercent: total > 0 ? Math.round((answered / total) * 100) : 0,
    };
  };

  const avgScore = (items: typeof testRows) => {
    const scored = items.filter((item) => item.latestAttempt !== null);
    if (!scored.length) return 0;
    return Math.round(scored.reduce((sum, item) => sum + (item.latestAttempt?.scorePercent ?? 0), 0) / scored.length);
  };

  const chapterStats = sumAccuracy(attemptedChapters);
  const fullStats = sumAccuracy(attemptedFull);
  const overallStats = sumAccuracy(allAttempted);

  const subjectBreakdown = CHAPTER_SUBJECTS.map((subject) => {
    const subAll = chapterTests.filter((t) => t.subject === subject);
    const subAttempted = subAll.filter((t) => t.latestAttempt !== null);
    const stats = sumAccuracy(subAttempted);
    return {
      subject,
      href: `/${subject.toLowerCase()}`,
      availableTests: subAll.length,
      attemptedTests: subAttempted.length,
      averageScorePercent: avgScore(subAttempted),
      accuracyPercent: stats.accuracyPercent,
      totalCorrect: stats.correct,
      totalWrong: stats.wrong,
      totalBlank: stats.blank,
    };
  });

  // Build actionable improvement guidance based on latest scores & accuracy
  const recommendations: string[] = [];
  if (!allAttempted.length) {
    recommendations.push("Start with a chapter-wise test in any subject or try Paper 1 Full Mock to get your baseline score and accuracy.");
  } else {
    if (overallStats.accuracyPercent < 65) {
      recommendations.push(
        `Your overall accuracy is ${overallStats.accuracyPercent}% (${overallStats.wrong} wrong answers). Slow down on doubtful questions—in Paper 1 & Paper 2, guessing triggers -0.25 / -0.75 negative marking.`,
      );
    } else if (overallStats.accuracyPercent < 80) {
      recommendations.push(
        `Your overall accuracy is ${overallStats.accuracyPercent}%. Review wrong questions using PDF explanations right after each test and retake to cross 80%+.`,
      );
    } else {
      recommendations.push(
        `Great accuracy at ${overallStats.accuracyPercent}%! Keep increasing timed attempt speed so you maximize total score inside 120 minutes.`,
      );
    }

    const attemptedSubjects = subjectBreakdown
      .filter((s) => s.attemptedTests > 0)
      .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
    if (attemptedSubjects.length && attemptedSubjects[0].accuracyPercent < 75) {
      const weakest = attemptedSubjects[0];
      recommendations.push(
        `Weakest subject right now: ${weakest.subject} (${weakest.accuracyPercent}% accuracy across ${weakest.attemptedTests} chapter test${weakest.attemptedTests === 1 ? "" : "s"}). Practice more chapters there to balance your score.`,
      );
    }

    const lowestTests = [...allAttempted]
      .sort((a, b) => (a.latestAttempt?.accuracyPercent ?? 0) - (b.latestAttempt?.accuracyPercent ?? 0))
      .slice(0, 2);
    if (lowestTests.length && (lowestTests[0].latestAttempt?.accuracyPercent ?? 100) < 75) {
      recommendations.push(
        `Lowest chapter/mock accuracy: ${lowestTests.map((t) => `${t.subject} (${t.title}: ${t.latestAttempt?.accuracyPercent}% accuracy)`).join(" and ")}. Click Reset ↻ to retake and raise your score.`,
      );
    }

    if (fullLengthTests.length > 0 && attemptedFull.length === 0) {
      recommendations.push(
        "You have not attempted any Full-Length Paper 1 or Paper 2 mock yet. Take a 120-minute full mock to benchmark real exam stamina.",
      );
    }
  }

  const weakAreas = [...allAttempted]
    .filter((t) => (t.latestAttempt?.accuracyPercent ?? 100) < 80)
    .sort((a, b) => (a.latestAttempt?.accuracyPercent ?? 0) - (b.latestAttempt?.accuracyPercent ?? 0))
    .slice(0, 4)
    .map((t) => ({
      testId: t.testId,
      subject: t.subject,
      title: t.title,
      accuracyPercent: t.latestAttempt?.accuracyPercent ?? 0,
      scorePercent: t.latestAttempt?.scorePercent ?? 0,
      href: t.href,
    }));

  return NextResponse.json(
    {
      student: {
        id: actor.id,
        displayName: actor.displayName,
        email: actor.email,
        role: actor.role,
        pack,
      },
      summary: {
        overallAccuracyPercent: overallStats.accuracyPercent,
        overallAttemptRatePercent: overallStats.attemptRatePercent,
        totalSubmissions: submittedAttempts.length,
        averageScorePercent: avgScore(allAttempted),
        chapterWise: {
          totalAvailable: chapterTests.length,
          attemptedCount: attemptedChapters.length,
          averageScorePercent: avgScore(attemptedChapters),
          accuracyPercent: chapterStats.accuracyPercent,
        },
        fullLength: {
          totalAvailable: fullLengthTests.length,
          attemptedCount: attemptedFull.length,
          averageScorePercent: avgScore(attemptedFull),
          accuracyPercent: fullStats.accuracyPercent,
        },
      },
      subjectBreakdown,
      guidance: {
        recommendations,
        weakAreas,
      },
      fullLengthTests,
      chapterTests,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
