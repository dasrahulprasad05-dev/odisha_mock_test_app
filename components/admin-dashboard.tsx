"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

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
  const { user, loaded, signOut } = useSession();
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
    if (!loaded) return;
    if (!user) {
      router.push("/login");
      return;
    }
    if (user.role !== "ADMIN") {
      router.push("/support");
      return;
    }
    let cancelled = false;
    Promise.all([
      fetch("/api/admin/students?page=1", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/tests", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([sData, tData]: [{ error?: string; students?: Student[]; total?: number }, { error?: string; tests?: AdminTest[] }]) => {
        if (cancelled) return;
        if (sData.error) throw new Error(sData.error);
        if (tData.error) throw new Error(tData.error);
        setStudents(sData.students ?? []);
        setTotalStudents(sData.total ?? 0);
        setTests(tData.tests ?? []);
      })
      .catch((error) => {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Admin data could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, user, router]);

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

  const draftCount = tests.filter((t) => t.status === "DRAFT").length;
  const publishedCount = tests.filter((t) => t.status === "PUBLISHED").length;

  return (
    <StudyShell
      active="admin"
      breadcrumb={tab === "students" ? "Admin · Students" : "Admin · Tests"}
      user={user}
      loaded={loaded}
      onSignOut={() => void signOut()}
      extraNav={
        <>
          <button type="button" className={`app-nav-link ${tab === "students" ? "active" : ""}`} onClick={() => setTab("students")}>
            <span className="app-nav-icon">👥</span>Students ({totalStudents})
          </button>
          <button type="button" className={`app-nav-link ${tab === "tests" ? "active" : ""}`} onClick={() => setTab("tests")}>
            <span className="app-nav-icon">▤</span>Tests ({draftCount} draft)
          </button>
        </>
      }
    >
      <div className="section-head">
        <div>
          <div className="kicker">ADMINISTRATOR WORKSPACE</div>
          <h2>{tab === "students" ? "Student accounts & access" : "Test library & publishing"}</h2>
          <p>
            {tab === "students"
              ? "Grant, extend, suspend, or revoke test-pack access and manage student accounts."
              : `${publishedCount} published, ${draftCount} draft tests in PostgreSQL.`}
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button className={`btn ${tab === "students" ? "btn-primary" : "btn-secondary"} btn-sm`} onClick={() => setTab("students")}>
            Students ({totalStudents})
          </button>
          <button className={`btn ${tab === "tests" ? "btn-primary" : "btn-secondary"} btn-sm`} onClick={() => setTab("tests")}>
            Tests &amp; publishing ({tests.length})
          </button>
          <Link className="btn btn-secondary btn-sm" href="/support">
            Support inbox ↗
          </Link>
        </div>
      </div>

      {notice && (
        <div className="app-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {tab === "students" ? (
        <section className="panel-card">
          <div className="admin-list-head">
            <div>
              <h2>Registered students</h2>
              <span>
                Showing {students.length} of {totalStudents} accounts
              </span>
            </div>
            <form
              style={{ display: "flex", gap: 8, alignItems: "center" }}
              onSubmit={(event) => {
                event.preventDefault();
                setPage(1);
                void loadStudents(search, 1).catch((err) => setNotice(err instanceof Error ? err.message : "Search failed."));
              }}
            >
              <label className="search-input-wrap" style={{ width: 220 }}>
                <span>⌕</span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email…" aria-label="Search students" />
              </label>
              <button className="btn btn-secondary btn-sm" type="submit">
                Search
              </button>
            </form>
          </div>

          {students.map((student) => {
            const grant = student.accessGrants[0];
            const active = grant?.status === "ACTIVE" && new Date(grant.expiresAt) > new Date();
            return (
              <article className="admin-row" key={student.id}>
                <div className="admin-person">
                  <span className="app-avatar">{student.displayName.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <b>
                      {student.displayName} {student.disabledAt ? "(Disabled)" : ""}
                    </b>
                    <small>{student.email}</small>
                    <small>Joined {new Date(student.createdAt).toLocaleDateString()}</small>
                  </div>
                </div>
                <div>
                  <span className={`status-pill ${active ? "is-active" : "is-inactive"}`}>
                    {active
                      ? `Active until ${new Date(grant.expiresAt).toLocaleDateString()}`
                      : grant?.status === "SUSPENDED"
                        ? "Suspended"
                        : "No active access"}
                  </span>
                </div>
                <div className="admin-actions">
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--ink-muted)" }}>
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
                  <button className="btn btn-primary btn-sm" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "grant")}>
                    {active ? "Extend" : "Grant"}
                  </button>
                  {active && (
                    <button className="btn btn-warning btn-sm" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "suspend")}>
                      Suspend
                    </button>
                  )}
                  {grant && grant.status !== "REVOKED" && (
                    <button className="btn btn-danger btn-sm" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "revoke")}>
                      Revoke
                    </button>
                  )}
                  <button
                    className={`btn btn-sm ${student.disabledAt ? "btn-secondary" : "btn-danger"}`}
                    disabled={workingId === student.id}
                    onClick={() => void changeAccess(student.id, student.disabledAt ? "enable" : "disable")}
                  >
                    {student.disabledAt ? "Enable" : "Disable"}
                  </button>
                </div>
              </article>
            );
          })}

          {!students.length && <div className="empty-box">No matching students found.</div>}

          {totalStudents > 100 && (
            <div className="admin-list-head" style={{ borderTop: "1px solid var(--border)", borderBottom: 0 }}>
              <button
                className="btn btn-secondary btn-sm"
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
                className="btn btn-secondary btn-sm"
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
        <section className="panel-card">
          <div className="admin-list-head">
            <div>
              <h2>Imported tests ({tests.length})</h2>
              <span>Publish reviewed tests to make them available to students</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <button className="btn btn-primary btn-sm" disabled={Boolean(workingId)} onClick={() => void bulkPublishSubject("ALL", "PUBLISHED")}>
                Publish all
              </button>
              {(["Reasoning", "English", "Math", "Odia"] as const).map((subject) => (
                <button
                  key={subject}
                  className="btn btn-secondary btn-sm"
                  disabled={Boolean(workingId)}
                  onClick={() => void bulkPublishSubject(subject, "PUBLISHED")}
                >
                  Publish {subject}
                </button>
              ))}
            </div>
          </div>

          {tests.map((test) => (
            <article className="admin-row" key={test.id}>
              <div className="admin-person">
                <span className="app-avatar">{test.subject.slice(0, 1)}</span>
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
              <div>
                <span className={`status-pill ${test.status === "PUBLISHED" ? "is-active" : "is-inactive"}`}>{test.status}</span>
              </div>
              <div className="admin-actions">
                {test.status !== "PUBLISHED" && (
                  <button className="btn btn-primary btn-sm" disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "PUBLISHED")}>
                    Publish
                  </button>
                )}
                {test.status === "PUBLISHED" && (
                  <button className="btn btn-warning btn-sm" disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "DRAFT")}>
                    Move to draft
                  </button>
                )}
                {test.status !== "ARCHIVED" && (
                  <button className="btn btn-danger btn-sm" disabled={workingId === test.id} onClick={() => void updateTestStatus(test.id, "ARCHIVED")}>
                    Archive
                  </button>
                )}
              </div>
            </article>
          ))}
          {!tests.length && <div className="empty-box">No tests seeded in PostgreSQL yet.</div>}
        </section>
      )}
    </StudyShell>
  );
}
