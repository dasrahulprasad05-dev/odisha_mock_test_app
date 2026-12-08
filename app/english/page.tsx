"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SitePreferences from "@/components/site-preferences";
import TimerSetupDialog from "@/components/timer-setup-dialog";

type Chapter = { chapterNo: number; chapter: string; total: number; sourcePdf: string; sourcePageRange: number[] };
type Option = { label: string; text: string };
type Question = { id: string; chapterNo: number; position: number; prompt: string; focusWord: string | null; options: Option[] };
type TestPack = { chapterNo: number; title: string; durationMinutes: number; questions: Question[] };
type ReviewQuestion = Question & { selected: string | null; correct: boolean; correctAnswer: string | null; clue: string };
type Result = { total: number; answeredCount: number; correctCount: number; incorrectCount: number; unansweredCount: number; scorePercent: number; review: ReviewQuestion[] };
type Attempt = { id: string; title: string; score: number; correct: number; total: number; date: string };

const ATTEMPTS_KEY = "odisha-prep-english-attempts-v1";

function promptWithFocus(prompt: string, focusWord: string | null) {
  if (!focusWord) return prompt;
  const start = prompt.toLocaleLowerCase().lastIndexOf(focusWord.toLocaleLowerCase());
  if (start < 0) return prompt;
  const end = start + focusWord.length;
  return <>{prompt.slice(0, start)}<mark className="english-focus-word">{prompt.slice(start, end)}</mark>{prompt.slice(end)}</>;
}

