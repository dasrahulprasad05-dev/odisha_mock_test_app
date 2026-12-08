"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SitePreferences from "@/components/site-preferences";
import StudySidebar, { type NavSection } from "@/components/study-sidebar";
import TimerSetupDialog from "@/components/timer-setup-dialog";
import { useSession } from "@/components/use-session";

export type ChapterMeta = {
  chapterNo: number;
  chapter: string;
  total: number;
  status?: string;
};

type Option = { label: string; text: string };
type Question = {
  id: string;
  chapterNo: number;
  position: number;
  prompt: string;
  focusWord: string | null;
  options: Option[];
};
type TestPack = {
  attemptId: string;
  chapterNo: number;
  title: string;
  durationMinutes: number;
  secondsLeft: number;
  resumed?: boolean;
  savedAnswers?: Record<string, string>;
  questions: Question[];
};
type ReviewQuestion = Question & {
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
  review: ReviewQuestion[];
};
type AttemptRow = {
  id: string;
  title: string;
  scorePercent: number;
  correctCount: number;
  total: number;
  completedAt: string;
};
type ActiveAttemptRow = {
  id: string;
  title: string;
  chapterNo: number | null;
  answeredCount: number;
  totalMarks: number;
  secondsLeft: number;
};

export type ChapterSubjectConfig = {
  nav: Exclude<NavSection, "overview" | "reasoning" | "support" | "admin">;
  subject: "English" | "Math" | "Odia";
  apiBase: string;
  totalBadgeCount: string;
  bookLabel: string;
  bookIcon: string;
  bookTagline: string;
  heroTitleTop: string;
  heroTitleEm: string;
  heroSubtitle: string;
  bannerTitle: string;
  bannerSubtitle: string;
  libraryTitle: string;
  librarySubtitle: string;
  sidebarNoteTitle: string;
  sidebarNoteBody: string;
  clueHeading: string;
  chapterBadges: Record<number, string>;
  chapterDescriptions: Record<number, string>;
  isOdiaText?: boolean;
};

function promptWithFocus(prompt: string, focusWord: string | null) {
  if (!focusWord) return prompt;
  const start = prompt.toLocaleLowerCase().lastIndexOf(focusWord.toLocaleLowerCase());
  if (start < 0) return prompt;
  const end = start + focusWord.length;
  return (
    <>
      {prompt.slice(0, start)}
      <mark className="english-focus-word">{prompt.slice(start, end)}</mark>
      {prompt.slice(end)}
    </>
  );
}

