import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function EnglishPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "english",
        subject: "English",
        apiBase: "/api/english",
        totalBadgeCount: "2,100",
        bookLabel: "ENGLISH PRACTICE",
        bookIcon: "Ab",
        bookTagline: "WORDS · CONTEXT · MEANING",
        heroTitleTop: "English, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle: "Chapter-wise English practice with 2,100 questions, answer keys and explanations from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "All 2,100 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose an English chapter",
        librarySubtitle: "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "Words become marks with practice.",
        sidebarNoteBody: "Work through the questions, then use the PDF clues to review your answers.",
        clueHeading: "CLUE FROM THE PDF",
        chapterBadges: { 1: "V", 2: "A", 3: "1W", 4: "I", 6: "AD", 7: "P", 8: "T" },
        chapterDescriptions: {
          1: "Word meanings, context, confused pairs, spelling and word forms.",
          2: "Synonyms and antonyms in context, plus quick revision rounds.",
          3: "Definitions to precise one-word substitutes, with answer clues.",
          4: "Idioms, expressions and proverbs highlighted in context.",
          6: "Practice articles, determiners, and quantity words in context.",
          7: "Practice fixed prepositions, usage, and common errors.",
          8: "All tense patterns, time markers, conditionals, wish, and sequence of tenses.",
        },
      }}
    />
  );
}
