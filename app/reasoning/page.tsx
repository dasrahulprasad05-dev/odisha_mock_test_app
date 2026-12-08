"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmSubmitDialog from "@/components/confirm-submit-dialog";
import StudyShell from "@/components/study-shell";
import TimerSetupDialog from "@/components/timer-setup-dialog";
import { useSession } from "@/components/use-session";

type Mode = "chapter" | "full" | "expected";
type Chapter = {
  chapterNo: number;
  chapter: string;
  total: number;
  bookQuestionsImported: number;
  originalQuestionsAdded: number;
  status?: string;
};
type Option = { label: string; text: string };
type Media = { url: string; altText: string };
type Question = {
  id: string;
  chapterNo: number;
  position: number;
  prompt: string;
  source: "book" | "original";
  options: Option[];
  media: Media[];
};
type TestPack = {
  attemptId: string;
  mode: Mode;
  chapterNo?: number;
  title: string;
  durationMinutes: number;
  secondsLeft: number;
  savedAnswers?: Record<string, string>;
  questions: Question[];
};
type ReviewItem = Question & {
  selected: string | null;
  correct: boolean;
  correctAnswer: string | null;
  explanation: string | null;
};
type Result = {
  attemptId: string;
  total: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  review: ReviewItem[];
};
type SavedAttempt = {
  id: string;
  title: string;
  mode: Mode;
  scorePercent: number;
  correctCount: number;
  total: number;
  completedAt: string;
};
type ActiveAttemptRow = {
  id: string;
  title: string;
  category: string;
  chapterNo: number | null;
  answeredCount: number;
  secondsLeft: number;
};
type ResultFilter = "all" | "incorrect" | "unanswered";

const iconFor = (index: number) => ["◉", "⌁", "◇", "▧", "⌖", "⊙", "▦", "✳"][index % 8];
const modeTitle: Record<Mode, string> = { chapter: "Chapter-wise", full: "Full-length", expected: "Most expected" };

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function defaultSecondsForMode(mode: Mode) {
  return mode === "expected" ? 2100 : mode === "chapter" ? 3600 : 4500;
}

let cachedReasoningCatalog: { chapters: Chapter[]; modes: { fullAvailable: boolean; expectedAvailable: boolean } } | null = null;
let cachedReasoningHistory: { attempts: SavedAttempt[]; inProgress: ActiveAttemptRow[] } | null = null;

