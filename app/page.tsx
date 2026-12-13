"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

type AttemptRow = {
  id: string;
  title: string;
  subject: string;
  scorePercent: number;
  correctCount: number;
  total: number;
  completedAt: string;
};

type ActiveAttemptRow = {
  id: string;
  subject: string;
  title: string;
  answeredCount: number;
  secondsLeft: number;
};

const SUBJECTS = [
  { href: "/reasoning", badge: "▦", name: "Reasoning", count: "2,700 Qs · 9 chapters", desc: "Analogy, Classification, Series, Coding-Decoding, Blood Relations, Direction Sense, Order & Ranking, Pattern Completion, and Figure Analogy with detailed PDF solutions." },
  { href: "/english", badge: "Ab", name: "English", count: "3,900 Qs · 13 chapters", desc: "Vocabulary, synonyms, one-word substitution, idioms, articles, prepositions, tenses, subject-verb agreement, active/passive voice, direct/indirect speech, sentence correction, rearrangement, and comprehension." },
  { href: "/math", badge: "∑", name: "Math", count: "3,900 Qs · 13 chapters", desc: "Number system, simplification, HCF/LCM, percentages, profit & loss, ratio, simple interest, mensuration, time & work, TSD, and data interpretation." },
  { href: "/odia", badge: "ଓ", name: "Odia", count: "3,000 Qs · 10 chapters", desc: "ଶବ୍ଦ ଭେଦ, ଲିଙ୍ଗ-ବଚନ-ପୁରୁଷ, ବିଶେଷ୍ୟ, ବିଶେଷଣ, ସର୍ବନାମ, ପ୍ରତିଶବ୍ଦ, ବିପରୀତାର୍ଥକ, ସମୋଚ୍ଚାରିତ ଭିନ୍ନାର୍ଥକ, ଅନେକାର୍ଥବୋଧକ ଓ କାରକ-ବିଭକ୍ତି।" },
  { href: "/computer", badge: "⌘", name: "Computer", count: "3,000 Qs · 10 chapters", desc: "Basics, hardware & software, OS, I/O devices, MS Office, Internet & E-mail, Digital Payments, Cyber Safety, Social Media, and Govt Digital Services." },
  { href: "/gk", badge: "◈", name: "GK", count: "2,500 Qs · 5 chapters", desc: "Economy, General Science, Geography, History, and Indian Polity — 500 MCQs per chapter with full PDF explanations." },
  { href: "/physics", badge: "⚛", name: "Physics", count: "3,000 Qs · 10 chapters", desc: "Electrostatics, Current Electricity, Magnetism, EMI & AC, Optics, Dual Nature, Atoms & Nuclei, Semiconductor Electronics, EM Waves, and Oscillations & Waves." },
];

let cachedOverview: { attempts: AttemptRow[]; inProgress: ActiveAttemptRow[] } | null = null;

