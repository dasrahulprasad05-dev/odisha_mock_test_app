"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import SocialLinks from "@/components/social-links";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

type TestDashboardRow = {
  testId: string;
  slug: string;
  title: string;
  fullTitle: string;
  subject: string;
  category: "CHAPTER_WISE" | "FULL_LENGTH" | "MOST_EXPECTED";
  durationMins: number;
  questionCount: number;
  maxMarks: number;
  marksPerQuestion: number;
  negativeMarks: number;
  attemptsCount: number;
  href: string;
  latestAttempt: {
    id: string;
    netScore: number;
    maxMarks: number;
    scorePercent: number;
    accuracyPercent: number;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    totalQuestions: number;
    submittedAt: string;
  } | null;
  activeAttempt: {
    id: string;
    answeredCount: number;
    secondsLeft: number;
  } | null;
};

type SubjectBreakdownRow = {
  subject: string;
  href: string;
  availableTests: number;
  attemptedTests: number;
  averageScorePercent: number;
  accuracyPercent: number;
  totalCorrect: number;
  totalWrong: number;
  totalBlank: number;
};

type DashboardResponse = {
  student: {
    id: string;
    displayName: string;
    email: string;
    role: string;
  };
  summary: {
    overallAccuracyPercent: number;
    overallAttemptRatePercent: number;
    totalSubmissions: number;
    averageScorePercent: number;
    chapterWise: {
      totalAvailable: number;
      attemptedCount: number;
      averageScorePercent: number;
      accuracyPercent: number;
    };
    fullLength: {
      totalAvailable: number;
      attemptedCount: number;
      averageScorePercent: number;
      accuracyPercent: number;
    };
  };
  subjectBreakdown: SubjectBreakdownRow[];
  guidance: {
    recommendations: string[];
    weakAreas: Array<{
      testId: string;
      subject: string;
      title: string;
      accuracyPercent: number;
      scorePercent: number;
      href: string;
    }>;
  };
  fullLengthTests: TestDashboardRow[];
  chapterTests: TestDashboardRow[];
};

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

