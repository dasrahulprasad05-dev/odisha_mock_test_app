import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function PhysicsPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "physics",
        subject: "Physics",
        apiBase: "/api/physics",
        totalBadgeCount: "3,000",
        bookLabel: "PHYSICS · COMMUNICATION CONSTABLE",
        bookIcon: "⚛",
        bookTagline: "ELECTROSTATICS · CURRENT · MAGNETISM · OPTICS · MODERN PHYSICS · WAVES",
        heroTitleTop: "Physics Concepts,",
        heroTitleEm: "clearer with practice.",
        heroSubtitle:
          "Complete Class 11–12 Physics practice across all 10 chapters with 3,000 MCQs, custom timer, autosave, and detailed PDF explanations.",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle:
          "All 3,000 Physics MCQs across Chapters 1 to 10 are verified with answer keys and PDF explanations.",
        libraryTitle: "Choose a Physics chapter",
        librarySubtitle:
          "Each chapter includes 300 questions. Set your custom timer, practice with autosave, and submit to inspect solutions.",
        sidebarNoteTitle: "Formulas stick with practice.",
        sidebarNoteBody:
          "Solve chapter MCQs systematically, then check every answer explanation carefully.",
        clueHeading: "EXPLANATION FROM THE PDF",
        chapterBadges: {
          1: "EST",
          2: "CUR",
          3: "MAG",
          4: "EMI",
          5: "OPT",
          6: "DUL",
          7: "ATM",
          8: "SEM",
          9: "EMW",
          10: "OSC",
        },
        chapterDescriptions: {
          1: "Electric charge & Coulomb's law, electric field & field lines, electric dipole, Gauss's law & flux, electrostatic potential, capacitors, and dielectrics.",
          2: "Drift velocity, Ohm's law, resistivity & temperature coefficient, resistor combinations, cells & emf, Kirchhoff's laws, Wheatstone/meter bridge, potentiometer, and power.",
          3: "Magnetic field & flux, Biot-Savart law, Ampere's circuital law, solenoid, toroid, Lorentz force, cyclotron, moving coil galvanometer, and Earth's magnetism.",
          4: "Faraday's laws, Lenz's law, motional emf, eddy currents, self & mutual inductance, AC rms/peak values, LCR resonance, power factor, and transformers.",
          5: "Reflection & mirrors, refraction & TIR, lenses & lens maker's formula, prism & dispersion, optical instruments, Huygens wave theory, interference, diffraction, and polarisation.",
          6: "Electron emission, work function, photoelectric effect, Einstein's photoelectric equation, stopping potential, photon momentum, and de Broglie wavelength.",
          7: "Thomson & Rutherford models, Bohr orbits, hydrogen spectral lines, nuclear size & density, binding energy, mass defect, radioactivity, fission, and fusion.",
          8: "Intrinsic & extrinsic semiconductors, p-n junction diode, rectifiers, Zener voltage regulator, BJT transistor amplification, and logic gates (AND, OR, NOT, NAND, NOR, XOR).",
          9: "Displacement current, Maxwell's equations, EM spectrum uses, communication elements, modulation (AM/FM), propagation modes, bandwidth, and antenna height.",
          10: "Oscillations & SHM, simple pendulum, spring-mass systems, wave motion & sound speed, stationary waves, organ pipes, beats, and Doppler effect.",
        },
      }}
    />
  );
}
