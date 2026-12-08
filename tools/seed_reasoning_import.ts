import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";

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
const file = path.resolve(here, "../private-data/imports/ssc-cgl-warrior-reasoning/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the question bank.");
  const bank = JSON.parse(await readFile(file, "utf8")) as ImportBank;

  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) => question.id.startsWith(`reasoning-ch${String(chapter.chapterNo).padStart(2, "0")}-`));
    const slug = `reasoning-book-chapter-${String(chapter.chapterNo).padStart(2, "0")}`;
    const test = await prisma.test.upsert({
      where: { slug },
      create: {
        title: `Reasoning · ${chapter.chapter}`,
        slug,
        description: "Draft question bank from a supplied reasoning book plus clearly labeled original questions. Review before publishing.",
        exam: "Reasoning (source book import)",
        subject: "Reasoning",
        chapter: chapter.chapter,
        sourceBook: bank.source,
        category: "CHAPTER_WISE",
        status: "DRAFT",
        durationMins: 60,
        totalMarks: 100,
        negativeMarks: 0
      },
      update: {
        title: `Reasoning · ${chapter.chapter}`,
        description: "Draft question bank from a supplied reasoning book plus clearly labeled original questions. Review before publishing.",
        sourceBook: bank.source,
        status: "DRAFT"
      }
    });

    for (const question of questions) {
      const base = {
        prompt: question.prompt,
        explanation: question.explanation,
        sourcePage: question.sourcePage,
        isOriginal: question.isOriginal,
        position: question.position
      };
      await prisma.question.upsert({
        where: { id: question.id },
        create: {
          id: question.id,
          testId: test.id,
          ...base,
          options: { create: question.options },
          media: { create: question.media.map((asset, position) => ({ ...asset, position })) }
        },
        update: {
          ...base,
          options: { deleteMany: {}, create: question.options },
          media: { deleteMany: {}, create: question.media.map((asset, position) => ({ ...asset, position })) }
        }
      });
    }
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} draft questions saved`);
  }
}

main().finally(async () => prisma.$disconnect());
