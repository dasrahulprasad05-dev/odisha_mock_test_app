import { readFile } from "node:fs/promises";
import path from "node:path";

export type MathOption = { label: string; text: string; isCorrect: boolean };
export type MathQuestion = { id: string; chapterNo: number; position: number; prompt: string; answer: string; explanation: string; sourcePage: number; options: MathOption[] };
export type MathChapter = { chapterNo: number; chapter: string; total: number; sourcePdf: string; sourcePageRange: number[] };
export type MathBank = { source: string; status: string; chapters: MathChapter[]; questions: MathQuestion[] };

let bankPromise: Promise<MathBank> | undefined;
export function getMathBank() {
  bankPromise ??= readFile(path.join(process.cwd(), "private-data", "imports", "math-ousssc", "questions.json"), "utf8").then((data) => JSON.parse(data) as MathBank);
  return bankPromise;
}
export function selectMathQuestions(bank: MathBank, chapterNo: number) {
  if (!bank.chapters.some((chapter) => chapter.chapterNo === chapterNo)) return [];
  return bank.questions.filter((question) => question.chapterNo === chapterNo).sort((a, b) => a.position - b.position).slice(0, 300);
}
export function publicMathQuestion(question: MathQuestion) {
  return { id: question.id, chapterNo: question.chapterNo, position: question.position, prompt: question.prompt, options: question.options.map(({ label, text }) => ({ label, text })) };
}
