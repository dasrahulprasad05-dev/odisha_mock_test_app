import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function PhysicsPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "physics",
        subject: "Physics",
        apiBase: "/api/physics",
        totalBadgeCount: "1,800",
        bookLabel: "PHYSICS · COMMUNICATION CONSTABLE",
        bookIcon: "⚛",
        bookTagline: "MAGNETISM · EMI & AC · DUAL NATURE · ATOMS · SEMICONDUCTOR · EM WAVES",
        heroTitleTop: "Physics Concepts,",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Chapter-wise Class 11–12 Physics practice across 6 chapters (Chapters 3, 4, 6, 7, 8, and 9) with 1,800 MCQs, custom timer, autosave, and detailed PDF explanations.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 1,800 uploaded Physics MCQs (Chapters 3, 4, 6, 7, 8, and 9) are verified with answer keys and PDF explanations.",
        libraryTitle: "Choose a Physics chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Set your custom timer, practice with autosave, and submit to inspect solutions.",
        sidebarNoteTitle: "Formulas stick with practice.",
        sidebarNoteBody:
          "Solve chapter MCQs systematically, then check every answer explanation carefully.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: {
          3: "MAG",
          4: "EMI",
          6: "DUL",
          7: "ATM",
          8: "SEM",
          9: "EMW",
        },
        chapterDescriptions: {
          3: "Magnetic field & flux, Biot-Savart law, Ampere's circuital law, solenoid, toroid, Lorentz force, cyclotron, moving coil galvanometer, and Earth's magnetism.",
          4: "Faraday's laws, Lenz's law, motional emf, eddy currents, self & mutual inductance, AC rms/peak values, LCR resonance, power factor, and transformers.",
          6: "Electron emission, work function, photoelectric effect, Einstein's photoelectric equation, stopping potential, photon momentum, and de Broglie wavelength.",
          7: "Thomson & Rutherford models, Bohr orbits, hydrogen spectral lines, nuclear size & density, binding energy, mass defect, radioactivity, fission, and fusion.",
          8: "Intrinsic & extrinsic semiconductors, p-n junction diode, rectifiers, Zener voltage regulator, BJT transistor amplification, and logic gates (AND, OR, NOT, NAND, NOR, XOR).",
          9: "Displacement current, Maxwell's equations, EM spectrum uses, communication elements, modulation (AM/FM), propagation modes, bandwidth, and antenna height.",
        },
      }}
    />
  );
}
