import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";

type ImportedEnglishQuestion = {
  id: string;
  position: number;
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
const file = path.resolve(here, "../private-data/imports/english-ousssc/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the English question bank.");
  const bank = JSON.parse(await readFile(file, "utf8")) as EnglishBank;
  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) => question.id.startsWith(`english-ch${String(chapter.chapterNo).padStart(2, "0")}-`));
    const slug = `english-${chapter.chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    const test = await prisma.test.upsert({
      where: { slug },
      create: {
        title: `English · ${chapter.chapter}`,
        slug,
        description: "Draft English chapter bank. Review questions and answer explanations before publishing.",
        exam: "Odisha Police / OSSC / OSSSC",
        subject: "English",
        chapter: chapter.chapter,
        sourceBook: bank.source,
        category: "CHAPTER_WISE",
        status: "DRAFT",
        durationMins: 225,
        totalMarks: questions.length,
        negativeMarks: 0,
      },
      update: {
        title: `English · ${chapter.chapter}`,
        description: "Draft English chapter bank. Review questions and answer explanations before publishing.",
        sourceBook: bank.source,
        status: "DRAFT",
        durationMins: 225,
        totalMarks: questions.length,
      },
    });
    for (const question of questions) {
      const base = {
        prompt: question.prompt,
        focusWord: question.focusWord,
        explanation: question.explanation,
        sourcePage: question.sourcePage,
        isOriginal: false,
        position: question.position,
      };
      await prisma.question.upsert({
        where: { id: question.id },
        create: { id: question.id, testId: test.id, ...base, options: { create: question.options } },
        update: { ...base, options: { deleteMany: {}, create: question.options } },
      });
    }
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} draft questions saved`);
  }
}

main().finally(async () => prisma.$disconnect());
