import { prisma } from "@/lib/prisma";

export type SubjectName = "English" | "Math" | "Odia" | "Reasoning" | "Computer";
export type FullPaperSubject = "Paper 1" | "Paper 2";
export type ReasoningMode = "chapter" | "full" | "expected";

export function fullPaperDefaults(paper: FullPaperSubject) {
  return paper === "Paper 1"
    ? {
        paper,
        totalQuestions: 100,
        totalMarks: 100,
        marksPerQuestion: 1,
        negativeMarks: 0.25,
        durationMins: 120,
      }
    : {
        paper,
        totalQuestions: 100,
        totalMarks: 300,
        marksPerQuestion: 3,
        negativeMarks: 0.75,
        durationMins: 120,
      };
}

const ENGLISH_SLUG_CHAPTER: Record<string, number> = {
  "english-vocabulary": 1,
  "english-synonyms-antonyms": 2,
  "english-one-word-substitution": 3,
  "english-idioms-phrases-proverbs": 4,
  "english-articles-determiners": 6,
  "english-prepositions": 7,
  "english-tenses": 8,
  "english-sentence-correction": 12,
  "english-rearrangement-of-sentences": 14,
  "english-comprehension": 15,
};

const MATH_SLUG_CHAPTER: Record<string, number> = {
  "math-number-system": 1,
  "math-simplification": 2,
  "math-hcf-lcm-decimals-fractions": 3,
  "math-percentage": 4,
  "math-profit-and-loss": 5,
  "math-ratio-and-proportion": 6,
  "math-simple-interest": 8,
  "math-mensuration": 9,
  "math-time-and-work": 10,
  "math-time-speed-and-distance": 11,
  "math-data-interpretation": 12,
  "math-analogy-and-classification": 13,
};

const COMPUTER_SLUG_CHAPTER: Record<string, number> = {
  "computer-basics-of-computers": 1,
  "computer-computer-hardware-and-software": 2,
  "computer-operating-systems": 3,
  "computer-input-and-output-devices": 4,
  "computer-ms-office-basics": 5,
  "computer-internet-and-e-mail": 6,
  "computer-digital-payment-systems": 7,
  "computer-cyber-safety": 8,
  "computer-social-media-awareness": 9,
  "computer-basic-government-digital-services": 10,
};