export default function StudentDashboardPage() {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [resettingId, setResettingId] = useState("");
  const [chapterSubject, setChapterSubject] = useState<string>("ALL");
  const [chapterState, setChapterState] = useState<"attempted" | "all" | "pending">("attempted");
  const [search, setSearch] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.status === 401) {
        setData(null);
        return;
      }
      if (!response.ok) throw new Error("Your dashboard could not be loaded.");
      const json = (await response.json()) as DashboardResponse;
      setData(json);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your dashboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionLoaded || !user) return;
    const targetUserId = user.id;
    let cancelled = false;
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("Your dashboard could not be loaded.");
        return (await response.json()) as DashboardResponse;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setLoadedForUserId(targetUserId);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setData(null);
          setLoadedForUserId(targetUserId);
          setNotice(error instanceof Error ? error.message : "Your dashboard could not be loaded.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionLoaded, user]);

  async function resetTest(testId: string, title: string) {
    if (resettingId) return;
    setResettingId(testId);
    setNotice("");
    try {
      const response = await fetch("/api/dashboard/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(json.error ?? "Could not reset this test.");
      setNotice(`"${title}" has been reset. Take the test again to record a new score.`);
      await loadDashboard();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not reset this test.");
    } finally {
      setResettingId("");
    }
  }

  const visibleChapters = useMemo(() => {
    const list = data?.chapterTests ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((row) => {
      if (chapterSubject !== "ALL" && row.subject !== chapterSubject) return false;
      if (chapterState === "attempted" && !row.latestAttempt && !row.activeAttempt) return false;
      if (chapterState === "pending" && (row.latestAttempt || row.activeAttempt)) return false;
      if (q && !`${row.subject} ${row.title} ${row.fullTitle}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [chapterState, chapterSubject, data?.chapterTests, search]);

  return (
    <StudyShell
      active="dashboard"
      breadcrumb="Student Dashboard"
      user={user}
      loaded={sessionLoaded}
      onSignOut={() => void signOut()}
      noteTitle="Full-Length Mocks Ready"
      noteBody="Attempt 100-question Paper 1 (+1 / -0.25) and Paper 2 (+3 / -0.25) to benchmark accuracy."
      noteHref="/paper-1"
      noteLabel="Open Paper 1 ↗"
    >
      {notice && (
        <div className="app-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {!sessionLoaded || (Boolean(user) && (loading || loadedForUserId !== user?.id)) ? (
        <div className="panel-card empty-box">Loading your personal dashboard…</div>
      ) : !user ? (
        <section className="hero-card">
          <div>
            <div className="kicker">PERSONAL PROGRESS TRACKER</div>
            <h1>
              Sign in to open your <em>Student Dashboard.</em>
            </h1>
            <p>
              Track how many chapter-wise and full-length mock tests you have attempted, check your accuracy %, and get tailored tips on where to improve.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary" href="/login">
                Sign in ↗
              </Link>
              <Link className="btn btn-secondary" href="/register">
                Create student account
              </Link>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-badge-card">
              <small>STUDENT ANALYTICS</small>
              <b>◔</b>
              <span>ACCURACY · SCORES · PROGRESS</span>
            </div>
            <div className="hero-floating-pill">Private Per Student</div>
          </div>
        </section>
      ) : data ? (
        <>
          <section className="hero-card">
            <div>
              <div className="kicker">STUDENT DASHBOARD · {data.student.displayName.toUpperCase()}</div>
              <h1>
                Your accuracy &amp; <em>score tracker.</em>
              </h1>
              <p>
                Separate personal report for chapter-wise practice and full-length Paper 1 &amp; Paper 2 mock exams.
              </p>
              <div className="hero-actions">
                <Link className="btn btn-primary" href="/paper-1">
                  Paper 1 Mock ↗
                </Link>
                <Link className="btn btn-secondary" href="/planner">
                  Study Planner
                </Link>
                <Link className="btn btn-secondary" href="/paper-2">
                  Paper 2 Mock ↗
                </Link>
              </div>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="hero-badge-card">
                <small>OVERALL ACCURACY</small>
                <b>{data.summary.overallAccuracyPercent}%</b>
                <span>{data.summary.totalSubmissions} SUBMISSIONS SAVED</span>
              </div>
              <div className="hero-floating-pill">Avg {data.summary.averageScorePercent}%</div>
            </div>
          </section>

          <div className="app-banner is-success">
            <div className="app-banner-copy">
              <b>How Retakes &amp; Reset Work</b>
              <span>
                Click <strong>Reset ↻</strong> on any test before starting again to clear its previous score, or simply retake the test—your dashboard automatically updates to your latest score and accuracy on submission.
              </span>
            </div>
          </div>

          <div className="stats-grid">
            <article className="stat-card">
              <small>Chapter-wise attempted</small>
              <b>
                {data.summary.chapterWise.attemptedCount} <i>/ {data.summary.chapterWise.totalAvailable}</i>
              </b>
              <span>Avg score: {data.summary.chapterWise.averageScorePercent}%</span>
            </article>
            <article className="stat-card">
              <small>Full-length attempted</small>
              <b>
                {data.summary.fullLength.attemptedCount} <i>/ {data.summary.fullLength.totalAvailable}</i>
              </b>
              <span>Avg score: {data.summary.fullLength.averageScorePercent}%</span>
            </article>
            <article className="stat-card">
              <small>Overall accuracy</small>
              <b style={{ color: data.summary.overallAccuracyPercent >= 75 ? "var(--success)" : "var(--accent)" }}>
                {data.summary.overallAccuracyPercent}%
              </b>
              <span>Attempt rate: {data.summary.overallAttemptRatePercent}%</span>
            </article>
            <article className="stat-card">
              <small>Total submissions</small>
              <b>{data.summary.totalSubmissions}</b>
              <span>Overall avg: {data.summary.averageScorePercent}%</span>
            </article>
          </div>

          <section style={{ marginBottom: 28 }}>
            <div className="section-head">
              <div>
                <div className="kicker">ACCURACY COACH</div>
                <h2>Where to improve next</h2>
                <p>Guidance calculated automatically from your accuracy, wrong-answer penalty, and chapter coverage.</p>
              </div>
            </div>
            <div className="app-banner is-warning" style={{ marginBottom: 14 }}>
              <div className="app-banner-copy">
                <b>Personalized improvement plan</b>
                {data.guidance.recommendations.map((tip, idx) => (
                  <span key={idx} style={{ display: "block", marginTop: idx ? 5 : 2 }}>
                    • {tip}
                  </span>
                ))}
              </div>
            </div>

            {data.guidance.weakAreas.length > 0 && (
              <div className="card-grid cols-2">
                {data.guidance.weakAreas.map((weak) => (
                  <Link key={weak.testId} href={weak.href} className="chapter-tile">
                    <div className="chapter-tile-top">
                      <span className="chapter-badge tone-1">!</span>
                      <span className="chapter-tag">
                        {weak.subject} · Accuracy {weak.accuracyPercent}%
                      </span>
                    </div>
                    <h3>{weak.title}</h3>
                    <p>Latest score {weak.scorePercent}%. Review explanations and retake to improve accuracy.</p>
                    <div className="chapter-tile-foot">
                      <span>Focus area</span>
                      <span className="chapter-tile-cta">Practice again ↗</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section style={{ marginBottom: 28 }}>
            <div className="section-head">
              <div>
                <div className="kicker">FULL-LENGTH MOCK TESTS</div>
                <h2>
                  Paper 1 &amp; Paper 2 ({data.summary.fullLength.attemptedCount} / {data.summary.fullLength.totalAvailable} attempted)
                </h2>
                <p>Paper 1: 100 marks (+1 / -0.25) · Paper 2: 300 marks (+3 / -0.25) · 120 minutes.</p>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Link className="btn btn-secondary btn-sm" href="/paper-1">
                  Open Paper 1 ↗
                </Link>
                <Link className="btn btn-secondary btn-sm" href="/paper-2">
                  Open Paper 2 ↗
                </Link>
              </div>
            </div>

            <div className="history-panel">
              {data.fullLengthTests.length ? (
                data.fullLengthTests.map((row) => (
                  <article className="history-row" key={row.testId} style={{ flexWrap: "wrap" }}>
                    <span className="history-icon">{row.subject === "Paper 2" ? "P2" : row.subject === "Paper 1" ? "P1" : "★"}</span>
                    <div className="history-info" style={{ flex: "1 1 240px" }}>
                      <b>
                        {row.subject} · {row.title}
                      </b>
                      <small>
                        {row.questionCount} Qs · {row.maxMarks} Marks (+{row.marksPerQuestion} / -{row.negativeMarks}) · {row.durationMins} min
                        {row.latestAttempt ? ` · Attempts: ${row.attemptsCount}` : ""}
                      </small>
                    </div>
                    <div className="history-score" style={{ marginRight: 8 }}>
                      {row.latestAttempt ? (
                        <>
                          <strong>
                            {formatScore(row.latestAttempt.netScore)} / {row.latestAttempt.maxMarks} ({row.latestAttempt.scorePercent}%)
                          </strong>
                          <span>
                            Accuracy {row.latestAttempt.accuracyPercent}% · {row.latestAttempt.correctCount}✓ {row.latestAttempt.wrongCount}✗ {row.latestAttempt.blankCount}○
                          </span>
                        </>
                      ) : row.activeAttempt ? (
                        <>
                          <strong>In Progress</strong>
                          <span>{row.activeAttempt.answeredCount} answered</span>
                        </>
                      ) : (
                        <>
                          <strong>Not Attempted</strong>
                          <span>0 / {row.maxMarks} marks</span>
                        </>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <Link className="btn btn-primary btn-sm" href={row.href}>
                        {row.latestAttempt ? "Retake ↗" : "Start ↗"}
                      </Link>
                      {(row.latestAttempt || row.activeAttempt) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={resettingId === row.testId}
                          onClick={() => void resetTest(row.testId, row.title)}
                        >
                          {resettingId === row.testId ? "Resetting…" : "Reset ↻"}
                        </button>
                      )}
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty-box">
                  Paper 1 and Paper 2 full-length mock sets will appear here once uploaded and published. Use{" "}
                  <Link href="/paper-1">Paper 1</Link> or <Link href="/paper-2">Paper 2</Link> to preview the exam format.
                </div>
              )}
            </div>
          </section>

          <section style={{ marginBottom: 28 }}>
            <div className="section-head">
              <div>
                <div className="kicker">SUBJECT COVERAGE</div>
                <h2>Chapter-wise progress across all 7 subjects</h2>
                <p>See how many chapters you completed and your accuracy in each subject.</p>
              </div>
            </div>
            <div className="card-grid cols-2">
              {data.subjectBreakdown.map((sub, idx) => (
                <Link key={sub.subject} href={sub.href} className="chapter-tile">
                  <div className="chapter-tile-top">
                    <span className={`chapter-badge ${idx % 3 === 1 ? "tone-1" : idx % 3 === 2 ? "tone-2" : ""}`}>
                      {sub.subject.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="chapter-tag">
                      {sub.attemptedTests} / {sub.availableTests} chapters attempted
                    </span>
                  </div>
                  <h3>{sub.subject}</h3>
                  <p>
                    {sub.attemptedTests
                      ? `Accuracy ${sub.accuracyPercent}% · Avg score ${sub.averageScorePercent}% · ${sub.totalCorrect} correct, ${sub.totalWrong} wrong`
                      : `No chapters attempted yet out of ${sub.availableTests} published chapter tests.`}
                  </p>
                  <div className="chapter-tile-foot">
                    <span>{sub.availableTests - sub.attemptedTests} remaining</span>
                    <span className="chapter-tile-cta">Practice {sub.subject} ↗</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section>
            <div className="section-head">
              <div>
                <div className="kicker">CHAPTER-WISE SCORES</div>
                <h2>
                  Chapter test ledger ({data.summary.chapterWise.attemptedCount} / {data.summary.chapterWise.totalAvailable} attempted)
                </h2>
                <p>Automatically updates to your newest score on retake, or click Reset ↻ to clear any attempt.</p>
              </div>
              <label className="search-input-wrap" style={{ width: 220 }}>
                <span>⌕</span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chapter…" aria-label="Search chapters" />
              </label>
            </div>

            <div className="admin-filter-bar" style={{ marginBottom: 14 }}>
              <div className="filter-pills" role="group" aria-label="Filter by completion status">
                <button
                  type="button"
                  className={chapterState === "attempted" ? "active" : ""}
                  onClick={() => setChapterState("attempted")}
                >
                  Attempted ({data.summary.chapterWise.attemptedCount})
                </button>
                <button
                  type="button"
                  className={chapterState === "pending" ? "active" : ""}
                  onClick={() => setChapterState("pending")}
                >
                  Not Attempted ({Math.max(0, data.summary.chapterWise.totalAvailable - data.summary.chapterWise.attemptedCount)})
                </button>
                <button
                  type="button"
                  className={chapterState === "all" ? "active" : ""}
                  onClick={() => setChapterState("all")}
                >
                  All Chapters ({data.summary.chapterWise.totalAvailable})
                </button>
              </div>
              <div className="filter-pills is-compact" role="group" aria-label="Filter by subject">
                {(["ALL", "Reasoning", "English", "Math", "Odia", "Computer", "GK", "Physics", "Computer (Communication Constable)"] as const).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    className={chapterSubject === sub ? "active" : ""}
                    onClick={() => setChapterSubject(sub)}
                  >
                    {sub === "ALL" ? "All" : sub}
                  </button>
                ))}
              </div>
            </div>

            <div className="history-panel">
              {visibleChapters.length ? (
                visibleChapters.map((row) => (
                  <article className="history-row" key={row.testId} style={{ flexWrap: "wrap" }}>
                    <span className="history-icon">{row.subject.slice(0, 1)}</span>
                    <div className="history-info" style={{ flex: "1 1 240px" }}>
                      <b>
                        {row.subject} · {row.title}
                      </b>
                      <small>
                        {row.questionCount} Qs
                        {row.latestAttempt ? ` · Attempts: ${row.attemptsCount}` : ""}
                      </small>
                    </div>
                    <div className="history-score" style={{ marginRight: 8 }}>
                      {row.latestAttempt ? (
                        <>
                          <strong>
                            {row.latestAttempt.scorePercent}% ({row.latestAttempt.correctCount}/{row.latestAttempt.totalQuestions})
                          </strong>
                          <span>Accuracy {row.latestAttempt.accuracyPercent}%</span>
                        </>
                      ) : row.activeAttempt ? (
                        <>
                          <strong>In Progress</strong>
                          <span>{row.activeAttempt.answeredCount} answered</span>
                        </>
                      ) : (
                        <>
                          <strong>Not Attempted</strong>
                          <span>Ready to start</span>
                        </>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <Link className="btn btn-secondary btn-sm" href={row.href}>
                        {row.latestAttempt ? "Retake ↗" : "Start ↗"}
                      </Link>
                      {(row.latestAttempt || row.activeAttempt) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={resettingId === row.testId}
                          onClick={() => void resetTest(row.testId, row.title)}
                        >
                          {resettingId === row.testId ? "Resetting…" : "Reset ↻"}
                        </button>
                      )}
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty-box">
                  {chapterState === "attempted"
                    ? "No attempted chapter tests match this filter yet. Pick a subject above or switch to All Chapters to start practicing."
                    : "No chapters match your current filter."}
                </div>
              )}
            </div>
          </section>

          <footer className="app-footer">
            <span>© 2027 Exam Odia · Student Dashboard</span>
            <SocialLinks compact />
          </footer>
        </>
      ) : null}
    </StudyShell>
  );
}
