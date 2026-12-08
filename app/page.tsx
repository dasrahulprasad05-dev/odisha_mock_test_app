"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SitePreferences from "@/components/site-preferences";
import StudySidebar from "@/components/study-sidebar";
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

const SUBJECTS = [
  { href: "/reasoning", badge: "▦", name: "Reasoning", count: "2,800 questions · 28 chapters", desc: "Chapter-wise, 100-question full mock, and 56-question expected set with visual figures." },
  { href: "/english", badge: "Ab", name: "English", count: "1,800 questions · 6 chapters", desc: "Vocabulary, synonyms, one-word substitution, idioms, articles, and prepositions." },
  { href: "/math", badge: "∑", name: "Math", count: "1,200 questions · 4 chapters", desc: "Number system, simplification, HCF/LCM, decimals, fractions, and percentages." },
  { href: "/odia", badge: "ଓ", name: "Odia", count: "900 questions · 3 chapters", desc: "ଶବ୍ଦ ଭେଦ, ଲିଙ୍ଗ-ବଚନ-ପୁରୁଷ, ଓ ବିଶେଷ୍ୟ ଉପରେ ବିସ୍ତୃତ ବ୍ୟାଖ୍ୟା ସହିତ ଅଭ୍ୟାସ।" },
];

export default function OverviewPage() {
  const { user, loaded, signOut } = useSession();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/attempts/recent?limit=8", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { attempts?: AttemptRow[] } | null) => {
        if (!cancelled && data?.attempts) setAttempts(data.attempts);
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
    <main className="english-shell">
      <StudySidebar
        active="overview"
        user={user}
        noteTitle="Steady daily practice."
        noteBody="Pick a subject below, set your timer, and track every attempt in your account."
        noteHref="/reasoning"
        noteLabel="Start Reasoning ↗"
      />
      <section className="english-main">
        <header className="english-topbar">
          <div>
            You are here <span>/</span> <b>Overview</b>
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
              loaded && (
                <Link className="english-secondary" href="/login">
                  Sign in
                </Link>
              )
            )}
          </div>
        </header>

        <div className="english-content">
          <section className="english-welcome">
            <div>
              <div className="english-kicker">ODISHA POLICE · OSSC · OSSSC</div>
              <h1>
                Practice smart,
                <br />
                <em>score with confidence.</em>
              </h1>
              <p>
                6,700+ curated mock questions across Reasoning, English, Math, and Odia—with server-side grading, autosave, and explanations.
              </p>
              <div className="overview-cta-row">
                <Link className="english-primary" href="/reasoning">
                  Open Reasoning <span>↗</span>
                </Link>
                {!user && loaded && (
                  <Link className="english-secondary" href="/register">
                    Create student account
                  </Link>
                )}
                {user?.role === "STUDENT" && !user.pack.active && (
                  <Link className="english-secondary" href="/support">
                    Request pack activation
                  </Link>
                )}
              </div>
            </div>
            <div className="english-welcome-art" aria-hidden="true">
              <span className="english-orbit english-orbit-one" />
              <span className="english-orbit english-orbit-two" />
              <div className="english-book">
                <small>ODISHA PREP</small>
                <b>6.7k</b>
                <span>CHAPTER · FULL · EXPECTED</span>
                <i>✳</i>
              </div>
              <span className="english-art-badge">
                4<br />
                <small>Subjects</small>
              </span>
            </div>
          </section>

          {user && (
            <section className="overview-stats">
              <article>
                <small>Account status</small>
                <b>{user.role === "ADMIN" ? "Admin" : user.pack.active ? "Active pack" : "Inactive pack"}</b>
              </article>
              <article>
                <small>Tests completed</small>
                <b>{attempts.length}</b>
              </article>
              <article>
                <small>Recent average</small>
                <b>{attempts.length ? `${average}%` : "—"}</b>
              </article>
              <article>
                <small>Pack expiry</small>
                <b>{user.pack.expiresAt && user.pack.active ? new Date(user.pack.expiresAt).toLocaleDateString() : "—"}</b>
              </article>
            </section>
          )}

          <section className="english-library">
            <div className="english-library-head">
              <div>
                <div className="english-kicker">SUBJECT ROOMS</div>
                <h2>Choose a subject</h2>
                <p>Select any subject to browse chapters, configure your timer, and review detailed solutions.</p>
              </div>
            </div>
            <div className="english-chapter-grid">
              {SUBJECTS.map((sub, idx) => (
                <Link key={sub.href} href={sub.href} className="english-chapter-card overview-subject-card">
                  <div className={`english-chapter-index chapter-color-${idx % 2}`}>
                    <span>0{idx + 1}</span>
                    <b>{sub.badge}</b>
                  </div>
                  <div className="english-chapter-details">
                    <small>{sub.count.toUpperCase()}</small>
                    <h3>{sub.name}</h3>
                    <p>{sub.desc}</p>
                  </div>
                  <span className="english-chapter-open">Open {sub.name} ↗</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="english-history">
            <div className="english-library-head">
              <div>
                <div className="english-kicker">RECENT ATTEMPTS</div>
                <h2>Your saved scores</h2>
                <p>{user ? "Latest submissions across all subjects." : "Sign in to view your saved attempt history."}</p>
              </div>
            </div>
            <div className="english-history-panel">
              {attempts.length ? (
                attempts.map((item) => (
                  <article key={item.id}>
                    <span>✳</span>
                    <div>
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
                    <strong>{item.scorePercent}%</strong>
                    <i>
                      {item.correctCount}/{item.total}
                    </i>
                  </article>
                ))
              ) : (
                <div className="english-history-empty">
                  <b>No saved attempts yet.</b>
                  <span>Complete a mock test in Reasoning, English, Math, or Odia to track your progress here.</span>
                </div>
              )}
            </div>
          </section>

          <footer className="english-footer">
            <span>© 2026 Odisha Prep</span>
            <span>Mock tests for Odisha Police · OSSC · OSSSC</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
