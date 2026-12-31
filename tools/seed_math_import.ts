import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions } from "./seed_helper.js";

type ImportedMathQuestion = {
  id: string;
  position: number;
  section?: string | null;
  prompt: string;
  answer: string;
  explanation: string;
  sourcePage: number;
  isOriginal: false;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
  media?: Array<{ storageKey: string; mimeType: string; altText: string; position: number }>;
};
type MathBank = {
  source: string;
  chapters: Array<{ chapterNo: number; chapter: string }>;
  questions: ImportedMathQuestion[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../private-data/imports/math-ousssc/questions.json");

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding the Math question bank.");
  const publish = shouldPublishSeed();
  const bank = JSON.parse(await readFile(file, "utf8")) as MathBank;
  for (const chapter of bank.chapters) {
    const questions = bank.questions.filter((question) =>
      question.id.startsWith(`math-ch${String(chapter.chapterNo).padStart(2, "0")}-`),
    );
    const slug = `math-ch${String(chapter.chapterNo).padStart(2, "0")}-${chapter.chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    const isReasoningChapter = chapter.chapterNo === 13;
    const displayChapter =
      chapter.chapterNo === 5
        ? "Profit and Loss (Part 1)"
        : chapter.chapterNo === 7
          ? "Profit and Loss (Part 2)"
          : chapter.chapter;
    const targetSubject = isReasoningChapter ? "Reasoning" : "Math";
    await upsertTestWithQuestions({
      slug,
      title: `${targetSubject} · ${displayChapter}`,
      description: isReasoningChapter
        ? "Verbal Reasoning chapter bank with worked PDF solutions."
        : "Math chapter bank with worked PDF solutions.",
      exam: "Odisha Police / OSSC / OSSSC",
      subject: targetSubject,
      chapter: displayChapter,
      sourceBook: bank.source,
      category: "CHAPTER_WISE",
      durationMins: 225,
      totalMarks: questions.length,
      questions: await Promise.all(
        questions.map(async (q) => ({
          id: q.id,
          position: q.position,
          section: q.section ?? null,
          prompt: q.prompt,
          explanation: q.explanation,
          sourcePage: q.sourcePage,
          isOriginal: false,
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
    console.log(`${chapter.chapterNo}. ${chapter.chapter}: ${questions.length} questions saved (${publish ? "PUBLISHED" : "DRAFT/preserved"})`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
