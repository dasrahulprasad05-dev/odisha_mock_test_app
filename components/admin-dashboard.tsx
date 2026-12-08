"use client";

import { useCallback, useEffect, useState } from "react";
import SitePreferences from "@/components/site-preferences";

type Grant = { id: string; startsAt: string; expiresAt: string; status: "ACTIVE" | "SUSPENDED" | "REVOKED" };
type Student = { id: string; displayName: string; email: string; disabledAt: string | null; createdAt: string; accessGrants: Grant[] };

export default function AdminDashboard() {
  const [students, setStudents] = useState<Student[]>([]);
  const [days, setDays] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState("");
  const [workingId, setWorkingId] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/admin/students", { cache: "no-store" });
    const data = await response.json() as { error?: string; students?: Student[] };
    if (!response.ok) throw new Error(data.error ?? "Admin data could not be loaded.");
    setStudents(data.students ?? []);
  }, []);
  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" }).then((response) => response.json()).then((data: { user: { role: string } | null }) => {
      if (!data.user) window.location.assign("/login");
      else if (data.user.role !== "ADMIN") window.location.assign("/support");
      else void load().catch((error) => setNotice(error instanceof Error ? error.message : "Admin data could not be loaded."));
    }).catch(() => setNotice("Sign in with an administrator account."));
  }, [load]);
  async function changeAccess(studentId: string, action: "grant" | "suspend" | "revoke") {
    setWorkingId(studentId); setNotice("");
    try {
      const response = await fetch("/api/admin/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, studentId, ...(action === "grant" ? { days: days[studentId] ?? 30 } : {}) }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Access could not be changed.");
      setNotice(action === "grant" ? "Test pack access granted." : action === "suspend" ? "Test pack access suspended." : "Test pack access revoked.");
      await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Access could not be changed."); }
    finally { setWorkingId(""); }
  }
  return <main className="english-shell"><aside className="english-sidebar"><a className="english-brand" href="/reasoning"><span className="english-brand-icon">o</span><span>odisha<span>prep</span><small>ADMIN WORKSPACE</small></span></a><div className="english-nav-label">ADMIN</div><nav className="english-nav"><a className="active" href="/admin">♧ &nbsp;Students &amp; access</a><a href="/support">✉ &nbsp;Support inbox</a><a href="/reasoning">▦ &nbsp;Practice site</a></nav><div className="english-profile"><span>A</span><div><b>Administrator</b><small>Protected workspace</small></div></div></aside><section className="english-main"><header className="english-topbar"><div>You are here <span>/</span> <b>Admin</b></div><div className="english-topbar-tools"><SitePreferences /><button className="english-secondary" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.assign("/login"); }}>Sign out</button></div></header><div className="english-content admin-content"><section className="support-page-head"><div className="english-kicker">ADMINISTRATOR WORKSPACE</div><h1>Student accounts</h1><p>Manage test-pack access and reply to private Support conversations.</p><a className="english-primary" href="/support">Open support inbox <span>↗</span></a></section>{notice && <div className="account-notice" role="status">{notice}</div>}<section className="admin-student-list"><div className="admin-list-head"><h2>Registered students</h2><span>{students.length} accounts shown</span></div>{students.map((student) => { const grant = student.accessGrants[0]; const active = grant?.status === "ACTIVE" && new Date(grant.expiresAt) > new Date(); return <article className="admin-student" key={student.id}><div className="admin-student-name"><span>{student.displayName.slice(0, 1).toUpperCase()}</span><div><b>{student.displayName}</b><small>{student.email}</small><small>Joined {new Date(student.createdAt).toLocaleDateString()}</small></div></div><div className="admin-access-state"><small>PACK ACCESS</small><b className={active ? "access-active" : "access-inactive"}>{active ? `Active until ${new Date(grant.expiresAt).toLocaleDateString()}` : grant?.status === "SUSPENDED" ? "Suspended" : "No active access"}</b></div><div className="admin-access-actions"><label>Days<input type="number" min={1} max={365} value={days[student.id] ?? 30} onChange={(event) => setDays((previous) => ({ ...previous, [student.id]: Number(event.target.value) }))} /></label><button disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "grant")}>Grant / extend</button>{active && <button className="admin-suspend" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "suspend")}>Suspend</button>}{grant && grant.status !== "REVOKED" && <button className="admin-revoke" disabled={workingId === student.id} onClick={() => void changeAccess(student.id, "revoke")}>Revoke</button>}</div></article>; })}{!students.length && <p className="admin-empty">No students have registered yet.</p>}</section></div></section></main>;
}