export function chapterNoFromSlug(subject: SubjectName, slug: string): number | null {
  if (subject === "Reasoning") {
    const match = slug.match(/^reasoning-book-chapter-(\d{2})$/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "Odia") {
    const match = slug.match(/^odia-(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "English") {
    if (ENGLISH_SLUG_CHAPTER[slug]) return ENGLISH_SLUG_CHAPTER[slug];
    const match = slug.match(/^english-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "Math") {
    if (MATH_SLUG_CHAPTER[slug]) return MATH_SLUG_CHAPTER[slug];
    const match = slug.match(/^math-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "Computer") {
    if (COMPUTER_SLUG_CHAPTER[slug]) return COMPUTER_SLUG_CHAPTER[slug];
    const match = slug.match(/^computer-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  return null;
}

export async function getSubjectCatalog(subject: SubjectName, includeDrafts: boolean) {
  const allowedStatuses = includeDrafts ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);
  const tests = await prisma.test.findMany({
    where: { subject, status: { in: [...allowedStatuses] }, category: "CHAPTER_WISE" },
    select: {
      id: true,
      slug: true,
      title: true,
      chapter: true,
      status: true,
      durationMins: true,
      totalMarks: true,
      _count: { select: { questions: true } },
    },
  });

  if (subject === "Reasoning") {
    const [originalCounts, compositeTests] = await Promise.all([
      prisma.question.groupBy({
        by: ["testId", "isOriginal"],
        where: { testId: { in: tests.map((t) => t.id) } },
        _count: { _all: true },
      }),
      prisma.test.findMany({
        where: { subject: "Reasoning", category: { in: ["FULL_LENGTH", "MOST_EXPECTED"] }, status: { in: [...allowedStatuses] } },
        select: { slug: true, category: true, status: true, durationMins: true, totalMarks: true },
      }),
    ]);

    const countsByTest = new Map<string, { book: number; original: number }>();
    for (const row of originalCounts) {
      const entry = countsByTest.get(row.testId) ?? { book: 0, original: 0 };
      if (row.isOriginal) entry.original += row._count._all;
      else entry.book += row._count._all;
      countsByTest.set(row.testId, entry);
    }

    const chapters = tests
      .map((test) => {
        const chapterNo = chapterNoFromSlug("Reasoning", test.slug);
        if (!chapterNo) return null;
        const split = countsByTest.get(test.id) ?? { book: 0, original: 0 };
        return {
          chapterNo,
          chapter: test.chapter ?? test.title,
          total: test._count.questions,
          bookQuestionsImported: split.book,
          originalQuestionsAdded: split.original,
          slug: test.slug,
          status: test.status,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.chapterNo - b.chapterNo);

    return {
      chapters,
      modes: {
        fullAvailable: compositeTests.some((t) => t.category === "FULL_LENGTH"),
        expectedAvailable: compositeTests.some((t) => t.category === "MOST_EXPECTED"),
      },
    };
  }

  const chapters = tests
    .map((test) => {
      const chapterNo = chapterNoFromSlug(subject, test.slug);
      if (!chapterNo) return null;
      return {
        chapterNo,
        chapter: test.chapter ?? test.title,
        total: test._count.questions,
        slug: test.slug,
        status: test.status,
        durationMins: test.durationMins,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.chapterNo - b.chapterNo);

  return { chapters };
}

export async function getFullPaperCatalog(paper: FullPaperSubject, includeDrafts: boolean) {
  const allowedStatuses = includeDrafts ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);
  const defaults = fullPaperDefaults(paper);
  const tests = await prisma.test.findMany({
    where: {
      subject: paper,
      category: "FULL_LENGTH",
      status: { in: [...allowedStatuses] },
    },
    orderBy: { slug: "asc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      status: true,
      durationMins: true,
      totalMarks: true,
      negativeMarks: true,
      _count: { select: { questions: true } },
    },
  });

  return {
    tests: tests.map((test) => {
      const questionCount = test._count.questions;
      const totalMarks = test.totalMarks || defaults.totalMarks;
      const marksPerQuestion =
        questionCount > 0 && totalMarks > 0
          ? Number((totalMarks / questionCount).toFixed(2))
          : defaults.marksPerQuestion;
      return {
        id: test.id,
        slug: test.slug,
        title: test.title,
        description: test.description,
        status: test.status,
        durationMins: test.durationMins || defaults.durationMins,
        totalMarks,
        negativeMarks: test.negativeMarks ?? defaults.negativeMarks,
        questionCount,
        marksPerQuestion,
      };
    }),
  };
}

export async function loadFullPaperQuestions(
  paper: FullPaperSubject,
  slug: string,
  includeDrafts: boolean,
) {
  const allowedStatuses = includeDrafts ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);
  const defaults = fullPaperDefaults(paper);
  const test = await prisma.test.findFirst({
    where: {
      slug,
      subject: paper,
      category: "FULL_LENGTH",
      status: { in: [...allowedStatuses] },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      status: true,
      durationMins: true,
      totalMarks: true,
      negativeMarks: true,
    },
  });
  if (!test) return null;

  const questions = await prisma.question.findMany({
    where: { testId: test.id },
    orderBy: { position: "asc" },
    take: 200,
    select: {
      id: true,
      position: true,
      section: true,
      prompt: true,
      focusWord: true,
      marks: true,
      options: { orderBy: { label: "asc" }, select: { label: true, text: true } },
      media: { orderBy: { position: "asc" }, select: { storageKey: true, altText: true } },
    },
  });
  if (!questions.length) return null;

  const totalMarks = test.totalMarks || defaults.totalMarks;
  const fallbackMarksPerQuestion =
    totalMarks > 0 && questions.length > 0
      ? Number((totalMarks / questions.length).toFixed(2))
      : defaults.marksPerQuestion;

  const sectionsMap = new Map<string, { name: string; count: number; startIndex: number; endIndex: number }>();
  questions.forEach((q, idx) => {
    if (!q.section) return;
    const existing = sectionsMap.get(q.section);
    if (!existing) {
      sectionsMap.set(q.section, { name: q.section, count: 1, startIndex: idx, endIndex: idx });
    } else {
      existing.count += 1;
      existing.endIndex = idx;
    }
  });

  return {
    test: {
      ...test,
      durationMins: test.durationMins || defaults.durationMins,
      totalMarks,
      negativeMarks: test.negativeMarks ?? defaults.negativeMarks,
      marksPerQuestion: fallbackMarksPerQuestion,
    },
    sections: Array.from(sectionsMap.values()),
    questions: questions.map((q) => ({
      id: q.id,
      chapterNo: 1,
      position: q.position,
      section: q.section ?? null,
      prompt: q.prompt,
      focusWord: q.focusWord,
      marks: q.marks !== 1 ? q.marks : fallbackMarksPerQuestion,
      options: q.options,
      media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
    })),
  };
}

export async function loadChapterTestQuestions(
  subject: Exclude<SubjectName, "Reasoning">,
  chapterNo: number,
  includeDrafts: boolean,
) {
  const allowedStatuses = includeDrafts ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);
  const tests = await prisma.test.findMany({
    where: { subject, category: "CHAPTER_WISE", status: { in: [...allowedStatuses] } },
    select: { id: true, slug: true, title: true, chapter: true, durationMins: true, status: true },
  });
  const test = tests.find((item) => chapterNoFromSlug(subject, item.slug) === chapterNo);
  if (!test) return null;

  const questions = await prisma.question.findMany({
    where: { testId: test.id },
    orderBy: { position: "asc" },
    take: 300,
    select: {
      id: true,
      position: true,
      section: true,
      prompt: true,
      focusWord: true,
      options: { orderBy: { label: "asc" }, select: { label: true, text: true } },
      media: { orderBy: { position: "asc" }, select: { storageKey: true, altText: true } },
    },
  });

  if (!questions.length) return null;
  return {
    test,
    questions: questions.map((q) => ({
      id: q.id,
      chapterNo,
      position: q.position,
      section: q.section ?? null,
      prompt: q.prompt,
      focusWord: q.focusWord,
      options: q.options,
      media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
    })),
  };
}

export async function loadReasoningTestQuestions(
  mode: ReasoningMode,
  chapterNo: number | undefined,
  includeDrafts: boolean,
) {
  const allowedStatuses = includeDrafts ? (["DRAFT", "PUBLISHED"] as const) : (["PUBLISHED"] as const);

  if (mode === "chapter") {
    if (!chapterNo) return null;
    const slug = `reasoning-book-chapter-${String(chapterNo).padStart(2, "0")}`;
    const test = await prisma.test.findFirst({
      where: { slug, subject: "Reasoning", status: { in: [...allowedStatuses] } },
      select: { id: true, slug: true, title: true, chapter: true, durationMins: true, status: true },
    });
    if (!test) return null;
    const questions = await prisma.question.findMany({
      where: { testId: test.id },
      orderBy: { position: "asc" },
      take: 100,
      select: {
        id: true,
        position: true,
        prompt: true,
        isOriginal: true,
        options: { orderBy: { label: "asc" }, select: { label: true, text: true } },
        media: { orderBy: { position: "asc" }, select: { storageKey: true, altText: true } },
      },
    });
    if (!questions.length) return null;
    return {
      test,
      questions: questions.map((q) => ({
        id: q.id,
        chapterNo,
        position: q.position,
        prompt: q.prompt,
        source: q.isOriginal ? ("original" as const) : ("book" as const),
        options: q.options,
        media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
      })),
    };
  }

  const targetSlug = mode === "full" ? "reasoning-full-mock" : "reasoning-most-expected";
  const compositeTest = await prisma.test.findFirst({
    where: { slug: targetSlug, subject: "Reasoning", status: { in: [...allowedStatuses] } },
    select: { id: true, slug: true, title: true, chapter: true, durationMins: true, status: true },
  });
  if (!compositeTest) return null;

  const chapterTests = await prisma.test.findMany({
    where: { subject: "Reasoning", category: "CHAPTER_WISE", status: { in: [...allowedStatuses] } },
    orderBy: { slug: "asc" },
    select: { id: true, slug: true },
  });
  if (!chapterTests.length) return null;

  const perChapter = await Promise.all(
    chapterTests.map(async (chapterTest) => {
      const chNo = chapterNoFromSlug("Reasoning", chapterTest.slug) ?? 0;
      const items = await prisma.question.findMany({
        where: {
          testId: chapterTest.id,
          ...(mode === "expected" ? { isOriginal: false } : {}),
        },
        orderBy: { position: "asc" },
        take: mode === "expected" ? 2 : 4,
        select: {
          id: true,
          position: true,
          prompt: true,
          isOriginal: true,
          options: { orderBy: { label: "asc" }, select: { label: true, text: true } },
          media: { orderBy: { position: "asc" }, select: { storageKey: true, altText: true } },
        },
      });
      return { chNo, items };
    }),
  );

  const selected =
    mode === "expected"
      ? perChapter.flatMap(({ chNo, items }) =>
          items.map((q) => ({
            id: q.id,
            chapterNo: chNo,
            position: q.position,
            prompt: q.prompt,
            source: q.isOriginal ? ("original" as const) : ("book" as const),
            options: q.options,
            media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
          })),
        )
      : Array.from({ length: 4 }, (_, round) =>
          perChapter.flatMap(({ chNo, items }, index) => {
            const q = items[round];
            if (!q || (round >= 3 && index >= 16)) return [];
            return [
              {
                id: q.id,
                chapterNo: chNo,
                position: q.position,
                prompt: q.prompt,
                source: q.isOriginal ? ("original" as const) : ("book" as const),
                options: q.options,
                media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
              },
            ];
          }),
        ).flat();

  if (!selected.length) return null;
  return { test: compositeTest, questions: selected };
}

export async function startOrResumeAttempt(params: {
  studentId: string;
  testId: string;
  defaultDurationSeconds: number;
  requestedDurationSeconds?: number;
  resume?: boolean;
}) {
  const { studentId, testId, defaultDurationSeconds, requestedDurationSeconds, resume } = params;
  const now = new Date();

  if (resume) {
    const existing = await prisma.attempt.findFirst({
      where: { studentId, testId, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      include: {
        answers: {
          select: {
            questionId: true,
            option: { select: { label: true } },
          },
        },
      },
    });
    if (existing) {
      const totalSeconds = existing.durationSeconds ?? defaultDurationSeconds;
      const elapsedSeconds = Math.floor((now.getTime() - existing.startedAt.getTime()) / 1000);
      const secondsLeft = Math.max(0, totalSeconds - elapsedSeconds);
      if (secondsLeft > 0) {
        const savedAnswers: Record<string, string> = {};
        for (const ans of existing.answers) {
          if (ans.option?.label) savedAnswers[ans.questionId] = ans.option.label;
        }
        return {
          attemptId: existing.id,
          durationSeconds: totalSeconds,
          secondsLeft,
          savedAnswers,
          resumed: true,
        };
      }
      await prisma.attempt.update({ where: { id: existing.id }, data: { status: "EXPIRED" } });
    }
  }

  const durationSeconds = requestedDurationSeconds ?? defaultDurationSeconds;
  const created = await prisma.$transaction(async (tx) => {
    await tx.attempt.updateMany({
      where: { studentId, testId, status: "IN_PROGRESS" },
      data: { status: "EXPIRED" },
    });
    return tx.attempt.create({
      data: { studentId, testId, status: "IN_PROGRESS", durationSeconds },
      select: { id: true },
    });
  });

  return {
    attemptId: created.id,
    durationSeconds,
    secondsLeft: durationSeconds,
    savedAnswers: {} as Record<string, string>,
    resumed: false,
  };
}

export async function gradeAndSubmitAttempt(params: {
  attemptId: string;
  studentId: string;
  questionIds: string[];
  clientAnswers: Record<string, "A" | "B" | "C" | "D">;
}) {
  const { attemptId, studentId, questionIds, clientAnswers } = params;

  const attempt = await prisma.attempt.findFirst({
    where: { id: attemptId, studentId },
    include: {
      test: { select: { id: true, subject: true, negativeMarks: true, totalMarks: true, category: true } },
      answers: {
        select: {
          questionId: true,
          option: { select: { label: true } },
        },
      },
    },
  });
  if (!attempt) return { error: "This test attempt could not be found.", status: 404 as const };

  const questions = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    select: {
      id: true,
      test: { select: { slug: true } },
      position: true,
      section: true,
      prompt: true,
      focusWord: true,
      explanation: true,
      isOriginal: true,
      marks: true,
      options: { orderBy: { label: "asc" }, select: { id: true, label: true, text: true, isCorrect: true } },
      media: { orderBy: { position: "asc" }, select: { storageKey: true, altText: true } },
    },
  });

  const byId = new Map(questions.map((q) => [q.id, q]));
  if (questionIds.some((id) => !byId.has(id))) {
    return { error: "This test submission contains invalid questions.", status: 400 as const };
  }

  // Merge saved DB answers with final client answers when still IN_PROGRESS
  const effectiveAnswers: Record<string, string> = {};
  if (attempt.status === "SUBMITTED") {
    for (const row of attempt.answers) {
      if (row.option?.label) effectiveAnswers[row.questionId] = row.option.label;
    }
  } else {
    for (const row of attempt.answers) {
      if (row.option?.label) effectiveAnswers[row.questionId] = row.option.label;
    }
    for (const [qId, label] of Object.entries(clientAnswers)) {
      if (byId.has(qId)) effectiveAnswers[qId] = label;
    }
  }

  const allDefaultMarks = questions.every((q) => q.marks === 1);
  const uniformMarksPerQuestion =
    allDefaultMarks && attempt.test.totalMarks > 0 && questionIds.length > 0 && attempt.test.totalMarks !== questionIds.length
      ? Number((attempt.test.totalMarks / questionIds.length).toFixed(2))
      : null;

  const review = questionIds.map((id) => {
    const q = byId.get(id)!;
    const selected = effectiveAnswers[id] ?? null;
    const correctOption = q.options.find((opt) => opt.isCorrect);
    const correct = Boolean(selected && correctOption?.label === selected);
    const chapterNo = chapterNoFromSlug(attempt.test.subject as SubjectName, q.test.slug) ?? 1;
    const qMarks = uniformMarksPerQuestion ?? q.marks ?? 1;
    const negMark = attempt.test.negativeMarks || 0;
    const marksEarned = selected === null ? 0 : correct ? qMarks : Number((-negMark).toFixed(2));
    return {
      id: q.id,
      chapterNo,
      position: q.position,
      section: q.section ?? null,
      prompt: q.prompt,
      focusWord: q.focusWord,
      source: q.isOriginal ? ("original" as const) : ("book" as const),
      marks: qMarks,
      marksEarned,
      options: q.options.map(({ label, text }) => ({ label, text })),
      media: q.media.map((asset) => ({ url: `/api/reasoning/assets/${asset.storageKey}`, altText: asset.altText })),
      selected,
      correct,
      correctAnswer: correctOption?.label ?? null,
      clue: q.explanation ?? "",
      explanation: q.explanation,
      selectedOptionId: selected ? (q.options.find((opt) => opt.label === selected)?.id ?? null) : null,
    };
  });

  const correctCount = review.filter((r) => r.correct).length;
  const answeredCount = review.filter((r) => r.selected !== null).length;
  const incorrectCount = answeredCount - correctCount;
  const unansweredCount = review.length - answeredCount;
  const positiveMarks = Number(review.reduce((sum, r) => sum + (r.correct ? r.marks : 0), 0).toFixed(2));
  const negativeMarks = attempt.test.negativeMarks || 0;
  const penaltyMarks = Number((incorrectCount * negativeMarks).toFixed(2));
  const netScore = Number((positiveMarks - penaltyMarks).toFixed(2));
  const maxMarks = Number(review.reduce((sum, r) => sum + r.marks, 0).toFixed(2)) || attempt.test.totalMarks || review.length;
  const marksPerQuestion = review[0]?.marks ?? 1;
  const accuracyPercent = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const scorePercent = maxMarks > 0 ? Math.max(0, Math.round((netScore / maxMarks) * 100)) : 0;

  const sectionOrder: string[] = [];
  const sectionAgg = new Map<
    string,
    { total: number; attempted: number; correct: number; wrong: number; blank: number; posMarks: number; maxMarks: number }
  >();
  for (const item of review) {
    if (!item.section) continue;
    let agg = sectionAgg.get(item.section);
    if (!agg) {
      agg = { total: 0, attempted: 0, correct: 0, wrong: 0, blank: 0, posMarks: 0, maxMarks: 0 };
      sectionAgg.set(item.section, agg);
      sectionOrder.push(item.section);
    }
    agg.total += 1;
    agg.maxMarks += item.marks;
    if (item.selected === null) {
      agg.blank += 1;
    } else {
      agg.attempted += 1;
      if (item.correct) {
        agg.correct += 1;
        agg.posMarks += item.marks;
      } else {
        agg.wrong += 1;
      }
    }
  }
  const sectionBreakdown = sectionOrder.map((sec) => {
    const agg = sectionAgg.get(sec)!;
    const net = Number((agg.posMarks - agg.wrong * negativeMarks).toFixed(2));
    return {
      section: sec,
      total: agg.total,
      attempted: agg.attempted,
      correct: agg.correct,
      wrong: agg.wrong,
      blank: agg.blank,
      netMarks: net,
      maxMarks: Number(agg.maxMarks.toFixed(2)),
      accuracyPercent: agg.attempted > 0 ? Math.round((agg.correct / agg.attempted) * 100) : 0,
    };
  });

  if (attempt.status !== "SUBMITTED") {
    await prisma.$transaction(async (tx) => {
      const upsertRows = review
        .filter((r) => r.selectedOptionId !== null)
        .map((r) => ({ attemptId: attempt.id, questionId: r.id, optionId: r.selectedOptionId! }));

      await tx.attemptAnswer.deleteMany({ where: { attemptId: attempt.id } });
      if (upsertRows.length) {
        await tx.attemptAnswer.createMany({ data: upsertRows });
      }
      await tx.attempt.update({
        where: { id: attempt.id },
        data: {
          status: "SUBMITTED",
          submittedAt: new Date(),
          score: netScore,
          correctCount,
          wrongCount: incorrectCount,
          blankCount: unansweredCount,
        },
      });
    });
  }

  return {
    status: 200 as const,
    payload: {
      attemptId: attempt.id,
      total: review.length,
      answeredCount,
      correctCount,
      incorrectCount,
      unansweredCount,
      scorePercent,
      accuracyPercent,
      netScore,
      maxMarks,
      positiveMarks,
      penaltyMarks,
      negativeMarks,
      marksPerQuestion,
      sectionBreakdown,
      review: review.map((item) => ({
        id: item.id,
        chapterNo: item.chapterNo,
        position: item.position,
        section: item.section,
        prompt: item.prompt,
        focusWord: item.focusWord,
        source: item.source,
        marks: item.marks,
        marksEarned: item.marksEarned,
        options: item.options,
        media: item.media,
        selected: item.selected,
        correct: item.correct,
        correctAnswer: item.correctAnswer,
        clue: item.clue,
        explanation: item.explanation,
      })),
    },
  };
}
