import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type ImportedComputerCommQuestion = {
  id: string;
  position: number;
  prompt: string;
  answer: string;
  explanation: string;
  sourcePage: number;
  isOriginal: false;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
};

type ComputerCommBank = {
  source: string;
  chapters: Array<{ chapterNo: number; chapter: string }>;
  questions: ImportedComputerCommQuestion[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../private-data/imports/computer-comm/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("Set DATABASE_URL before seeding the Computer (Communication Constable) question bank.");
  }
  const publish = shouldPublishSeed();
  const bank = JSON.parse(await readFile(file, "utf8")) as ComputerCommBank;

  for (const chapter of bank.chapters) {
    const chTag = String(chapter.chapterNo).padStart(2, "0");
    const questions = bank.questions.filter((question) =>
      question.id.startsWith(`computer-comm-ch${chTag}-`),
    );
    const slug = `computer-comm-ch${chTag}-${chapter.chapter
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`;

    await upsertTestWithQuestions({
      slug,
      title: `Computer (Communication Constable) · ${chapter.chapter}`,
      description: "Class 12 Computer Science chapter bank with PDF answer explanations.",
      exam: "Odisha Police Communication Constable",
      subject: "Computer (Communication Constable)",
      chapter: chapter.chapter,
      sourceBook: bank.source,
      category: "CHAPTER_WISE",
      durationMins: 225,
      totalMarks: questions.length,
      questions: questions.map((q) => ({
        id: q.id,
        position: q.position,
        prompt: q.prompt,
        explanation: q.explanation,
        sourcePage: q.sourcePage,
        isOriginal: false,
        options: q.options,
      })),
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
