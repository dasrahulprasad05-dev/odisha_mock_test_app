import { readFile } from "node:fs/promises";
import path from "node:path";

export type ReasoningOption = { label: string; text: string; isCorrect: boolean };
export type ReasoningQuestion = {
  id: string;
  chapterNo: number;
  position: number;
  prompt: string;
  answer: string;
  explanation: string | null;
  source: "book" | "original";
  sourcePage: number | null;
  isOriginal: boolean;
  options: ReasoningOption[];
  media: Array<{ storageKey: string; mimeType: string; altText: string }>;
};
export type ReasoningChapter = {
  chapterNo: number;
  chapter: string;
  bookQuestionsImported: number;
  originalQuestionsAdded: number;
  total: number;
};
export type ReasoningBank = {
  source: string;
  status: string;
  chapters: ReasoningChapter[];
  questions: ReasoningQuestion[];
};

let bankPromise: Promise<ReasoningBank> | undefined;

export function getReasoningBank(): Promise<ReasoningBank> {
  bankPromise ??= readFile(
    path.join(process.cwd(), "private-data", "imports", "ssc-cgl-warrior-reasoning", "questions.json"),
    "utf8",
  ).then((contents) => JSON.parse(contents) as ReasoningBank);
  return bankPromise;
}

export type TestMode = "chapter" | "full" | "expected";

export function selectReasoningQuestions(bank: ReasoningBank, mode: TestMode, chapterNo?: number) {
  if (mode === "chapter") {
    if (!chapterNo || !bank.chapters.some((chapter) => chapter.chapterNo === chapterNo)) return [];
    return bank.questions
      .filter((question) => question.chapterNo === chapterNo)
      .sort((a, b) => a.position - b.position)
      .slice(0, 100);
  }

  if (mode === "expected") {
    // A balanced high-yield practice set: two source-book items per chapter.
    return bank.chapters.flatMap((chapter) => bank.questions
      .filter((question) => question.chapterNo === chapter.chapterNo && question.source === "book")
      .sort((a, b) => a.position - b.position)
      .slice(0, 2));
  }

  // Mix questions from all 28 topics, with a fourth question from the first 16
  // to make a 100-item paper (84 + 16) while keeping the order interleaved.
  const included = bank.chapters.map((chapter) => bank.questions
    .filter((question) => question.chapterNo === chapter.chapterNo)
    .sort((a, b) => a.position - b.position)
    .slice(0, 4));
  return Array.from({ length: 4 }, (_, round) => included.flatMap((chapter, index) =>
    (round < 3 || index < 16) && chapter[round] ? [chapter[round]] : [])).flat();
}

export function publicQuestion(question: ReasoningQuestion) {
  return {
    id: question.id,
    chapterNo: question.chapterNo,
    position: question.position,
    prompt: question.prompt,
    source: question.source,
    options: question.options.map(({ label, text }) => ({ label, text })),
    media: question.media.map((asset) => ({
      url: `/api/reasoning/assets/${asset.storageKey}`,
      altText: asset.altText,
    })),
  };
}
