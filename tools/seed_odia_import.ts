import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type Bank = {
  chapters: Array<{ chapterNo: number; chapter: string; total: number; sourceFile: string }>;
  questions: Array<{
    id: string;
    position: number;
    prompt: string;
    answer: string;
    explanation: string;
    options: Array<{ label: string; text: string }>;
  }>;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../private-data/imports/odia-ousssc/questions.json");

const CHAPTER_SLUGS: Record<number, string> = {
  1: "sabda-bhed",
  2: "linga-bachana-purusha",
  3: "bisheshya",
  4: "bisheshana",
  5: "sarbanama",
  6: "pratishabda",
  7: "biparita-shabda",
  8: "samochharita-shabda",
  9: "anekarthabodhaka-shabda",
  10: "karaka-o-bibhakti",
  11: "abyaya",
  12: "upasarga",
  13: "kriya",
  14: "natwa-o-shatwa-bidhi",
  15: "sandhi",
  17: "krudanta",
  18: "taddhita",
  19: "pada-paribartana",
  20: "bakya",
  21: "pratyakshokti-parokshokti",
  22: "kriyara-bachya",
};

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the Odia question bank.");
  const publish = shouldPublishSeed();
  const bank = JSON.parse(await readFile(file, "utf8")) as Bank;
  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) =>
      question.id.startsWith(`odia-ch${String(chapter.chapterNo).padStart(2, "0")}-`),
    );
    if (!questions.length) throw new Error(`${chapter.chapter} has no questions.`);
    const slug = `odia-${chapter.chapterNo}-${CHAPTER_SLUGS[chapter.chapterNo] ?? `chapter-${chapter.chapterNo}`}`;
    await upsertTestWithQuestions({
      slug,
      title: `ଓଡ଼ିଆ · ${chapter.chapter}`,
      description: "Odia chapter bank with detailed explanations.",
      exam: "Odisha Police / OSSC / OSSSC",
      subject: "Odia",
      chapter: chapter.chapter,
      sourceBook: chapter.sourceFile,
      category: "CHAPTER_WISE",
      durationMins: 225,
      totalMarks: questions.length,
      questions: questions.map((q) => ({
        id: q.id,
        position: q.position,
        prompt: q.prompt,
        explanation: q.explanation,
        isOriginal: false,
        options: q.options.map((opt) => ({ ...opt, isCorrect: opt.label === q.answer })),
      })),
      publish,
    });
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} questions saved (${publish ? "PUBLISHED" : "DRAFT/preserved"})`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
