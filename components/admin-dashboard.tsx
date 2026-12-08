"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import SitePreferences from "@/components/site-preferences";

type Grant = { id: string; startsAt: string; expiresAt: string; status: "ACTIVE" | "SUSPENDED" | "REVOKED" };
type Student = { id: string; displayName: string; email: string; disabledAt: string | null; createdAt: string; accessGrants: Grant[] };
type AdminTest = {
  id: string;
  title: string;
  slug: string;
  subject: string;
  chapter: string | null;
  category: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  durationMins: number;
  totalMarks: number;
  _count: { questions: number; attempts: number };
};

export default function AdminDashboard() {
  const router = useRouter();
  const [students, setStudents] = useState<Student[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [tests, setTests] = useState<AdminTest[]>([]);
  const [tab, setTab] = useState<"students" | "tests">("students");
  const [days, setDays] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState("");
  const [workingId, setWorkingId] = useState("");

  const loadStudents = useCallback(async (queryText: string, pageNum: number) => {
    const params = new URLSearchParams({ page: String(pageNum) });
    if (queryText.trim()) params.set("q", queryText.trim());
    const response = await fetch(`/api/admin/students?${params.toString()}`, { cache: "no-store" });
    const data = (await response.json()) as { error?: string; students?: Student[]; total?: number };
    if (!response.ok) throw new Error(data.error ?? "Admin data could not be loaded.");
    setStudents(data.students ?? []);
    setTotalStudents(data.total ?? 0);
  }, []);

  const loadTests = useCallback(async () => {
    const response = await fetch("/api/admin/tests", { cache: "no-store" });
    const data = (await response.json()) as { error?: string; tests?: AdminTest[] };
    if (!response.ok) throw new Error(data.error ?? "Tests could not be loaded.");
    setTests(data.tests ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (data: { user: { role: string } | null }) => {
        if (cancelled) return;
        if (!data.user) {
          router.push("/login");
          return;
        }
        if (data.user.role !== "ADMIN") {
          router.push("/support");
          return;
        }
        try {
          await Promise.all([loadStudents("", 1), loadTests()]);
        } catch (error) {
          if (!cancelled) setNotice(error instanceof Error ? error.message : "Admin data could not be loaded.");
        }
      })
      .catch(() => {
        if (!cancelled) setNotice("Sign in with an administrator account.");
      });
    return () => {
      cancelled = true;
    };
  }, [loadStudents, loadTests, router]);

  async function changeAccess(studentId: string, action: "grant" | "suspend" | "revoke" | "disable" | "enable") {
    const rawDays = days[studentId] ?? 30;
    const validDays = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365 ? rawDays : 30;
    setWorkingId(studentId);
    setNotice("");
    try {
      const response = await fetch("/api/admin/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, studentId, ...(action === "grant" ? { days: validDays } : {}) }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Access could not be changed.");
      const labels: Record<typeof action, string> = {
        grant: "Test pack access granted / extended.",
        suspend: "Test pack access suspended.",
        revoke: "Test pack access revoked.",
        disable: "Student account disabled.",
        enable: "Student account re-enabled.",
      };
      setNotice(labels[action]);
      await loadStudents(search, page);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Access could not be changed.");
    } finally {
      setWorkingId("");
    }
  }

  async function updateTestStatus(testId: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
    setWorkingId(testId);
    setNotice("");
    try {
      const response = await fetch("/api/admin/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-status", testId, status }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Test status could not be updated.");
      setNotice(`Test marked ${status.toLowerCase()}.`);
      await loadTests();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Test status could not be updated.");
    } finally {
      setWorkingId("");
    }
  }

  async function bulkPublishSubject(subject: "English" | "Math" | "Odia" | "Reasoning" | "ALL", status: "DRAFT" | "PUBLISHED") {
    setWorkingId(`bulk-${subject}`);
    setNotice("");
    try {
      const response = await fetch("/api/admin/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish-subject", subject, status }),
      });
      const data = (await response.json()) as { error?: string; updatedCount?: number };
      if (!response.ok) throw new Error(data.error ?? "Tests could not be updated.");
      setNotice(`Updated ${data.updatedCount ?? 0} test(s) to ${status.toLowerCase()}.`);
      await loadTests();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tests could not be updated.");
    } finally {
      setWorkingId("");
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const draftCount = tests.filter((t) => t.status === "DRAFT").length;
  const publishedCount = tests.filter((t) => t.status === "PUBLISHED").length;

  return (
    <main className="english-shell">
      <aside className="english-sidebar">
        <Link className="english-brand" href="/">
          <span className="english-brand-icon">o</span>
          <span>
            odisha<span>prep</span>
            <small>ADMIN WORKSPACE</small>
          </span>
        </Link>
        <div className="english-nav-label">ADMIN</div>
        <nav className="english-nav">
          <button type="button" className={tab === "students" ? "active" : ""} onClick={() => setTab("students")}>
            <span>♧</span>Students &amp; access
          </button>
          <button type="button" className={tab === "tests" ? "active" : ""} onClick={() => setTab("tests")}>
            <span>▤</span>Tests &amp; publishing ({draftCount} draft)
          </button>
          <Link href="/support">
            <span>✉</span>Support inbox
          </Link>
          <Link href="/">
            <span>▦</span>Practice site
          </Link>
        </nav>
        <div className="english-profile">
          <span>A</span>
          <div>
            <b>Administrator</b>
            <small>Protected workspace</small>
          </div>
        </div>
      </aside>
      <section className="english-main">
        <header className="english-topbar">
          <div>
            You are here <span>/</span> <b>Admin</b>
          </div>
          <div className="english-topbar-tools">
            <SitePreferences />
            <button className="english-secondary" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </header>
        <div className="english-content admin-content">
          <section className="support-page-head">
            <div className="english-kicker">ADMINISTRATOR WORKSPACE</div>
            <h1>{tab === "students" ? "Student accounts" : "Test library & publishing"}</h1>
            <p>
              {tab === "students"
                ? "Grant, extend, suspend, or revoke test-pack access and manage student accounts."
                : `${publishedCount} published, ${draftCount} draft tests in PostgreSQL. Publish tests to make them visible to students.`}
            </p>
            <div className="admin-head-actions">
              <Link className="english-primary" href="/support">
                Open support inbox <span>↗</span>
              </Link>
              <button className="english-secondary" onClick={() => setTab(tab === "students" ? "tests" : "students")}>
                {tab === "students" ? `Manage tests (${tests.length})` : `Manage students (${totalStudents})`}
              </button>
            </div>
          </section>

          {notice && (
            <div className="account-notice" role="status">
              {notice}
            </div>
          )}

          {tab === "students" ? (
            <section className="admin-student-list">
              <div className="admin-list-head">
                <div>
                  <h2>Registered students</h2>
                  <span>
                    Showing {students.length} of {totalStudents} accounts
                  </span>
                </div>
                <form
                  className="admin-search-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setPage(1);
                    void loadStudents(search, 1).catch((err) => setNotice(err instanceof Error ? err.message : "Search failed."));
                  }}
                >
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name or email…"
                    aria-label="Search students"
                  />
                  <button className="english-secondary" type="submit">
                    Search
                  </button>
                </form>
              </div>
              {students.map((student) => {
                const grant = student.accessGrants[0];
                const active = grant?.status === "ACTIVE" && new Date(grant.expiresAt) > new Date();
                return (
                  <article className="admin-student" key={student.id}>
                    <div className="admin-student-name">
                      <span>{student.displayName.slice(0, 1).toUpperCase()}</span>
                      <div>
                        <b>
                          {student.displayName} {student.disabledAt ? "(Disabled)" : ""}
                        </b>
                        <small>{student.email}</small>
                        <small>Joined {new Date(student.createdAt).toLocaleDateString()}</small>
                      </div>
                    </div>
                    <div className="admin-access-state">
                      <small>PACK ACCESS</small>
                      <b className={active ? "access-active" : "access-inactive"}>
                        {active
                          ? `Active until ${new Date(grant.expiresAt).toLocaleDateString()}`
                          : grant?.status === "SUSPENDED"
                            ? "Suspended"
                            : "No active access"}
                      </b>
                    </div>
                    <div className="admin-access-actions">
                      <label>
                        Days
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={days[student.id] ?? 30}
                          onChange={(event) => {
                            const val = Number(event.target.value);
                            setDays((previous) => ({ ...previous, [student.id]: Number.isFinite(val) ? val : 30 }));
                          }}
                        />
                      </label>
                      <button disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "grant")}>
                        {active ? "Extend" : "Grant"}
                      </button>
                      {active && (
                        <button className="admin-suspend" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "suspend")}>
                          Suspend
                        </button>
                      )}
                      {grant && grant.status !== "REVOKED" && (
                        <button className="admin-revoke" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "revoke")}>
                          Revoke
                        </button>
                      )}
                      <button
                        className={student.disabledAt ? "" : "admin-revoke"}
                        disabled={workingId === student.id}
                        onClick={() => void changeAccess(student.id, student.disabledAt ? "enable" : "disable")}
                      >
                        {student.disabledAt ? "Enable" : "Disable"}
                      </button>
                    </div>
                  </article>
                );
              })}
              {!students.length && <p className="admin-empty">No matching students found.</p>}
              {totalStudents > 100 && (
                <div className="admin-pagination">
                  <button
                    className="english-secondary"
                    disabled={page <= 1}
                    onClick={() => {
                      const prev = page - 1;
                      setPage(prev);
                      void loadStudents(search, prev);
                    }}
                  >
                    ← Previous
                  </button>
                  <span>
                    Page {page} of {Math.ceil(totalStudents / 100)}
                  </span>
                  <button
                    className="english-secondary"
                    disabled={page * 100 >= totalStudents}
                    onClick={() => {
                      const next = page + 1;
                      setPage(next);
                      void loadStudents(search, next);
                    }}
                  >
                    Next →
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="admin-student-list">
              <div className="admin-list-head">
                <div>
                  <h2>Imported tests ({tests.length})</h2>
                  <span>Publish reviewed tests before students log in</span>
                </div>
                <div className="admin-bulk-actions">
                  <button className="english-primary" disabled={Boolean(workingId)} onClick={() => void bulkPublishSubject("ALL", "PUBLISHED")}>
                    Publish all
                  </button>
                  {(["Reasoning", "English", "Math", "Odia"] as const).map((subject) => (
                    <button key={subject} className="english-secondary" disabled={Boolean(workingId)} onClick={() => void bulkPublishSubject(subject, "PUBLISHED")}>
                      Publish {subject}
                    </button>
                  ))}
                </div>
              </div>
              {tests.map((test) => (
                <article className="admin-student" key={test.id}>
                  <div className="admin-student-name">
                    <span>{test.subject.slice(0, 1)}</span>
                    <div>
                      <b>{test.title}</b>
                      <small>
                        {test.subject} · {test.category} · {test._count.questions || test.totalMarks} questions · {test.durationMins} mins
                      </small>
                      <small>
                        {test.slug} · {test._count.attempts} attempts
                      </small>
                    </div>
                  </div>
                  <div className="admin-access-state">
                    <small>STATUS</small>
                    <b className={test.status === "PUBLISHED" ? "access-active" : "access-inactive"}>{test.status}</b>
                  </div>
                  <div className="admin-access-actions">
                    {test.status !== "PUBLISHED" && (
                      <button disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "PUBLISHED")}>
                        Publish
                      </button>
                    )}
                    {test.status === "PUBLISHED" && (
                      <button className="admin-suspend" disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "DRAFT")}>
                        Move to draft
                      </button>
                    )}
                    {test.status !== "ARCHIVED" && (
                      <button className="admin-revoke" disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "ARCHIVED")}>
                        Archive
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {!tests.length && <p className="admin-empty">No tests seeded in PostgreSQL yet. Run the seed commands first.</p>}
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
