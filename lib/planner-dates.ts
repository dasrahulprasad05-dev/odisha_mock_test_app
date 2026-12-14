const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseYmd(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidPlainDate(iso: string): boolean {
  return parseYmd(iso) !== null;
}

export function todayPlainDateIST(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
  }
}

export function addDaysPlain(iso: string, offsetDays: number): string {
  const parsed = parseYmd(iso);
  if (!parsed) return iso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + offsetDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatPlainDate(iso: string, withWeekday = false): string {
  const parsed = parseYmd(iso);
  if (!parsed) return iso;
  const base = `${parsed.day} ${MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
  if (!withWeekday) return base;
  const weekday = WEEKDAYS_SHORT[new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay()];
  return `${weekday}, ${base}`;
}

export function dayDiffPlain(startIso: string, targetIso: string): number | null {
  const a = parseYmd(startIso);
  const b = parseYmd(targetIso);
  if (!a || !b) return null;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export type StarterTaskTemplate = {
  dayNumber: number;
  timeSlot: string;
  title: string;
  subject: string;
  position: number;
};

const CORE_SUBJECT_ROTATION = [
  { subject: "Odia", chapterTask: "Odia Grammar chapter study + 100 MCQ practice" },
  { subject: "English", chapterTask: "English chapter rules + 100 MCQ drill with clues" },
  { subject: "Math", chapterTask: "Math formula revision + 100 timed MCQs" },
  { subject: "Reasoning", chapterTask: "Reasoning visual & logic problems + speed test" },
  { subject: "Computer", chapterTask: "Computer & Cyber Safety notes + 100 MCQs" },
  { subject: "GK", chapterTask: "GK Economy, Science, Geography, History & Polity + 100 MCQs" },
  { subject: "Physics", chapterTask: "Physics Class 11-12 Magnetism, EMI, Modern Physics & EM Waves + 100 MCQs" },
  { subject: "Computer (Communication Constable)", chapterTask: "Class 12 Problem Solving, Data Structures, DBMS & Networks + 100 MCQs" },
  { subject: "Paper 2", chapterTask: "Physics / Computer Science Class 12 topic revision" },
];

export function buildStarterSchedule(dailyHours: number, totalDays: number): StarterTaskTemplate[] {
  const tasks: StarterTaskTemplate[] = [];
  const days = Math.max(1, Math.min(180, totalDays));
  const includeMorningPractice = dailyHours >= 1;
  const includeSecondSubject = dailyHours >= 3;
  const includeMockSlot = dailyHours >= 4.5;
  const includeNightRevision = dailyHours >= 2;

  for (let day = 1; day <= days; day += 1) {
    const primary = CORE_SUBJECT_ROTATION[(day - 1) % CORE_SUBJECT_ROTATION.length];
    const secondary = CORE_SUBJECT_ROTATION[(day + 1) % CORE_SUBJECT_ROTATION.length];
    let pos = 0;

    if (day % 7 === 0) {
      tasks.push({
        dayNumber: day,
        timeSlot: "07:00 AM – 09:00 AM",
        title: "Full-Length Paper 1 Mock (120 min · +1 / -0.25)",
        subject: "Paper 1",
        position: pos++,
      });
      if (dailyHours >= 4) {
        tasks.push({
          dayNumber: day,
          timeSlot: "10:30 AM – 12:30 PM",
          title: "Full-Length Paper 2 Mock (120 min · +3 / -0.25)",
          subject: "Paper 2",
          position: pos++,
        });
      }
      tasks.push({
        dayNumber: day,
        timeSlot: "06:00 PM – 07:30 PM",
        title: "Review wrong answers, negative marks & PDF solutions",
        subject: "Revision",
        position: pos++,
      });
      continue;
    }

    if (includeMorningPractice) {
      tasks.push({
        dayNumber: day,
        timeSlot: "06:30 AM – 08:00 AM",
        title: `${primary.chapterTask}`,
        subject: primary.subject,
        position: pos++,
      });
    } else {
      tasks.push({
        dayNumber: day,
        timeSlot: "07:00 AM – 07:30 AM",
        title: `30-min focus: ${primary.chapterTask}`,
        subject: primary.subject,
        position: pos++,
      });
    }

    if (includeSecondSubject) {
      tasks.push({
        dayNumber: day,
        timeSlot: "10:00 AM – 11:30 AM",
        title: `${secondary.chapterTask}`,
        subject: secondary.subject,
        position: pos++,
      });
    }

    if (includeMockSlot) {
      tasks.push({
        dayNumber: day,
        timeSlot: "04:00 PM – 06:00 PM",
        title: day % 2 === 1 ? "Attempt Paper 1 Mock or 100 timed Qs" : "Attempt Paper 2 Special Mock + error log",
        subject: day % 2 === 1 ? "Paper 1" : "Paper 2",
        position: pos++,
      });
    }

    if (includeNightRevision) {
      tasks.push({
        dayNumber: day,
        timeSlot: "08:30 PM – 09:30 PM",
        title: "Daily error review & short notes recap before sleep",
        subject: "Revision",
        position: pos++,
      });
    }
  }

  return tasks;
}
