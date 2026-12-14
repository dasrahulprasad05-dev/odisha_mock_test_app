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
  }>;
};

async function main() {
  process.env.PRISMA_DRIVER ??= "pg";
  const publish = shouldPublishSeed();
  const filePath = path.join(process.cwd(), "private-data", "imports", "paper2-mixed", "tests.json");
  if (!fs.existsSync(filePath)) {
    throw new Error(`Paper 2 mixed import file not found at ${filePath}.`);
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as { tests: StagedMixedTest[] };
  for (const item of parsed.tests) {
    if (!item.slug.startsWith("paper-2-mixed-")) {
      throw new Error(`Mixed Chapter Paper 2 slug must start with "paper-2-mixed-": received ${item.slug}`);
    }
    const questions: SeedQuestionInput[] = item.questions.map((q) => ({
      id: q.id,
      position: q.position,
      section: q.section ?? null,
      prompt: q.prompt,
      focusWord: q.focusWord ?? null,
      explanation: q.explanation,
      isOriginal: Boolean(q.isOriginal),
      marks: q.marks ?? 3,
      options: q.options,
    }));

    const test = await upsertTestWithQuestions({
      slug: item.slug,
      title: item.title,
      description: item.description,
      exam: "Odisha Police Constable (Communication)",
      subject: "Paper 2",
      chapter: item.title,
      sourceBook: "Constable (Communication) Mixed Chapter Mocks",
      category: "FULL_LENGTH",
      durationMins: item.durationMins ?? 120,
      totalMarks: item.totalMarks ?? questions.length * 3,
      negativeMarks: item.negativeMarks ?? 0.25,
      questions,
      publish,
    });

    console.log(
      `Paper 2 Mixed · ${item.title}: ${questions.length} questions saved (${test.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT/preserved"})`,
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
