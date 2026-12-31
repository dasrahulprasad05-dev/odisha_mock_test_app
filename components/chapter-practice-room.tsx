"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmSubmitDialog from "@/components/confirm-submit-dialog";
import PreviewPaymentDialog from "@/components/preview-payment-dialog";
import SocialLinks from "@/components/social-links";
import StudyShell from "@/components/study-shell";
import TimerSetupDialog from "@/components/timer-setup-dialog";
import { useSession } from "@/components/use-session";

export type ChapterMeta = {
  chapterNo: number;
  chapter: string;
  total: number;
  status?: string;
};

type Option = { label: string; text: string };
type QuestionMedia = { url: string; altText: string };
type Question = {
  id: string;
  chapterNo: number;
  position: number;
  section?: string | null;
  prompt: string;
  focusWord: string | null;
  options: Option[];
  media?: QuestionMedia[];
};
type TestPack = {
  preview?: boolean;
  previewLimit?: number;
  totalQuestions?: number;
  attemptId: string;
  chapterNo: number;
  title: string;
  durationMinutes: number;
  secondsLeft: number;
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
  nav: "reasoning" | "english" | "math" | "odia" | "computer" | "gk" | "physics" | "computer-comm";
  subject:
    | "Reasoning"
    | "English"
    | "Math"
    | "Odia"
    | "Computer"
    | "GK"
    | "Physics"
    | "Computer (Communication Constable)";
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

function parsePassageSection(section?: string | null) {
  if (!section) return null;
  const nl = section.indexOf("\n");
  if (nl < 0) return null;
  const heading = section.slice(0, nl).trim();
  const body = section.slice(nl + 1).trim();
  if (!heading || !body) return null;
  return { key: heading, heading, body };
}

function isWordChar(ch: string | undefined) {
  return Boolean(ch && /[\p{L}\p{N}]/u.test(ch));
}

function promptWithFocus(prompt: string, focusWord: string | null) {
  if (!focusWord) return prompt;
  const trimmed = focusWord.trim();
  if (!trimmed) return prompt;
  const nl = prompt.indexOf("\n");
  const searchFrom = nl >= 0 ? nl + 1 : 0;
  const lowerPrompt = prompt.toLocaleLowerCase();
  const lowerTarget = trimmed.toLocaleLowerCase();
  const needStartBoundary = isWordChar(trimmed[0]);
  const needEndBoundary = isWordChar(trimmed[trimmed.length - 1]);

  let matchStart = -1;
  let cursor = searchFrom;
  while (cursor < lowerPrompt.length) {
    const idx = lowerPrompt.indexOf(lowerTarget, cursor);
    if (idx < 0) break;
    const beforeOk = !needStartBoundary || !isWordChar(prompt[idx - 1]);
    const afterOk = !needEndBoundary || !isWordChar(prompt[idx + trimmed.length]);
    if (beforeOk && afterOk) {
      matchStart = idx;
      break;
    }
    cursor = idx + 1;
  }

  if (matchStart < 0) {
    matchStart = lowerPrompt.indexOf(lowerTarget, searchFrom);
    if (matchStart < 0 && searchFrom > 0) {
      matchStart = lowerPrompt.indexOf(lowerTarget);
    }
  }
  if (matchStart < 0) return prompt;
  const end = matchStart + trimmed.length;
  return (
    <>
      {prompt.slice(0, matchStart)}
      <mark className="english-focus-word">{prompt.slice(matchStart, end)}</mark>
      {prompt.slice(end)}
    </>
  );
}

function clock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const catalogCache = new Map<string, ChapterMeta[]>();
const historyCache = new Map<string, { attempts: AttemptRow[]; inProgress: ActiveAttemptRow[] }>();

export default function ChapterPracticeRoom({ config }: { config: ChapterSubjectConfig }) {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [chapters, setChapters] = useState<ChapterMeta[]>([]);
  const [catalogKeyLoaded, setCatalogKeyLoaded] = useState("");
  const [pack, setPack] = useState<TestPack | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<AttemptRow[]>([]);
  const [inProgress, setInProgress] = useState<ActiveAttemptRow[]>([]);
  const [historyOwnerId, setHistoryOwnerId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [paymentPromptOpen, setPaymentPromptOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"hidden" | "all" | "wrong" | "empty">("hidden");
  const [search, setSearch] = useState("");
  const [timerChapter, setTimerChapter] = useState<number | null>(null);
  const [passageExpanded, setPassageExpanded] = useState(true);

  const autoSubmittedRef = useRef(false);
  const deepLinkedChapterRef = useRef(false);
  const answersRef = useRef<Record<string, string>>({});
  const pendingSavesRef = useRef<Map<string, number>>(new Map());

  const catalogCacheKey = `${config.subject}:${user?.role ?? "GUEST"}`;
  const historyCacheKey = user ? `${config.subject}:${user.id}` : "";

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

  const refreshHistory = useCallback(async () => {
    if (!user) {
      setHistory([]);
      setInProgress([]);
      return;
    }
    try {
      const response = await fetch(`/api/attempts/recent?subject=${encodeURIComponent(config.subject)}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] };
      const nextHistory = data.attempts ?? [];
      const nextInProgress = data.inProgress ?? [];
      historyCache.set(`${config.subject}:${user.id}`, {
        attempts: nextHistory,
        inProgress: nextInProgress,
      });
      setHistory(nextHistory);
      setInProgress(nextInProgress);
      setHistoryOwnerId(user.id);
    } catch {
      /* Ignore transient errors */
    }
  }, [config.subject, user]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${config.apiBase}/catalog`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`The ${config.subject} question library could not be loaded.`);
        const data = (await response.json()) as { chapters: ChapterMeta[] };
        catalogCache.set(catalogCacheKey, data.chapters);
        if (!cancelled) {
          setChapters(data.chapters);
          setCatalogKeyLoaded(catalogCacheKey);
        }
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
  }, [catalogCacheKey, config.apiBase, config.subject]);

  useEffect(() => {
    if (!user) return;
    const targetUserId = user.id;
    let cancelled = false;
    fetch(`/api/attempts/recent?subject=${encodeURIComponent(config.subject)}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] } | null) => {
        if (data) {
          historyCache.set(historyCacheKey, {
            attempts: data.attempts ?? [],
            inProgress: data.inProgress ?? [],
          });
        }
        if (!cancelled && data) {
          setHistory(data.attempts ?? []);
          setInProgress(data.inProgress ?? []);
          setHistoryOwnerId(targetUserId);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [config.subject, historyCacheKey, user]);

  const activeChapters = catalogKeyLoaded === catalogCacheKey ? chapters : (catalogCache.get(catalogCacheKey) ?? chapters);
  const isCatalogLoading = loading && activeChapters.length === 0;
  const activeHistory = user
    ? historyOwnerId === user.id
      ? history
      : (historyCache.get(historyCacheKey)?.attempts ?? [])
    : [];
  const activeInProgress = user
    ? historyOwnerId === user.id
      ? inProgress
      : (historyCache.get(historyCacheKey)?.inProgress ?? [])
    : [];

  const startTest = useCallback(
    async (chapterNo: number, durationSeconds = 13500, resume = false) => {
      setWorking(true);
      setNotice("");
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
      try {
        const params = new URLSearchParams({ chapter: String(chapterNo) });
        if (!resume) params.set("durationSeconds", String(durationSeconds));
        if (resume) params.set("resume", "1");
        const response = await fetch(`${config.apiBase}/questions?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await response.json()) as TestPack & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "This chapter could not be opened.");
        autoSubmittedRef.current = false;
        setPack(data);
        setResult(null);
        setAnswers(data.savedAnswers ?? {});
        setQuestionIndex(0);
        setSecondsLeft(data.secondsLeft ?? durationSeconds);
        setConfirmSubmit(false);
        setPaymentPromptOpen(false);
        setReviewFilter("hidden");
        const url = new URL(window.location.href);
        url.searchParams.set("chapter", String(chapterNo));
        window.history.replaceState(null, "", url);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          setNotice("Opening this chapter timed out on your connection. Please tap again.");
        } else {
          setNotice(error instanceof Error ? error.message : "This chapter could not be opened.");
        }
      } finally {
        window.clearTimeout(timeoutId);
        setWorking(false);
      }
    },
    [config.apiBase],
  );

  const submitTest = useCallback(async () => {
    if (!pack || result || working) return;
    if (pack.preview) {
      setConfirmSubmit(false);
      setPaymentPromptOpen(true);
      return;
    }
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
          chapterNo: pack.chapterNo,
          questionIds: pack.questions.map((question) => question.id),
          answers: answersRef.current,
        }),
      });
      const data = (await response.json()) as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Answers could not be checked.");
      setResult(data);
      setReviewFilter("hidden");
      void refreshHistory();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      autoSubmittedRef.current = false;
      if (error instanceof DOMException && error.name === "AbortError") {
        setNotice("Submitting took too long on your connection. Please tap Submit again.");
      } else {
        setNotice(error instanceof Error ? error.message : "Answers could not be checked.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setWorking(false);
    }
  }, [config.apiBase, pack, refreshHistory, result, working]);

  useEffect(() => {
    if (!pack || pack.preview || result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((previous) => (previous <= 1 ? 0 : previous - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pack, result]);

  useEffect(() => {
    if (!pack || pack.preview || result || secondsLeft > 0 || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void submitTest();
  }, [pack, result, secondsLeft, submitTest]);

  const hasFullAccess = Boolean(user && (user.role === "ADMIN" || user.pack.active));

  useEffect(() => {
    if (deepLinkedChapterRef.current || !sessionLoaded || pack || result || !activeChapters.length) return;
    const requested = Number(new URLSearchParams(window.location.search).get("chapter"));
    if (Number.isInteger(requested) && activeChapters.some((ch) => ch.chapterNo === requested)) {
      deepLinkedChapterRef.current = true;
      void Promise.resolve().then(() => startTest(requested, 13500, false));
    }
  }, [activeChapters, pack, result, sessionLoaded, startTest]);

  const selectOption = useCallback(
    (questionId: string, label: string) => {
      if (!pack || result) return;
      setAnswers((previous) => {
        const next = { ...previous, [questionId]: label };
        answersRef.current = next;
        return next;
      });
      if (pack.preview) {
        setSavingAnswer(false);
        return;
      }
      const prevTimer = pendingSavesRef.current.get(questionId);
      if (prevTimer) window.clearTimeout(prevTimer);
      setSavingAnswer(true);
      const timerId = window.setTimeout(() => {
        pendingSavesRef.current.delete(questionId);
        void fetch("/api/attempts/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attemptId: pack.attemptId, questionId, label }),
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

  const current = pack?.questions[questionIndex];
  const totalQuestions = pack?.questions.length ?? 0;
  const isPreview = Boolean(pack?.preview);
  const fullTotalQuestions = pack?.totalQuestions ?? totalQuestions;

  useEffect(() => {
    if (!pack || result || confirmSubmit || paymentPromptOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setQuestionIndex((value) => Math.max(0, value - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (isPreview && questionIndex >= totalQuestions - 1) {
          setPaymentPromptOpen(true);
        } else {
          setQuestionIndex((value) => Math.min(totalQuestions - 1, value + 1));
        }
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
  }, [confirmSubmit, current, isPreview, pack, paymentPromptOpen, questionIndex, result, selectOption, totalQuestions]);

  function handleChapterClick(chapterNo: number) {
    if (working) return;
    if (!sessionLoaded || !hasFullAccess) {
      void startTest(chapterNo, 13500, false);
      return;
    }
    setTimerChapter(chapterNo);
  }

  const visibleChapters = useMemo(
    () => activeChapters.filter((chapter) => !search || chapter.chapter.toLowerCase().includes(search.toLowerCase())),
    [activeChapters, search],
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
    setConfirmSubmit(false);
    setPaymentPromptOpen(false);
    setReviewFilter("hidden");
    setNotice("");
    const url = new URL(window.location.href);
    url.searchParams.delete("chapter");
    window.history.replaceState(null, "", url);
    void refreshHistory();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const odiaClass = config.isOdiaText ? "odia-text" : "";

  return (
    <StudyShell
      active={config.nav}
      breadcrumb={result ? `${config.subject} · Results` : pack ? `${config.subject} · Test` : config.subject}
      user={user}
      loaded={sessionLoaded}
      onSignOut={() => void signOut()}
      noteTitle={config.sidebarNoteTitle}
      noteBody={config.sidebarNoteBody}
      noteHref="#chapters"
      noteLabel="Choose a chapter ↗"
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
            <b>Free 5-question preview open · Sign in to unlock all {config.totalBadgeCount} MCQs</b>
            <span>
              Click any chapter below to answer the first 5 questions. From the 6th question onwards and to submit tests,{" "}
              <Link href="/login">Sign in</Link> or <Link href="/register">Register</Link> and complete ₹99 payment.
            </span>
          </div>
        </div>
      )}

      {sessionLoaded && user?.role === "STUDENT" && !user.pack.active && !pack && (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>Free 5-question preview enabled · Unlock all questions from Q6+</b>
            <span>
              Try answering the first 5 questions of any chapter test right away. From the 6th question onwards (and Paper 1 &amp; Paper 2), proceed to the{" "}
              <Link href="/payment">Payment page</Link> to unlock all mock tests.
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
            ← Back to {config.subject} chapters
          </button>
          <div className="result-hero">
            <div>
              <div className="kicker">TEST COMPLETE · {pack.title}</div>
              <h1>Review your {config.subject} practice</h1>
              <p>Your answers are saved in your account. Green marks the right answer; red shows a wrong pick.</p>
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
              <small>Accuracy</small>
              <b>{result.answeredCount ? Math.round((result.correctCount / result.answeredCount) * 100) : 0}%</b>
              <span>
                <Link href="/dashboard">Open Dashboard ↗</Link>
              </span>
            </article>
          </div>

          <div className="section-head">
            <div>
              <div className="kicker">ANSWER REVIEW</div>
              <h2>Question-by-question solutions</h2>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setTimerChapter(pack.chapterNo)}>
              Try chapter again ↻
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
              const passage = parsePassageSection(question.section);
              const prevSection = idx > 0 ? visibleReview[idx - 1]?.section : null;
              const isNewPassageGroup = Boolean(passage && question.section !== prevSection);
              return (
                <div key={question.id} className="review-item-group">
                  {passage && isNewPassageGroup && (
                    <details className={`review-passage-card ${odiaClass}`} open>
                      <summary>
                        <span className="passage-badge">{question.media?.length ? "DATA SET" : "PASSAGE"}</span>
                        <strong>{passage.heading}</strong>
                      </summary>
                      <p>{passage.body}</p>
                      {question.media?.map((asset) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={asset.url}
                          src={asset.url}
                          alt={asset.altText}
                          loading="lazy"
                          className="passage-figure"
                        />
                      ))}
                    </details>
                  )}
                  <article
                    className={`review-card ${odiaClass} ${question.correct ? "is-correct" : question.selected ? "is-wrong" : "is-empty"}`}
                  >
                    <div className="review-card-top">
                      <span>QUESTION {String(question.position).padStart(3, "0")}</span>
                      {passage && !isNewPassageGroup && (
                        <span className="review-passage-pill">{passage.heading}</span>
                      )}
                      <b className={question.correct ? "tag-good" : question.selected ? "tag-bad" : ""}>
                        {question.correct ? "Correct" : question.selected ? "Incorrect" : "Unanswered"}
                      </b>
                    </div>
                    <h3>{promptWithFocus(question.prompt, question.focusWord)}</h3>
                    {!passage && question.media && question.media.length > 0 && (
                      <div className="question-media">
                        {question.media.map((asset) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={asset.url}
                            src={asset.url}
                            alt={asset.altText}
                            loading="lazy"
                            className="question-figure"
                          />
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
                        <span>{config.clueHeading}</span>
                        <p>{question.clue}</p>
                      </div>
                    )}
                  </article>
                </div>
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
            Return to {config.subject} chapters ↗
          </button>
        </section>
      ) : pack && current ? (
        <section>
          <div className="test-header">
            <div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => (isPreview ? exitTest() : setConfirmSubmit(true))}
              >
                {isPreview ? "← Exit preview" : "← Exit test"}
              </button>
              <h1>{pack.title}</h1>
              <div className="test-submeta">
                {isPreview ? (
                  <>
                    <span>
                      Free preview: Q1–Q{totalQuestions} of {fullTotalQuestions}
                    </span>
                    <span>·</span>
                    <span className="save-badge">Submit &amp; Q6+ locked until payment</span>
                  </>
                ) : (
                  <>
                    <span>{totalQuestions} questions</span>
                    <span>·</span>
                    <span>{Math.ceil(pack.durationMinutes)} min</span>
                    <span className="save-badge">{savingAnswer ? "Saving…" : "Saved ✓"}</span>
                  </>
                )}
              </div>
            </div>
            {isPreview ? (
              <div className="timer-box">
                <small>FREE PREVIEW</small>
                <b>
                  {totalQuestions} / {fullTotalQuestions} Qs
                </b>
              </div>
            ) : (
              <div className={`timer-box ${secondsLeft < 300 ? "is-low" : ""}`}>
                <small>TIME LEFT</small>
                <b>{clock(secondsLeft)}</b>
              </div>
            )}
          </div>

          <div className="time-bar">
            <i
              style={{
                width: `${
                  isPreview
                    ? Math.min(100, ((questionIndex + 1) / Math.max(1, totalQuestions)) * 100)
                    : Math.max(0, (secondsLeft / (pack.durationMinutes * 60)) * 100)
                }%`,
              }}
            />
          </div>

          <div className="test-grid">
            <div className="question-column">
              {(() => {
                const passage = parsePassageSection(current.section);
                if (!passage || !pack) return null;
                let firstPos = current.position;
                let lastPos = current.position;
                for (let idx = questionIndex - 1; idx >= 0; idx -= 1) {
                  if (pack.questions[idx]?.section !== current.section) break;
                  firstPos = pack.questions[idx].position;
                }
                for (let idx = questionIndex + 1; idx < pack.questions.length; idx += 1) {
                  if (pack.questions[idx]?.section !== current.section) break;
                  lastPos = pack.questions[idx].position;
                }
                const hasMedia = Boolean(current.media?.length);
                return (
                  <section key={passage.key} className={`passage-card ${odiaClass}`} aria-label={passage.heading}>
                    <div className="passage-head">
                      <div className="passage-title-group">
                        <span className="passage-badge">{hasMedia ? "DATA SET" : "PASSAGE"}</span>
                        <strong>{passage.heading}</strong>
                        <span className="passage-range">
                          Q{firstPos}–Q{lastPos}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm passage-toggle"
                        aria-expanded={passageExpanded}
                        onClick={() => setPassageExpanded((prev) => !prev)}
                      >
                        {passageExpanded ? (hasMedia ? "Hide data" : "Hide passage") : hasMedia ? "Show data" : "Show passage"}
                      </button>
                    </div>
                    {passageExpanded && (
                      <>
                        {passage.body && <div className={hasMedia ? "passage-directions" : "passage-body"}>{passage.body}</div>}
                        {current.media?.map((asset) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={asset.url}
                            src={asset.url}
                            alt={asset.altText}
                            loading="eager"
                            fetchPriority="high"
                            className="passage-figure"
                          />
                        ))}
                      </>
                    )}
                  </section>
                );
              })()}
              <article key={current.id} className={`question-card ${odiaClass}`}>
              <div className="question-card-meta">
                <span>
                  QUESTION {String(questionIndex + 1).padStart(3, "0")} OF {isPreview ? `${fullTotalQuestions} (PREVIEW 1–${totalQuestions})` : totalQuestions}
                </span>
                <span>{answers[current.id] ? "ANSWER SELECTED" : "NOT ANSWERED"}</span>
              </div>
              <h2 className="question-prompt">{promptWithFocus(current.prompt, current.focusWord)}</h2>
              {!parsePassageSection(current.section) && current.media && current.media.length > 0 && (
                <div className="question-media">
                  {current.media.map((asset) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={asset.url}
                      src={asset.url}
                      alt={asset.altText}
                      loading="eager"
                      fetchPriority="high"
                      className="question-figure"
                    />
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
              {isPreview && questionIndex === totalQuestions - 1 && (
                <div className="app-notice preview-lock-strip" role="status">
                  <span>
                    🔒 End of 5-question preview. Q{totalQuestions + 1}–Q{fullTotalQuestions} and test submission are locked until payment.
                  </span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setPaymentPromptOpen(true)}>
                    Unlock Q6+ 🔒
                  </button>
                </div>
              )}
              <div className="question-footer">
                <span className="kbd-hint">Keys: A–D to answer · ← / → to navigate</span>
                <div className="question-footer-nav">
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
                        ? isPreview
                          ? setPaymentPromptOpen(true)
                          : setConfirmSubmit(true)
                        : setQuestionIndex((value) => Math.min(totalQuestions - 1, value + 1))
                    }
                  >
                    {questionIndex === totalQuestions - 1
                      ? isPreview
                        ? `Question ${totalQuestions + 1} 🔒`
                        : "Finish test"
                      : "Next question →"}
                  </button>
                </div>
              </div>
              </article>
            </div>

            <aside className="palette-card">
              <div className="palette-head">
                <b>{isPreview ? "Preview map" : "Question map"}</b>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => (isPreview ? setPaymentPromptOpen(true) : setConfirmSubmit(true))}
                >
                  {isPreview ? "Unlock full 🔒" : "Submit"}
                </button>
              </div>
              <div className="palette-legend">
                <span>
                  <i className="dot-ans" /> Answered
                </span>
                <span>
                  <i /> Unanswered
                </span>
              </div>
              <div className="palette-grid">
                {pack.questions.map((question, index) => (
                  <button
                    key={question.id}
                    className={`palette-btn ${questionIndex === index ? "is-current" : ""} ${answers[question.id] ? "is-answered" : ""}`}
                    onClick={() => setQuestionIndex(index)}
                    aria-label={`Go to question ${index + 1}`}
                  >
                    {index + 1}
                  </button>
                ))}
                {isPreview &&
                  Array.from({ length: Math.min(10, Math.max(0, fullTotalQuestions - totalQuestions)) }, (_, idx) => {
                    const lockedNo = totalQuestions + idx + 1;
                    return (
                      <button
                        key={lockedNo}
                        type="button"
                        className="palette-btn is-locked"
                        onClick={() => setPaymentPromptOpen(true)}
                        aria-label={`Question ${lockedNo} locked — proceed to payment`}
                        title="Proceed to payment to unlock remaining questions"
                      >
                        🔒
                      </button>
                    );
                  })}
              </div>
              <div className="palette-stats">
                <div>
                  <small>Answered</small>
                  <b>{Object.keys(answers).length}</b>
                </div>
                <div>
                  <small>{isPreview ? "Preview" : "Remaining"}</small>
                  <b>{isPreview ? totalQuestions : totalQuestions - Object.keys(answers).length}</b>
                </div>
                <div>
                  <small>Total</small>
                  <b>{fullTotalQuestions}</b>
                </div>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => (isPreview ? setPaymentPromptOpen(true) : setConfirmSubmit(true))}
                style={{ width: "100%" }}
              >
                {isPreview ? "Proceed to Payment 🔒" : "Submit test ↗"}
              </button>
            </aside>
          </div>
        </section>
      ) : (
        <>
          <section className="hero-card">
            <div>
              <div className="kicker">ODISHA POLICE · OSSC · OSSSC</div>
              <h1>
                {config.heroTitleTop} <em>{config.heroTitleEm}</em>
              </h1>
              <p>{config.heroSubtitle}</p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#chapters">
                  Browse chapters ↓
                </a>
              </div>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="hero-badge-card">
                <small>{config.bookLabel}</small>
                <b>{config.bookIcon}</b>
                <span>{config.bookTagline}</span>
              </div>
              <div className="hero-floating-pill">{config.totalBadgeCount} MCQs</div>
            </div>
          </section>

          <div className="app-banner is-success">
            <div className="app-banner-copy">
              <b>{config.bannerTitle}</b>
              <span>{config.bannerSubtitle}</span>
            </div>
          </div>

          {activeInProgress.length > 0 && activeInProgress[0].chapterNo !== null && (
            <div className="app-banner">
              <div className="app-banner-copy">
                <b>In-progress test available</b>
                <span>
                  {activeInProgress[0].title} · {activeInProgress[0].answeredCount} answered · {Math.ceil(activeInProgress[0].secondsLeft / 60)} min left
                </span>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void startTest(activeInProgress[0].chapterNo!, activeInProgress[0].secondsLeft, true)}
              >
                Resume test ↗
              </button>
            </div>
          )}

          <section id="chapters">
            <div className="section-head">
              <div>
                <div className="kicker">CHAPTER-WISE PRACTICE</div>
                <h2>{config.libraryTitle}</h2>
                <p>{config.librarySubtitle}</p>
              </div>
              <label className="search-input-wrap">
                <span>⌕</span>
                <input
                  aria-label="Search chapters"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search chapters…"
                />
              </label>
            </div>

            {isCatalogLoading ? (
              <div className="panel-card empty-box">Loading {config.subject} chapters…</div>
            ) : visibleChapters.length ? (
              <div className="card-grid cols-2">
                {visibleChapters.map((chapter, index) => (
                  <article
                    key={chapter.chapterNo}
                    className="chapter-tile"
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
                    <div className="chapter-tile-top">
                      <span className={`chapter-badge ${index % 3 === 1 ? "tone-1" : index % 3 === 2 ? "tone-2" : ""}`}>
                        {config.chapterBadges[chapter.chapterNo] ?? String(chapter.chapterNo)}
                      </span>
                      <span className="chapter-tag">
                        CH {String(chapter.chapterNo).padStart(2, "0")} · {chapter.total} Qs
                        {chapter.status === "DRAFT" ? " · DRAFT" : ""}
                      </span>
                    </div>
                    <h3>{chapter.chapter}</h3>
                    <p>{config.chapterDescriptions[chapter.chapterNo] ?? ""}</p>
                    <div className="chapter-tile-foot">
                      <span>{hasFullAccess ? "◷ Custom timer · Autosave" : "✦ First 5 Qs free · Q6+ locked 🔒"}</span>
                      <span className="chapter-tile-cta">
                        {working ? "Opening…" : hasFullAccess ? "Start test ↗" : "Preview 5 Qs ↗"}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="panel-card empty-box">
                {chapters.length
                  ? "No chapters match your search."
                  : `No ${config.subject} chapters are published yet. Administrators can publish them in Admin.`}
              </div>
            )}
          </section>

          <section>
            <div className="section-head">
              <div>
                <div className="kicker">YOUR RECENT ATTEMPTS</div>
                <h2>Keep your progress in view</h2>
                <p>{user ? "Saved attempts in your Exam Odia account." : "Sign in to save your attempt history."}</p>
              </div>
            </div>
            <div className="history-panel">
              {activeHistory.length ? (
                activeHistory.slice(0, 6).map((item) => (
                  <article className="history-row" key={item.id}>
                    <span className="history-icon">✳</span>
                    <div className="history-info">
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
                    <div className="history-score">
                      <strong>{item.scorePercent}%</strong>
                      <span>
                        {item.correctCount}/{item.total}
                      </span>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty-box">Your first {config.subject} score will appear here once you complete a test.</div>
              )}
            </div>
          </section>

          <footer className="app-footer">
            <span>© 2027 Exam Odia · {config.subject}</span>
            <SocialLinks compact />
          </footer>
        </>
      )}

      <ConfirmSubmitDialog
        open={confirmSubmit && Boolean(pack) && !isPreview}
        answered={Object.keys(answers).length}
        total={totalQuestions}
        working={working}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={() => void submitTest()}
      />

      <PreviewPaymentDialog
        open={paymentPromptOpen && Boolean(pack) && isPreview}
        chapterTitle={pack?.title ?? config.subject}
        answered={Object.keys(answers).length}
        previewLimit={totalQuestions}
        fullTotal={fullTotalQuestions}
        isSignedIn={Boolean(user)}
        onClose={() => setPaymentPromptOpen(false)}
      />

      <TimerSetupDialog
        open={timerChapter !== null}
        onClose={() => setTimerChapter(null)}
        onStart={(seconds) => {
          const chapter = timerChapter;
          setTimerChapter(null);
          if (chapter !== null) void startTest(chapter, seconds, false);
        }}
      />
    </StudyShell>
  );
}
