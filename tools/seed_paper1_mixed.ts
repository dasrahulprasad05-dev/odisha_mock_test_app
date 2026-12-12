import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma.js";
import { shouldPublishSeed, upsertTestWithQuestions, type SeedQuestionInput } from "./seed_helper.js";

type StagedMixedTest = {
  slug: string;
  title: string;
  description: string;
  durationMins?: number;
  totalMarks?: number;
  negativeMarks?: number;
  questions: Array<{
    id: string;
    position: number;
    section?: string | null;
    prompt: string;
    focusWord?: string | null;
    explanation: string;
    isOriginal?: boolean;
    marks?: number;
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
  const filePath = path.join(process.cwd(), "private-data", "imports", "paper1-mixed", "tests.json");
  if (!fs.existsSync(filePath)) {
    throw new Error(`Paper 1 mixed import file not found at ${filePath}.`);
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as { tests: StagedMixedTest[] };
  for (const item of parsed.tests) {
    if (!item.slug.startsWith("paper-1-mixed-")) {
      throw new Error(`Mixed Chapter Paper 1 slug must start with "paper-1-mixed-": received ${item.slug}`);
    }
    const questions: SeedQuestionInput[] = item.questions.map((q) => ({
      id: q.id,
      position: q.position,
      section: q.section ?? null,
      prompt: q.prompt,
      focusWord: q.focusWord ?? null,
      explanation: q.explanation,
      isOriginal: Boolean(q.isOriginal),
      marks: q.marks ?? 1,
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
      subject: "Paper 1",
      chapter: item.title,
      sourceBook: "Odisha Police Constable Mixed Chapter Mocks",
      category: "FULL_LENGTH",
      durationMins: item.durationMins ?? 120,
      totalMarks: item.totalMarks ?? questions.length,
      negativeMarks: item.negativeMarks ?? 0.25,
      questions,
      publish,
    });

    console.log(
      `Paper 1 Mixed · ${item.title}: ${questions.length} questions saved (${test.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT/preserved"})`,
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
