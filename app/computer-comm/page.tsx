import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function ComputerCommPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "computer-comm",
        subject: "Computer (Communication Constable)",
        apiBase: "/api/computer-comm",
        totalBadgeCount: "1,800",
        bookLabel: "COMPUTER (COMMUNICATION CONSTABLE)",
        bookIcon: "⌨",
        bookTagline: "PROBLEM SOLVING · DATA STRUCTURES · DATABASE & SQL · NETWORKS · CYBER SECURITY · DIGITAL COMM.",
        heroTitleTop: "Computer Science,",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Class 12 Computer Science chapter-wise practice for Odisha Police Communication Constable across Chapters 7 to 12 with 1,800 MCQs, custom timer, autosave, and detailed PDF explanations.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 1,800 Computer Science MCQs across Chapters 7 to 12 are verified with answer keys and PDF explanations.",
        libraryTitle: "Choose a Computer Science chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Set your custom timer, practice with autosave, and submit to inspect solutions.",
        sidebarNoteTitle: "Logic & queries stick with tracing.",
        sidebarNoteBody:
          "Dry-run loops, trace stack/queue steps, check SQL clauses, and read every PDF explanation carefully.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: {
          1: "CH1",
          2: "CH2",
          3: "CH3",
          4: "CH4",
          5: "CH5",
          6: "CH6",
          7: "ALG",
          8: "DSA",
          9: "SQL",
          10: "NET",
          11: "CYB",
          12: "COM",
        },
        chapterDescriptions: {
          7: "Problem solving steps, computational thinking, pseudocode, control structures, debugging, dry runs, SDLC models, and flowcharts.",
          8: "Data structures, 1D/2D arrays, searching & sorting algorithms, stacks & postfix evaluation, queues, linked lists, trees, recursion, and hashing.",
          9: "DBMS architecture, tables, primary/candidate/foreign keys, ER model, normalization & ACID properties, SQL DDL/DML/joins, and policing databases (CCTNS, NAFIS, ICJS).",
          10: "Network types & topologies, hubs/switches/routers, OSI & TCP/IP layers, IPv4/IPv6 & DNS/DHCP, internet & email protocols, HTML/CSS/JS, and troubleshooting commands.",
          11: "CIA triad, cyber crimes, malware & ransomware, phishing & social engineering, passwords & MFA, cryptography & digital signatures, firewalls/VPNs, IT Act & DPDP Act, and digital forensics.",
          12: "Communication basics, AM/FM/PM/ASK/FSK/PSK modulation, radio bands & sky/ground/space waves, PCM & sampling, multiplexing & transmission modes, optical fibre, error codes, mobile/Wi-Fi, police wireless procedure, and GPS/NavIC/Radar.",
        },
      }}
    />
  );
}
