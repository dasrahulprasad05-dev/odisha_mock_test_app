"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SitePreferences from "@/components/site-preferences";
import TimerSetupDialog from "@/components/timer-setup-dialog";

type Mode = "chapter" | "full" | "expected";
type Chapter = { chapterNo: number; chapter: string; total: number; bookQuestionsImported: number; originalQuestionsAdded: number };
type Option = { label: string; text: string };
type Media = { url: string; altText: string };
type Question = { id: string; chapterNo: number; position: number; prompt: string; source: "book" | "original"; options: Option[]; media: Media[] };
type TestPack = { mode: Mode; chapterNo?: number; title: string; durationMinutes: number; questions: Question[] };
type ReviewItem = Question & { selected: string | null; correct: boolean; correctAnswer: string | null; explanation: string | null };
type Result = { total: number; answeredCount: number; correctCount: number; incorrectCount: number; unansweredCount: number; scorePercent: number; review: ReviewItem[] };
type SavedAttempt = { id: string; title: string; mode: Mode; scorePercent: number; correctCount: number; total: number; completedAt: string };
type ResultFilter = "all" | "incorrect" | "unanswered";

const HISTORY_KEY = "odisha-prep-reasoning-attempts-v1";
const TABS: Array<{ id: Mode; label: string }> = [
  { id: "chapter", label: "Chapter-wise" },
  { id: "full", label: "Full-length" },
  { id: "expected", label: "Most expected" },
];
const iconFor = (index: number) => ["◉", "⌁", "◇", "▧", "⌖", "⊙", "▦", "✳"][index % 8];
const modeTitle: Record<Mode, string> = { chapter: "Chapter-wise", full: "Full-length", expected: "Most expected" };

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function ReasoningPage() {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeTab, setActiveTab] = useState<Mode>("chapter");
  const [query, setQuery] = useState("");
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [testPack, setTestPack] = useState<TestPack | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<SavedAttempt[]>([]);
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [today, setToday] = useState("");
  const [saved, setSaved] = useState(false);
  const [pendingTimer, setPendingTimer] = useState<{ mode: Mode; chapterNo?: number } | null>(null);

  useEffect(() => {
    setToday(new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date()));
    try {
      const stored = localStorage.getItem(HISTORY_KEY);
      if (stored) setHistory(JSON.parse(stored) as SavedAttempt[]);
    } catch { /* Ignore an unavailable or invalid local preview history. */ }
    fetch("/api/reasoning/catalog", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The reasoning library could not be loaded.");
        const data = await response.json() as { chapters: Chapter[] };
        setChapters(data.chapters);
      })
      .catch(() => setNotice("The question bank could not be loaded. Check that the local import is present."))
      .finally(() => setLoading(false));
  }, []);

  const visibleChapters = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return chapters.filter((item) => !normalized || item.chapter.toLowerCase().includes(normalized) || String(item.chapterNo).includes(normalized));
  }, [chapters, query]);

  const average = history.length ? Math.round(history.reduce((sum, item) => sum + item.scorePercent, 0) / history.length) : 0;
  const latest = history.slice(0, 4);
  const current = testPack?.questions[activeQuestion];
  const currentSelection = current ? answers[current.id] : undefined;
  const timePercent = testPack ? Math.max(0, (secondsLeft / (testPack.durationMinutes * 60)) * 100) : 100;
  const allQuestions = testPack?.questions ?? [];

  const startTest = useCallback(async (mode: Mode, chapterNo?: number, durationSeconds?: number) => {
    setWorking(true);
    setNotice("");
    try {
      const params = new URLSearchParams({ mode });
      if (chapterNo) params.set("chapter", String(chapterNo));
      const response = await fetch(`/api/reasoning/questions?${params.toString()}`, { cache: "no-store" });
      const data = await response.json() as TestPack & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "The test could not be opened.");
      const adjusted = { ...data, durationMinutes: durationSeconds ? durationSeconds / 60 : data.durationMinutes };
      setTestPack(adjusted);
      setAnswers({});
      setMarked([]);
      setActiveQuestion(0);
      setSecondsLeft(durationSeconds ?? data.durationMinutes * 60);
      setResult(null);
      setConfirmSubmit(false);
      setSaved(false);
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
          mode: testPack.mode,
          chapterNo: testPack.chapterNo,
          questionIds: testPack.questions.map((question) => question.id),
          answers,
        }),
      });
      const data = await response.json() as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Your answers could not be checked.");
      setResult(data);
      const attempt: SavedAttempt = {
        id: `${Date.now()}`,
        title: testPack.title,
        mode: testPack.mode,
        scorePercent: data.scorePercent,
        correctCount: data.correctCount,
        total: data.total,
        completedAt: new Date().toISOString(),
      };
      setHistory((previous) => {
        const next = [attempt, ...previous].slice(0, 30);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* The current result is still available. */ }
        return next;
      });
      setSaved(true);
      setResultFilter("all");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your answers could not be checked.");
    } finally {
      setWorking(false);
    }
  }, [answers, result, testPack, working]);

  useEffect(() => {
    if (!testPack || result) return;
    const timer = window.setInterval(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [testPack, result]);

  useEffect(() => {
    if (testPack && !result && secondsLeft === 0) void submitTest();
  }, [result, secondsLeft, submitTest, testPack]);

  function chooseAnswer(label: string) {
    if (!current || result) return;
    setAnswers((previous) => ({ ...previous, [current.id]: label }));
  }

  function toggleReview() {
    if (!current) return;
    setMarked((previous) => previous.includes(current.id) ? previous.filter((id) => id !== current.id) : [...previous, current.id]);
  }

  function exitTest() {
    setTestPack(null);
    setResult(null);
    setConfirmSubmit(false);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearHistory() {
    setHistory([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* Local preview storage may be unavailable. */ }
  }

  const filteredReview = useMemo(() => {
    if (!result) return [];
    if (resultFilter === "incorrect") return result.review.filter((item) => item.selected && !item.correct);
    if (resultFilter === "unanswered") return result.review.filter((item) => !item.selected);
    return result.review;
  }, [result, resultFilter]);

  return (
    <main className="reasoning-shell">
      <aside className="reasoning-sidebar">
        <a href="/reasoning" className="brand-lockup" aria-label="Odisha Prep reasoning home">
          <span className="brand-orbit">o</span><span className="brand-name">odisha<span>prep</span><small>STUDY WITH PURPOSE</small></span>
        </a>
        <div className="sidebar-caption">STUDY SPACE</div>
        <nav className="reasoning-nav" aria-label="Reasoning section">
          <a className="reasoning-nav-item" href="/"><span>⌂</span>Overview</a>
          <a className="reasoning-nav-item selected" href="/reasoning"><span>▦</span>Reasoning</a>
          <a className="reasoning-nav-item" href="/english"><span>Ab</span>English</a>
          <a className="reasoning-nav-item" href="/odia"><span>ଓ</span>Odia</a>
          <a className="reasoning-nav-item" href="/math"><span>∑</span>Math</a>
          <a className="reasoning-nav-item" href="/support"><span>✉</span>Support</a>
          <a className="reasoning-nav-item" href="/login"><span>↪</span>Sign in</a>
          <a className="reasoning-nav-item" href="/register"><span>＋</span>Register</a>
          <button className="reasoning-nav-item" onClick={() => document.getElementById("progress")?.scrollIntoView({ behavior: "smooth" })}><span>◔</span>My progress</button>
          <button className="reasoning-nav-item" onClick={() => setNotice("Progress is saved in this browser preview. Sign in will be added with the account system.")}><span>♧</span>Access &amp; help</button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note-mark">✳</div>
          <strong>Small steps<br />make strong scores.</strong>
          <p>Pick a chapter and get one focused practice session done today.</p>
          <button onClick={() => document.getElementById("chapter-library")?.scrollIntoView({ behavior: "smooth" })}>Browse chapters <span>↗</span></button>
          <div className="preview-user"><span className="preview-avatar">S</span><span><b>Student preview</b><small>Local practice mode</small></span><i>···</i></div>
        </div>
      </aside>

      <section className="reasoning-main">
        <header className="reasoning-topbar">
          <div className="breadcrumb">Your study space <span>/</span> <b>{result ? "Results" : testPack ? "Mock test" : "Reasoning"}</b></div>
          <div className="topbar-right"><span className="preview-pill"><i /> PREVIEW</span><button onClick={() => setNotice("This reasoning section is running in a local preview.")}>Need help? <span>↗</span></button><SitePreferences /><span className="top-initial">S</span></div>
        </header>

        <div className="reasoning-content">
          {notice && <div className="reasoning-notice" role="status">{notice}<button aria-label="Dismiss notice" onClick={() => setNotice("")}>×</button></div>}

          {result && testPack ? (
            <section className="result-screen">
              <button className="back-link" onClick={exitTest}>← Back to reasoning</button>
              <div className="result-hero">
                <div><div className="eyebrow"><span /> TEST COMPLETE · {testPack.title.toUpperCase()}</div><h1>Every answer is<br /><em>a step forward.</em></h1><p>Your results are ready. Review the answers to spot what to practice next.</p></div>
                <div className="score-ring" style={{ "--score": `${result.scorePercent * 3.6}deg` } as React.CSSProperties}><div><b>{result.scorePercent}<small>%</small></b><span>YOUR SCORE</span></div></div>
              </div>
              <div className="result-stats">
                <article><span className="result-stat-icon green">✓</span><small>Correct</small><b>{result.correctCount}<i>/{result.total}</i></b></article>
                <article><span className="result-stat-icon rose">×</span><small>Incorrect</small><b>{result.incorrectCount}<i> answered</i></b></article>
                <article><span className="result-stat-icon gray">–</span><small>Unanswered</small><b>{result.unansweredCount}<i> questions</i></b></article>
                <article><span className="result-stat-icon violet">◷</span><small>Progress saved</small><b>{saved ? "This device" : "Not saved"}<i> locally</i></b></article>
              </div>
              <div className="review-header"><div><div className="eyebrow"><span /> ANSWER REVIEW</div><h2>Learn from this attempt</h2></div><button className="outline-action" onClick={() => testPack.mode === "chapter" ? setPendingTimer({ mode: "chapter", chapterNo: testPack.chapterNo }) : void startTest(testPack.mode, testPack.chapterNo)}>Try this test again <span>↻</span></button></div>
              <div className="review-filters" role="group" aria-label="Filter answer review">
                {(["all", "incorrect", "unanswered"] as ResultFilter[]).map((filter) => <button key={filter} className={resultFilter === filter ? "active" : ""} onClick={() => setResultFilter(filter)}>{filter === "all" ? `All ${result.total}` : filter === "incorrect" ? `Incorrect ${result.incorrectCount}` : `Unanswered ${result.unansweredCount}`}</button>)}
              </div>
              <div className="review-list">
                {filteredReview.map((question) => <article className={`review-card ${question.correct ? "review-correct" : question.selected ? "review-wrong" : "review-empty"}`} key={question.id}>
                  <div className="review-topline"><span>QUESTION {String(question.position).padStart(2, "0")} · {chapters.find((chapter) => chapter.chapterNo === question.chapterNo)?.chapter}</span><b>{question.correct ? "Correct" : question.selected ? "Review this" : "Not answered"}</b></div>
                  <p>{question.prompt}</p>
                  {question.media.length > 0 && <div className="review-figure"><img src={question.media[0].url} alt={question.media[0].altText} /></div>}
                  <div className="review-options">{question.options.map((option) => <div className={`review-option ${option.label === question.correctAnswer ? "right-answer" : ""} ${option.label === question.selected && !question.correct ? "your-answer" : ""}`} key={option.label}><b>{option.label}</b><span>{option.text}</span>{option.label === question.correctAnswer && <i>Correct answer</i>}{option.label === question.selected && !question.correct && <i>Your answer</i>}</div>)}</div>
                  {question.explanation && <div className="explanation"><b>Explanation</b><p>{question.explanation}</p></div>}
                </article>)}
                {!filteredReview.length && <div className="empty-review">Nothing in this group. Nice work keeping it clear.</div>}
              </div>
              <div className="result-footer-action"><button className="primary-button" onClick={exitTest}>Return to chapter library <span>↗</span></button><button className="text-action" onClick={() => { clearHistory(); setNotice("Local preview history cleared."); }}>Clear local history</button></div>
            </section>
          ) : testPack && current ? (
            <section className="test-screen">
              <div className="test-head"><div><button className="back-link" onClick={() => setConfirmSubmit(true)}>← Exit test</button><div className="test-title-line"><h1>{testPack.title}</h1><span className="test-preview-tag">PRACTICE PREVIEW</span></div><p>{testPack.questions.length} questions <span>·</span> {testPack.durationMinutes} minutes <span>·</span> Reasoning</p></div><div className={`timer-card ${secondsLeft < 300 ? "low-time" : ""}`}><small>TIME LEFT</small><b>◷ &nbsp;{formatTime(secondsLeft)}</b></div></div>
              <div className="timer-progress"><i style={{ width: `${timePercent}%` }} /></div>
              <div className="test-workspace">
                <div className="question-panel">
                  <div className="question-kicker"><span>QUESTION {String(activeQuestion + 1).padStart(2, "0")}</span><span>{current.source === "book" ? "SOURCE BOOK" : "ORIGINAL PRACTICE"}</span></div>
                  <div className={`question-content ${current.media.length ? "with-figure" : ""}`}>
                    <div className="question-copy"><h2>{current.prompt}</h2><div className="answer-list">
                      {current.options.map((option) => <button key={option.label} onClick={() => chooseAnswer(option.label)} className={`answer-option ${currentSelection === option.label ? "chosen" : ""}`} aria-pressed={currentSelection === option.label}><span>{option.label}</span><b>{option.text}</b><i>{currentSelection === option.label ? "✓" : ""}</i></button>)}
                    </div></div>
                    {current.media.length > 0 && <div className="question-figure"><div className="figure-label"><span>VISUAL QUESTION</span><span>FIGURE &amp; CHOICES</span></div><img src={current.media[0].url} alt={current.media[0].altText} /></div>}
                  </div>
                  <div className="question-actions"><button className={`mark-review ${marked.includes(current.id) ? "marked" : ""}`} onClick={toggleReview}><span>⚑</span> {marked.includes(current.id) ? "Marked for review" : "Mark for review"}</button><span>{Object.keys(answers).length} of {testPack.questions.length} answered</span><div><button className="outline-action" disabled={activeQuestion === 0} onClick={() => setActiveQuestion((index) => Math.max(0, index - 1))}>← Previous</button><button className="primary-button" onClick={() => activeQuestion === testPack.questions.length - 1 ? setConfirmSubmit(true) : setActiveQuestion((index) => Math.min(testPack.questions.length - 1, index + 1))}>{activeQuestion === testPack.questions.length - 1 ? "Finish test" : "Next question"} <span>→</span></button></div></div>
                </div>
                <aside className="question-map"><div className="map-heading"><div><b>Question map</b><small>Jump to any question</small></div><button onClick={() => setConfirmSubmit(true)}>Submit</button></div><div className="map-legend"><span><i className="legend-answered" /> Answered</span><span><i className="legend-marked" /> Review</span></div><div className="question-grid">{testPack.questions.map((question, index) => <button key={question.id} onClick={() => setActiveQuestion(index)} className={`${activeQuestion === index ? "current" : ""} ${answers[question.id] ? "answered" : ""} ${marked.includes(question.id) ? "for-review" : ""}`} aria-label={`Go to question ${index + 1}`}>{index + 1}</button>)}</div><div className="map-summary"><div><span>Answered</span><b>{Object.keys(answers).length}</b></div><div><span>For review</span><b>{marked.length}</b></div><div><span>Remaining</span><b>{testPack.questions.length - Object.keys(answers).length}</b></div></div><button className="map-submit" onClick={() => setConfirmSubmit(true)}>Submit test <span>↗</span></button></aside>
              </div>
            </section>
          ) : (
            <>
              <section className="reasoning-welcome">
                <div className="welcome-copy"><div className="eyebrow"><span /> {today ? today.toUpperCase() : "YOUR PRACTICE SPACE"} <i>·</i> REASONING</div><h1>Think clearly.<br />Practice <em>confidently.</em></h1><p>A focused reasoning room for Odisha Police, OSSC and OSSSC preparation. Choose a chapter or take a mixed mock at your own pace.</p><div className="welcome-actions"><button className="primary-button" onClick={() => document.getElementById("chapter-library")?.scrollIntoView({ behavior: "smooth" })}>Explore chapters <span>↓</span></button><span className="welcome-note"><i>✦</i> Practice saved on this device</span></div></div>
                <div className="welcome-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-card"><div className="art-card-top"><span>REASONING</span><span>01 — 28</span></div><div className="puzzle-grid"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><div className="art-card-line"><span /><span /><span /></div><div className="art-sparkle">✳</div></div><span className="art-floating art-floating-a">01</span><span className="art-floating art-floating-b">∴</span></div>
              </section>
              <div className="bank-review-banner"><span>i</span><div><b>Question bank preview</b><small>Some extracted text and newly added questions still need review before these tests are published.</small></div><span className="draft-status">DRAFT REVIEW</span></div>
              <section className="snapshot-grid" aria-label="Reasoning practice snapshot">
                <article><div className="snapshot-head"><span>Tests completed</span><i className="snapshot-icon mint">✓</i></div><b>{history.length}<small> {history.length === 1 ? "test" : "tests"}</small></b><p>{history.length ? "Keep building your practice habit" : "Your first session is ready"}</p></article>
                <article><div className="snapshot-head"><span>Average score</span><i className="snapshot-icon lilac">↗</i></div><b>{history.length ? average : "—"}<small>{history.length ? "%" : ""}</small></b><p>{history.length ? `Across ${history.length} recent ${history.length === 1 ? "attempt" : "attempts"}` : "Complete a mock to see your score"}</p></article>
                <article><div className="snapshot-head"><span>Question library</span><i className="snapshot-icon peach">✳</i></div><b>{chapters.length ? "2,800" : "—"}<small> questions</small></b><p>Across {chapters.length || 28} reasoning chapters</p></article>
              </section>
              <section className="mock-options" aria-label="Reasoning mock test types">
                <div className="section-title-row"><div><div className="eyebrow"><span /> PICK YOUR PRACTICE</div><h2>One skill at a time,<br className="mobile-only" /> or mix it up.</h2></div><span className="section-aside">Three ways to build your reasoning skills</span></div>
                <div className="mode-grid">
                  <button className={`mode-card mode-chapter ${activeTab === "chapter" ? "mode-active" : ""}`} onClick={() => { setActiveTab("chapter"); document.getElementById("chapter-library")?.scrollIntoView({ behavior: "smooth" }); }}><span className="mode-icon">▦</span><span className="mode-number">01 / FOCUS</span><b>Chapter-wise</b><small>Build one topic at a time</small><span className="mode-bottom"><i>28 chapter tests</i><strong>↗</strong></span></button>
                  <button className={`mode-card mode-full ${activeTab === "full" ? "mode-active" : ""}`} onClick={() => setActiveTab("full")}><span className="mode-icon">⌁</span><span className="mode-number">02 / EXAM MODE</span><b>Full-length</b><small>100 questions, mixed across topics</small><span className="mode-bottom"><i>75 minute mock</i><strong>↗</strong></span></button>
                  <button className={`mode-card mode-expected ${activeTab === "expected" ? "mode-active" : ""}`} onClick={() => setActiveTab("expected")}><span className="mode-icon">✳</span><span className="mode-number">03 / HIGH-YIELD</span><b>Most expected</b><small>Balanced practice from every chapter</small><span className="mode-bottom"><i>56 questions · 2 per topic</i><strong>↗</strong></span></button>
                </div>
              </section>

              {activeTab === "chapter" ? <section id="chapter-library" className="chapter-section"><div className="library-heading"><div><div className="eyebrow"><span /> CHAPTER LIBRARY</div><h2>Choose a topic to practice</h2><p>Each chapter test has up to 100 questions with instant answer review.</p></div><label className="search-field"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a chapter" aria-label="Find a chapter" /><kbd>/</kbd></label></div>
                {loading ? <div className="loading-state"><span className="loading-spinner" />Preparing the reasoning library…</div> : <div className="chapter-grid">{visibleChapters.map((chapter, index) => <article className={`chapter-card ${working ? "chapter-loading" : ""}`} key={chapter.chapterNo} role="button" tabIndex={working ? -1 : 0} aria-label={`Open ${chapter.chapter} practice test`} aria-disabled={working} onClick={() => { if (!working) setPendingTimer({ mode: "chapter", chapterNo: chapter.chapterNo }); }} onKeyDown={(event) => { if (!working && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setPendingTimer({ mode: "chapter", chapterNo: chapter.chapterNo }); } }}><div className="chapter-card-top"><span className={`chapter-icon chapter-tone-${index % 6}`}>{iconFor(index)}</span><span className="chapter-number">CHAPTER {String(chapter.chapterNo).padStart(2, "0")}</span></div><h3>{chapter.chapter}</h3><div className="chapter-card-meta"><span>{chapter.total} questions</span><span>·</span><span>Set your time</span></div><div className="chapter-card-bottom"><span>{chapter.bookQuestionsImported} book · {chapter.originalQuestionsAdded} new</span><span className="chapter-open-label">{working ? "Opening…" : "Start test ↗"}</span></div></article>)}</div>}
                {!loading && !visibleChapters.length && <div className="empty-review">No chapters match that search.</div>}
              </section> : <section className="selected-mock-section"><div className="selected-mock-card"><div className="selected-mock-art"><span>{activeTab === "full" ? "75:00" : "56"}</span><div className="mock-art-shape">{activeTab === "full" ? "∴" : "✳"}</div></div><div className="selected-mock-copy"><div className="eyebrow"><span /> {activeTab === "full" ? "MIXED EXAM PRACTICE" : "BALANCED CHAPTER PRACTICE"}</div><h2>{activeTab === "full" ? "Full reasoning mock" : "Most expected practice"}</h2><p>{activeTab === "full" ? "A 100-question reasoning paper with items mixed across 25 topics. Settle in and work at your own pace." : "Two source-book questions from each of the 28 chapters, for a broad and balanced revision session."}</p><div className="mock-facts"><span>▦ &nbsp;{activeTab === "full" ? "100 questions" : "56 questions"}</span><span>◷ &nbsp;{activeTab === "full" ? "75 minutes" : "35 minutes"}</span><span>✳ &nbsp;Reasoning</span></div><button className="primary-button" disabled={working} onClick={() => void startTest(activeTab)}>{working ? "Preparing test…" : "Start practice"} <span>↗</span></button><small className="mock-disclosure">“Most expected” is a revision set, not a prediction of exam questions.</small></div></div><div className="mock-info-row"><div><b>Answer review</b><span>See correct answers after you submit.</span></div><div><b>Flexible pace</b><span>Pause to review, then submit when ready.</span></div><div><b>Progress history</b><span>Scores stay saved in this browser.</span></div></div></section>}

              <section id="progress" className="recent-section"><div className="library-heading"><div><div className="eyebrow"><span /> YOUR PRACTICE HISTORY</div><h2>Progress, one test at a time</h2><p>Recent results are stored only on this device in preview mode.</p></div>{history.length > 0 && <button className="text-action" onClick={clearHistory}>Clear history</button>}</div><div className="history-panel">{latest.length ? latest.map((attempt, index) => <article className="history-row" key={attempt.id}><span className={`history-dot dot-${index % 4}`}><span /></span><div className="history-copy"><b>{attempt.title}</b><span>{modeTitle[attempt.mode]} <i>·</i> {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(attempt.completedAt))}</span></div><div className="history-score"><b>{attempt.scorePercent}%</b><span>{attempt.correctCount}/{attempt.total} correct</span></div><span className="history-arrow">↗</span></article>) : <div className="history-empty"><div className="empty-stamp">↗</div><div><b>Your progress begins with your first mock.</b><span>Finish a practice test and your score will appear here.</span></div><button onClick={() => document.getElementById("chapter-library")?.scrollIntoView({ behavior: "smooth" })}>Choose a chapter</button></div>}</div></section>

              <footer className="reasoning-footer"><span>© 2026 Odisha Prep</span><span>Practice for Odisha Police · OSSC · OSSSC</span><span>Free student preview</span></footer>
            </>
          )}
        </div>
      </section>

      {confirmSubmit && testPack && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmSubmit(false); }}><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><button className="modal-close" aria-label="Close" onClick={() => setConfirmSubmit(false)}>×</button><span className="confirm-icon">✓</span><div className="eyebrow"><span /> CHECK YOUR TEST</div><h2 id="confirm-title">Ready to see your results?</h2><p>You’ve answered <b>{Object.keys(answers).length}</b> of {allQuestions.length} questions and marked <b>{marked.length}</b> for review.</p>{allQuestions.length - Object.keys(answers).length > 0 && <div className="unanswered-note">{allQuestions.length - Object.keys(answers).length} questions are still unanswered. You can submit now or go back.</div>}<div className="modal-actions"><button className="outline-action" onClick={() => setConfirmSubmit(false)}>Keep practicing</button><button className="primary-button" disabled={working} onClick={() => void submitTest()}>{working ? "Checking…" : "Submit test"} <span>↗</span></button></div></section></div>}
      <TimerSetupDialog open={pendingTimer !== null} onClose={() => setPendingTimer(null)} defaultSeconds={3600} onStart={(seconds) => { const pending = pendingTimer; setPendingTimer(null); if (pending) void startTest(pending.mode, pending.chapterNo, seconds); }} />
    </main>
  );
}
