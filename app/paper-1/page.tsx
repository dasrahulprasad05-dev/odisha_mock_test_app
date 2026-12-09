import FullPaperRoom from "@/components/full-paper-room";

export default function PaperOnePage() {
  return (
    <FullPaperRoom
      config={{
        nav: "paper-1",
        paper: "Paper 1",
        apiBase: "/api/paper-1",
        badgeIcon: "P1",
        totalMarks: 100,
        marksPerQuestion: 1,
        negativeMarks: 0.25,
        defaultDurationMins: 120,
        heroTitleTop: "Paper 1 Full Mock,",
        heroTitleEm: "real exam rules.",
        heroSubtitle:
          "100 questions · 100 marks · 120 minutes. +1 mark for each correct answer, -0.25 negative marking for wrong picks, and 0 for unattempted questions.",
        syllabusNote:
          "Attempt a complete 100-question Paper 1 set under timed exam conditions and review accuracy & negative mark impact.",
      }}
    />
  );
}
