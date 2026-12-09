import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function ComputerPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "computer",
        subject: "Computer",
        apiBase: "/api/computer",
        totalBadgeCount: "600",
        bookLabel: "COMPUTER PRACTICE",
        bookIcon: "⌘",
        bookTagline: "BASICS · HARDWARE · SOFTWARE",
        heroTitleTop: "Computer, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Chapter-wise Computer awareness practice with 600 questions, answer keys and explanations from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 600 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a Computer chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "Concepts become marks with practice.",
        sidebarNoteBody:
          "Work through the questions, then use the PDF explanations to review every answer.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: { 1: "PC", 2: "HW" },
        chapterDescriptions: {
          1: "Introduction, history, generations, types of computers, CPU, memory, number systems, and terms.",
          2: "Motherboard, processor, RAM/ROM, storage, ports, system & application software, and shortcuts.",
        },
      }}
    />
  );
}
