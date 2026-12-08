import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";

type Bank = {
  chapters: Array<{ chapterNo: number; chapter: string; total: number; sourceFile: string }>;
  questions: Array<{
    id: string; position: number; prompt: string; answer: string; explanation: string;
    options: Array<{ label: string; text: string }>;
  }>;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../private-data/imports/odia-ousssc/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the Odia question bank.");
  const bank = JSON.parse(await readFile(file, "utf8")) as Bank;
  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) => question.id.startsWith(`odia-ch${String(chapter.chapterNo).padStart(2, "0")}-`));
    if (questions.length !== 300) throw new Error(`${chapter.chapter} must contain exactly 300 questions.`);
    const slug = `odia-${chapter.chapterNo}-${chapter.chapterNo === 1 ? "sabda-bhed" : chapter.chapterNo === 2 ? "linga-bachana-purusha" : "bisheshya"}`;
    const test = await prisma.test.upsert({
      where: { slug },
      create: {
        title: `ଓଡ଼ିଆ · ${chapter.chapter}`, slug,
        description: "Draft Odia chapter bank. Review questions and answer explanations before publishing.",
        exam: "Odisha Police / OSSC / OSSSC", subject: "Odia", chapter: chapter.chapter,
        sourceBook: chapter.sourceFile, category: "CHAPTER_WISE", status: "DRAFT",
        durationMins: 225, totalMarks: 300,
      },
      update: {
        title: `ଓଡ଼ିଆ · ${chapter.chapter}`, description: "Draft Odia chapter bank. Review questions and answer explanations before publishing.",
        sourceBook: chapter.sourceFile, status: "DRAFT", durationMins: 225, totalMarks: 300,
      },
    });
    for (const question of questions) {
      const optionRows = question.options.map((option) => ({ ...option, isCorrect: option.label === question.answer }));
      await prisma.question.upsert({
        where: { id: question.id },
        create: {
          id: question.id, testId: test.id, position: question.position, prompt: question.prompt,
          explanation: question.explanation, isOriginal: false,
          options: { create: optionRows },
        },
        update: {
          testId: test.id, position: question.position, prompt: question.prompt,
          explanation: question.explanation, isOriginal: false,
          options: { deleteMany: {}, create: optionRows },
        },
      });
    }
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} draft questions saved`);
  }
}

main().finally(async () => prisma.$disconnect());
