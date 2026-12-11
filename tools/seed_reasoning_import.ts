import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type ImportedReasoningQuestion = {
  id: string;
  position: number;
  prompt: string;
  answer: string;
  explanation: string;
  sourcePage: number;
  isOriginal: false;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
  media?: Array<{ storageKey: string; mimeType: string; altText: string; position: number }>;
};

type ReasoningBank = {
  source: string;
  chapters: Array<{ chapterNo: number; chapter: string }>;
  questions: ImportedReasoningQuestion[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../private-data/imports/reasoning-ousssc/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the Reasoning question bank.");
  const publish = shouldPublishSeed();
  const bank = JSON.parse(await readFile(file, "utf8")) as ReasoningBank;
  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) =>
      question.id.startsWith(`reasoning-ch${String(chapter.chapterNo).padStart(2, "0")}-`),
    );
    const slug = `reasoning-ch${String(chapter.chapterNo).padStart(2, "0")}-${chapter.chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    await upsertTestWithQuestions({
      slug,
      title: `Reasoning · ${chapter.chapter}`,
      description: "Reasoning chapter bank with PDF answer explanations.",
      exam: "Odisha Police / OSSC / OSSSC",
      subject: "Reasoning",
      chapter: chapter.chapter,
      sourceBook: bank.source,
      category: "CHAPTER_WISE",
      durationMins: 225,
      totalMarks: questions.length,
      questions: await Promise.all(
        questions.map(async (q) => ({
          id: q.id,
          position: q.position,
          prompt: q.prompt,
          explanation: q.explanation,
          sourcePage: q.sourcePage,
          isOriginal: false as const,
          options: q.options,
          media: q.media?.length
            ? await Promise.all(
                q.media.map(async (asset) => ({
                  ...asset,
                  data: await readFile(path.resolve(here, "../private-data", asset.storageKey)),
                })),
              )
            : undefined,
        })),
      ),
      publish,
    });
    console.log(
      `${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} questions saved (${publish ? "PUBLISHED" : "DRAFT/preserved"})`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
