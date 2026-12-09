import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function MathPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "math",
        subject: "Math",
        apiBase: "/api/math",
        totalBadgeCount: "1,800",
        bookLabel: "MATH PRACTICE",
        bookIcon: "∑",
        bookTagline: "NUMBER · LOGIC · ACCURACY",
        heroTitleTop: "Math, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle: "Chapter-wise Math practice with 1,800 questions, answer keys and worked solutions from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "All 1,800 questions have answer keys and worked PDF solutions; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a Math chapter",
        librarySubtitle: "Each chapter includes 300 questions. Set your total time, autosave answers, and review every worked solution.",
        sidebarNoteTitle: "Numbers become marks with practice.",
        sidebarNoteBody: "Work through the questions, then use the worked solutions to review your answers.",
        clueHeading: "SOLUTION & HINT FROM THE PDF",
        chapterBadges: { 1: "N", 2: "S", 3: "HCF", 4: "%", 5: "₹", 6: ":" },
        chapterDescriptions: {
          1: "Core number concepts, primes, factors, and divisibility.",
          2: "Fast arithmetic, order of operations, and simplification.",
          3: "HCF, LCM, decimals, and fractions with worked solutions.",
          4: "Percentages, increases, decreases, and applications.",
          5: "Cost price, selling price, discounts, mark-ups, and false weights.",
          6: "Ratios, proportion, partnerships, ages, and mixtures & alligation.",
        },
      }}
    />
  );
}
