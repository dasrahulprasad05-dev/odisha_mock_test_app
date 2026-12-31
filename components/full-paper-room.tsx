"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmSubmitDialog from "@/components/confirm-submit-dialog";
import PreviewPaymentDialog from "@/components/preview-payment-dialog";
import SocialLinks from "@/components/social-links";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

export type FullPaperTestMeta = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: string;
  durationMins: number;
  totalMarks: number;
  negativeMarks: number;
  questionCount: number;
  marksPerQuestion: number;
  attemptsCount: number;
  latestAttempt: {
    id: string;
    netScore: number;
    maxMarks: number;
    scorePercent: number;
    accuracyPercent: number;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    submittedAt: string;
  } | null;
  activeAttempt: {
    id: string;
    answeredCount: number;
    secondsLeft: number;
  } | null;
};

type Option = { label: string; text: string };
type Media = { url: string; altText: string };
type SectionMeta = {
  name: string;
  count: number;
  startIndex: number;
  endIndex: number;
};
type SectionResultRow = {
  section: string;
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  blank: number;
  netMarks: number;
  maxMarks: number;
  accuracyPercent: number;
};
type Question = {
  id: string;
  position: number;
  section?: string | null;
  prompt: string;
  focusWord: string | null;
  marks: number;
  options: Option[];
  media: Media[];
};
type TestPack = {
  attemptId: string;
  testId: string;
  slug: string;
  paper: "Paper 1" | "Paper 2";
  title: string;
  durationMinutes: number;
  secondsLeft: number;
  savedAnswers?: Record<string, string>;
  totalMarks: number;
  negativeMarks: number;
  marksPerQuestion: number;
  sections?: SectionMeta[];
  questions: Question[];
};
type ReviewQuestion = Question & {
  marksEarned: number;
  selected: string | null;
  correct: boolean;
  correctAnswer: string | null;
  clue: string;
};
type Result = {
  attemptId: string;
  total: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  accuracyPercent: number;
  netScore: number;
  maxMarks: number;
  positiveMarks: number;
  penaltyMarks: number;
  negativeMarks: number;
  marksPerQuestion: number;
  sectionBreakdown?: SectionResultRow[];
  review: ReviewQuestion[];
};

export type FullPaperTabsConfig = {
  primaryLabel: string;
  mixedLabel: string;
  mixedSlugPrefix: string;
  mixedEmptyTitle: string;
  mixedEmptyBody: string;
};

export type FullPaperConfig = {
  nav: "paper-1" | "paper-2";
  paper: "Paper 1" | "Paper 2";
  apiBase: string;
  badgeIcon: string;
  totalMarks: number;
  marksPerQuestion: number;
  negativeMarks: number;
  defaultDurationMins: number;
  heroTitleTop: string;
  heroTitleEm: string;
  heroSubtitle: string;
  syllabusNote: string;
  tabs?: FullPaperTabsConfig;
};

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

function formatFullPaperTitle(slug: string, title: string) {
  const slugMatch = slug.match(/^paper-[12]-mixed-0*(\d+)$/);
  if (slugMatch) {
    return `Mock Test ${Number(slugMatch[1])}`;
  }
  const mixedMatch = title.match(/^Mixed\s+(?:Chapter\s+)?Mock\s+Test\s*[–—-]?\s*0*(\d+)$/i);
  if (mixedMatch) {
    return `Mock Test ${Number(mixedMatch[1])}`;
  }
  return title;
}

function formatFullPaperDescription(slug: string, description: string | null, config: FullPaperConfig, test: FullPaperTestMeta) {
  const raw =
    description ??
    `Full-length ${config.paper} mock test with +${test.marksPerQuestion} mark per correct answer and -${test.negativeMarks} negative marking.`;
  const slugMatch = slug.match(/^paper-[12]-mixed-0*(\d+)$/);
  if (!slugMatch) {
    return raw;
  }
  const num = Number(slugMatch[1]);
  return raw
    .replace(/Mixed\s+Chapter\s+Mock\s+Test\s*0*\d+/gi, `Mock Test ${num}`)
    .replace(/Mixed\s+Chapter\s+Mock\s+Test/gi, `Mock Test ${num}`)
    .replace(/Mixed\s+Mock\s+Test\s*[–—-]?\s*0*\d+/gi, `Mock Test ${num}`);
}

function clock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function parsePassagePrompt(prompt: string) {
  const match = prompt.match(/^(Directions\s*\(Q\d+[–-]\d+\):[^\n]*)\n([^\n]+)\n\n([\s\S]+)$/);
  if (!match) return null;
  return {
    key: match[1].trim(),
    heading: match[1].trim(),
    body: match[2].trim(),
    stem: match[3].trim(),
  };
}