function clock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function EnglishPage() {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [pack, setPack] = useState<TestPack | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [notice, setNotice] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong" | "empty">("all");
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState(false);
  const [timerChapter, setTimerChapter] = useState<number | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(ATTEMPTS_KEY);
      if (stored) setHistory(JSON.parse(stored) as Attempt[]);
    } catch { /* Keep the preview usable if browser storage is unavailable. */ }
    fetch("/api/english/catalog", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The English question library could not be loaded.");
        const data = await response.json() as { chapters: Chapter[] };
        setChapters(data.chapters);
      })
      .catch(() => setNotice("The English question bank could not be loaded."))
      .finally(() => setLoading(false));
  }, []);

  const startTest = useCallback(async (chapterNo: number, durationSeconds = 13500) => {
    setWorking(true);
    setNotice("");
    try {
      const response = await fetch(`/api/english/questions?chapter=${chapterNo}`, { cache: "no-store" });
      const data = await response.json() as TestPack & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "This chapter could not be opened.");
      setPack(data);
      setResult(null);
      setAnswers({});
      setQuestionIndex(0);
      setSecondsLeft(durationSeconds);
      setPack({ ...data, durationMinutes: durationSeconds / 60 });
      setConfirmSubmit(false);
      setSaved(false);
      setReviewFilter("all");
      const url = new URL(window.location.href);
      url.searchParams.set("chapter", String(chapterNo));
      window.history.replaceState(null, "", url);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "This chapter could not be opened.");
    } finally { setWorking(false); }
  }, []);

  const submitTest = useCallback(async () => {
    if (!pack || result || working) return;
    setWorking(true);
    setConfirmSubmit(false);
    try {
      const response = await fetch("/api/english/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterNo: pack.chapterNo, questionIds: pack.questions.map((question) => question.id), answers }),
      });
      const data = await response.json() as Result & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Answers could not be checked.");
      setResult(data);
      const attempt: Attempt = { id: String(Date.now()), title: pack.title, score: data.scorePercent, correct: data.correctCount, total: data.total, date: new Date().toISOString() };
      setHistory((previous) => {
        const next = [attempt, ...previous].slice(0, 20);
        try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next)); } catch { /* Result remains visible without browser storage. */ }
        return next;
      });
      setSaved(true);
      setReviewFilter("all");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Answers could not be checked.");
    } finally { setWorking(false); }
  }, [answers, pack, result, working]);

  useEffect(() => {
    if (!pack || result) return;
    const timer = window.setInterval(() => setSecondsLeft((previous) => Math.max(0, previous - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [pack, result]);

  useEffect(() => {
    if (pack && !result && secondsLeft === 0) void submitTest();
  }, [pack, result, secondsLeft, submitTest]);

  const current = pack?.questions[questionIndex];
  const visibleChapters = useMemo(() => chapters.filter((chapter) => !search || chapter.chapter.toLowerCase().includes(search.toLowerCase())), [chapters, search]);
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearHistory() {
    setHistory([]);
    try { localStorage.removeItem(ATTEMPTS_KEY); } catch { /* Ignore unavailable storage. */ }
  }

  return (
    <main className="english-shell">
      <aside className="english-sidebar">
        <a className="english-brand" href="/reasoning"><span className="english-brand-icon">o</span><span>odisha<span>prep</span><small>STUDY WITH PURPOSE</small></span></a>
        <div className="english-nav-label">STUDY SPACE</div>
        <nav className="english-nav" aria-label="Study subjects">
          <a href="/reasoning"><span>⌂</span>Overview</a>
          <a href="/reasoning"><span>▦</span>Reasoning</a>
          <a href="/math"><span>∑</span>Math</a>
          <a className="active" href="/english"><span>Ab</span>English</a>
          <a href="/odia"><span>ଓ</span>Odia</a>
          <a href="/support"><span>✉</span>Support</a>
          <a href="/login"><span>↪</span>Sign in</a>
          <a href="/register"><span>＋</span>Register</a>
        </nav>
        <div className="english-sidebar-bottom"><span>✳</span><b>Words become<br />marks with practice.</b><p>Work through the questions, then use the PDF clues to review your answers.</p><a href="#english-chapters">Choose a chapter ↗</a></div>
        <div className="english-profile"><span>S</span><div><b>Student preview</b><small>Progress on this device</small></div></div>
      </aside>

      <section className="english-main">
        <header className="english-topbar"><div>You are here <span>/</span> <b>{result ? "Results" : pack ? "English test" : "English"}</b></div><div className="english-topbar-tools"><span className="english-preview">● &nbsp;LOCAL PREVIEW</span><SitePreferences /></div></header>
        <div className="english-content">
          {notice && <div className="english-notice" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}>×</button></div>}

          {result && pack ? <section className="english-result">
            <button className="english-back" onClick={exitTest}>← Back to English chapters</button>
            <div className="english-result-hero"><div><div className="english-kicker">TEST COMPLETE · {pack.title.toUpperCase()}</div><h1>Review your<br /><em>English practice.</em></h1><p>Your answers are checked. The green option is correct; your wrong choice is marked red.</p></div><div className="english-score"><b>{result.scorePercent}<small>%</small></b><span>YOUR SCORE</span></div></div>
            <div className="english-result-stats"><article><small>Correct</small><b>{result.correctCount}<i> / {result.total}</i></b></article><article><small>Wrong</small><b className="wrong-number">{result.incorrectCount}</b></article><article><small>Unanswered</small><b>{result.unansweredCount}</b></article><article><small>Progress saved</small><b>{saved ? "On this device" : "This session"}</b></article></div>
            <div className="english-review-heading"><div><div className="english-kicker">ANSWER REVIEW</div><h2>Question-by-question clues</h2></div><button className="english-secondary" onClick={() => setTimerChapter(pack.chapterNo)}>Try chapter again ↻</button></div>
            <div className="english-review-filters" role="group" aria-label="Filter answers">{(["all", "wrong", "empty"] as const).map((filter) => <button key={filter} className={reviewFilter === filter ? "active" : ""} onClick={() => setReviewFilter(filter)}>{filter === "all" ? `All ${result.total}` : filter === "wrong" ? `Wrong ${result.incorrectCount}` : `Unanswered ${result.unansweredCount}`}</button>)}</div>
            <div className="english-review-list">{visibleReview.map((question) => <article className="english-review-card" key={question.id}>
              <div className="english-review-top"><span>QUESTION {String(question.position).padStart(3, "0")}</span><b className={question.correct ? "review-good" : question.selected ? "review-bad" : "review-none"}>{question.correct ? "Correct" : question.selected ? "Incorrect" : "Unanswered"}</b></div>
              <h3>{promptWithFocus(question.prompt, question.focusWord)}</h3>
              <div className="english-review-options">{question.options.map((option) => <div key={option.label} className={`english-review-option ${option.label === question.correctAnswer ? "is-correct" : ""} ${question.selected === option.label && !question.correct ? "is-wrong" : ""}`}><b>{option.label}</b><span>{option.text}</span>{option.label === question.correctAnswer && <i>Correct answer</i>}{question.selected === option.label && !question.correct && <i>Your answer</i>}</div>)}</div>
              {question.clue && <div className="pdf-clue"><span>CLUE FROM THE PDF</span><p>{question.clue}</p></div>}
            </article>)}{!visibleReview.length && <div className="english-no-review">There are no questions in this group.</div>}</div>
            <button className="english-primary english-return" onClick={exitTest}>Return to English chapters <span>↗</span></button>
          </section> : pack && current ? <section className="english-test">
            <div className="english-test-top"><div><button className="english-back" onClick={() => setConfirmSubmit(true)}>← Exit test</button><h1>{pack.title}</h1><p>300 questions <span>·</span> {Math.ceil(pack.durationMinutes)} minutes <span>·</span> English chapter practice</p></div><div className={`english-timer ${secondsLeft < 300 ? "time-low" : ""}`}><small>TIME LEFT</small><b>{clock(secondsLeft)}</b></div></div>
            <div className="english-time-track"><i style={{ width: `${Math.max(0, (secondsLeft / (pack.durationMinutes * 60)) * 100)}%` }} /></div>
            <div className="english-test-layout"><article className="english-question-card"><div className="english-question-meta"><b>QUESTION {String(questionIndex + 1).padStart(3, "0")}</b><span>{answers[current.id] ? "ANSWER SELECTED" : "NOT ANSWERED"}</span></div><h2>{promptWithFocus(current.prompt, current.focusWord)}</h2><div className="english-choice-list">{current.options.map((option) => <button key={option.label} className={`english-choice ${answers[current.id] === option.label ? "chosen" : ""}`} onClick={() => setAnswers((previous) => ({ ...previous, [current.id]: option.label }))} aria-pressed={answers[current.id] === option.label}><b>{option.label}</b><span>{option.text}</span><i>{answers[current.id] === option.label ? "✓" : ""}</i></button>)}</div>
              <div className="english-test-actions"><span>{Object.keys(answers).length} of 300 answered</span><div><button className="english-secondary" disabled={questionIndex === 0} onClick={() => setQuestionIndex((value) => Math.max(0, value - 1))}>← Previous</button><button className="english-primary" onClick={() => questionIndex === 299 ? setConfirmSubmit(true) : setQuestionIndex((value) => Math.min(299, value + 1))}>{questionIndex === 299 ? "Finish test" : "Next question"} <span>→</span></button></div></div>
            </article><aside className="english-question-map"><div className="english-map-head"><div><b>Question map</b><small>Choose any question</small></div><button onClick={() => setConfirmSubmit(true)}>Submit</button></div><div className="english-map-legend"><span><i className="map-picked" /> Answered</span><span><i /> Unanswered</span></div><div className="english-map-grid">{pack.questions.map((question, index) => <button key={question.id} className={`${questionIndex === index ? "current" : ""} ${answers[question.id] ? "picked" : ""}`} onClick={() => setQuestionIndex(index)} aria-label={`Go to question ${index + 1}`}>{index + 1}</button>)}</div><div className="english-map-total"><span>Answered <b>{Object.keys(answers).length}</b></span><span>Remaining <b>{300 - Object.keys(answers).length}</b></span></div><button className="english-map-submit" onClick={() => setConfirmSubmit(true)}>Submit test ↗</button></aside></div>
          </section> : <>
            <section className="english-welcome"><div><div className="english-kicker">ODISHA POLICE · OSSC · OSSSC</div><h1>English, made<br /><em>clearer with practice.</em></h1><p>Chapter-wise English practice with 1,800 questions, answer keys and explanations from your PDFs.</p><a className="english-primary" href="#english-chapters">Browse chapters <span>↓</span></a></div><div className="english-welcome-art" aria-hidden="true"><span className="english-orbit english-orbit-one"/><span className="english-orbit english-orbit-two"/><div className="english-book"><small>ENGLISH PRACTICE</small><b>Ab</b><span>WORDS · CONTEXT · MEANING</span><i>✳</i></div><span className="english-art-badge">1,800<br /><small>MCQs</small></span></div></section>
            <div className="english-draft-banner"><b>QUESTION BANK CHECKED</b><span>All 1,800 questions have answer keys and PDF explanations; duplicate multiple-choice items were not found.</span></div>
            <section className="english-library" id="english-chapters"><div className="english-library-head"><div><div className="english-kicker">CHAPTER-WISE PRACTICE</div><h2>Choose an English chapter</h2><p>Each chapter includes all 300 questions from its PDF. Submit once to see correct and wrong choices with clues.</p></div><label className="english-search"><span>⌕</span><input aria-label="Search chapters" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search chapters" /></label></div>
              {loading ? <div className="english-loading">Loading English chapters…</div> : <div className="english-chapter-grid">{visibleChapters.map((chapter, index) => <article key={chapter.chapterNo} className="english-chapter-card" role="button" tabIndex={working ? -1 : 0} aria-disabled={working} aria-label={`Start ${chapter.chapter} test`} onClick={() => { if (!working) setTimerChapter(chapter.chapterNo); }} onKeyDown={(event) => { if (!working && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setTimerChapter(chapter.chapterNo); } }}><div className={`english-chapter-index chapter-color-${index}`}><span>0{chapter.chapterNo}</span><b>{({1: "V", 2: "A", 3: "1W", 4: "I", 6: "AD", 7: "P"} as Record<number, string>)[chapter.chapterNo]}</b></div><div className="english-chapter-details"><small>CHAPTER {String(chapter.chapterNo).padStart(2, "0")} · {chapter.total} QUESTIONS</small><h3>{chapter.chapter}</h3><p>{({1: "Word meanings, context, confused pairs, spelling and word forms.", 2: "Synonyms and antonyms in context, plus quick revision rounds.", 3: "Definitions to precise one-word substitutes, with answer clues.", 4: "Idioms, expressions and proverbs highlighted in context.", 6: "Practice articles, determiners, and quantity words in context.", 7: "Practice fixed prepositions, usage, and common errors."} as Record<number, string>)[chapter.chapterNo]}</p><div><span>◷ &nbsp;Set your time</span><span>PDF clues included</span></div></div><span className="english-chapter-open">{working ? "Opening…" : "Start test ↗"}</span></article>)}</div>}
            </section>
            <section className="english-history"><div className="english-library-head"><div><div className="english-kicker">YOUR RECENT ATTEMPTS</div><h2>Keep your progress in view</h2><p>Scores stay in this browser preview on this device.</p></div>{history.length > 0 && <button className="english-clear" onClick={clearHistory}>Clear history</button>}</div><div className="english-history-panel">{history.length ? history.slice(0, 4).map((item) => <article key={item.id}><span>✳</span><div><b>{item.title}</b><small>{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(item.date))}</small></div><strong>{item.score}%</strong><i>{item.correct}/{item.total}</i></article>) : <div className="english-history-empty"><b>Your first English score will appear here.</b><span>Finish a chapter test to start tracking progress on this device.</span></div>}</div></section>
            <footer className="english-footer"><span>© 2026 Odisha Prep</span><span>English practice for Odisha Police · OSSC · OSSSC</span></footer>
          </>}
        </div>
      </section>
      {confirmSubmit && pack && <div className="english-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmSubmit(false); }}><section className="english-modal" role="dialog" aria-modal="true" aria-labelledby="english-submit-title"><button className="english-modal-x" aria-label="Close" onClick={() => setConfirmSubmit(false)}>×</button><span className="english-modal-icon">✓</span><div className="english-kicker">CHECK YOUR TEST</div><h2 id="english-submit-title">Submit your answers?</h2><p>You have answered <b>{Object.keys(answers).length}</b> of 300 questions.</p>{Object.keys(answers).length < 300 && <div className="english-unanswered-note">{300 - Object.keys(answers).length} questions remain unanswered. You can submit now or return to the test.</div>}<div className="english-modal-actions"><button className="english-secondary" onClick={() => setConfirmSubmit(false)}>Keep practicing</button><button className="english-primary" disabled={working} onClick={() => void submitTest()}>{working ? "Checking…" : "Submit test"} <span>↗</span></button></div></section></div>}
      <TimerSetupDialog open={timerChapter !== null} onClose={() => setTimerChapter(null)} onStart={(seconds) => { const chapter = timerChapter; setTimerChapter(null); if (chapter !== null) void startTest(chapter, seconds); }} />
    </main>
  );
}
