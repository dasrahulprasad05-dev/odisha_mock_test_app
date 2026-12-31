import { prisma } from "@/lib/prisma";
import { getOrSetCached } from "@/lib/server-cache";

import type { ChapterSubjectName } from "@/lib/subjects";

const PUBLISHED_CATALOG_TTL_MS = 120_000;
const PUBLISHED_QUESTIONS_TTL_MS = 300_000;

export type SubjectName = ChapterSubjectName;
export type FullPaperSubject = "Paper 1" | "Paper 2";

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
        negativeMarks: 0.25,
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
  "english-subject-verb-agreement": 9,
  "english-active-passive-voice": 10,
  "english-direct-indirect-speech": 11,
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

const REASONING_SLUG_CHAPTER: Record<string, number> = {
  "reasoning-analogy": 1,
  "reasoning-classification": 2,
  "reasoning-number-and-letter-series": 3,
  "reasoning-coding-decoding": 4,
  "reasoning-blood-relations": 5,
  "reasoning-direction-sense": 6,
  "reasoning-order-and-ranking": 7,
  "math-ch13-analogy-classification": 12,
};

const GK_SLUG_CHAPTER: Record<string, number> = {
  "gk-ch01-economy": 1,
  "gk-ch02-general-science": 2,
  "gk-ch03-geography": 3,
  "gk-ch04-history": 4,
  "gk-ch05-polity": 5,
};

const PHYSICS_SLUG_CHAPTER: Record<string, number> = {
  "physics-ch01-electrostatics": 1,
  "physics-ch02-current-electricity": 2,
  "physics-ch03-magnetic-effects-of-current-and-magnetism": 3,
  "physics-ch04-electromagnetic-induction-and-alternating-current": 4,
  "physics-ch05-ray-optics-and-wave-optics": 5,
  "physics-ch06-dual-nature-of-radiation-and-matter": 6,
  "physics-ch07-atoms-and-nuclei": 7,
  "physics-ch08-semiconductor-electronics": 8,
  "physics-ch09-em-waves-and-communication-systems": 9,
  "physics-ch10-oscillations-and-waves": 10,
};

export function chapterNoFromSlug(subject: SubjectName, slug: string): number | null {
  if (subject === "Physics") {
    if (PHYSICS_SLUG_CHAPTER[slug]) return PHYSICS_SLUG_CHAPTER[slug];
    const match = slug.match(/^physics-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "GK") {
    if (GK_SLUG_CHAPTER[slug]) return GK_SLUG_CHAPTER[slug];
    const match = slug.match(/^gk-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  if (subject === "Reasoning") {
    if (REASONING_SLUG_CHAPTER[slug]) return REASONING_SLUG_CHAPTER[slug];
    const match = slug.match(/^reasoning-ch(\d+)-/);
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
  if (subject === "Computer (Communication Constable)") {
    const match = slug.match(/^computer-comm-ch(\d+)-/);
    return match ? Number(match[1]) : null;
  }
  return null;
}

export async function getSubjectCatalog(subject: SubjectName, includeDrafts: boolean) {
  if (!includeDrafts) {
    return getOrSetCached(`subject-catalog:${subject}`, PUBLISHED_CATALOG_TTL_MS, () =>
      fetchSubjectCatalog(subject, false),
    );
  }
  return fetchSubjectCatalog(subject, true);
}

async function fetchSubjectCatalog(subject: SubjectName, includeDrafts: boolean) {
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
  if (!includeDrafts) {
    return getOrSetCached(`paper-catalog:${paper}`, PUBLISHED_CATALOG_TTL_MS, () =>
      fetchFullPaperCatalog(paper, false),
    );
  }
  return fetchFullPaperCatalog(paper, true);
}

async function fetchFullPaperCatalog(paper: FullPaperSubject, includeDrafts: boolean) {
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

export async function loadTestOptionMap(testId: string): Promise<Map<string, string>> {
  return getOrSetCached(`option-map:${testId}`, PUBLISHED_QUESTIONS_TTL_MS, async () => {
    const questions = await prisma.question.findMany({
      where: { testId },
      select: {
        id: true,
        options: { select: { id: true, label: true } },
      },
    });
    const map = new Map<string, string>();
    for (const q of questions) {
      for (const opt of q.options) {
        map.set(`${q.id}:${opt.label}`, opt.id);
      }
    }
    return map;
  });
}

export async function loadFullPaperQuestions(
  paper: FullPaperSubject,
  slug: string,
  includeDrafts: boolean,
) {
  if (!includeDrafts) {
    return getOrSetCached(`paper-questions:${paper}:${slug}`, PUBLISHED_QUESTIONS_TTL_MS, () =>
      fetchFullPaperQuestions(paper, slug, false),
    );
  }
  return fetchFullPaperQuestions(paper, slug, true);
}

async function fetchFullPaperQuestions(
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
      media: q.media.map((asset) => ({ url: `/api/assets/${asset.storageKey}`, altText: asset.altText })),
    })),
  };
}

export async function loadChapterTestQuestions(
  subject: SubjectName,
  chapterNo: number,
  includeDrafts: boolean,
) {
  if (!includeDrafts) {
    return getOrSetCached(`chapter-questions:${subject}:${chapterNo}`, PUBLISHED_QUESTIONS_TTL_MS, () =>
      fetchChapterTestQuestions(subject, chapterNo, false),
    );
  }
  return fetchChapterTestQuestions(subject, chapterNo, true);
}

async function fetchChapterTestQuestions(
  subject: SubjectName,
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
    take: 500,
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
      media: q.media.map((asset) => ({ url: `/api/assets/${asset.storageKey}`, altText: asset.altText })),
    })),
  };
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
  await prisma.attempt.updateMany({
    where: { studentId, testId, status: "IN_PROGRESS" },
    data: { status: "EXPIRED" },
  });
  const created = await prisma.attempt.create({
    data: { studentId, testId, status: "IN_PROGRESS", durationSeconds },
    select: { id: true },
  });

  return {
    attemptId: created.id,
    durationSeconds,
    secondsLeft: durationSeconds,
    savedAnswers: {} as Record<string, string>,
    resumed: false,
  };
}

