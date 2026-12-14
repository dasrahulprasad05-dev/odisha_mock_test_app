"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

type Grant = { id: string; startsAt: string; expiresAt: string; status: "ACTIVE" | "SUSPENDED" | "REVOKED" };
type Student = { id: string; displayName: string; email: string; disabledAt: string | null; createdAt: string; accessGrants: Grant[] };
type AdminPayment = {
  id: string;
  payerName: string;
  transactionRef: string;
  amountInr: number;
  planDays: number;
  note: string | null;
  status: "PENDING" | "APPROVED" | "DECLINED";
  createdAt: string;
  reviewedAt: string | null;
  student: { id: string; displayName: string; email: string };
};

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
  const [subjectFilter, setSubjectFilter] = useState<
    | "ALL"
    | "Reasoning"
    | "English"
    | "Math"
    | "Odia"
    | "Computer"
    | "GK"
    | "Physics"
    | "Computer (Communication Constable)"
    | "Paper 1"
    | "Paper 2"
  >("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED">("ALL");
  const [testSearch, setTestSearch] = useState("");
  const [tab, setTab] = useState<"students" | "payments" | "tests">("students");
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentDays, setPaymentDays] = useState<Record<string, number>>({});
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

  const loadPayments = useCallback(async () => {
    const response = await fetch("/api/admin/payments", { cache: "no-store" });
    const data = (await response.json()) as { error?: string; requests?: AdminPayment[] };
    if (!response.ok) throw new Error(data.error ?? "Payment requests could not be loaded.");
    setPayments(data.requests ?? []);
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
      fetch("/api/admin/payments", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(
        ([sData, tData, pData]: [
          { error?: string; students?: Student[]; total?: number },
          { error?: string; tests?: AdminTest[] },
          { error?: string; requests?: AdminPayment[] },
        ]) => {
          if (cancelled) return;
          if (sData.error) throw new Error(sData.error);
          if (tData.error) throw new Error(tData.error);
          if (pData.error) throw new Error(pData.error);
          setStudents(sData.students ?? []);
          setTotalStudents(sData.total ?? 0);
          setTests(tData.tests ?? []);
          setPayments(pData.requests ?? []);
        },
      )
      .catch((error) => {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Admin data could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, user, router]);

  async function reviewPayment(requestId: string, action: "approve" | "decline", defaultDays: number) {
    const rawDays = paymentDays[requestId] ?? defaultDays;
    const validDays = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 730 ? rawDays : defaultDays;
    setWorkingId(requestId);
    setNotice("");
    try {
      const response = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "approve" ? { action: "approve", requestId, days: validDays } : { action: "decline", requestId },
        ),
      });
      const data = (await response.json()) as {
        error?: string;
        emailSent?: boolean;
        emailReason?: string | null;
      };
      if (!response.ok) throw new Error(data.error ?? "Payment action failed.");
      if (action === "approve") {
        setNotice(
          data.emailSent
            ? `Payment approved (${validDays} days) and confirmation email sent.`
            : "Payment approved and pack access activated.",
        );
      } else {
        setNotice("Payment request declined (UTR remains blocked from reuse).");
      }
      await Promise.all([loadPayments(), loadStudents(search, page)]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Payment action failed.");
    } finally {
      setWorkingId("");
    }
  }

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
      const data = (await response.json()) as {
        error?: string;
        emailSent?: boolean;
        emailReason?: string | null;
      };
      if (!response.ok) throw new Error(data.error ?? "Access could not be changed.");
      const grantMessage = data.emailSent
        ? "Test pack access granted / extended and confirmation email sent."
        : data.emailReason === "NOT_CONFIGURED"
          ? "Test pack access granted / extended (confirmation email skipped: email API key not configured)."
          : "Test pack access granted / extended (confirmation email could not be delivered).";
      const labels: Record<typeof action, string> = {
        grant: grantMessage,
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

  async function bulkPublishSubject(
    subject:
      | "English"
      | "Math"
      | "Odia"
      | "Reasoning"
      | "Computer"
      | "GK"
      | "Physics"
      | "Computer (Communication Constable)"
      | "Paper 1"
      | "Paper 2"
      | "ALL",
    status: "DRAFT" | "PUBLISHED",
  ) {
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

  async function publishPendingTests(
    subject:
      | "English"
      | "Math"
      | "Odia"
      | "Reasoning"
      | "Computer"
      | "GK"
      | "Physics"
      | "Computer (Communication Constable)"
      | "Paper 1"
      | "Paper 2"
      | "ALL",
    pendingIds: string[],
  ) {
    if (!pendingIds.length) return;
    setWorkingId(`pending-${subject}`);
    setNotice("");
    try {
      const response = await fetch("/api/admin/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish-pending", subject, testIds: pendingIds }),
      });
      const data = (await response.json()) as { error?: string; updatedCount?: number };
      if (!response.ok) throw new Error(data.error ?? "Pending tests could not be published.");
      setNotice(`Published ${data.updatedCount ?? 0} pending test(s).`);
      await loadTests();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Pending tests could not be published.");
    } finally {
      setWorkingId("");
    }
  }

  const draftCount = tests.filter((t) => t.status === "DRAFT").length;
  const publishedCount = tests.filter((t) => t.status === "PUBLISHED").length;
  const pendingPaymentsCount = payments.filter((p) => p.status === "PENDING").length;

  const subjectCounts = useMemo(() => {
    const counts = {
      ALL: tests.length,
      Reasoning: 0,
      English: 0,
      Math: 0,
      Odia: 0,
      Computer: 0,
      GK: 0,
      Physics: 0,
      "Computer (Communication Constable)": 0,
      "Paper 1": 0,
      "Paper 2": 0,
    };
    for (const test of tests) {
      if (test.subject in counts) {
        counts[test.subject as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [tests]);

  const subjectScopedTests = useMemo(
    () => (subjectFilter === "ALL" ? tests : tests.filter((test) => test.subject === subjectFilter)),
    [tests, subjectFilter],
  );

  const statusCounts = useMemo(() => {
    const counts = { ALL: subjectScopedTests.length, PUBLISHED: 0, DRAFT: 0, ARCHIVED: 0 };
    for (const test of subjectScopedTests) {
      counts[test.status] += 1;
    }
    return counts;
  }, [subjectScopedTests]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return subjectScopedTests.filter((test) => {
      if (statusFilter !== "ALL" && test.status !== statusFilter) return false;
      if (!q) return true;
      return (
        test.title.toLowerCase().includes(q) ||
        test.slug.toLowerCase().includes(q) ||
        test.subject.toLowerCase().includes(q) ||
        (test.chapter ?? "").toLowerCase().includes(q) ||
        test.category.toLowerCase().includes(q)
      );
    });
  }, [subjectScopedTests, statusFilter, testSearch]);

  const filteredPendingTests = useMemo(
    () => filteredTests.filter((test) => test.status === "DRAFT"),
    [filteredTests],
  );

  return (
    <StudyShell
      active="admin"
      breadcrumb={tab === "students" ? "Admin · Students" : tab === "payments" ? "Admin · Payments" : "Admin · Tests"}
      user={user}
      loaded={loaded}
      onSignOut={() => void signOut()}
      extraNav={
        <>
          <button type="button" className={`app-nav-link ${tab === "students" ? "active" : ""}`} onClick={() => setTab("students")}>
            <span className="app-nav-icon">👥</span>Students ({totalStudents})
          </button>
          <button type="button" className={`app-nav-link ${tab === "payments" ? "active" : ""}`} onClick={() => setTab("payments")}>
            <span className="app-nav-icon">₹</span>Payments ({pendingPaymentsCount} pending)
          </button>
          <button type="button" className={`app-nav-link ${tab === "tests" ? "active" : ""}`} onClick={() => setTab("tests")}>
            <span className="app-nav-icon">▤</span>Tests ({draftCount} pending)
          </button>
        </>
      }
    >
      <div className="section-head">
        <div>
          <div className="kicker">ADMINISTRATOR WORKSPACE</div>
          <h2>
            {tab === "students"
              ? "Student accounts & access"
              : tab === "payments"
                ? "UPI payment & UTR verification"
                : "Test library & publishing"}
          </h2>
          <p>
            {tab === "students"
              ? "Grant, extend, suspend, or revoke test-pack access and manage student accounts."
              : tab === "payments"
                ? `${pendingPaymentsCount} pending UPI/UTR submissions awaiting verification.`
                : `${publishedCount} published, ${draftCount} pending (draft) tests in PostgreSQL.`}
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button className={`btn ${tab === "students" ? "btn-primary" : "btn-secondary"} btn-sm`} onClick={() => setTab("students")}>
            Students ({totalStudents})
          </button>
          <button className={`btn ${tab === "payments" ? "btn-primary" : "btn-secondary"} btn-sm`} onClick={() => setTab("payments")}>
            Payments ({pendingPaymentsCount})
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
                        const raw = event.target.value;
                        const val = Number(raw);
                        if (raw === "" || !Number.isFinite(val)) return;
                        setDays((previous) => ({ ...previous, [student.id]: Math.max(1, Math.min(365, Math.round(val))) }));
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
                  void loadStudents(search, prev).catch((err) =>
                    setNotice(err instanceof Error ? err.message : "Students could not be loaded."),
                  );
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
                  void loadStudents(search, next).catch((err) =>
                    setNotice(err instanceof Error ? err.message : "Students could not be loaded."),
                  );
                }}
              >
                Next →
              </button>
            </div>
          )}
        </section>
      ) : tab === "payments" ? (
        <section className="panel-card">
          <div className="admin-list-head">
            <div>
              <h2>UPI Payment &amp; UTR Queue ({payments.length})</h2>
              <span>Verify 12-digit UTR numbers against your Merchant UPI app before approving</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadPayments()}>
              Refresh ↻
            </button>
          </div>
          {payments.map((req) => (
            <article className="admin-row" key={req.id}>
              <div className="admin-person">
                <span className="app-avatar">₹</span>
                <div>
                  <b>
                    UTR: {req.transactionRef} · ₹{req.amountInr}
                  </b>
                  <small>
                    {req.student.displayName} ({req.student.email})
                  </small>
                  <small>
                    Payer: {req.payerName} · {new Date(req.createdAt).toLocaleString()}
                  </small>
                </div>
              </div>
              <div>
                <span
                  className={`status-pill ${
                    req.status === "APPROVED" ? "is-active" : req.status === "PENDING" ? "is-inactive" : ""
                  }`}
                >
                  {req.status}
                </span>
              </div>
              <div className="admin-actions">
                {req.status === "PENDING" ? (
                  <>
                    <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--ink-muted)" }}>
                      Days
                      <input
                        type="number"
                        min={1}
                        max={730}
                        value={paymentDays[req.id] ?? req.planDays}
                        onChange={(event) => {
                          const raw = event.target.value;
                          const val = Number(raw);
                          if (raw === "" || !Number.isFinite(val)) return;
                          setPaymentDays((prev) => ({
                            ...prev,
                            [req.id]: Math.max(1, Math.min(730, Math.round(val))),
                          }));
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={workingId === req.id}
                      onClick={() => void reviewPayment(req.id, "approve", req.planDays)}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={workingId === req.id}
                      onClick={() => void reviewPayment(req.id, "decline", req.planDays)}
                    >
                      Decline
                    </button>
                  </>
                ) : (
                  <small style={{ color: "var(--ink-muted)" }}>
                    {req.reviewedAt ? `Reviewed ${new Date(req.reviewedAt).toLocaleDateString()}` : req.status}
                  </small>
                )}
              </div>
            </article>
          ))}
          {!payments.length && <div className="empty-box">No payment UTR submissions yet.</div>}
        </section>
      ) : (
        <section className="panel-card">
          <div className="admin-list-head">
            <div>
              <h2>
                {subjectFilter === "ALL" ? "Imported tests" : `${subjectFilter} tests`} ({filteredTests.length}
                {filteredTests.length !== tests.length ? ` of ${tests.length}` : ""})
              </h2>
              <span>Filter by subject or status, then publish reviewed tests to students</span>
            </div>
            <div className="admin-actions" role="toolbar" aria-label="Test publishing actions">
              <label className="search-input-wrap" style={{ width: 220 }}>
                <span>⌕</span>
                <input
                  value={testSearch}
                  onChange={(event) => setTestSearch(event.target.value)}
                  placeholder="Title, chapter, or slug…"
                  aria-label="Search tests"
                />
              </label>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                aria-disabled={Boolean(workingId) || filteredPendingTests.length === 0}
                disabled={Boolean(workingId) || filteredPendingTests.length === 0}
                onClick={() => void publishPendingTests(subjectFilter, filteredPendingTests.map((t) => t.id))}
              >
                Publish pending ({filteredPendingTests.length})
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={Boolean(workingId)}
                onClick={() => void bulkPublishSubject(subjectFilter, "PUBLISHED")}
              >
                Publish {subjectFilter === "ALL" ? "all" : subjectFilter}
              </button>
              {subjectFilter !== "ALL" && (
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  disabled={Boolean(workingId)}
                  onClick={() => void bulkPublishSubject(subjectFilter, "DRAFT")}
                >
                  Draft {subjectFilter}
                </button>
              )}
            </div>
          </div>

          <div className="admin-filter-bar">
            <div className="filter-pills is-scrollable" role="tablist" aria-label="Filter tests by subject">
              {(
                [
                  "ALL",
                  "Reasoning",
                  "English",
                  "Math",
                  "Odia",
                  "Computer",
                  "GK",
                  "Physics",
                  "Computer (Communication Constable)",
                  "Paper 1",
                  "Paper 2",
                ] as const
              ).map((subject) => (
                <button
                  key={subject}
                  type="button"
                  role="tab"
                  aria-selected={subjectFilter === subject}
                  className={subjectFilter === subject ? "active" : ""}
                  onClick={() => setSubjectFilter(subject)}
                >
                  {subject === "ALL" ? "All subjects" : subject} ({subjectCounts[subject]})
                </button>
              ))}
            </div>
            <div className="filter-pills is-compact is-scrollable" role="tablist" aria-label="Filter tests by status">
              {(
                [
                  ["ALL", "All status"],
                  ["PUBLISHED", "Published"],
                  ["DRAFT", "Pending"],
                  ["ARCHIVED", "Archived"],
                ] as const
              ).map(([statusKey, label]) => (
                <button
                  key={statusKey}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === statusKey}
                  className={statusFilter === statusKey ? "active" : ""}
                  onClick={() => setStatusFilter(statusKey)}
                >
                  {label} ({statusCounts[statusKey]})
                </button>
              ))}
            </div>
          </div>

          {filteredTests.map((test) => (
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
          {!tests.length ? (
            <div className="empty-box">No tests seeded in PostgreSQL yet.</div>
          ) : (
            !filteredTests.length && (
              <div className="empty-box">
                <p style={{ margin: "0 0 10px" }}>No tests match the selected filters.</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSubjectFilter("ALL");
                    setStatusFilter("ALL");
                    setTestSearch("");
                  }}
                >
                  Reset filters
                </button>
              </div>
            )
          )}
        </section>
      )}
    </StudyShell>
  );
}
