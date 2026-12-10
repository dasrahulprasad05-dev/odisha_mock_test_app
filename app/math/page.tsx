import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function MathPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "math",
        subject: "Math",
        apiBase: "/api/math",
        totalBadgeCount: "3,900",
        bookLabel: "MATH PRACTICE",
        bookIcon: "∑",
        bookTagline: "NUMBER · LOGIC · ACCURACY",
        heroTitleTop: "Math, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle: "Chapter-wise Math practice with 3,900 questions, answer keys and worked solutions from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "All 3,900 questions have answer keys and worked PDF solutions; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a Math chapter",
        librarySubtitle: "Each chapter includes 300 questions. Set your total time, autosave answers, and review every worked solution.",
        sidebarNoteTitle: "Numbers become marks with practice.",
        sidebarNoteBody: "Work through the questions, then use the worked solutions to review your answers.",
        clueHeading: "SOLUTION & HINT FROM THE PDF",
        chapterBadges: {
          1: "N",
          2: "S",
          3: "HCF",
          4: "%",
          5: "₹",
          6: ":",
          7: "P&L",
          8: "SI",
          9: "△",
          10: "T&W",
          11: "TSD",
          12: "DI",
          13: "A&C",
        },
        chapterDescriptions: {
          1: "Core number concepts, primes, factors, and divisibility.",
          2: "Fast arithmetic, order of operations, and simplification.",
          3: "HCF, LCM, decimals, and fractions with worked solutions.",
          4: "Percentages, increases, decreases, and applications.",
          5: "Cost price, selling price, discounts, mark-ups, and false weights.",
          6: "Ratios, proportion, partnerships, ages, and mixtures & alligation.",
          7: "Marked price, successive discounts, mark-ups, dishonoured weights, and mixed problems.",
          8: "Simple interest, time conversions, doubling rules, two rates, and word problems.",
          9: "2D areas & perimeters, paths, tiling, and 3D surface areas & volumes.",
          10: "Efficiency ratios, alternate days, leaving/joining mid-way, wages, and pipes & cisterns.",
          11: "Average speed, relative speed, trains, boats & streams, and circular tracks.",
          12: "60 visual DI sets covering tables, bar graphs, pie charts, line graphs, and percentage tables.",
          13: "Number, letter, word & general-knowledge analogies, plus odd-one-out classification (Verbal Reasoning Ch 13).",
        },
      }}
    />
  );
}
