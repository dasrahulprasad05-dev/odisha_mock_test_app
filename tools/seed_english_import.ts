import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type ImportedEnglishQuestion = {
  id: string;
  position: number;
  section?: string | null;
  prompt: string;
  focusWord: string | null;
  answer: string;
  explanation: string;
  sourcePage: number;
  isOriginal: false;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
};
type EnglishBank = {
  source: string;
  chapters: Array<{ chapterNo: number; chapter: string }>;
  questions: ImportedEnglishQuestion[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const bankFiles = [
  path.resolve(here, "../private-data/imports/english-ousssc/questions.json"),
  path.resolve(here, "../private-data/imports/english-topic-series/questions.json"),
];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the English question bank.");
  const publish = shouldPublishSeed();
  for (const file of bankFiles) {
    if (!existsSync(file)) continue;
    const bank = JSON.parse(await readFile(file, "utf8")) as EnglishBank;
    for (const chapter of bank.chapters) {
      const questions = bank.questions.filter((question) =>
        question.id.startsWith(`english-ch${String(chapter.chapterNo).padStart(2, "0")}-`),
      );
      const slug = `english-${chapter.chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
      await upsertTestWithQuestions({
        slug,
        title: `English · ${chapter.chapter}`,
        description: "English chapter bank with PDF explanations.",
        exam: "Odisha Police / OSSC / OSSSC",
        subject: "English",
        chapter: chapter.chapter,
        sourceBook: bank.source,
        category: "CHAPTER_WISE",
        durationMins: 225,
        totalMarks: questions.length,
        questions: questions.map((q) => ({
          id: q.id,
          position: q.position,
          section: q.section ?? null,
          prompt: q.prompt,
          focusWord: q.focusWord,
          explanation: q.explanation,
          sourcePage: q.sourcePage,
          isOriginal: false,
          options: q.options,
        })),
        publish,
      });
      console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} questions saved (${publish ? "PUBLISHED" : "DRAFT/preserved"})`);
    }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
