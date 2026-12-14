import FullPaperRoom from "@/components/full-paper-room";

export default async function PaperTwoPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const initialTab = params.tab === "mixed" ? "mixed" : "primary";

  return (
    <FullPaperRoom
      initialTab={initialTab}
      config={{
        nav: "paper-2",
        paper: "Paper 2",
        apiBase: "/api/paper-2",
        badgeIcon: "P2",
        totalMarks: 300,
        marksPerQuestion: 3,
        negativeMarks: 0.25,
        defaultDurationMins: 120,
        heroTitleTop: "Paper 2 Full Mock,",
        heroTitleEm: "300-mark challenge.",
        heroSubtitle:
          "Communication Constable Special (Class 12 Physics + Computer Science) · 100 questions · 300 marks · 120 minutes. +3 per right answer, -0.25 negative marking, 0 for blank. Included with your single Exam Odia subscription.",
        syllabusNote:
          "Master high-stakes 3-mark questions with strict negative-marking discipline and review detailed solutions after submission.",
        tabs: {
          primaryLabel: "Chapter-wise Mock Test",
          mixedLabel: "Mixed Chapter Mock Test",
          mixedSlugPrefix: "paper-2-mixed-",
          mixedEmptyTitle: "Mixed Chapter Mock Test sets coming soon.",
          mixedEmptyBody:
            "Share your Paper 2 Mixed Chapter question sets anytime and they will appear in this tab under full Paper 2 exam rules (+3 / -0.25 · 120 minutes).",
        },
      }}
    />
  );
}
