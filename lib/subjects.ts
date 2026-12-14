export type ChapterSubjectName =
  | "English"
  | "Math"
  | "Odia"
  | "Reasoning"
  | "Computer"
  | "GK"
  | "Physics"
  | "Computer (Communication Constable)";

export const CHAPTER_SUBJECTS: ChapterSubjectName[] = [
  "Reasoning",
  "English",
  "Math",
  "Odia",
  "Computer",
  "GK",
  "Physics",
  "Computer (Communication Constable)",
];

export const ADMIN_TEST_SUBJECTS = [
  "English",
  "Math",
  "Odia",
  "Reasoning",
  "Computer",
  "GK",
  "Physics",
  "Computer (Communication Constable)",
  "Paper 1",
  "Paper 2",
] as const;

export function subjectRoute(subject: string): string {
  if (subject === "Paper 1") return "/paper-1";
  if (subject === "Paper 2") return "/paper-2";
  if (subject === "Computer (Communication Constable)") return "/computer-comm";
  return `/${subject.toLowerCase()}`;
}
