import { readFile } from "node:fs/promises";
import path from "node:path";

export type EnglishOption = { label: string; text: string; isCorrect: boolean };
export type EnglishQuestion = {
  id: string;
  chapterNo: number;
  position: number;
  prompt: string;
  focusWord: string | null;
  answer: string;
  explanation: string;
  source: "book";
  sourcePage: number;
  isOriginal: false;
  options: EnglishOption[];
  media: [];
};
export type EnglishChapter = {
  chapterNo: number;
  chapter: string;
  total: number;
  sourcePdf: string;
  sourcePageRange: [number, number];
};
export type EnglishBank = {
  source: string;
  status: string;
  chapters: EnglishChapter[];
  questions: EnglishQuestion[];
};

let bankPromise: Promise<EnglishBank> | undefined;

export function getEnglishBank(): Promise<EnglishBank> {
  bankPromise ??= readFile(
    path.join(process.cwd(), "private-data", "imports", "english-ousssc", "questions.json"),
    "utf8",
  ).then((contents) => JSON.parse(contents) as EnglishBank);
  return bankPromise;
}

export function selectEnglishQuestions(bank: EnglishBank, chapterNo: number) {
  if (!bank.chapters.some((chapter) => chapter.chapterNo === chapterNo)) return [];
  return bank.questions.filter((question) => question.chapterNo === chapterNo)
    .sort((a, b) => a.position - b.position).slice(0, 300);
}

export function publicEnglishQuestion(question: EnglishQuestion) {
  return {
    id: question.id,
    chapterNo: question.chapterNo,
    position: question.position,
    prompt: question.prompt,
    focusWord: question.focusWord,
    options: question.options.map(({ label, text }) => ({ label, text })),
  };
}