export default function OverviewPage() {
  const { user, loaded, signOut } = useSession();
  const [attempts, setAttempts] = useState<AttemptRow[]>(() => cachedOverview?.attempts ?? []);
  const [inProgress, setInProgress] = useState<ActiveAttemptRow[]>(() => cachedOverview?.inProgress ?? []);
  const justVerified = useSyncExternalStore(
    () => () => undefined,
    () => new URLSearchParams(window.location.search).get("verified") === "1",
    () => false
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/attempts/recent?limit=8", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] } | null) => {
        if (data) {
          cachedOverview = {
            attempts: data.attempts ?? [],
            inProgress: data.inProgress ?? [],
          };
        }
        if (!cancelled && data) {
          setAttempts(data.attempts ?? []);
          setInProgress(data.inProgress ?? []);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  const average = attempts.length
    ? Math.round(attempts.reduce((sum, item) => sum + item.scorePercent, 0) / attempts.length)
    : 0;

  return (
    <StudyShell
      active="overview"
      breadcrumb="Overview"
      user={user}
      loaded={loaded}
      onSignOut={() => void signOut()}
      noteTitle="Steady daily practice."
      noteBody="Pick a subject, set your timer, and track every attempt in your account."
      noteHref="/math"
      noteLabel="Start Math ↗"
    >
      {justVerified && (
        <div className="app-notice is-good" role="status" style={{ marginBottom: 18 }}>
          <span>
            Email verified! Your student account is active and you are now signed in to Exam Odia.
          </span>
        </div>
      )}

      <section className="hero-card">
        <div>
          <div className="kicker">ODISHA POLICE · OSSC · OSSSC</div>
          <h1>
            Practice smart, score with <em>confidence.</em>
          </h1>
          <p>
            22,800+ curated chapter-wise MCQs across Reasoning, English, Math, Odia, Computer, GK, and Physics plus Paper 1 & Paper 2 full-length mocks—with instant autosave, keyboard shortcuts, and detailed solutions.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/dashboard">
              My Dashboard ↗
            </Link>
            <Link className="btn btn-secondary" href="/planner">
              Study Planner
            </Link>
            <Link className="btn btn-secondary" href="/paper-1">
              Paper 1 Full Mock
            </Link>
            <Link className="btn btn-secondary" href="/paper-2">
              Paper 2 Full Mock
            </Link>
            {!user && loaded && (
              <Link className="btn btn-secondary" href="/register">
                Create student account
              </Link>
            )}
            {user?.role === "STUDENT" && !user.pack.active && (
              <Link className="btn btn-secondary" href="/support">
                Request pack activation
              </Link>
            )}
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-badge-card">
            <small>QUESTION BANK</small>
            <b>22.8k+</b>
            <span>7 SUBJECTS · EXPLAINED</span>
          </div>
          <div className="hero-floating-pill">Autosave Ready</div>
        </div>
      </section>

      {inProgress.length > 0 && (
        <div className="app-banner">
          <div className="app-banner-copy">
            <b>Resume active test</b>
            <span>
              {inProgress[0].subject} · {inProgress[0].title} ({inProgress[0].answeredCount} answered · {Math.ceil(inProgress[0].secondsLeft / 60)} min left)
            </span>
          </div>
          <Link
            className="btn btn-primary btn-sm"
            href={
              inProgress[0].subject === "Paper 1"
                ? "/paper-1"
                : inProgress[0].subject === "Paper 2"
                  ? "/paper-2"
                  : `/${inProgress[0].subject.toLowerCase()}`
            }
          >
            Open {inProgress[0].subject} ↗
          </Link>
        </div>
      )}

      {user && (
        <div className="stats-grid">
          <article className="stat-card">
            <small>Account status</small>
            <b>{user.role === "ADMIN" ? "Admin" : user.pack.active ? "Active pack" : "Inactive"}</b>
          </article>
          <article className="stat-card">
            <small>Tests completed</small>
            <b>{attempts.length}</b>
          </article>
          <article className="stat-card">
            <small>Recent average</small>
            <b>{attempts.length ? `${average}%` : "—"}</b>
          </article>
          <article className="stat-card">
            <small>Pack expiry</small>
            <b>{user.pack.expiresAt && user.pack.active ? new Date(user.pack.expiresAt).toLocaleDateString() : "—"}</b>
          </article>
        </div>
      )}

      <section>
        <div className="section-head">
          <div>
            <div className="kicker">FULL-LENGTH EXAM MOCKS</div>
            <h2>Paper 1 &amp; Paper 2 Simulator</h2>
            <p>100 questions each in 120 minutes with real exam negative marking and Dashboard accuracy analytics.</p>
          </div>
          <Link className="btn btn-secondary btn-sm" href="/dashboard">
            Student Dashboard ↗
          </Link>
        </div>
        <div className="card-grid cols-2">
          <Link href="/paper-1" className="chapter-tile">
            <div className="chapter-tile-top">
              <span className="chapter-badge">P1</span>
              <span className="chapter-tag">100 Qs · 100 Marks · 120 min</span>
            </div>
            <h3>Paper 1 Full-Length Mock</h3>
            <p>+1 mark per correct answer, -0.25 negative marking per wrong pick, and 0 for unattempted questions.</p>
            <div className="chapter-tile-foot">
              <span>+1 / -0.25 scheme</span>
              <span className="chapter-tile-cta">Open Paper 1 ↗</span>
            </div>
          </Link>
          <Link href="/paper-2" className="chapter-tile">
            <div className="chapter-tile-top">
              <span className="chapter-badge tone-1">P2</span>
              <span className="chapter-tag">100 Qs · 300 Marks · 120 min</span>
            </div>
            <h3>Paper 2 Full-Length Mock</h3>
            <p>+3 marks per correct answer, -0.75 negative marking per wrong pick, and 0 for unattempted questions.</p>
            <div className="chapter-tile-foot">
              <span>+3 / -0.75 scheme</span>
              <span className="chapter-tile-cta">Open Paper 2 ↗</span>
            </div>
          </Link>
        </div>
      </section>

      <section>
        <div className="section-head">
          <div>
            <div className="kicker">SUBJECT ROOMS</div>
            <h2>Choose a subject</h2>
            <p>Browse chapters, configure custom timers, and review detailed explanations.</p>
          </div>
        </div>
        <div className="card-grid cols-2">
          {SUBJECTS.map((sub, idx) => (
            <Link key={sub.href} href={sub.href} className="chapter-tile">
              <div className="chapter-tile-top">
                <span className={`chapter-badge ${idx % 3 === 1 ? "tone-1" : idx % 3 === 2 ? "tone-2" : ""}`}>{sub.badge}</span>
                <span className="chapter-tag">{sub.count}</span>
              </div>
              <h3>{sub.name}</h3>
              <p>{sub.desc}</p>
              <div className="chapter-tile-foot">
                <span>Chapter mocks &amp; clues</span>
                <span className="chapter-tile-cta">Open {sub.name} ↗</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <div>
            <div className="kicker">FULL-LENGTH EXAM MOCKS</div>
            <h2>Paper 1 &amp; Paper 2 Simulator</h2>
            <p>100 questions each in 120 minutes with real exam negative marking and Dashboard accuracy analytics.</p>
          </div>
          <Link className="btn btn-secondary btn-sm" href="/dashboard">
            Student Dashboard ↗
          </Link>
        </div>
        <div className="card-grid cols-2">
          <Link href="/paper-1" className="chapter-tile">
            <div className="chapter-tile-top">
              <span className="chapter-badge">P1</span>
              <span className="chapter-tag">100 Qs · 100 Marks · 120 min</span>
            </div>
            <h3>Paper 1 Full-Length Mock</h3>
            <p>+1 mark per correct answer, -0.25 negative marking per wrong pick, and 0 for unattempted questions.</p>
            <div className="chapter-tile-foot">
              <span>+1 / -0.25 scheme</span>
              <span className="chapter-tile-cta">Open Paper 1 ↗</span>
            </div>
          </Link>
          <Link href="/paper-2" className="chapter-tile">
            <div className="chapter-tile-top">
              <span className="chapter-badge tone-1">P2</span>
              <span className="chapter-tag">100 Qs · 300 Marks · 120 min</span>
            </div>
            <h3>Paper 2 Full-Length Mock</h3>
            <p>+3 marks per correct answer, -0.75 negative marking per wrong pick, and 0 for unattempted questions.</p>
            <div className="chapter-tile-foot">
              <span>+3 / -0.75 scheme</span>
              <span className="chapter-tile-cta">Open Paper 2 ↗</span>
            </div>
          </Link>
        </div>
      </section>

      <section>
        <div className="section-head">
          <div>
            <div className="kicker">RECENT ATTEMPTS</div>
            <h2>Your saved scores</h2>
            <p>{user ? "Latest submissions across all subjects." : "Sign in to view your saved attempt history."}</p>
          </div>
        </div>
        <div className="history-panel">
          {attempts.length ? (
            attempts.map((item) => (
              <article className="history-row" key={item.id}>
                <span className="history-icon">✳</span>
                <div className="history-info">
                  <b>
                    {item.subject} · {item.title}
                  </b>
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
            <div className="empty-box">Complete a mock test in Reasoning, English, Math, Odia, Computer, GK, or Physics to track your progress here.</div>
          )}
        </div>
      </section>

      <footer className="app-footer">
        <span>© 2026 Exam Odia</span>
        <span>Mock tests for Odisha Police · OSSC · OSSSC</span>
      </footer>
    </StudyShell>
  );
}
