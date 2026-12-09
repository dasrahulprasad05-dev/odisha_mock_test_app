import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions, type SeedQuestionInput } from "./seed_helper.js";

type StagedDailyTest = {
  slug: string;
  title: string;
  description: string;
  subject: "Paper 1" | "Paper 2";
  durationMins: number;
  totalMarks: number;
  negativeMarks: number;
  sections: string[];
  questions: Array<{
    id: string;
    position: number;
    section: string;
    prompt: string;
    explanation: string;
    isOriginal: boolean;
    marks: number;
    options: Array<{ label: string; text: string; isCorrect: boolean }>;
    media?: Array<{
      storageKey: string;
      mimeType: string;
      altText: string;
      position: number;
    }>;
  }>;
};

async function main() {
  process.env.PRISMA_DRIVER ??= "pg";
  const publish = shouldPublishSeed();
  const filePath = path.join(process.cwd(), "private-data", "imports", "daily-mocks", "tests.json");
  if (!fs.existsSync(filePath)) {
    throw new Error(`Daily mock import file not found at ${filePath}. Run python tools/extract_daily_mocks.py first.`);
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as { tests: StagedDailyTest[] };
  for (const item of parsed.tests) {
    const questions: SeedQuestionInput[] = item.questions.map((q) => ({
      id: q.id,
      position: q.position,
      section: q.section,
      prompt: q.prompt,
      explanation: q.explanation,
      isOriginal: q.isOriginal,
      marks: q.marks,
      options: q.options,
      media: q.media?.map((asset) => {
        const assetPath = path.join(process.cwd(), "private-data", asset.storageKey);
        return {
          storageKey: asset.storageKey,
          mimeType: asset.mimeType,
          altText: asset.altText,
          position: asset.position,
          data: fs.existsSync(assetPath) ? fs.readFileSync(assetPath) : null,
        };
      }),
    }));

    const test = await upsertTestWithQuestions({
      slug: item.slug,
      title: item.title,
      description: item.description,
      exam: "Odisha Police Constable",
      subject: item.subject,
      chapter: item.title,
      sourceBook: "Odisha Police Constable Day Mocks",
      category: "FULL_LENGTH",
      durationMins: item.durationMins,
      totalMarks: item.totalMarks,
      negativeMarks: item.negativeMarks,
      questions,
      publish,
    });

    console.log(
      `${item.subject} · ${item.title}: ${questions.length} questions saved (${test.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT/preserved"})`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
