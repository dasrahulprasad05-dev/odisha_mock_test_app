import FullPaperRoom from "@/components/full-paper-room";

export default function PaperTwoPage() {
  return (
    <FullPaperRoom
      config={{
        nav: "paper-2",
        paper: "Paper 2",
        apiBase: "/api/paper-2",
        badgeIcon: "P2",
        totalMarks: 300,
        marksPerQuestion: 3,
        negativeMarks: 0.75,
        defaultDurationMins: 120,
        heroTitleTop: "Paper 2 Full Mock,",
        heroTitleEm: "300-mark challenge.",
        heroSubtitle:
          "100 questions · 300 marks · 120 minutes. +3 marks for each correct answer, -0.75 negative marking for wrong answers, and 0 for unattempted questions.",
        syllabusNote:
          "Master high-stakes 3-mark questions with strict negative-marking discipline and review detailed solutions after submission.",
      }}
    />
  );
}
