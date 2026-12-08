import { readFile } from "node:fs/promises";
import path from "node:path";

export type OdiaOption = { label: string; text: string };
export type OdiaQuestion = {
  id: string;
  chapterNo: number;
  position: number;
  prompt: string;
  answer: string;
  answerText: string;
  explanation: string;
  options: OdiaOption[];
};
export type OdiaChapter = { chapterNo: number; chapter: string; total: number; sourceFile: string };
export type OdiaBank = { source: string; status: string; chapters: OdiaChapter[]; questions: OdiaQuestion[] };

let bankPromise: Promise<OdiaBank> | undefined;

export function getOdiaBank(): Promise<OdiaBank> {
  bankPromise ??= readFile(path.join(process.cwd(), "private-data", "imports", "odia-ousssc", "questions.json"), "utf8")
    .then((contents) => JSON.parse(contents) as OdiaBank);
  return bankPromise;
}

export function selectOdiaQuestions(bank: OdiaBank, chapterNo: number) {
  if (!bank.chapters.some((chapter) => chapter.chapterNo === chapterNo)) return [];
  return bank.questions.filter((question) => question.chapterNo === chapterNo)
    .sort((a, b) => a.position - b.position).slice(0, 300);
}

export function publicOdiaQuestion(question: OdiaQuestion) {
  return {
    id: question.id,
    chapterNo: question.chapterNo,
    position: question.position,
    prompt: question.prompt,
    focusWord: null,
    options: question.options.map(({ label, text }) => ({ label, text })),
  };
}
