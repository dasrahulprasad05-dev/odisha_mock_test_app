import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function ReasoningPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "reasoning",
        subject: "Reasoning",
        apiBase: "/api/reasoning",
        totalBadgeCount: "2,100",
        bookLabel: "REASONING PRACTICE",
        bookIcon: "▦",
        bookTagline: "ANALOGY · SERIES · CODING · BLOOD RELATIONS · DIRECTION · RANKING",
        heroTitleTop: "Reasoning, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Chapter-wise Verbal Reasoning practice with 2,100 questions, answer keys and detailed explanations from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 2,100 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a Reasoning chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Set your custom timer, autosave answers, and review every explanation.",
        sidebarNoteTitle: "Patterns become marks with practice.",
        sidebarNoteBody:
          "Work through the questions, then use the step-by-step PDF explanations to sharpen speed and accuracy.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: {
          1: "AN",
          2: "CL",
          3: "SR",
          4: "CD",
          5: "BR",
          6: "DS",
          7: "OR",
        },
        chapterDescriptions: {
          1: "Number analogies, letter analogies, word pairs, forward & reverse analogies, and relation matching.",
          2: "Odd one out with words, numbers, number pairs, letter groups, letter pairs, and mixed sets.",
          3: "Missing & wrong number series, letter series, alphanumeric series, pattern completion, and tough mixed series.",
          4: "Letter shift, mirror & reverse coding, word-to-word codes, number/position coding, and operator substitution.",
          5: "Basic relation terms, two-statement relationships, three-statement chains, pointing problems, and coded relations.",
          6: "Turns and facing direction, walking distance from start, multi-turn paths, shadows, compass positions, and map directions.",
          7: "Ranks, positions and totals, people between, queues and interchanges, comparisons, dictionary order, and alphabet positions.",
        },
      }}
    />
  );
}
