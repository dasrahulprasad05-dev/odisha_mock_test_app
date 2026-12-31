"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import StudyShell from "@/components/study-shell";
import SocialLinks from "@/components/social-links";
import LaunchOfferPopup from "@/components/launch-offer-popup";
import { useSession } from "@/components/use-session";
import { isLaunchOfferActive, LAUNCH_OFFER_PRICE_INR } from "@/lib/launch-offer";
import { subjectRoute } from "@/lib/subjects";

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
  { href: "/reasoning", badge: "▦", name: "Reasoning", count: "3,800 Qs · 12 chapters", desc: "Analogy, Classification, Series, Coding-Decoding, Blood Relations, Direction Sense, Order & Ranking, Pattern Completion, Figure Analogy, Mirror & Water Images, Figure Classification, and Analogy & Classification with detailed PDF solutions." },
  { href: "/english", badge: "Ab", name: "English", count: "3,900 Qs · 13 chapters", desc: "Vocabulary, synonyms, one-word substitution, idioms, articles, prepositions, tenses, subject-verb agreement, active/passive voice, direct/indirect speech, sentence correction, rearrangement, and comprehension." },
  { href: "/math", badge: "∑", name: "Math", count: "3,600 Qs · 12 chapters", desc: "Number system, simplification, HCF/LCM, percentages, profit & loss (Parts 1 & 2), ratio, simple interest, mensuration, time & work, TSD, and data interpretation." },
  { href: "/odia", badge: "ଓ", name: "Odia", count: "6,300 Qs · 21 chapters", desc: "ଶବ୍ଦ ଭେଦ, ଲିଙ୍ଗ-ବଚନ-ପୁରୁଷ, ବିଶେଷ୍ୟ-ସର୍ବନାମ, ପ୍ରତିଶବ୍ଦ-ବିପରୀତ, କାରକ, ଅବ୍ୟୟ, ଉପସର୍ଗ, କ୍ରିୟା, ଣତ୍ୱ-ଷତ୍ୱ, ସନ୍ଧି, କୃଦନ୍ତ, ତଦ୍ଧିତ, ପଦ ପରିବର୍ତ୍ତନ, ବାକ୍ୟ, ଉକ୍ତି ଓ ବାଚ୍ୟ।" },
  { href: "/computer", badge: "⌘", name: "Computer", count: "3,000 Qs · 10 chapters", desc: "Basics, hardware & software, OS, I/O devices, MS Office, Internet & E-mail, Digital Payments, Cyber Safety, Social Media, and Govt Digital Services." },
  { href: "/gk", badge: "◈", name: "GK", count: "2,500 Qs · 5 chapters", desc: "Economy, General Science, Geography, History, and Indian Polity — 500 MCQs per chapter with full PDF explanations." },
  { href: "/physics", badge: "⚛", name: "Physics", count: "3,000 Qs · 10 chapters", desc: "Electrostatics, Current Electricity, Magnetism, EMI & AC, Optics, Dual Nature, Atoms & Nuclei, Semiconductor Electronics, EM Waves, and Oscillations & Waves." },
  { href: "/computer-comm", badge: "⌨", name: "Computer (Communication Constable)", count: "3,600 Qs · 12 chapters", desc: "Computer Fundamentals, Hardware & Software, OS, Number Systems, C & Python Programming, Algorithms & Flowcharts, Problem Solving, Data Structures, Database & SQL, Networks, Cyber Security, and Digital Communication." },
];

let cachedOverview: { userId: string; attempts: AttemptRow[]; inProgress: ActiveAttemptRow[] } | null = null;

