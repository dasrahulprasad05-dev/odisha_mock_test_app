import "dotenv/config";
import { prisma } from "../lib/prisma.js";

export type SeedQuestionInput = {
  id: string;
  position: number;
  prompt: string;
  focusWord?: string | null;
  explanation?: string | null;
  sourcePage?: number | null;
  isOriginal: boolean;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
  media?: Array<{
    storageKey: string;
    mimeType: string;
    altText: string;
    position: number;
    data?: Buffer | null;
  }>;
};

export function shouldPublishSeed(): boolean {
  return process.argv.includes("--publish") || process.env.SEED_PUBLISH === "true";
}

export async function upsertTestWithQuestions(params: {
  slug: string;
  title: string;
  description: string;
  exam: string;
  subject: string;
  chapter: string | null;
  sourceBook: string;
  category: "CHAPTER_WISE" | "FULL_LENGTH" | "MOST_EXPECTED";
  durationMins: number;
  totalMarks: number;
  negativeMarks?: number;
  questions: SeedQuestionInput[];
  publish: boolean;
}) {
  const {
    slug,
    title,
    description,
    exam,
    subject,
    chapter,
    sourceBook,
    category,
    durationMins,
    totalMarks,
    negativeMarks = 0,
    questions,
    publish,
  } = params;

  const now = new Date();
  const test = await prisma.test.upsert({
    where: { slug },
    create: {
      title,
      slug,
      description,
      exam,
      subject,
      chapter,
      sourceBook,
      category,
      status: publish ? "PUBLISHED" : "DRAFT",
      publishedAt: publish ? now : null,
      durationMins,
      totalMarks,
      negativeMarks,
    },
    update: {
      title,
      description,
      exam,
      subject,
      chapter,
      sourceBook,
      category,
      durationMins,
      totalMarks,
      negativeMarks,
      ...(publish ? { status: "PUBLISHED" as const, publishedAt: now } : {}),
    },
  });

  if (!questions.length) return test;

  await prisma.$transaction(
    async (tx) => {
      const ids = questions.map((q) => q.id);
      const existingRows = await tx.question.findMany({
        where: { id: { in: ids } },
        select: { id: true },
      });
      const existingSet = new Set(existingRows.map((row) => row.id));

      const toCreate = questions
        .filter((q) => !existingSet.has(q.id))
        .map((q) => ({
          id: q.id,
          testId: test.id,
          position: q.position,
          prompt: q.prompt,
          focusWord: q.focusWord ?? null,
          explanation: q.explanation ?? null,
          sourcePage: q.sourcePage ?? null,
          isOriginal: q.isOriginal,
        }));

      if (toCreate.length) {
        await tx.question.createMany({ data: toCreate, skipDuplicates: true });
      }

      const toUpdate = questions.filter((q) => existingSet.has(q.id));
      for (let i = 0; i < toUpdate.length; i += 25) {
        const chunk = toUpdate.slice(i, i + 25);
        await Promise.all(
          chunk.map((q) =>
            tx.question.update({
              where: { id: q.id },
              data: {
                testId: test.id,
                position: q.position,
                prompt: q.prompt,
                focusWord: q.focusWord ?? null,
                explanation: q.explanation ?? null,
                sourcePage: q.sourcePage ?? null,
                isOriginal: q.isOriginal,
              },
            }),
          ),
        );
      }

      await tx.option.deleteMany({ where: { questionId: { in: ids } } });
      await tx.questionAsset.deleteMany({ where: { questionId: { in: ids } } });

      const allOptions = questions.flatMap((q) =>
        q.options.map((opt) => ({
          questionId: q.id,
          label: opt.label,
          text: opt.text,
          isCorrect: opt.isCorrect,
        })),
      );
      if (allOptions.length) {
        await tx.option.createMany({ data: allOptions });
      }

      const allAssets = questions.flatMap((q) =>
        (q.media ?? []).map((asset) => ({
          questionId: q.id,
          storageKey: asset.storageKey,
          mimeType: asset.mimeType,
          altText: asset.altText,
          position: asset.position,
          data: asset.data ? new Uint8Array(asset.data) : null,
        })),
      );
      if (allAssets.length) {
        await tx.questionAsset.createMany({ data: allAssets });
      }
    },
    { timeout: 60_000 },
  );

  return test;
}