function buildImprovementNotes(result: Result, config: FullPaperConfig): string[] {
  const tips: string[] = [];
  if (result.accuracyPercent < 70 && result.answeredCount > 0) {
    tips.push(
      `Your accuracy is ${result.accuracyPercent}% (${result.correctCount}/${result.answeredCount} attempted). Skip doubtful guesses to save -${config.negativeMarks} marks per wrong pick—you lost ${formatScore(result.penaltyMarks)} marks to negative marking.`,
    );
  } else if (result.penaltyMarks > 0) {
    tips.push(
      `Your accuracy is ${result.accuracyPercent}%, and negative marking deducted ${formatScore(result.penaltyMarks)} marks (${result.incorrectCount} × ${config.negativeMarks}). Tightening those guesses lifts your net score immediately.`,
    );
  } else if (result.answeredCount > 0) {
    tips.push(`Excellent accuracy (${result.accuracyPercent}%) with zero negative-marking penalty!`);
  }

  if (result.sectionBreakdown && result.sectionBreakdown.length > 0) {
    const attemptedSections = result.sectionBreakdown
      .filter((sec) => sec.attempted > 0)
      .sort((a, b) => a.accuracyPercent - b.accuracyPercent || a.netMarks - b.netMarks);
    const unattemptedSections = result.sectionBreakdown.filter((sec) => sec.attempted === 0);
    if (attemptedSections.length && attemptedSections[0].accuracyPercent < 75) {
      const weak = attemptedSections[0];
      tips.push(
        `Weakest section: ${weak.section} (${weak.accuracyPercent}% accuracy, score ${formatScore(weak.netMarks)}/${weak.maxMarks}). Review its PDF explanations below and practice that topic.`,
      );
    }
    if (unattemptedSections.length) {
      tips.push(
        `Unattempted section${unattemptedSections.length > 1 ? "s" : ""}: ${unattemptedSections.map((s) => s.section).join(", ")}. Allocate time to check all sections next attempt.`,
      );
    }
  }

  if (result.unansweredCount > result.total * 0.35) {
    tips.push(
      `${result.unansweredCount} questions were left unattempted. Practice timed chapter mocks in your weaker subjects to improve speed inside 120 minutes.`,
    );
  }
  if (result.scorePercent < 60) {
    tips.push("Target the wrong answers in the review list below first, then click Reset & Retake to track your score jump on your Student Dashboard.");
  }
  return tips;
}

