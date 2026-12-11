import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function EnglishPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "english",
        subject: "English",
        apiBase: "/api/english",
        totalBadgeCount: "3,900",
        bookLabel: "ENGLISH PRACTICE",
        bookIcon: "Ab",
        bookTagline: "WORDS · CONTEXT · MEANING",
        heroTitleTop: "English, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle: "Chapter-wise English practice with 3,900 questions, answer keys and explanations from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "All 3,900 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose an English chapter",
        librarySubtitle: "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "Words become marks with practice.",
        sidebarNoteBody: "Work through the questions, then use the PDF clues to review your answers.",
        clueHeading: "CLUE FROM THE PDF",
        chapterBadges: { 1: "V", 2: "A", 3: "1W", 4: "I", 6: "AD", 7: "P", 8: "T", 9: "SV", 10: "AV", 11: "DS", 12: "SC", 14: "RS", 15: "RC" },
        chapterDescriptions: {
          1: "Word meanings, context, confused pairs, spelling and word forms.",
          2: "Synonyms and antonyms in context, plus quick revision rounds.",
          3: "Definitions to precise one-word substitutes, with answer clues.",
          4: "Idioms, expressions and proverbs highlighted in context.",
          6: "Practice articles, determiners, and quantity words in context.",
          7: "Practice fixed prepositions, usage, and common errors.",
          8: "All tense patterns, time markers, conditionals, wish, and sequence of tenses.",
          9: "Subject-verb agreement across each/every, either/neither, nearer & first subject rules, collective nouns, and quantities.",
          10: "Active to passive, passive to active, modals, imperatives, questions, and double objects with grammar rules.",
          11: "Direct to indirect and indirect to direct speech across tense shifts, pronouns, time words, and commands.",
          12: "Improve underlined parts, spot grammar errors, and pick accurate sentences with rules.",
          14: "Rearrange (P)–(S) parts, (A)–(E) paragraph jumbles, and S1–S6 sequences with linkers.",
          15: "60 reading passages with 5 questions each — constant passage view with guided clues.",
        },
      }}
    />
  );
}