export default function ReasoningPage() {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [chapters, setChapters] = useState<Chapter[]>(() => cachedReasoningCatalog?.chapters ?? []);
  const [modesAvailable, setModesAvailable] = useState(() => cachedReasoningCatalog?.modes ?? { fullAvailable: false, expectedAvailable: false });
  const [activeTab, setActiveTab] = useState<Mode>("chapter");
  const [query, setQuery] = useState("");
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [testPack, setTestPack] = useState<TestPack | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<SavedAttempt[]>(() => cachedReasoningHistory?.attempts ?? []);
  const [inProgress, setInProgress] = useState<ActiveAttemptRow[]>(() => cachedReasoningHistory?.inProgress ?? []);
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [loading, setLoading] = useState(() => cachedReasoningCatalog === null);
  const [working, setWorking] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [notice, setNotice] = useState("");
  const [pendingTimer, setPendingTimer] = useState<{ mode: Mode; chapterNo?: number } | null>(null);

  const autoSubmittedRef = useRef(false);
  const answersRef = useRef<Record<string, string>>({});

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const refreshHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/attempts/recent?subject=Reasoning", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { attempts?: SavedAttempt[]; inProgress?: ActiveAttemptRow[] };
      setHistory(data.attempts ?? []);
      setInProgress(data.inProgress ?? []);
    } catch {
      /* Ignore transient errors */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/reasoning/catalog", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The reasoning library could not be loaded.");
        const data = (await response.json()) as {
          chapters: Chapter[];
          modes?: { fullAvailable: boolean; expectedAvailable: boolean };
        };
        cachedReasoningCatalog = {
          chapters: data.chapters,
          modes: data.modes ?? { fullAvailable: false, expectedAvailable: false },
        };
        if (!cancelled) {
          setChapters(data.chapters);
          if (data.modes) setModesAvailable(data.modes);
        }
      })
      .catch(() => {
        if (!cancelled) setNotice("The question bank could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/attempts/recent?subject=Reasoning", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { attempts?: SavedAttempt[]; inProgress?: ActiveAttemptRow[] } | null) => {
        if (data) {
          cachedReasoningHistory = {
            attempts: data.attempts ?? [],
            inProgress: data.inProgress ?? [],
          };
        }
        if (!cancelled && data) {
          setHistory(data.attempts ?? []);
          setInProgress(data.inProgress ?? []);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  const visibleChapters = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return chapters.filter(
      (item) => !normalized || item.chapter.toLowerCase().includes(normalized) || String(item.chapterNo).includes(normalized),
    );
  }, [chapters, query]);

  const average = history.length ? Math.round(history.reduce((sum, item) => sum + item.scorePercent, 0) / history.length) : 0;
  const latest = history.slice(0, 6);
  const current = testPack?.questions[activeQuestion];
  const currentSelection = current ? answers[current.id] : undefined;
  const timePercent = testPack ? Math.max(0, (secondsLeft / (testPack.durationMinutes * 60)) * 100) : 100;
  const allQuestions = testPack?.questions ?? [];

  const startTest = useCallback(async (mode: Mode, chapterNo?: number, durationSeconds?: number, resume = false) => {
    setWorking(true);
    setNotice("");
    try {
      const params = new URLSearchParams({ mode });
      if (chapterNo) params.set("chapter", String(chapterNo));
      if (!resume && durationSeconds) params.set("durationSeconds", String(durationSeconds));
      if (resume) params.set("resume", "1");
      const response = await fetch(`/api/reasoning/questions?${params.toString()}`, { cache: "no-store" });
      const data = (await response.json()) as TestPack & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "The test could not be opened.");
      autoSubmittedRef.current = false;
      setTestPack(data);
      setAnswers(data.savedAnswers ?? {});
      setMarked([]);
      setActiveQuestion(0);
      setSecondsLeft(data.secondsLeft ?? durationSeconds ?? data.durationMinutes * 60);
      setResult(null);
      setConfirmSubmit(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The test could not be opened.");
    } finally {
      setWorking(false);
    }
  }, []);

  const submitTest = useCallback(async () => {
    if (!testPack || working || result) return;
    setWorking(true);
    setConfirmSubmit(false);
    try {
      const response = await fetch("/api/reasoning/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: testPack.attemptId,
          mode: testPack.mode,
          chapterNo: testPack.chapterNo,
          questionIds: testPack.questions.map((question) => question.id),
          answers: answersRef.current,
        }),
      });
      const data = (await response.json()) as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Your answers could not be checked.");
      setResult(data);
      setResultFilter("all");
      void refreshHistory();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your answers could not be checked.");
    } finally {
      setWorking(false);
    }
  }, [refreshHistory, result, testPack, working]);

  useEffect(() => {
    if (!testPack || result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => {
        if (value <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void submitTest();
          }
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [testPack, result, submitTest]);

  const chooseAnswer = useCallback(
    (label: string) => {
      if (!current || !testPack || result) return;
      setAnswers((previous) => ({ ...previous, [current.id]: label }));
      setSavingAnswer(true);
      void fetch("/api/attempts/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: testPack.attemptId, questionId: current.id, label }),
      })
        .catch(() => undefined)
        .finally(() => setSavingAnswer(false));
    },
    [current, result, testPack],
  );

  const toggleReview = useCallback(() => {
    if (!current) return;
    setMarked((previous) => (previous.includes(current.id) ? previous.filter((id) => id !== current.id) : [...previous, current.id]));
  }, [current]);

  useEffect(() => {
    if (!testPack || result || confirmSubmit) return;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveQuestion((index) => Math.max(0, index - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setActiveQuestion((index) => Math.min(allQuestions.length - 1, index + 1));
      } else if (event.key.toLowerCase() === "m") {
        toggleReview();
      } else if (current) {
        const keyMap: Record<string, string> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
        const mapped = keyMap[event.key.toLowerCase()];
        if (mapped && current.options.some((o) => o.label === mapped)) {
          chooseAnswer(mapped);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allQuestions.length, chooseAnswer, confirmSubmit, current, result, testPack, toggleReview]);

  function requestTestStart(mode: Mode, chapterNo?: number) {
    if (working) return;
    if (!user) {
      setNotice("Please sign in to start a mock test.");
      return;
    }
    if (user.role === "STUDENT" && !user.pack.active) {
      setNotice("Your test pack is not active yet. Send a message in Support to request activation.");
      return;
    }
    setPendingTimer({ mode, chapterNo });
  }

  function exitTest() {
    setTestPack(null);
    setResult(null);
    setConfirmSubmit(false);
    setNotice("");
    void refreshHistory();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const filteredReview = useMemo(() => {
    if (!result) return [];
    if (resultFilter === "incorrect") return result.review.filter((item) => item.selected && !item.correct);
    if (resultFilter === "unanswered") return result.review.filter((item) => !item.selected);
    return result.review;
  }, [result, resultFilter]);

  return (
    <StudyShell
      active="reasoning"
      breadcrumb={result ? "Reasoning · Results" : testPack ? "Reasoning · Test" : "Reasoning"}
      user={user}
      loaded={sessionLoaded}
      onSignOut={() => void signOut()}
      noteTitle="Small steps make strong scores."
      noteBody="Pick a chapter and finish one focused practice session today."
      noteHref="#chapter-library"
      noteLabel="Browse chapters ↗"
    >
      {notice && (
        <div className="app-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {sessionLoaded && !user && !testPack && (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>Sign in required to take tests</b>
            <span>
              Create a free student account or sign in to save your attempts. <Link href="/login">Sign in</Link> ·{" "}
              <Link href="/register">Register</Link>
            </span>
          </div>
        </div>
      )}

      {sessionLoaded && user?.role === "STUDENT" && !user.pack.active && !testPack && (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>Pack activation needed</b>
            <span>
              Message the administrator in <Link href="/support">Support</Link> with your payer name and transaction reference to unlock tests.
            </span>
          </div>
          <Link className="btn btn-secondary btn-sm" href="/support">
            Open Support ↗
          </Link>
        </div>
      )}

      {result && testPack ? (
        <section>
          <button className="btn btn-ghost btn-sm" onClick={exitTest} style={{ marginBottom: 14 }}>
            ← Back to reasoning
          </button>
          <div className="result-hero">
            <div>
              <div className="kicker">TEST COMPLETE · {testPack.title}</div>
              <h1>Every answer is a step forward</h1>
              <p>Your results are saved to your account. Review the explanations below to see what to practice next.</p>
            </div>
            <div className="score-ring" style={{ "--score": `${result.scorePercent * 3.6}deg` } as React.CSSProperties}>
              <div>
                <b>{result.scorePercent}%</b>
                <span>SCORE</span>
              </div>
            </div>
          </div>

          <div className="stats-grid">
            <article className="stat-card">
              <small>Correct</small>
              <b style={{ color: "var(--success)" }}>
                {result.correctCount} <i>/ {result.total}</i>
              </b>
            </article>
            <article className="stat-card">
              <small>Incorrect</small>
              <b style={{ color: "var(--danger)" }}>{result.incorrectCount}</b>
            </article>
            <article className="stat-card">
              <small>Unanswered</small>
              <b>{result.unansweredCount}</b>
            </article>
            <article className="stat-card">
              <small>Saved status</small>
              <b>Synced</b>
            </article>
          </div>

          <div className="section-head">
            <div>
              <div className="kicker">ANSWER REVIEW</div>
              <h2>Learn from this attempt</h2>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setPendingTimer({ mode: testPack.mode, chapterNo: testPack.chapterNo })}
            >
              Try this test again ↻
            </button>
          </div>

          <div className="filter-pills" role="group" aria-label="Filter answer review">
            {(["all", "incorrect", "unanswered"] as ResultFilter[]).map((filter) => (
              <button key={filter} className={resultFilter === filter ? "active" : ""} onClick={() => setResultFilter(filter)}>
                {filter === "all"
                  ? `All (${result.total})`
                  : filter === "incorrect"
                    ? `Incorrect (${result.incorrectCount})`
                    : `Unanswered (${result.unansweredCount})`}
              </button>
            ))}
          </div>

          <div className="review-list">
            {filteredReview.map((question) => (
              <article
                className={`review-card ${question.correct ? "is-correct" : question.selected ? "is-wrong" : "is-empty"}`}
                key={question.id}
              >
                <div className="review-card-top">
                  <span>
                    QUESTION {String(question.position).padStart(2, "0")} ·{" "}
                    {chapters.find((chapter) => chapter.chapterNo === question.chapterNo)?.chapter}
                  </span>
                  <b className={question.correct ? "tag-good" : question.selected ? "tag-bad" : ""}>
                    {question.correct ? "Correct" : question.selected ? "Incorrect" : "Not answered"}
                  </b>
                </div>
                <h3>{question.prompt}</h3>
                {question.media.length > 0 && (
                  <div className="figure-box" style={{ marginBottom: 14 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={question.media[0].url} alt={question.media[0].altText} />
                  </div>
                )}
                <div className="review-options">
                  {question.options.map((option) => (
                    <div
                      className={`review-opt ${option.label === question.correctAnswer ? "is-right" : ""} ${question.selected === option.label && !question.correct ? "is-picked-wrong" : ""}`}
                      key={option.label}
                    >
                      <b>{option.label}</b>
                      <span>{option.text}</span>
                      {option.label === question.correctAnswer && <i>Correct</i>}
                      {question.selected === option.label && !question.correct && <i>Yours</i>}
                    </div>
                  ))}
                </div>
                {question.explanation && (
                  <div className="clue-box">
                    <span>EXPLANATION</span>
                    <p>{question.explanation}</p>
                  </div>
                )}
              </article>
            ))}
            {!filteredReview.length && <div className="panel-card empty-box">Nothing in this group.</div>}
          </div>

          <button className="btn btn-primary" onClick={exitTest}>
            Return to chapter library ↗
          </button>
        </section>
      ) : testPack && current ? (
        <section>
          <div className="test-header">
            <div>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmSubmit(true)}>
                ← Exit test
              </button>
              <h1>{testPack.title}</h1>
              <div className="test-submeta">
                <span>{allQuestions.length} questions</span>
                <span>·</span>
                <span>{Math.ceil(testPack.durationMinutes)} min</span>
                <span className="save-badge">{savingAnswer ? "Saving…" : "Saved ✓"}</span>
              </div>
            </div>
            <div className={`timer-box ${secondsLeft < 300 ? "is-low" : ""}`}>
              <small>TIME LEFT</small>
              <b>{formatTime(secondsLeft)}</b>
            </div>
          </div>

          <div className="time-bar">
            <i style={{ width: `${timePercent}%` }} />
          </div>

          <div className="test-grid">
            <article key={current.id} className="question-card">
              <div className="question-card-meta">
                <span>
                  QUESTION {String(activeQuestion + 1).padStart(2, "0")} OF {allQuestions.length}
                </span>
                <span>{current.source === "book" ? "SOURCE BOOK" : "ORIGINAL PRACTICE"}</span>
              </div>
              <div className={`question-split ${current.media.length ? "with-figure" : ""}`}>
                <div>
                  <h2 className="question-prompt">{current.prompt}</h2>
                  <div className="choice-list">
                    {current.options.map((option) => (
                      <button
                        key={option.label}
                        onClick={() => chooseAnswer(option.label)}
                        className={`choice-btn ${currentSelection === option.label ? "is-chosen" : ""}`}
                        aria-pressed={currentSelection === option.label}
                      >
                        <span className="choice-key">{option.label}</span>
                        <span className="choice-text">{option.text}</span>
                        <span className="choice-check">{currentSelection === option.label ? "✓" : ""}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {current.media.length > 0 && (
                  <div className="figure-box">
                    <div className="figure-box-label">
                      <span>VISUAL QUESTION</span>
                      <span>FIGURE &amp; CHOICES</span>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={current.media[0].url} alt={current.media[0].altText} />
                  </div>
                )}
              </div>
              <div className="question-footer">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    className={`btn btn-sm ${marked.includes(current.id) ? "btn-warning" : "btn-secondary"}`}
                    onClick={toggleReview}
                  >
                    ⚑ {marked.includes(current.id) ? "Marked for review" : "Mark for review"}
                  </button>
                  <span className="kbd-hint">Keys: A–D · M mark · ← / →</span>
                </div>
                <div className="question-footer-nav">
                  <button
                    className="btn btn-secondary"
                    disabled={activeQuestion === 0}
                    onClick={() => setActiveQuestion((index) => Math.max(0, index - 1))}
                  >
                    ← Previous
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() =>
                      activeQuestion === allQuestions.length - 1
                        ? setConfirmSubmit(true)
                        : setActiveQuestion((index) => Math.min(allQuestions.length - 1, index + 1))
                    }
                  >
                    {activeQuestion === allQuestions.length - 1 ? "Finish test" : "Next question →"}
                  </button>
                </div>
              </div>
            </article>

            <aside className="palette-card">
              <div className="palette-head">
                <b>Question map</b>
                <button className="btn btn-ghost btn-sm" onClick={() => setConfirmSubmit(true)}>
                  Submit
                </button>
              </div>
              <div className="palette-legend">
                <span>
                  <i className="dot-ans" /> Answered
                </span>
                <span>
                  <i className="dot-rev" /> Review
                </span>
                <span>
                  <i /> Unanswered
                </span>
              </div>
              <div className="palette-grid">
                {allQuestions.map((question, index) => (
                  <button
                    key={question.id}
                    onClick={() => setActiveQuestion(index)}
                    className={`palette-btn ${activeQuestion === index ? "is-current" : ""} ${answers[question.id] ? "is-answered" : ""} ${marked.includes(question.id) ? "is-marked" : ""}`}
                    aria-label={`Go to question ${index + 1}`}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
              <div className="palette-stats">
                <div>
                  <small>Answered</small>
                  <b>{Object.keys(answers).length}</b>
                </div>
                <div>
                  <small>Review</small>
                  <b>{marked.length}</b>
                </div>
                <div>
                  <small>Remaining</small>
                  <b>{allQuestions.length - Object.keys(answers).length}</b>
                </div>
              </div>
              <button className="btn btn-primary" onClick={() => setConfirmSubmit(true)} style={{ width: "100%" }}>
                Submit test ↗
              </button>
            </aside>
          </div>
        </section>
      ) : (
        <>
          <section className="hero-card">
            <div>
              <div className="kicker">REASONING · ODISHA POLICE · OSSC · OSSSC</div>
              <h1>
                Think clearly, practice <em>confidently.</em>
              </h1>
              <p>
                Master all 28 reasoning chapters with visual figures, full-length 100-question mocks, and balanced high-yield sets.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#chapter-library">
                  Explore chapters ↓
                </a>
                <button className="btn btn-secondary" onClick={() => setActiveTab("full")}>
                  Try Full-Length Mock
                </button>
              </div>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="hero-badge-card">
                <small>REASONING BANK</small>
                <b>∴</b>
                <span>28 CHAPTERS · VISUALS</span>
              </div>
              <div className="hero-floating-pill">2,800 MCQs</div>
            </div>
          </section>

          {inProgress.length > 0 && (
            <div className="app-banner">
              <div className="app-banner-copy">
                <b>Resume your in-progress test</b>
                <span>
                  {inProgress[0].title} · {inProgress[0].answeredCount} answered · {Math.ceil(inProgress[0].secondsLeft / 60)} min left
                </span>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const row = inProgress[0];
                  const resumeMode: Mode =
                    row.category === "FULL_LENGTH" ? "full" : row.category === "MOST_EXPECTED" ? "expected" : "chapter";
                  void startTest(resumeMode, row.chapterNo ?? undefined, row.secondsLeft, true);
                }}
              >
                Resume test ↗
              </button>
            </div>
          )}

          <div className="stats-grid cols-3">
            <article className="stat-card">
              <small>Tests completed</small>
              <b>{history.length}</b>
              <span>{history.length ? "Saved to your account" : "Complete your first session"}</span>
            </article>
            <article className="stat-card">
              <small>Average score</small>
              <b>{history.length ? `${average}%` : "—"}</b>
              <span>{history.length ? `Across ${history.length} attempts` : "Take a test to see average"}</span>
            </article>
            <article className="stat-card">
              <small>Question library</small>
              <b>{chapters.reduce((sum, ch) => sum + ch.total, 0) || "2,800"}</b>
              <span>Across {chapters.length || 28} chapters</span>
            </article>
          </div>

          <section>
            <div className="section-head">
              <div>
                <div className="kicker">PICK YOUR MODE</div>
                <h2>One topic at a time, or mixed exam practice</h2>
              </div>
            </div>
            <div className="mode-grid">
              <button
                className={`mode-card ${activeTab === "chapter" ? "is-active" : ""}`}
                onClick={() => {
                  setActiveTab("chapter");
                  document.getElementById("chapter-library")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <div className="mode-card-top">
                  <span>01 / FOCUS</span>
                  <span>▦</span>
                </div>
                <b>Chapter-wise</b>
                <small>Build one topic at a time with 100 questions each</small>
                <div className="mode-card-foot">
                  <span>{chapters.length || 28} chapter tests</span>
                  <span>↗</span>
                </div>
              </button>
              <button className={`mode-card ${activeTab === "full" ? "is-active" : ""}`} onClick={() => setActiveTab("full")}>
                <div className="mode-card-top">
                  <span>02 / EXAM MODE</span>
                  <span>⌁</span>
                </div>
                <b>Full-length mock</b>
                <small>100 questions mixed across all 28 topics</small>
                <div className="mode-card-foot">
                  <span>75 minute paper</span>
                  <span>↗</span>
                </div>
              </button>
              <button className={`mode-card ${activeTab === "expected" ? "is-active" : ""}`} onClick={() => setActiveTab("expected")}>
                <div className="mode-card-top">
                  <span>03 / HIGH-YIELD</span>
                  <span>✳</span>
                </div>
                <b>Most expected</b>
                <small>Balanced revision with 2 book questions per chapter</small>
                <div className="mode-card-foot">
                  <span>56 questions · 35 min</span>
                  <span>↗</span>
                </div>
              </button>
            </div>
          </section>

          {activeTab === "chapter" ? (
            <section id="chapter-library">
              <div className="section-head">
                <div>
                  <div className="kicker">CHAPTER LIBRARY</div>
                  <h2>Choose a topic to practice</h2>
                  <p>Each chapter includes up to 100 questions with instant review and autosave.</p>
                </div>
                <label className="search-input-wrap">
                  <span>⌕</span>
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a chapter…" aria-label="Find a chapter" />
                </label>
              </div>
              {loading ? (
                <div className="panel-card empty-box">Preparing the reasoning library…</div>
              ) : visibleChapters.length ? (
                <div className="card-grid">
                  {visibleChapters.map((chapter, index) => (
                    <article
                      className="chapter-tile"
                      key={chapter.chapterNo}
                      role="button"
                      tabIndex={working ? -1 : 0}
                      aria-label={`Open ${chapter.chapter} practice test`}
                      aria-disabled={working}
                      onClick={() => requestTestStart("chapter", chapter.chapterNo)}
                      onKeyDown={(event) => {
                        if (!working && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          requestTestStart("chapter", chapter.chapterNo);
                        }
                      }}
                    >
                      <div className="chapter-tile-top">
                        <span className={`chapter-badge ${index % 3 === 1 ? "tone-1" : index % 3 === 2 ? "tone-2" : ""}`}>
                          {iconFor(index)}
                        </span>
                        <span className="chapter-tag">
                          CH {String(chapter.chapterNo).padStart(2, "0")}
                          {chapter.status === "DRAFT" ? " · DRAFT" : ""}
                        </span>
                      </div>
                      <h3>{chapter.chapter}</h3>
                      <p>
                        {chapter.bookQuestionsImported} source book · {chapter.originalQuestionsAdded} original practice
                      </p>
                      <div className="chapter-tile-foot">
                        <span>{chapter.total} Qs · Custom timer</span>
                        <span className="chapter-tile-cta">{working ? "Opening…" : "Start ↗"}</span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="panel-card empty-box">
                  {chapters.length
                    ? "No chapters match that search."
                    : "No reasoning chapters are published yet. Administrators can publish them in Admin."}
                </div>
              )}
            </section>
          ) : (
            <section className="featured-mock-card">
              <div className="featured-mock-art">
                <b>{activeTab === "full" ? "75m" : "56 Qs"}</b>
              </div>
              <div className="featured-mock-copy">
                <div className="kicker">{activeTab === "full" ? "MIXED EXAM PRACTICE" : "BALANCED REVISION"}</div>
                <h2>{activeTab === "full" ? "Full reasoning mock" : "Most expected practice"}</h2>
                <p>
                  {activeTab === "full"
                    ? "A 100-question reasoning paper mixed across all 28 chapters. Set your pace and review every solution at the end."
                    : "Two source-book questions from each of the 28 chapters for fast, balanced revision."}
                </p>
                <div className="featured-mock-meta">
                  <span>▦ {activeTab === "full" ? "100 questions" : "56 questions"}</span>
                  <span>◷ {activeTab === "full" ? "75 min default" : "35 min default"}</span>
                  <span>✦ Autosaved</span>
                </div>
                <div>
                  <button
                    className="btn btn-primary"
                    disabled={
                      working ||
                      (activeTab === "full" ? !modesAvailable.fullAvailable : !modesAvailable.expectedAvailable)
                    }
                    onClick={() => requestTestStart(activeTab)}
                  >
                    {working ? "Preparing test…" : "Configure timer & start ↗"}
                  </button>
                </div>
              </div>
            </section>
          )}

          <section id="progress">
            <div className="section-head">
              <div>
                <div className="kicker">PRACTICE HISTORY</div>
                <h2>Recent reasoning attempts</h2>
                <p>{user ? "Saved in your Odisha Prep account." : "Sign in to save attempts across devices."}</p>
              </div>
            </div>
            <div className="history-panel">
              {latest.length ? (
                latest.map((attempt) => (
                  <article className="history-row" key={attempt.id}>
                    <span className="history-icon">✳</span>
                    <div className="history-info">
                      <b>{attempt.title}</b>
                      <small>
                        {modeTitle[attempt.mode]} ·{" "}
                        {new Intl.DateTimeFormat("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        }).format(new Date(attempt.completedAt))}
                      </small>
                    </div>
                    <div className="history-score">
                      <strong>{attempt.scorePercent}%</strong>
                      <span>
                        {attempt.correctCount}/{attempt.total}
                      </span>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty-box">Complete a reasoning test and your score will appear here.</div>
              )}
            </div>
          </section>

          <footer className="app-footer">
            <span>© 2026 Odisha Prep</span>
            <span>Practice for Odisha Police · OSSC · OSSSC</span>
          </footer>
        </>
      )}

      <ConfirmSubmitDialog
        open={confirmSubmit && Boolean(testPack)}
        answered={Object.keys(answers).length}
        total={allQuestions.length}
        markedCount={marked.length}
        working={working}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={() => void submitTest()}
      />

      <TimerSetupDialog
        open={pendingTimer !== null}
        onClose={() => setPendingTimer(null)}
        defaultSeconds={pendingTimer ? defaultSecondsForMode(pendingTimer.mode) : 3600}
        onStart={(seconds) => {
          const pending = pendingTimer;
          setPendingTimer(null);
          if (pending) void startTest(pending.mode, pending.chapterNo, seconds, false);
        }}
      />
    </StudyShell>
  );
}
