import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function ComputerPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "computer",
        subject: "Computer",
        apiBase: "/api/computer",
        totalBadgeCount: "3,000",
        bookLabel: "COMPUTER PRACTICE",
        bookIcon: "⌘",
        bookTagline: "BASICS · HARDWARE · OS · I/O · OFFICE · NET · PAY · CYBER · SOCIAL · GOV",
        heroTitleTop: "Computer, made",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Chapter-wise Computer awareness practice with 3,000 questions, answer keys and explanations from your PDFs.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 3,000 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.",
        libraryTitle: "Choose a Computer chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "Concepts become marks with practice.",
        sidebarNoteBody:
          "Work through the questions, then use the PDF explanations to review every answer.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: { 1: "PC", 2: "HW", 3: "OS", 4: "IO", 5: "MS", 6: "NET", 7: "PAY", 8: "CYB", 9: "SOC", 10: "GOV" },
        chapterDescriptions: {
          1: "Introduction, history, generations, types of computers, CPU, memory, number systems, and terms.",
          2: "Motherboard, processor, RAM/ROM, storage, ports, system & application software, and shortcuts.",
          3: "OS concepts, Windows, Linux/macOS, files & directories, process/memory management, BIOS & boot.",
          4: "Keyboards, mice, scanners, OCR/OMR/MICR, monitors, printers, plotters, speakers, and I/O ports.",
          5: "MS Office suite, MS Word formatting, Excel formulas & sheets, PowerPoint slides, and shortcuts.",
          6: "Internet protocols, HTTP/DNS/IP, web browsers, search engines, E-mail SMTP/IMAP/POP3, and cyber safety.",
          7: "UPI, BHIM, NEFT/RTGS/IMPS, cards & ATM, AePS, BBPS, FASTag, e-RUPI, Digital Rupee, and fraud safety.",
          8: "Cyberspace, malware, phishing, social engineering, passwords & 2FA, firewalls, encryption, and IT Act.",
          9: "Social media platforms, digital footprints, privacy settings, cyberbullying, fake news, and safe reporting.",
          10: "Digital India, Aadhaar, DigiLocker, UMANG, e-KYC, e-Sign, CCTNS, e-Governance portals, and citizen services.",
        },
      }}
    />
  );
}
