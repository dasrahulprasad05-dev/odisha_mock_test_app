import FullPaperRoom from "@/components/full-paper-room";

export default async function PaperOnePage({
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
        tabs: {
          primaryLabel: "Chapter-wise Mock Test",
          mixedLabel: "Mixed Chapter Mock Test",
          mixedSlugPrefix: "paper-1-mixed-",
          mixedEmptyTitle: "Mixed Chapter Mock Test sets coming soon.",
          mixedEmptyBody:
            "Share your Mixed Chapter question sets anytime and they will appear in this tab under full Paper 1 exam rules (+1 / -0.25 · 120 minutes).",
        },
      }}
    />
  );
}
