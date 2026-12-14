import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function ComputerCommPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "computer-comm",
        subject: "Computer (Communication Constable)",
        apiBase: "/api/computer-comm",
        totalBadgeCount: "3,600",
        bookLabel: "COMPUTER (COMMUNICATION CONSTABLE)",
        bookIcon: "⌨",
        bookTagline: "FUNDAMENTALS · HARDWARE · OS · NUMBER SYSTEMS · C & PYTHON · ALGORITHMS · PROBLEM SOLVING · DATA STRUCTURES · SQL · NETWORKS · SECURITY · DIGITAL COMM.",
        heroTitleTop: "Computer Science,",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Class 12 Computer Science chapter-wise practice for Odisha Police Communication Constable across all 12 chapters (Chapters 1 to 12) with 3,600 MCQs, custom timer, autosave, and detailed PDF explanations.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 3,600 Computer Science MCQs across Chapters 1 to 12 are verified with answer keys and PDF explanations.",
        libraryTitle: "Choose a Computer Science chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Set your custom timer, practice with autosave, and submit to inspect solutions.",
        sidebarNoteTitle: "Logic & queries stick with tracing.",
        sidebarNoteBody:
          "Dry-run loops, trace stack/queue steps, check SQL clauses, and read every PDF explanation carefully.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: {
          1: "FND",
          2: "HWS",
          3: "OS",
          4: "NUM",
          5: "PRG",
          6: "FLW",
          7: "ALG",
          8: "DSA",
          9: "SQL",
          10: "NET",
          11: "CYB",
          12: "COM",
        },
        chapterDescriptions: {
          1: "Basics & characteristics, history & generations, computer classification, CPU architecture, input/output devices, memory & storage, ports, booting, and digital policing.",
          2: "Motherboard components, processor/RAM hardware, expansion cards & connectors, system vs application software, programming languages & translators, open-source licensing, and maintenance.",
          3: "OS functions & types, process scheduling & deadlocks, file management, Windows desktop/shortcuts, Linux/UNIX/mobile OS, DOS & CLI commands, booting, and system security.",
          4: "Number system bases, binary/octal/hex/decimal conversions, binary arithmetic & complements, ASCII/Unicode & error detection, data units, logic gates, and multimedia compression.",
          5: "C and Python programming fundamentals, variables, data types, operators, conditionals, loops, functions, pointers, arrays/strings, structures, and file handling.",
          6: "Algorithm properties, complexity basics, flowchart symbols & trace tables, searching/sorting logic, recursion, and dry-run problem solving.",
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
