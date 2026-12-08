import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type ImportedOption = { label: string; text: string; isCorrect: boolean };
type ImportedQuestion = {
  id: string;
  position: number;
  prompt: string;
  answer: string;
  explanation: string | null;
  source: "book" | "original";
  sourcePage: number | null;
  isOriginal: boolean;
  options: ImportedOption[];
  media: Array<{ storageKey: string; mimeType: string; altText: string }>;
};
type ImportBank = {
  source: string;
  chapters: Array<{ chapterNo: number; chapter: string }>;
  questions: ImportedQuestion[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const privateRoot = path.resolve(here, "../private-data");
const file = path.resolve(privateRoot, "imports/ssc-cgl-warrior-reasoning/questions.json");

async function readAssetBytes(storageKey: string): Promise<Buffer | null> {
  try {
    return await readFile(path.resolve(privateRoot, storageKey));
  } catch {
    return null;
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the question bank.");
  const publish = shouldPublishSeed();
  const bank = JSON.parse(await readFile(file, "utf8")) as ImportBank;

  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) =>
      question.id.startsWith(`reasoning-ch${String(chapter.chapterNo).padStart(2, "0")}-`),
    );
    const slug = `reasoning-book-chapter-${String(chapter.chapterNo).padStart(2, "0")}`;

    const questionsWithMedia = await Promise.all(
      questions.map(async (q) => ({
        id: q.id,
        position: q.position,
        prompt: q.prompt,
        explanation: q.explanation,
        sourcePage: q.sourcePage,
        isOriginal: q.isOriginal,
        options: q.options,
        media: await Promise.all(
          q.media.map(async (asset, position) => ({
            ...asset,
            position,
            data: await readAssetBytes(asset.storageKey),
          })),
        ),
      })),
    );

    await upsertTestWithQuestions({
      slug,
      title: `Reasoning · ${chapter.chapter}`,
      description: "Reasoning chapter test with diagram figures and explanations.",
      exam: "Odisha Police / OSSC / OSSSC",
      subject: "Reasoning",
      chapter: chapter.chapter,
      sourceBook: bank.source,
      category: "CHAPTER_WISE",
      durationMins: 60,
      totalMarks: questions.length,
      questions: questionsWithMedia,
      publish,
    });
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} questions saved (${publish ? "PUBLISHED" : "DRAFT/preserved"})`);
  }

  // Seed composite Full-Length and Most-Expected Reasoning mock definitions
  await upsertTestWithQuestions({
    slug: "reasoning-full-mock",
    title: "Full reasoning mock",
    description: "100-question reasoning paper mixed across all 28 chapters.",
    exam: "Odisha Police / OSSC / OSSSC",
    subject: "Reasoning",
    chapter: null,
    sourceBook: bank.source,
    category: "FULL_LENGTH",
    durationMins: 75,
    totalMarks: 100,
    questions: [],
    publish,
  });

  await upsertTestWithQuestions({
    slug: "reasoning-most-expected",
    title: "Most expected practice",
    description: "56 high-yield source-book questions (2 per chapter across all 28 chapters).",
    exam: "Odisha Police / OSSC / OSSSC",
    subject: "Reasoning",
    chapter: null,
    sourceBook: bank.source,
    category: "MOST_EXPECTED",
    durationMins: 35,
    totalMarks: 56,
    questions: [],
    publish,
  });

  console.log("Reasoning Full-Length and Most-Expected mocks configured.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