function clock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function ChapterPracticeRoom({ config }: { config: ChapterSubjectConfig }) {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [chapters, setChapters] = useState<ChapterMeta[]>([]);
  const [pack, setPack] = useState<TestPack | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<AttemptRow[]>([]);
  const [inProgress, setInProgress] = useState<ActiveAttemptRow[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [notice, setNotice] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong" | "empty">("all");
  const [search, setSearch] = useState("");
  const [timerChapter, setTimerChapter] = useState<number | null>(null);

  const autoSubmittedRef = useRef(false);
  const answersRef = useRef<Record<string, string>>({});

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const refreshHistory = useCallback(async () => {
    try {
      const response = await fetch(`/api/attempts/recent?subject=${encodeURIComponent(config.subject)}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] };
      setHistory(data.attempts ?? []);
      setInProgress(data.inProgress ?? []);
    } catch {
      /* Ignore transient network errors */
    }
  }, [config.subject]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${config.apiBase}/catalog`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`The ${config.subject} question library could not be loaded.`);
        const data = (await response.json()) as { chapters: ChapterMeta[] };
        if (!cancelled) setChapters(data.chapters);
      })
      .catch(() => {
        if (!cancelled) setNotice(`The ${config.subject} question bank could not be loaded.`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [config.apiBase, config.subject]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch(`/api/attempts/recent?subject=${encodeURIComponent(config.subject)}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] } | null) => {
        if (!cancelled && data) {
          setHistory(data.attempts ?? []);
          setInProgress(data.inProgress ?? []);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, config.subject]);

  const startTest = useCallback(
    async (chapterNo: number, durationSeconds = 13500, resume = false) => {
      setWorking(true);
      setNotice("");
      try {
        const params = new URLSearchParams({ chapter: String(chapterNo) });
        if (!resume) params.set("durationSeconds", String(durationSeconds));
        if (resume) params.set("resume", "1");
        const response = await fetch(`${config.apiBase}/questions?${params.toString()}`, { cache: "no-store" });
        const data = (await response.json()) as TestPack & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "This chapter could not be opened.");
        autoSubmittedRef.current = false;
        setPack(data);
        setResult(null);
        setAnswers(data.savedAnswers ?? {});
        setQuestionIndex(0);
        setSecondsLeft(data.secondsLeft ?? durationSeconds);
        setConfirmSubmit(false);
        setReviewFilter("all");
        const url = new URL(window.location.href);
        url.searchParams.set("chapter", String(chapterNo));
        window.history.replaceState(null, "", url);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "This chapter could not be opened.");
      } finally {
        setWorking(false);
      }
    },
    [config.apiBase],
  );

  const submitTest = useCallback(async () => {
    if (!pack || result || working) return;
    setWorking(true);
    setConfirmSubmit(false);
    try {
      const response = await fetch(`${config.apiBase}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: pack.attemptId,
          chapterNo: pack.chapterNo,
          questionIds: pack.questions.map((question) => question.id),
          answers: answersRef.current,
        }),
      });
      const data = (await response.json()) as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Answers could not be checked.");
      setResult(data);
      setReviewFilter("all");
      void refreshHistory();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Answers could not be checked.");
    } finally {
      setWorking(false);
    }
  }, [config.apiBase, pack, refreshHistory, result, working]);

  useEffect(() => {
    if (!pack || result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((previous) => {
        if (previous <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void submitTest();
          }
          return 0;
        }
        return previous - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pack, result, submitTest]);

  function selectOption(questionId: string, label: string) {
    if (!pack || result) return;
    setAnswers((previous) => ({ ...previous, [questionId]: label }));
    void fetch("/api/attempts/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId: pack.attemptId, questionId, label }),
    }).catch(() => undefined);
  }

  function handleChapterClick(chapterNo: number) {
    if (working) return;
    if (!user) {
      setNotice("Please sign in to start a mock test.");
      return;
    }
    if (user.role === "STUDENT" && !user.pack.active) {
      setNotice("Your test pack is not active yet. Send a message in Support to request activation.");
      return;
    }
    setTimerChapter(chapterNo);
  }

  const current = pack?.questions[questionIndex];
  const totalQuestions = pack?.questions.length ?? 0;
  const visibleChapters = useMemo(
    () => chapters.filter((chapter) => !search || chapter.chapter.toLowerCase().includes(search.toLowerCase())),
    [chapters, search],
  );
  const visibleReview = useMemo(() => {
    if (!result) return [];
    if (reviewFilter === "wrong") return result.review.filter((question) => question.selected && !question.correct);
    if (reviewFilter === "empty") return result.review.filter((question) => !question.selected);
    return result.review;
  }, [result, reviewFilter]);

  function exitTest() {
    setPack(null);
    setResult(null);
    setConfirmSubmit(false);
    setNotice("");
    const url = new URL(window.location.href);
    url.searchParams.delete("chapter");
    window.history.replaceState(null, "", url);
    void refreshHistory();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const cardClass = config.isOdiaText ? "odia-question-card" : "";
  const reviewCardClass = config.isOdiaText ? "odia-review-card" : "";

  return (
    <main className="english-shell">
      <StudySidebar
        active={config.nav}
        user={user}
        noteTitle={config.sidebarNoteTitle}
        noteBody={config.sidebarNoteBody}
        noteHref="#english-chapters"
        noteLabel="Choose a chapter ↗"
      />

      <section className="english-main">
        <header className="english-topbar">
          <div>
            You are here <span>/</span> <b>{result ? "Results" : pack ? `${config.subject} test` : config.subject}</b>
          </div>
          <div className="english-topbar-tools">
            {user && (
              <span className="english-preview">
                ● &nbsp;{user.role === "ADMIN" ? "ADMIN" : user.pack.active ? "PACK ACTIVE" : "PACK INACTIVE"}
              </span>
            )}
            <SitePreferences />
            {user ? (
              <button className="english-secondary" onClick={() => void signOut()}>
                Sign out
              </button>
            ) : (
              sessionLoaded && (
                <Link className="english-secondary" href="/login">
                  Sign in
                </Link>
              )
            )}
          </div>
        </header>

        <div className="english-content">
          {notice && (
            <div className="english-notice" role="status">
              {notice}
              <button aria-label="Dismiss" onClick={() => setNotice("")}>
                ×
              </button>
            </div>
          )}

          {sessionLoaded && !user && !pack && (
            <div className="english-draft-banner">
              <b>SIGN IN REQUIRED</b>
              <span>
                Create a student account or sign in to start tests and save your attempts.{" "}
                <Link href="/login">Sign in</Link> · <Link href="/register">Register</Link>
              </span>
            </div>
          )}

          {sessionLoaded && user?.role === "STUDENT" && !user.pack.active && !pack && (
            <div className="english-draft-banner">
              <b>PACK ACTIVATION NEEDED</b>
              <span>
                Your account is signed in, but your test pack is not active yet. Message the admin in{" "}
                <Link href="/support">Support</Link> with your payer name and transaction reference.
              </span>
            </div>
          )}

          {result && pack ? (
            <section className="english-result">
              <button className="english-back" onClick={exitTest}>
                ← Back to {config.subject} chapters
              </button>
              <div className="english-result-hero">
                <div>
                  <div className="english-kicker">TEST COMPLETE · {pack.title.toUpperCase()}</div>
                  <h1>
                    Review your
                    <br />
                    <em>{config.subject} practice.</em>
                  </h1>
                  <p>Your answers are checked and saved to your account. Green is correct; your wrong choice is red.</p>
                </div>
                <div className="english-score">
                  <b>
                    {result.scorePercent}
                    <small>%</small>
                  </b>
                  <span>YOUR SCORE</span>
                </div>
              </div>
              <div className="english-result-stats">
                <article>
                  <small>Correct</small>
                  <b>
                    {result.correctCount}
                    <i> / {result.total}</i>
                  </b>
                </article>
                <article>
                  <small>Wrong</small>
                  <b className="wrong-number">{result.incorrectCount}</b>
                </article>
                <article>
                  <small>Unanswered</small>
                  <b>{result.unansweredCount}</b>
                </article>
                <article>
                  <small>Progress saved</small>
                  <b>In your account</b>
                </article>
              </div>
              <div className="english-review-heading">
                <div>
                  <div className="english-kicker">ANSWER REVIEW</div>
                  <h2>Question-by-question review</h2>
                </div>
                <button className="english-secondary" onClick={() => setTimerChapter(pack.chapterNo)}>
                  Try chapter again ↻
                </button>
              </div>
              <div className="english-review-filters" role="group" aria-label="Filter answers">
                {(["all", "wrong", "empty"] as const).map((filter) => (
                  <button key={filter} className={reviewFilter === filter ? "active" : ""} onClick={() => setReviewFilter(filter)}>
                    {filter === "all"
                      ? `All ${result.total}`
                      : filter === "wrong"
                        ? `Wrong ${result.incorrectCount}`
                        : `Unanswered ${result.unansweredCount}`}
                  </button>
                ))}
              </div>
              <div className="english-review-list">
                {visibleReview.map((question) => (
                  <article className={`english-review-card ${reviewCardClass}`} key={question.id}>
                    <div className="english-review-top">
                      <span>QUESTION {String(question.position).padStart(3, "0")}</span>
                      <b className={question.correct ? "review-good" : question.selected ? "review-bad" : "review-none"}>
                        {question.correct ? "Correct" : question.selected ? "Incorrect" : "Unanswered"}
                      </b>
                    </div>
                    <h3>{promptWithFocus(question.prompt, question.focusWord)}</h3>
                    <div className="english-review-options">
                      {question.options.map((option) => (
                        <div
                          key={option.label}
                          className={`english-review-option ${option.label === question.correctAnswer ? "is-correct" : ""} ${question.selected === option.label && !question.correct ? "is-wrong" : ""}`}
                        >
                          <b>{option.label}</b>
                          <span>{option.text}</span>
                          {option.label === question.correctAnswer && <i>Correct answer</i>}
                          {question.selected === option.label && !question.correct && <i>Your answer</i>}
                        </div>
                      ))}
                    </div>
                    {question.clue && (
                      <div className="pdf-clue">
                        <span>{config.clueHeading}</span>
                        <p>{question.clue}</p>
                      </div>
                    )}
                  </article>
                ))}
                {!visibleReview.length && <div className="english-no-review">There are no questions in this group.</div>}
              </div>
              <button className="english-primary english-return" onClick={exitTest}>
                Return to {config.subject} chapters <span>↗</span>
              </button>
            </section>
          ) : pack && current ? (
            <section className="english-test">
              <div className="english-test-top">
                <div>
                  <button className="english-back" onClick={() => setConfirmSubmit(true)}>
                    ← Exit test
                  </button>
                  <h1>{pack.title}</h1>
                  <p>
                    {totalQuestions} questions <span>·</span> {Math.ceil(pack.durationMinutes)} minutes <span>·</span> Autosave active
                  </p>
                </div>
                <div className={`english-timer ${secondsLeft < 300 ? "time-low" : ""}`}>
                  <small>TIME LEFT</small>
                  <b>{clock(secondsLeft)}</b>
                </div>
              </div>
              <div className="english-time-track">
                <i style={{ width: `${Math.max(0, (secondsLeft / (pack.durationMinutes * 60)) * 100)}%` }} />
              </div>
              <div className="english-test-layout">
                <article className={`english-question-card ${cardClass}`}>
                  <div className="english-question-meta">
                    <b>QUESTION {String(questionIndex + 1).padStart(3, "0")}</b>
                    <span>{answers[current.id] ? "ANSWER SELECTED" : "NOT ANSWERED"}</span>
                  </div>
                  <h2>{promptWithFocus(current.prompt, current.focusWord)}</h2>
                  <div className="english-choice-list">
                    {current.options.map((option) => (
                      <button
                        key={option.label}
                        className={`english-choice ${answers[current.id] === option.label ? "chosen" : ""}`}
                        onClick={() => selectOption(current.id, option.label)}
                        aria-pressed={answers[current.id] === option.label}
                      >
                        <b>{option.label}</b>
                        <span>{option.text}</span>
                        <i>{answers[current.id] === option.label ? "✓" : ""}</i>
                      </button>
                    ))}
                  </div>
                  <div className="english-test-actions">
                    <span>
                      {Object.keys(answers).length} of {totalQuestions} answered
                    </span>
                    <div>
                      <button
                        className="english-secondary"
                        disabled={questionIndex === 0}
                        onClick={() => setQuestionIndex((value) => Math.max(0, value - 1))}
                      >
                        ← Previous
                      </button>
                      <button
                        className="english-primary"
                        onClick={() =>
                          questionIndex === totalQuestions - 1
                            ? setConfirmSubmit(true)
                            : setQuestionIndex((value) => Math.min(totalQuestions - 1, value + 1))
                        }
                      >
                        {questionIndex === totalQuestions - 1 ? "Finish test" : "Next question"} <span>→</span>
                      </button>
                    </div>
                  </div>
                </article>
                <aside className="english-question-map">
                  <div className="english-map-head">
                    <div>
                      <b>Question map</b>
                      <small>Choose any question</small>
                    </div>
                    <button onClick={() => setConfirmSubmit(true)}>Submit</button>
                  </div>
                  <div className="english-map-legend">
                    <span>
                      <i className="map-picked" /> Answered
                    </span>
                    <span>
                      <i /> Unanswered
                    </span>
                  </div>
                  <div className="english-map-grid">
                    {pack.questions.map((question, index) => (
                      <button
                        key={question.id}
                        className={`${questionIndex === index ? "current" : ""} ${answers[question.id] ? "picked" : ""}`}
                        onClick={() => setQuestionIndex(index)}
                        aria-label={`Go to question ${index + 1}`}
                      >
                        {index + 1}
                      </button>
                    ))}
                  </div>
                  <div className="english-map-total">
                    <span>
                      Answered <b>{Object.keys(answers).length}</b>
                    </span>
                    <span>
                      Remaining <b>{totalQuestions - Object.keys(answers).length}</b>
                    </span>
                  </div>
                  <button className="english-map-submit" onClick={() => setConfirmSubmit(true)}>
                    Submit test ↗
                  </button>
                </aside>
              </div>
            </section>
          ) : (
            <>
              <section className="english-welcome">
                <div>
                  <div className="english-kicker">ODISHA POLICE · OSSC · OSSSC</div>
                  <h1>
                    {config.heroTitleTop}
                    <br />
                    <em>{config.heroTitleEm}</em>
                  </h1>
                  <p>{config.heroSubtitle}</p>
                  <a className="english-primary" href="#english-chapters">
                    Browse chapters <span>↓</span>
                  </a>
                </div>
                <div className="english-welcome-art" aria-hidden="true">
                  <span className="english-orbit english-orbit-one" />
                  <span className="english-orbit english-orbit-two" />
                  <div className="english-book">
                    <small>{config.bookLabel}</small>
                    <b>{config.bookIcon}</b>
                    <span>{config.bookTagline}</span>
                    <i>✳</i>
                  </div>
                  <span className="english-art-badge">
                    {config.totalBadgeCount}
                    <br />
                    <small>MCQs</small>
                  </span>
                </div>
              </section>

              <div className="english-draft-banner">
                <b>{config.bannerTitle}</b>
                <span>{config.bannerSubtitle}</span>
              </div>

              {inProgress.length > 0 && inProgress[0].chapterNo !== null && (
                <div className="english-draft-banner">
                  <b>IN-PROGRESS TEST FOUND</b>
                  <span>
                    {inProgress[0].title} ({inProgress[0].answeredCount} answered · {Math.ceil(inProgress[0].secondsLeft / 60)} min left){" "}
                    <button
                      type="button"
                      className="english-clear"
                      onClick={() => void startTest(inProgress[0].chapterNo!, inProgress[0].secondsLeft, true)}
                    >
                      Resume test ↗
                    </button>
                  </span>
                </div>
              )}

              <section className="english-library" id="english-chapters">
                <div className="english-library-head">
                  <div>
                    <div className="english-kicker">CHAPTER-WISE PRACTICE</div>
                    <h2>{config.libraryTitle}</h2>
                    <p>{config.librarySubtitle}</p>
                  </div>
                  <label className="english-search">
                    <span>⌕</span>
                    <input
                      aria-label="Search chapters"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search chapters"
                    />
                  </label>
                </div>
                {loading ? (
                  <div className="english-loading">Loading {config.subject} chapters…</div>
                ) : visibleChapters.length ? (
                  <div className="english-chapter-grid">
                    {visibleChapters.map((chapter, index) => (
                      <article
                        key={chapter.chapterNo}
                        className="english-chapter-card"
                        role="button"
                        tabIndex={working ? -1 : 0}
                        aria-disabled={working}
                        aria-label={`Start ${chapter.chapter} test`}
                        onClick={() => handleChapterClick(chapter.chapterNo)}
                        onKeyDown={(event) => {
                          if (!working && (event.key === "Enter" || event.key === " ")) {
                            event.preventDefault();
                            handleChapterClick(chapter.chapterNo);
                          }
                        }}
                      >
                        <div className={`english-chapter-index chapter-color-${index}`}>
                          <span>0{chapter.chapterNo}</span>
                          <b>{config.chapterBadges[chapter.chapterNo] ?? String(chapter.chapterNo)}</b>
                        </div>
                        <div className="english-chapter-details">
                          <small>
                            CHAPTER {String(chapter.chapterNo).padStart(2, "0")} · {chapter.total} QUESTIONS
                            {chapter.status === "DRAFT" ? " · DRAFT" : ""}
                          </small>
                          <h3>{chapter.chapter}</h3>
                          <p>{config.chapterDescriptions[chapter.chapterNo] ?? ""}</p>
                          <div>
                            <span>◷ &nbsp;Set your time</span>
                            <span>Autosave &amp; clues</span>
                          </div>
                        </div>
                        <span className="english-chapter-open">{working ? "Opening…" : "Start test ↗"}</span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="english-no-review">
                    {chapters.length
                      ? "No chapters match your search."
                      : `No ${config.subject} chapters are published yet. Administrators can publish them in Admin.`}
                  </div>
                )}
              </section>

              <section className="english-history">
                <div className="english-library-head">
                  <div>
                    <div className="english-kicker">YOUR RECENT ATTEMPTS</div>
                    <h2>Keep your progress in view</h2>
                    <p>{user ? "Saved attempts in your Odisha Prep account." : "Sign in to save your attempt history across devices."}</p>
                  </div>
                </div>
                <div className="english-history-panel">
                  {history.length ? (
                    history.slice(0, 6).map((item) => (
                      <article key={item.id}>
                        <span>✳</span>
                        <div>
                          <b>{item.title}</b>
                          <small>
                            {new Intl.DateTimeFormat("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "numeric",
                              minute: "2-digit",
                            }).format(new Date(item.completedAt))}
                          </small>
                        </div>
                        <strong>{item.scorePercent}%</strong>
                        <i>
                          {item.correctCount}/{item.total}
                        </i>
                      </article>
                    ))
                  ) : (
                    <div className="english-history-empty">
                      <b>Your first {config.subject} score will appear here.</b>
                      <span>Finish a chapter test to start tracking progress in your account.</span>
                    </div>
                  )}
                </div>
              </section>

              <footer className="english-footer">
                <span>© 2026 Odisha Prep</span>
                <span>{config.subject} practice for Odisha Police · OSSC · OSSSC</span>
              </footer>
            </>
          )}
        </div>
      </section>

      {confirmSubmit && pack && (
        <div
          className="english-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmSubmit(false);
          }}
        >
          <section className="english-modal" role="dialog" aria-modal="true" aria-labelledby="english-submit-title">
            <button className="english-modal-x" aria-label="Close" onClick={() => setConfirmSubmit(false)}>
              ×
            </button>
            <span className="english-modal-icon">✓</span>
            <div className="english-kicker">CHECK YOUR TEST</div>
            <h2 id="english-submit-title">Submit your answers?</h2>
            <p>
              You have answered <b>{Object.keys(answers).length}</b> of {totalQuestions} questions.
            </p>
            {Object.keys(answers).length < totalQuestions && (
              <div className="english-unanswered-note">
                {totalQuestions - Object.keys(answers).length} questions remain unanswered. You can submit now or return to the test.
              </div>
            )}
            <div className="english-modal-actions">
              <button className="english-secondary" onClick={() => setConfirmSubmit(false)}>
                Keep practicing
              </button>
              <button className="english-primary" disabled={working} onClick={() => void submitTest()}>
                {working ? "Checking…" : "Submit test"} <span>↗</span>
              </button>
            </div>
          </section>
        </div>
      )}

      <TimerSetupDialog
        open={timerChapter !== null}
        onClose={() => setTimerChapter(null)}
        onStart={(seconds) => {
          const chapter = timerChapter;
          setTimerChapter(null);
          if (chapter !== null) void startTest(chapter, seconds, false);
        }}
      />
    </main>
  );
}
