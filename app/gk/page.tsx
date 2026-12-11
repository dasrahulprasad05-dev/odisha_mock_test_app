import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function GkPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "gk",
        subject: "GK",
        apiBase: "/api/gk",
        totalBadgeCount: "2,500",
        bookLabel: "GENERAL KNOWLEDGE",
        bookIcon: "◈",
        bookTagline: "ECONOMY · SCIENCE · GEOGRAPHY · HISTORY · POLITY",
        heroTitleTop: "General Knowledge,",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Chapter-wise GK practice with 2,500 questions across Economy, Science, Geography, History, and Polity with PDF explanations.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 2,500 GK questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a GK chapter",
        librarySubtitle:
          "Each chapter includes 500 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "Facts become marks with practice.",
        sidebarNoteBody:
          "Work through the questions, then use the PDF explanations to review every answer.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: { 1: "ECO", 2: "SCI", 3: "GEO", 4: "HIS", 5: "POL" },
        chapterDescriptions: {
          1: "Basic economic concepts, national income, inflation, RBI & banking, fiscal policy, GST, schemes, and Odisha economy.",
          2: "Physics units & motion, optics & electricity, chemistry acids/metals, biology systems, diseases, nutrition, and discoveries.",
          3: "Physical geography, Indian rivers, monsoons, soils, agriculture, minerals, Odisha geography, and national parks.",
          4: "Indus Valley, Vedic age, empires, Delhi Sultanate, Mughals, British rule, freedom struggle, and Odisha history.",
          5: "Constituent Assembly, Fundamental Rights & Duties, DPSP, Parliament, President, Judiciary, Panchayati Raj, and amendments.",
        },
      }}
    />
  );
}