export default function OverviewPage() {
  const { user, loaded, signOut } = useSession();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [inProgress, setInProgress] = useState<ActiveAttemptRow[]>([]);
  const [posterForceOpen, setPosterForceOpen] = useState(false);
  const [offerLive, setOfferLive] = useState(false);

  useEffect(() => {
    const sync = () => setOfferLive(isLaunchOfferActive());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const justVerified = useSyncExternalStore(
    () => () => undefined,
    () => new URLSearchParams(window.location.search).get("verified") === "1",
    () => false
  );

  useEffect(() => {
    if (!user) {
      cachedOverview = null;
      return;
    }
    let cancelled = false;
    fetch("/api/attempts/recent?limit=8", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { attempts?: AttemptRow[]; inProgress?: ActiveAttemptRow[] } | null) => {
        if (data) {
          cachedOverview = {
            userId: user.id,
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

  const activeAttempts = user && cachedOverview?.userId === user.id && !attempts.length ? cachedOverview.attempts : user ? attempts : [];
  const activeInProgress = user && cachedOverview?.userId === user.id && !inProgress.length ? cachedOverview.inProgress : user ? inProgress : [];

  const average = activeAttempts.length
    ? Math.round(activeAttempts.reduce((sum, item) => sum + item.scorePercent, 0) / activeAttempts.length)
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

      <LaunchOfferPopup
        shouldAutoShow={loaded && (!user || (user.role === "STUDENT" && !user.pack.active))}
        forceOpen={posterForceOpen}
        onForceOpenHandled={() => setPosterForceOpen(false)}
      />

      {offerLive && (!user || (user.role === "STUDENT" && !user.pack.active)) && (
        <div className="launch-offer-strip" role="region" aria-label="New Year 2027 Launch Offer">
          <div className="launch-offer-strip-copy">
            <strong>🎉 New Year 50% OFF — Pay ₹{LAUNCH_OFFER_PRICE_INR} (Auto ₹99 after Jan 2, 12:00 AM)</strong>
            <span>48 Hours Only · Jan 1 &amp; Jan 2 · 6 Months Full Access</span>
          </div>
          <div className="launch-offer-strip-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setPosterForceOpen(true)}
            >
              View Poster
            </button>
            <Link className="btn btn-primary btn-sm" href="/payment">
              Claim ₹{LAUNCH_OFFER_PRICE_INR} ↗
            </Link>
          </div>
        </div>
      )}

      <section className="hero-card">
        <div>
          <div className="kicker">ODISHA POLICE · OSSC · OSSSC</div>
          <h1>
            Practice smart, score with <em>confidence.</em>
          </h1>
          <p>
            37,900+ verified MCQs (29,700 chapter-wise across 8 subjects + 8,200 full-length Paper 1 &amp; Paper 2 mocks)—with instant autosave, keyboard shortcuts, and detailed solutions.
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
            <b>37.9k+</b>
            <span>177 TESTS · 8 SUBJECTS</span>
          </div>
          <div className="hero-floating-pill">Autosave Ready</div>
        </div>
      </section>

      {user && activeInProgress.length > 0 && (
        <div className="app-banner">
          <div className="app-banner-copy">
            <b>Resume active test</b>
            <span>
              {activeInProgress[0].subject} · {activeInProgress[0].title} ({activeInProgress[0].answeredCount} answered · {Math.ceil(activeInProgress[0].secondsLeft / 60)} min left)
            </span>
          </div>
          <Link
            className="btn btn-primary btn-sm"
            href={subjectRoute(activeInProgress[0].subject)}
          >
            Open {activeInProgress[0].subject} ↗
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
            <b>{activeAttempts.length}</b>
          </article>
          <article className="stat-card">
            <small>Recent average</small>
            <b>{activeAttempts.length ? `${average}%` : "—"}</b>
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
            <p>+3 marks per correct answer, -0.25 negative marking per wrong pick, and 0 for unattempted questions.</p>
            <div className="chapter-tile-foot">
              <span>+3 / -0.25 scheme</span>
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
            <div className="kicker">RECENT ATTEMPTS</div>
            <h2>Your saved scores</h2>
            <p>{user ? "Latest submissions across all subjects." : "Sign in to view your saved attempt history."}</p>
          </div>
        </div>
        <div className="history-panel">
          {activeAttempts.length ? (
            activeAttempts.map((item) => (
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
            <div className="empty-box">Complete a mock test in Reasoning, English, Math, Odia, Computer, GK, Physics, or Computer (Communication Constable) to track your progress here.</div>
          )}
        </div>
      </section>

      <section className="panel-card" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
        <div>
          <div className="kicker">JOIN OUR COMMUNITY</div>
          <h2 style={{ margin: "4px 0 4px" }}>Updates, tips &amp; support</h2>
          <p style={{ margin: 0, color: "var(--ink-muted)", fontSize: 14 }}>
            Follow Exam Odia on Instagram, Telegram, and WhatsApp for daily exam updates, notices, and quick help.
          </p>
        </div>
        <SocialLinks />
      </section>

      <footer className="app-footer">
        <span>© 2027 Exam Odia · Odisha Police · OSSC · OSSSC</span>
        <SocialLinks compact />
      </footer>
    </StudyShell>
  );
}