export default function FullPaperRoom({
  config,
  initialTab = "primary",
}: {
  config: FullPaperConfig;
  initialTab?: "primary" | "mixed";
}) {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [tests, setTests] = useState<FullPaperTestMeta[]>([]);
  const [pack, setPack] = useState<TestPack | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [passageExpanded, setPassageExpanded] = useState(true);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [resettingId, setResettingId] = useState("");
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [lockedModalInfo, setLockedModalInfo] = useState<{ title: string; total: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"hidden" | "all" | "wrong" | "empty">("hidden");
  const [activeTab, setActiveTab] = useState<"primary" | "mixed">(initialTab);

  const autoSubmittedRef = useRef(false);
  const answersRef = useRef<Record<string, string>>({});
  const pendingSavesRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = pendingSavesRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const loadCatalog = useCallback(async () => {
    try {
      const response = await fetch(`${config.apiBase}/catalog`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Could not load ${config.paper} mock tests.`);
      const data = (await response.json()) as { tests?: FullPaperTestMeta[] };
      setTests(data.tests ?? []);
    } catch {
      setNotice(`The ${config.paper} mock test list could not be loaded.`);
    } finally {
      setLoading(false);
    }
  }, [config.apiBase, config.paper]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${config.apiBase}/catalog`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load ${config.paper} mock tests.`);
        const data = (await response.json()) as { tests?: FullPaperTestMeta[] };
        if (!cancelled) setTests(data.tests ?? []);
      })
      .catch(() => {
        if (!cancelled) setNotice(`The ${config.paper} mock test list could not be loaded.`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [config.apiBase, config.paper]);

  const defaultSeconds = config.defaultDurationMins * 60;

  const startTest = useCallback(
    async (slug: string, resume = false) => {
      setWorking(true);
      setNotice("");
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
      try {
        const params = new URLSearchParams({ slug });
        if (resume) params.set("resume", "1");
        const response = await fetch(`${config.apiBase}/questions?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await response.json()) as TestPack & { error?: string };
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            const target = tests.find((t) => t.slug === slug);
            setLockedModalInfo({
              title: target ? formatFullPaperTitle(target.slug, target.title) : config.paper,
              total: target?.questionCount ?? 100,
            });
            return;
          }
          throw new Error(data.error ?? "This mock test could not be started.");
        }
        autoSubmittedRef.current = false;
        setPack(data);
        setResult(null);
        setAnswers(data.savedAnswers ?? {});
        setMarked([]);
        setPaletteOpen(false);
        setQuestionIndex(0);
        setSecondsLeft(data.secondsLeft ?? defaultSeconds);
        setConfirmSubmit(false);
        setReviewFilter("hidden");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          setNotice("Opening the mock test timed out on your connection. Please tap again.");
        } else {
          setNotice(error instanceof Error ? error.message : "This mock test could not be started.");
        }
      } finally {
        window.clearTimeout(timeoutId);
        setWorking(false);
      }
    },
    [config.apiBase, config.paper, defaultSeconds, tests],
  );

  const resetTestHistory = useCallback(
    async (testId: string, testTitle: string) => {
      if (!user || resettingId) return;
      setResettingId(testId);
      setNotice("");
      try {
        const response = await fetch("/api/dashboard/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ testId }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not reset this mock test.");
        setNotice(`${testTitle} has been reset. You can start fresh and save your new score.`);
        await loadCatalog();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not reset this mock test.");
      } finally {
        setResettingId("");
      }
    },
    [loadCatalog, resettingId, user],
  );

  const submitTest = useCallback(async () => {
    if (!pack || result || working) return;
    pendingSavesRef.current.forEach((timerId) => window.clearTimeout(timerId));
    pendingSavesRef.current.clear();
    setSavingAnswer(false);
    setWorking(true);
    setConfirmSubmit(false);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch(`${config.apiBase}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          attemptId: pack.attemptId,
          slug: pack.slug,
          questionIds: pack.questions.map((question) => question.id),
          answers: answersRef.current,
        }),
      });
      const data = (await response.json()) as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Answers could not be scored.");
      setResult(data);
      setReviewFilter("hidden");
      void loadCatalog();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      autoSubmittedRef.current = false;
      if (error instanceof DOMException && error.name === "AbortError") {
        setNotice("Submitting took too long on your connection. Please tap Submit again.");
      } else {
        setNotice(error instanceof Error ? error.message : "Answers could not be scored.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setWorking(false);
    }
  }, [config.apiBase, loadCatalog, pack, result, working]);

  useEffect(() => {
    if (!pack || result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((previous) => (previous <= 1 ? 0 : previous - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pack, result]);

  useEffect(() => {
    if (!pack || result || secondsLeft > 0 || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void submitTest();
  }, [pack, result, secondsLeft, submitTest]);

  const selectOption = useCallback(
    (questionId: string, label: string | null) => {
      if (!pack || result) return;
      const nextLabel = label && answersRef.current[questionId] === label ? null : label;
      setAnswers((previous) => {
        if (nextLabel === null) {
          const copy = { ...previous };
          delete copy[questionId];
          answersRef.current = copy;
          return copy;
        }
        const next = { ...previous, [questionId]: nextLabel };
        answersRef.current = next;
        return next;
      });
      const prevTimer = pendingSavesRef.current.get(questionId);
      if (prevTimer) window.clearTimeout(prevTimer);
      setSavingAnswer(true);
      const timerId = window.setTimeout(() => {
        pendingSavesRef.current.delete(questionId);
        void fetch("/api/attempts/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attemptId: pack.attemptId, questionId, label: nextLabel }),
        })
          .catch(() => undefined)
          .finally(() => {
            if (pendingSavesRef.current.size === 0) setSavingAnswer(false);
          });
      }, 400);
      pendingSavesRef.current.set(questionId, timerId);
    },
    [pack, result],
  );

  const toggleMarkForReview = useCallback((questionId: string) => {
    setMarked((previous) =>
      previous.includes(questionId) ? previous.filter((id) => id !== questionId) : [...previous, questionId],
    );
  }, []);

  const current = pack?.questions[questionIndex];
  const totalQuestions = pack?.questions.length ?? 0;

  useEffect(() => {
    if (!pack || result || confirmSubmit) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setQuestionIndex((value) => Math.max(0, value - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setQuestionIndex((value) => Math.min(totalQuestions - 1, value + 1));
      } else if (current && event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleMarkForReview(current.id);
      } else if (current) {
        const keyMap: Record<string, string> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
        const mapped = keyMap[event.key.toLowerCase()];
        if (mapped && current.options.some((o) => o.label === mapped)) {
          selectOption(current.id, mapped);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmSubmit, current, pack, result, selectOption, toggleMarkForReview, totalQuestions]);

  const hasFullAccess = Boolean(user && (user.role === "ADMIN" || user.pack.active));

  function handleStartClick(slug: string) {
    if (working) return;
    if (sessionLoaded && !hasFullAccess) {
      const target = tests.find((t) => t.slug === slug);
      setLockedModalInfo({
        title: target ? formatFullPaperTitle(target.slug, target.title) : config.paper,
        total: target?.questionCount ?? 100,
      });
      return;
    }
    void startTest(slug, false);
  }

  const markedUnansweredCount = useMemo(
    () => marked.filter((id) => !answers[id]).length,
    [answers, marked],
  );

  const visibleReview = useMemo(() => {
    if (!result || reviewFilter === "hidden") return [];
    if (reviewFilter === "wrong") return result.review.filter((question) => question.selected && !question.correct);
    if (reviewFilter === "empty") return result.review.filter((question) => !question.selected);
    return result.review;
  }, [result, reviewFilter]);

  function exitTest() {
    pendingSavesRef.current.forEach((timerId) => window.clearTimeout(timerId));
    pendingSavesRef.current.clear();
    setSavingAnswer(false);
    setPack(null);
    setResult(null);
    setMarked([]);
    setPaletteOpen(false);
    setConfirmSubmit(false);
    setReviewFilter("hidden");
    setNotice("");
    void loadCatalog();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const improvementNotes = useMemo(() => (result ? buildImprovementNotes(result, config) : []), [config, result]);

  const { primaryTests, mixedTests, visibleTests } = useMemo(() => {
    if (!config.tabs) {
      return { primaryTests: tests, mixedTests: [] as FullPaperTestMeta[], visibleTests: tests };
    }
    const prefix = config.tabs.mixedSlugPrefix;
    const mixed = tests.filter((item) => item.slug.startsWith(prefix));
    const primary = tests.filter((item) => !item.slug.startsWith(prefix));
    return {
      primaryTests: primary,
      mixedTests: mixed,
      visibleTests: activeTab === "mixed" ? mixed : primary,
    };
  }, [activeTab, config.tabs, tests]);

  return (
    <StudyShell
      active={config.nav}
      breadcrumb={result ? `${config.paper} · Results` : pack ? `${config.paper} · Exam` : config.paper}
      user={user}
      loaded={sessionLoaded}
      onSignOut={() => void signOut()}
      noteTitle="Full exam simulation"
      noteBody={`+${config.marksPerQuestion} for right, -${config.negativeMarks} for wrong, 0 for blank. Check your accuracy on Dashboard.`}
      noteHref="/dashboard"
      noteLabel="Student Dashboard ↗"
    >
      {notice && (
        <div className="app-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {sessionLoaded && !user && !pack && (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>🔒 All {config.paper} mock tests locked · Sign in &amp; pay ₹99 to unlock</b>
            <span>
              Create a free student account or sign in to save your score and accuracy. <Link href="/login">Sign in</Link> ·{" "}
              <Link href="/register">Register</Link>
            </span>
          </div>
        </div>
      )}

      {sessionLoaded && user?.role === "STUDENT" && !user.pack.active && !pack && (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>🔒 Pack activation required · All questions locked</b>
            <span>
              Pay ₹99 for 6 months on the <Link href="/payment">Payment page</Link> and submit your 12-digit UTR to unlock Paper 1 &amp; Paper 2 mocks.
            </span>
          </div>
          <Link className="btn btn-primary btn-sm" href="/payment">
            Proceed to Payment ↗
          </Link>
        </div>
      )}

      {result && pack ? (
        <section>
          <button className="btn btn-ghost btn-sm" onClick={exitTest} style={{ marginBottom: 14 }}>
            ← Back to {config.paper} tests
          </button>
          <div className="result-hero">
            <div>
              <div className="kicker">FULL MOCK COMPLETE · {formatFullPaperTitle(pack.slug, pack.title)}</div>
              <h1>
                Score: {formatScore(result.netScore)} / {result.maxMarks} marks
              </h1>
              <p>
                Marking rule: +{result.marksPerQuestion} per correct · -{result.negativeMarks} per wrong · 0 for unattempted. Your Student Dashboard is updated automatically.
              </p>
              <div className="hero-actions" style={{ marginTop: 14 }}>
                <Link className="btn btn-primary btn-sm" href="/dashboard">
                  Open Student Dashboard ↗
                </Link>
                <button className="btn btn-secondary btn-sm" onClick={() => void startTest(pack.slug, false)}>
                  Reset &amp; Retake ↻
                </button>
              </div>
            </div>
            <div className="score-ring" style={{ "--score": `${result.scorePercent * 3.6}deg` } as React.CSSProperties}>
              <div>
                <b>{result.accuracyPercent}%</b>
                <span>ACCURACY</span>
              </div>
            </div>
          </div>

          <div className="stats-grid">
            <article className="stat-card">
              <small>Net marks</small>
              <b style={{ color: "var(--accent)" }}>
                {formatScore(result.netScore)} <i>/ {result.maxMarks}</i>
              </b>
              <span>Score {result.scorePercent}%</span>
            </article>
            <article className="stat-card">
              <small>Correct (+{result.marksPerQuestion})</small>
              <b style={{ color: "var(--success)" }}>
                {result.correctCount} <i>(+{formatScore(result.positiveMarks)} m)</i>
              </b>
              <span>Right answers</span>
            </article>
            <article className="stat-card">
              <small>Wrong (-{result.negativeMarks})</small>
              <b style={{ color: "var(--danger)" }}>
                {result.incorrectCount} <i>(-{formatScore(result.penaltyMarks)} m)</i>
              </b>
              <span>Negative deduction</span>
            </article>
            <article className="stat-card">
              <small>Unattempted (0)</small>
              <b>
                {result.unansweredCount} <i>/ {result.total}</i>
              </b>
              <span>Accuracy: {result.accuracyPercent}%</span>
            </article>
          </div>

          {result.sectionBreakdown && result.sectionBreakdown.length > 0 && (
            <section style={{ marginBottom: 24 }}>
              <div className="section-head">
                <div>
                  <div className="kicker">SECTION-WISE SCORE TABLE</div>
                  <h2>Subject breakdown ({config.paper})</h2>
                </div>
              </div>
              <div
                className="history-panel table-wrapper"
                tabIndex={0}
                role="region"
                aria-label={`Subject breakdown score table for ${config.paper}`}
              >
                <table className="score-breakdown-table">
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left", color: "var(--ink-muted)" }}>
                      <th style={{ padding: "12px 16px" }}>Section</th>
                      <th style={{ padding: "12px 10px" }}>Attempted</th>
                      <th style={{ padding: "12px 10px" }}>Correct</th>
                      <th style={{ padding: "12px 10px" }}>Wrong</th>
                      <th style={{ padding: "12px 10px" }}>Accuracy</th>
                      <th style={{ padding: "12px 16px", textAlign: "right" }}>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.sectionBreakdown.map((sec) => (
                      <tr key={sec.section} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--ink)" }}>{sec.section}</td>
                        <td style={{ padding: "12px 10px" }}>
                          {sec.attempted} / {sec.total}
                        </td>
                        <td style={{ padding: "12px 10px", color: "var(--success)", fontWeight: 600 }}>{sec.correct}</td>
                        <td style={{ padding: "12px 10px", color: sec.wrong ? "var(--danger)" : "var(--ink-muted)" }}>{sec.wrong}</td>
                        <td style={{ padding: "12px 10px" }}>{sec.accuracyPercent}%</td>
                        <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: 700, color: "var(--accent)" }}>
                          {formatScore(sec.netMarks)} / {sec.maxMarks}
                        </td>
                      </tr>
                    ))}
                    <tr style={{ background: "var(--bg-subtle)", fontWeight: 700 }}>
                      <td style={{ padding: "12px 16px" }}>{config.paper} Total</td>
                      <td style={{ padding: "12px 10px" }}>
                        {result.answeredCount} / {result.total}
                      </td>
                      <td style={{ padding: "12px 10px", color: "var(--success)" }}>{result.correctCount}</td>
                      <td style={{ padding: "12px 10px", color: "var(--danger)" }}>{result.incorrectCount}</td>
                      <td style={{ padding: "12px 10px" }}>{result.accuracyPercent}%</td>
                      <td style={{ padding: "12px 16px", textAlign: "right", color: "var(--accent)" }}>
                        {formatScore(result.netScore)} / {result.maxMarks}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {improvementNotes.length > 0 && (
            <div className="app-banner is-warning" style={{ marginBottom: 24 }}>
              <div className="app-banner-copy">
                <b>What to improve next</b>
                {improvementNotes.map((tip, index) => (
                  <span key={index} style={{ display: "block", marginTop: index ? 4 : 0 }}>
                    • {tip}
                  </span>
                ))}
              </div>
              <Link className="btn btn-secondary btn-sm" href="/dashboard">
                View analytics ↗
              </Link>
            </div>
          )}

          <div className="section-head">
            <div>
              <div className="kicker">ANSWER REVIEW</div>
              <h2>Question-by-question solutions</h2>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => void startTest(pack.slug, false)}>
              Try mock again ↻
            </button>
          </div>

          {reviewFilter === "hidden" ? (
            <div className="review-choice-card" role="region" aria-label="Choose answers to review">
              <div className="kicker">CHOOSE WHAT TO REVIEW</div>
              <h3>How would you like to view the answers?</h3>
              <p>
                Answers are hidden until you choose. Review only the questions you got wrong ({result.incorrectCount}) or open all {result.total} questions with explanations.
              </p>
              <div className="review-choice-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setReviewFilter("wrong")}
                >
                  Show only wrong answers ({result.incorrectCount})
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReviewFilter("all")}
                >
                  Show all answers ({result.total})
                </button>
                {result.unansweredCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setReviewFilter("empty")}
                  >
                    Unanswered ({result.unansweredCount})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="filter-pills" role="group" aria-label="Filter answers">
                {(["wrong", "empty", "all"] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    className={reviewFilter === filter ? "active" : ""}
                    onClick={() => setReviewFilter(filter)}
                  >
                    {filter === "all"
                      ? `All (${result.total})`
                      : filter === "wrong"
                        ? `Wrong (${result.incorrectCount})`
                        : `Unanswered (${result.unansweredCount})`}
                  </button>
                ))}
                <button type="button" onClick={() => setReviewFilter("hidden")}>
                  Hide answers
                </button>
              </div>

              <div className="review-list">
            {visibleReview.map((question, idx) => {
              const passage = parsePassagePrompt(question.prompt);
              const prevPassage = idx > 0 ? parsePassagePrompt(visibleReview[idx - 1].prompt) : null;
              const isNewPassage = Boolean(passage && passage.key !== prevPassage?.key);
              return (
                <Fragment key={question.id}>
                  {passage && isNewPassage && (
                    <details className="review-passage-card" open>
                      <summary>
                        <span className="passage-badge">PASSAGE</span>
                        <strong>{passage.heading}</strong>
                      </summary>
                      <p>{passage.body}</p>
                    </details>
                  )}
                  <article
                    className={`review-card ${question.correct ? "is-correct" : question.selected ? "is-wrong" : "is-empty"}`}
                  >
                    <div className="review-card-top">
                      <span>
                        QUESTION {String(question.position).padStart(3, "0")}
                        {question.section ? ` · ${question.section}` : ""}
                      </span>
                      <b className={question.correct ? "tag-good" : question.selected ? "tag-bad" : ""}>
                        {question.correct
                          ? `Correct (+${question.marks})`
                          : question.selected
                            ? `Wrong (${formatScore(question.marksEarned)})`
                            : "Unattempted (0)"}
                      </b>
                    </div>
                    {passage && !isNewPassage && <span className="review-passage-pill">{passage.heading}</span>}
                    <h3>{passage ? passage.stem : question.prompt}</h3>
                {question.media.length > 0 && (
                  <div className="question-media">
                    {question.media.map((asset) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={asset.url} src={asset.url} alt={asset.altText} />
                    ))}
                  </div>
                )}
                <div className="review-options">
                  {question.options.map((option) => (
                    <div
                      key={option.label}
                      className={`review-opt ${option.label === question.correctAnswer ? "is-right" : ""} ${question.selected === option.label && !question.correct ? "is-picked-wrong" : ""}`}
                    >
                      <b>{option.label}</b>
                      <span>{option.text}</span>
                      {option.label === question.correctAnswer && <i>Correct</i>}
                      {question.selected === option.label && !question.correct && <i>Yours</i>}
                    </div>
                  ))}
                </div>
                {question.clue && (
                  <div className="clue-box">
                    <span>EXPLANATION FROM PDF</span>
                    <p>{question.clue}</p>
                  </div>
                )}
              </article>
                </Fragment>
              );
            })}
            {!visibleReview.length && (
              <div className="panel-card empty-box">
                <p style={{ margin: "0 0 10px" }}>
                  {reviewFilter === "wrong"
                    ? "Zero wrong answers! Every attempted question was correct."
                    : "No questions in this filter."}
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReviewFilter("all")}>
                  Show all answers ({result.total})
                </button>
              </div>
            )}
          </div>
            </>
          )}

          <button className="btn btn-primary" onClick={exitTest}>
            Return to {config.paper} tests ↗
          </button>
        </section>
      ) : pack && current ? (
        <section>
          <div className="test-header">
            <div>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmSubmit(true)}>
                ← Exit test
              </button>
              <h1>{formatFullPaperTitle(pack.slug, pack.title)}</h1>
              <div className="test-submeta">
                <span>{totalQuestions} Qs</span>
                <span>·</span>
                <span>{pack.totalMarks} marks (+{pack.marksPerQuestion} / -{pack.negativeMarks})</span>
                <span className="save-badge">{savingAnswer ? "Saving…" : "Saved ✓"}</span>
              </div>
            </div>
            <div className={`timer-box ${secondsLeft < 300 ? "is-low" : ""}`}>
              <small>TIME LEFT</small>
              <b>{clock(secondsLeft)}</b>
            </div>
          </div>

          <div className="time-bar">
            <i style={{ width: `${Math.max(0, (secondsLeft / (pack.durationMinutes * 60)) * 100)}%` }} />
          </div>

          {pack.sections && pack.sections.length > 0 && (
            <div className="filter-pills is-scrollable" role="tablist" aria-label="Paper sections" style={{ marginBottom: 14 }}>
              {pack.sections.map((sec) => {
                const activeSec = questionIndex >= sec.startIndex && questionIndex <= sec.endIndex;
                const answeredInSec = pack.questions
                  .slice(sec.startIndex, sec.endIndex + 1)
                  .filter((q) => Boolean(answers[q.id])).length;
                return (
                  <button
                    key={sec.name}
                    type="button"
                    role="tab"
                    aria-selected={activeSec}
                    className={activeSec ? "active" : ""}
                    onClick={(event) => {
                      setQuestionIndex(sec.startIndex);
                      event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                    }}
                  >
                    {sec.name.split("—")[0].trim()} ({answeredInSec}/{sec.count})
                  </button>
                );
              })}
            </div>
          )}

          <div className="test-grid">
            <div className="question-column">
              {(() => {
                const passage = parsePassagePrompt(current.prompt);
                if (!passage) return null;
                return (
                  <section key={passage.key} className="passage-card" aria-label={passage.heading}>
                    <div className="passage-head">
                      <div className="passage-title-group">
                        <span className="passage-badge">PASSAGE</span>
                        <strong>{passage.heading}</strong>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm passage-toggle"
                        aria-expanded={passageExpanded}
                        onClick={() => setPassageExpanded((prev) => !prev)}
                      >
                        {passageExpanded ? "Hide passage" : "Show passage"}
                      </button>
                    </div>
                    {passageExpanded && <div className="passage-body">{passage.body}</div>}
                  </section>
                );
              })()}
              <article key={current.id} className="question-card">
                <div className="question-card-meta">
                  <span>
                    QUESTION {String(questionIndex + 1).padStart(3, "0")} OF {totalQuestions}
                    {current.section ? ` · ${current.section}` : ""}
                  </span>
                  <span className={marked.includes(current.id) && !answers[current.id] ? "status-review-tag" : ""}>
                    {answers[current.id] && marked.includes(current.id)
                      ? `SELECTED: ${answers[current.id]} · MARKED FOR REVIEW`
                      : answers[current.id]
                        ? `SELECTED: ${answers[current.id]}`
                        : marked.includes(current.id)
                          ? "MARKED FOR REVIEW · UNATTEMPTED (0 MARKS)"
                          : "UNATTEMPTED (0 MARKS)"}
                  </span>
                </div>
                <h2 className="question-prompt">{parsePassagePrompt(current.prompt)?.stem ?? current.prompt}</h2>
              {current.media.length > 0 && (
                <div className="question-media">
                  {current.media.map((asset) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={asset.url} src={asset.url} alt={asset.altText} />
                  ))}
                </div>
              )}
              <div className="choice-list">
                {current.options.map((option) => (
                  <button
                    key={option.label}
                    className={`choice-btn ${answers[current.id] === option.label ? "is-chosen" : ""}`}
                    onClick={() => selectOption(current.id, option.label)}
                    aria-pressed={answers[current.id] === option.label}
                  >
                    <span className="choice-key">{option.label}</span>
                    <span className="choice-text">{option.text}</span>
                    <span className="choice-check">{answers[current.id] === option.label ? "✓" : ""}</span>
                  </button>
                ))}
              </div>
              <div className="question-footer">
                <div className="question-footer-tools">
                  <span className="kbd-hint">Keys: A–D answer (click again to clear) · M mark · ← / → move</span>
                  <button
                    type="button"
                    className={`btn btn-sm ${marked.includes(current.id) ? "btn-warning" : "btn-secondary"}`}
                    onClick={() => toggleMarkForReview(current.id)}
                    aria-pressed={marked.includes(current.id)}
                  >
                    ⚑ {marked.includes(current.id) ? "Marked for Review" : "Mark for Review"}
                  </button>
                </div>
                <div className="question-footer-nav">
                  {answers[current.id] && (
                    <button className="btn btn-ghost btn-sm" onClick={() => selectOption(current.id, null)}>
                      Clear option
                    </button>
                  )}
                  <button
                    className="btn btn-secondary"
                    disabled={questionIndex === 0}
                    onClick={() => setQuestionIndex((value) => Math.max(0, value - 1))}
                  >
                    ← Previous
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() =>
                      questionIndex === totalQuestions - 1
                        ? setConfirmSubmit(true)
                        : setQuestionIndex((value) => Math.min(totalQuestions - 1, value + 1))
                    }
                  >
                    {questionIndex === totalQuestions - 1 ? "Finish test" : "Next question →"}
                  </button>
                </div>
              </div>
              </article>
            </div>

            <aside className={`palette-card is-collapsible-mobile ${paletteOpen ? "is-mobile-open" : ""}`}>
              <div className="palette-head">
                <b>Question map ({Object.keys(answers).length}/{totalQuestions})</b>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm palette-mobile-toggle"
                    onClick={() => setPaletteOpen((value) => !value)}
                    aria-expanded={paletteOpen}
                  >
                    {paletteOpen ? "Hide grid ▴" : "Show grid ▾"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmSubmit(true)}>
                    Submit
                  </button>
                </div>
              </div>
              <div className="palette-legend">
                <span>
                  <i className="dot-ans" /> Answered
                </span>
                <span>
                  <i className="dot-rev" /> Review (0 marks if blank)
                </span>
                <span>
                  <i /> Unattempted (0)
                </span>
              </div>
              <div className="palette-grid">
                {pack.questions.map((question, index) => {
                  const isAnswered = Boolean(answers[question.id]);
                  const isMarked = marked.includes(question.id);
                  return (
                    <button
                      key={question.id}
                      type="button"
                      className={`palette-btn ${questionIndex === index ? "is-current" : ""} ${isAnswered ? "is-answered" : ""} ${isMarked ? "is-marked" : ""} ${isAnswered && isMarked ? "is-answered-marked" : ""}`}
                      onClick={() => {
                        setQuestionIndex(index);
                        setPaletteOpen(false);
                      }}
                      aria-label={`Go to question ${index + 1}${isMarked ? " (marked for review)" : ""}`}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
              <div className="palette-stats is-four">
                <div>
                  <small>Answered</small>
                  <b>{Object.keys(answers).length}</b>
                </div>
                <div>
                  <small>Review</small>
                  <b>{marked.length}</b>
                </div>
                <div>
                  <small>Unattempted</small>
                  <b>{totalQuestions - Object.keys(answers).length}</b>
                </div>
                <div>
                  <small>Total</small>
                  <b>{totalQuestions}</b>
                </div>
              </div>
              <button className="btn btn-primary" onClick={() => setConfirmSubmit(true)} style={{ width: "100%" }}>
                Submit {config.paper} ↗
              </button>
            </aside>
          </div>
        </section>
      ) : (
        <>
          <section className="hero-card">
            <div>
              <div className="kicker">FULL-LENGTH EXAM SIMULATION</div>
              <h1>
                {config.heroTitleTop} <em>{config.heroTitleEm}</em>
              </h1>
              <p>{config.heroSubtitle}</p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#papers">
                  Browse {config.paper} sets ↓
                </a>
                <Link className="btn btn-secondary" href="/dashboard">
                  View My Dashboard ↗
                </Link>
              </div>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="hero-badge-card">
                <small>{config.paper.toUpperCase()} PATTERN</small>
                <b>{config.badgeIcon}</b>
                <span>
                  100 Qs · {config.totalMarks} MARKS · {config.defaultDurationMins} MIN
                </span>
              </div>
              <div className="hero-floating-pill">
                +{config.marksPerQuestion} / -{config.negativeMarks}
              </div>
            </div>
          </section>

          <div className="stats-grid">
            <article className="stat-card">
              <small>Questions</small>
              <b>100 Qs</b>
              <span>Full-length paper</span>
            </article>
            <article className="stat-card">
              <small>Total marks</small>
              <b>{config.totalMarks}</b>
              <span>+{config.marksPerQuestion} per right answer</span>
            </article>
            <article className="stat-card">
              <small>Negative marking</small>
              <b style={{ color: "var(--danger)" }}>-{config.negativeMarks}</b>
              <span>0 marks if unattempted</span>
            </article>
            <article className="stat-card">
              <small>Exam duration</small>
              <b>{config.defaultDurationMins} min</b>
              <span>Real exam timer</span>
            </article>
          </div>

          <div className="app-banner is-success">
            <div className="app-banner-copy">
              <b>Retake &amp; Dashboard Score Rule</b>
              <span>
                Click <strong>Reset</strong> on any attempted test to clear past scores before starting fresh—or take it again directly and your Student Dashboard will automatically update to your new score and accuracy.
              </span>
            </div>
            <Link className="btn btn-secondary btn-sm" href="/dashboard">
              Open Dashboard ↗
            </Link>
          </div>

          <section id="papers">
            <div className="section-head">
              <div>
                <div className="kicker">FULL MOCK SETS</div>
                <h2>{config.paper} Mock Tests</h2>
                <p>{config.syllabusNote}</p>
              </div>
            </div>

            {config.tabs && (
              <div
                className="filter-pills is-scrollable"
                role="tablist"
                aria-label={`${config.paper} mock test categories`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "primary"}
                  className={activeTab === "primary" ? "active" : ""}
                  onClick={() => setActiveTab("primary")}
                >
                  {config.tabs.primaryLabel} ({primaryTests.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "mixed"}
                  className={activeTab === "mixed" ? "active" : ""}
                  onClick={() => setActiveTab("mixed")}
                >
                  {config.tabs.mixedLabel} ({mixedTests.length})
                </button>
              </div>
            )}

            {loading ? (
              <div className="panel-card empty-box">Loading {config.paper} mock tests…</div>
            ) : visibleTests.length ? (
              <div className="card-grid cols-2">
                {visibleTests.map((test, index) => (
                  <article key={test.id} className="chapter-tile" style={{ cursor: "default" }}>
                    <div className="chapter-tile-top">
                      <span className={`chapter-badge ${index % 3 === 1 ? "tone-1" : index % 3 === 2 ? "tone-2" : ""}`}>
                        {config.badgeIcon}
                      </span>
                      <span className="chapter-tag">
                        {test.questionCount} Qs · {test.totalMarks} Marks · {test.durationMins} min
                        {!hasFullAccess ? " · 🔒 Locked" : ""}
                        {test.status === "DRAFT" ? " · DRAFT" : ""}
                      </span>
                    </div>
                    <h3>{formatFullPaperTitle(test.slug, test.title)}</h3>
                    <p>{formatFullPaperDescription(test.slug, test.description, config, test)}</p>
                    {test.latestAttempt && (
                      <div className="app-banner" style={{ margin: "10px 0 12px", padding: "10px 12px" }}>
                        <div className="app-banner-copy">
                          <b>
                            Latest: {formatScore(test.latestAttempt.netScore)} / {test.latestAttempt.maxMarks} ({test.latestAttempt.scorePercent}%)
                          </b>
                          <span>
                            Accuracy {test.latestAttempt.accuracyPercent}% · {test.latestAttempt.correctCount} right · {test.latestAttempt.wrongCount} wrong · Attempts: {test.attemptsCount}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="chapter-tile-foot" style={{ flexWrap: "wrap", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={working}
                        onClick={() => handleStartClick(test.slug)}
                      >
                        {working
                          ? "Opening…"
                          : !hasFullAccess
                            ? "Unlock & Pay 🔒"
                            : test.latestAttempt
                              ? "Retake mock ↗"
                              : "Start mock ↗"}
                      </button>
                      {test.activeAttempt && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={working}
                          onClick={() => void startTest(test.slug, true)}
                        >
                          Resume ({Math.ceil(test.activeAttempt.secondsLeft / 60)}m left)
                        </button>
                      )}
                      {user && (test.latestAttempt || test.activeAttempt) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={resettingId === test.id}
                          onClick={() => void resetTestHistory(test.id, test.title)}
                        >
                          {resettingId === test.id ? "Resetting…" : "Reset ↻"}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : config.tabs && activeTab === "mixed" ? (
              <div className="panel-card empty-box">
                <b style={{ display: "block", marginBottom: 6 }}>{config.tabs.mixedEmptyTitle}</b>
                <span>{config.tabs.mixedEmptyBody}</span>
              </div>
            ) : (
              <div className="panel-card empty-box">
                <b style={{ display: "block", marginBottom: 6 }}>
                  {config.paper} Full-Length Mock backend &amp; UI are ready.
                </b>
                <span>
                  Once you share your {config.paper} PDF sets ({config.totalMarks} marks, +{config.marksPerQuestion} / -{config.negativeMarks}, 120 minutes), they will appear right here for students to practice and track on their Dashboard.
                </span>
              </div>
            )}
          </section>

          <footer className="app-footer">
            <span>© 2027 Exam Odia · {config.paper}</span>
            <SocialLinks compact />
          </footer>
        </>
      )}

      <ConfirmSubmitDialog
        open={confirmSubmit && Boolean(pack)}
        answered={Object.keys(answers).length}
        total={totalQuestions}
        markedCount={marked.length}
        markedUnansweredCount={markedUnansweredCount}
        working={working}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={() => void submitTest()}
      />

      <PreviewPaymentDialog
        open={Boolean(lockedModalInfo)}
        chapterTitle={lockedModalInfo?.title ?? config.paper}
        fullTotal={lockedModalInfo?.total ?? 100}
        isSignedIn={Boolean(user)}
        onClose={() => setLockedModalInfo(null)}
      />
    </StudyShell>
  );
}