export type GradedReviewItem = {
  section: string | null;
  marks: number;
  selected: string | null;
  correct: boolean;
};

export function summarizeGradedReview(
  review: GradedReviewItem[],
  negativeMarks: number,
  fallbackTotalMarks: number,
) {
  const correctCount = review.filter((r) => r.correct).length;
  const answeredCount = review.filter((r) => r.selected !== null).length;
  const incorrectCount = answeredCount - correctCount;
  const unansweredCount = review.length - answeredCount;
  const positiveMarks = Number(review.reduce((sum, r) => sum + (r.correct ? r.marks : 0), 0).toFixed(2));
  const penaltyMarks = Number((incorrectCount * negativeMarks).toFixed(2));
  const netScore = Number((positiveMarks - penaltyMarks).toFixed(2));
  const maxMarks = Number(review.reduce((sum, r) => sum + r.marks, 0).toFixed(2)) || fallbackTotalMarks || review.length;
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

  return {
    correctCount,
    answeredCount,
    incorrectCount,
    unansweredCount,
    positiveMarks,
    penaltyMarks,
    netScore,
    maxMarks,
    marksPerQuestion,
    accuracyPercent,
    scorePercent,
    sectionBreakdown,
  };
}

export async function gradeAndSubmitAttempt(params: {
  attemptId: string;
  studentId: string;
  expectedTestId?: string;
  questionIds: string[];
  clientAnswers: Record<string, "A" | "B" | "C" | "D">;
}) {
  const { attemptId, studentId, expectedTestId, questionIds, clientAnswers } = params;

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
  if (expectedTestId && attempt.test.id !== expectedTestId) {
    return { error: "This attempt does not match the selected test.", status: 400 as const };
  }
  if (attempt.status === "EXPIRED") {
    return { error: "This test attempt has expired. Start a new attempt to continue.", status: 409 as const };
  }

  const cachedQuestions = await getOrSetCached(
    `grading-questions:${attempt.test.id}`,
    PUBLISHED_QUESTIONS_TTL_MS,
    () =>
      prisma.question.findMany({
        where: { testId: attempt.test.id },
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
      }),
  );

  let byId = new Map(cachedQuestions.map((q) => [q.id, q]));
  if (questionIds.some((id) => !byId.has(id))) {
    // Fallback query handles freshly modified tests or subset test mocks
    const directQuestions = await prisma.question.findMany({
      where: { id: { in: questionIds }, testId: attempt.test.id },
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
    byId = new Map(directQuestions.map((q) => [q.id, q]));
  }
  if (questionIds.some((id) => !byId.has(id))) {
    return { error: "This test submission contains invalid questions.", status: 400 as const };
  }

  const dbAnswers: Record<string, string> = {};
  for (const row of attempt.answers) {
    if (row.option?.label) dbAnswers[row.questionId] = row.option.label;
  }

  // Merge saved DB answers with final client answers when still IN_PROGRESS
  const effectiveAnswers: Record<string, string> = { ...dbAnswers };
  if (attempt.status !== "SUBMITTED") {
    for (const [qId, label] of Object.entries(clientAnswers)) {
      if (byId.has(qId)) effectiveAnswers[qId] = label;
    }
  }

  const submittedQuestions = questionIds.map((id) => byId.get(id)!);
  const allDefaultMarks = submittedQuestions.every((q) => q.marks === 1);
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
      media: q.media.map((asset) => ({ url: `/api/assets/${asset.storageKey}`, altText: asset.altText })),
      selected,
      correct,
      correctAnswer: correctOption?.label ?? null,
      clue: q.explanation ?? "",
      explanation: q.explanation,
      selectedOptionId: selected ? (q.options.find((opt) => opt.label === selected)?.id ?? null) : null,
    };
  });

  const negativeMarks = attempt.test.negativeMarks || 0;
  const {
    correctCount,
    answeredCount,
    incorrectCount,
    unansweredCount,
    positiveMarks,
    penaltyMarks,
    netScore,
    maxMarks,
    marksPerQuestion,
    accuracyPercent,
    scorePercent,
    sectionBreakdown,
  } = summarizeGradedReview(review, negativeMarks, attempt.test.totalMarks);

  if (attempt.status !== "SUBMITTED") {
    const answersChanged =
      Object.keys(dbAnswers).length !== answeredCount ||
      review.some((r) => (dbAnswers[r.id] ?? null) !== r.selected);

    if (!answersChanged) {
      await prisma.attempt.update({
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
    } else {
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
