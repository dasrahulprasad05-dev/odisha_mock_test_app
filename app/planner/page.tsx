"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import SocialLinks from "@/components/social-links";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";
import {
  addDaysPlain,
  dayDiffPlain,
  formatPlainDate,
  todayPlainDateIST,
} from "@/lib/planner-dates";

type PlannerTask = {
  id: string;
  dayNumber: number;
  timeSlot: string;
  title: string;
  subject: string | null;
  completed: boolean;
  position: number;
};

type StudyPlanData = {
  id: string;
  title: string;
  startDate: string;
  totalDays: number;
  dailyHours: number;
  tasks: PlannerTask[];
};

const SUBJECT_TAGS = [
  "Odia",
  "English",
  "Reasoning",
  "Math",
  "Computer",
  "GK",
  "Physics",
  "Computer (Communication Constable)",
  "Paper 1",
  "Paper 2",
  "Revision",
];

const QUICK_TIME_SLOTS = [
  "06:00 AM – 07:30 AM",
  "08:00 AM – 09:30 AM",
  "10:30 AM – 12:30 PM",
  "04:00 PM – 06:00 PM",
  "07:00 PM – 08:30 PM",
  "09:00 PM – 10:00 PM",
];

const DAY_PRESETS = [7, 15, 30, 45, 60, 90];
const HOUR_PRESETS = [2, 4, 6, 8];

export default function StudyPlannerPage() {
  const { user, loaded: sessionLoaded, signOut } = useSession();
  const [plan, setPlan] = useState<StudyPlanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [showOverviewGrid, setShowOverviewGrid] = useState(false);

  // Schedule setup state
  const [title, setTitle] = useState("My Odisha Exam Study Plan");
  const [startDate, setStartDate] = useState(() => todayPlainDateIST());
  const [totalDays, setTotalDays] = useState(30);
  const [dailyHours, setDailyHours] = useState(4);

  // Active selected day (1..totalDays)
  const [selectedDay, setSelectedDay] = useState(1);

  // New task form state
  const [newTimeSlot, setNewTimeSlot] = useState("06:30 AM – 08:00 AM");
  const [newSubject, setNewSubject] = useState("Odia");
  const [newTitle, setNewTitle] = useState("");

  // Inline task editing
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTimeSlot, setEditTimeSlot] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editTitle, setEditTitle] = useState("");

  const syncFormFromPlan = useCallback((loadedPlan: StudyPlanData) => {
    setTitle(loadedPlan.title);
    setStartDate(loadedPlan.startDate);
    setTotalDays(loadedPlan.totalDays);
    setDailyHours(loadedPlan.dailyHours);

    const diff = dayDiffPlain(loadedPlan.startDate, todayPlainDateIST());
    if (diff !== null && diff >= 0 && diff < loadedPlan.totalDays) {
      setSelectedDay(diff + 1);
    } else {
      setSelectedDay((prev) => Math.min(loadedPlan.totalDays, Math.max(1, prev)));
    }
  }, []);

  useEffect(() => {
    if (!sessionLoaded || !user) return;
    let cancelled = false;
    fetch("/api/planner", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("Your timetable planner could not be loaded.");
        const data = (await response.json()) as { plan: StudyPlanData | null };
        return data.plan;
      })
      .then((loadedPlan) => {
        if (cancelled) return;
        setPlan(loadedPlan);
        if (loadedPlan) syncFormFromPlan(loadedPlan);
      })
      .catch((error) => {
        if (!cancelled) {
          setNotice(error instanceof Error ? error.message : "Could not load your study plan.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionLoaded, syncFormFromPlan, user]);

  async function saveSchedule(autoFill: boolean) {
    if (!user || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const clampedDays = Math.max(1, Math.min(180, Math.round(Number(totalDays) || 30)));
      const clampedHours = Math.max(0.5, Math.min(16, Number(dailyHours) || 4));
      const response = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_settings",
          title: title.trim() || "My Odisha Exam Study Plan",
          startDate,
          totalDays: clampedDays,
          dailyHours: clampedHours,
          autoFill,
        }),
      });
      const data = (await response.json()) as { plan?: StudyPlanData; error?: string };
      if (!response.ok || !data.plan) throw new Error(data.error ?? "Schedule could not be saved.");
      setPlan(data.plan);
      syncFormFromPlan(data.plan);
      setNotice(
        autoFill
          ? `Saved ${data.plan.totalDays}-day study plan starting ${formatPlainDate(data.plan.startDate)} with starter timeline tasks.`
          : `Saved ${data.plan.totalDays}-day schedule (${formatPlainDate(data.plan.startDate)} to ${formatPlainDate(addDaysPlain(data.plan.startDate, data.plan.totalDays - 1))}).`,
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Schedule could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function addTask(event: React.FormEvent) {
    event.preventDefault();
    if (!plan || !newTitle.trim() || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/planner/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayNumber: selectedDay,
          timeSlot: newTimeSlot.trim() || "Anytime",
          title: newTitle.trim(),
          subject: newSubject.trim() || null,
        }),
      });
      const data = (await response.json()) as { task?: PlannerTask; error?: string };
      if (!response.ok || !data.task) throw new Error(data.error ?? "Task could not be added.");
      setPlan((prev) => (prev ? { ...prev, tasks: [...prev.tasks, data.task!] } : prev));
      setNewTitle("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Task could not be added.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTask(task: PlannerTask) {
    if (!plan) return;
    const nextCompleted = !task.completed;
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t)),
          }
        : prev,
    );
    try {
      const response = await fetch("/api/planner/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle",
          taskId: task.id,
          completed: nextCompleted,
        }),
      });
      if (!response.ok) throw new Error("Could not update task status.");
    } catch (error) {
      // Revert optimistic toggle if network failed
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t)),
            }
          : prev,
      );
      setNotice(error instanceof Error ? error.message : "Could not update task.");
    }
  }

  async function saveTaskEdit(taskId: string) {
    if (!plan || !editTitle.trim() || saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/planner/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          taskId,
          timeSlot: editTimeSlot.trim() || "Anytime",
          title: editTitle.trim(),
          subject: editSubject.trim() || null,
        }),
      });
      const data = (await response.json()) as { task?: PlannerTask; error?: string };
      if (!response.ok || !data.task) throw new Error(data.error ?? "Task could not be updated.");
      setPlan((prev) =>
        prev
          ? { ...prev, tasks: prev.tasks.map((t) => (t.id === taskId ? data.task! : t)) }
          : prev,
      );
      setEditingTaskId(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Task could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTask(taskId: string) {
    if (!plan) return;
    const deletedTask = plan.tasks.find((t) => t.id === taskId);
    setPlan((prev) => (prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev));
    try {
      const response = await fetch(`/api/planner/tasks?id=${encodeURIComponent(taskId)}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Could not delete task.");
    } catch (error) {
      if (deletedTask) {
        setPlan((prev) =>
          prev && !prev.tasks.some((t) => t.id === deletedTask.id)
            ? { ...prev, tasks: [...prev.tasks, deletedTask] }
            : prev,
        );
      }
      setNotice(error instanceof Error ? error.message : "Could not delete task.");
    }
  }

  async function markAllDay(completed: boolean) {
    if (!plan || saving) return;
    const targetDay = selectedDay;
    const prevDayStates = new Map(
      plan.tasks.filter((t) => t.dayNumber === targetDay).map((t) => [t.id, t.completed]),
    );
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.dayNumber === targetDay ? { ...t, completed } : t)),
          }
        : prev,
    );
    try {
      const response = await fetch("/api/planner/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_day",
          dayNumber: targetDay,
          completed,
        }),
      });
      if (!response.ok) throw new Error("Could not update Day tasks.");
    } catch (error) {
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                prevDayStates.has(t.id) ? { ...t, completed: prevDayStates.get(t.id)! } : t,
              ),
            }
          : prev,
      );
      setNotice(error instanceof Error ? error.message : "Could not update Day tasks.");
    }
  }

  async function runDayAction(action: "copy_day" | "clear_day" | "clear_all", scope?: "next" | "all") {
    if (!plan || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const body =
        action === "copy_day"
          ? { action: "copy_day", fromDay: selectedDay, scope: scope ?? "next" }
          : action === "clear_day"
            ? { action: "clear_day", dayNumber: selectedDay }
            : { action: "clear_all" };
      const response = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as { plan?: StudyPlanData; error?: string };
      if (!response.ok || !data.plan) throw new Error(data.error ?? "Action failed.");
      setPlan(data.plan);
      if (action === "copy_day") {
        setNotice(
          scope === "all"
            ? `Copied Day ${selectedDay} timeline to all remaining days (Day ${selectedDay + 1}–Day ${data.plan.totalDays}).`
            : `Copied Day ${selectedDay} timeline to Day ${selectedDay + 1}.`,
        );
      } else if (action === "clear_day") {
        setNotice(`Cleared tasks on Day ${selectedDay}.`);
      } else {
        setNotice("Cleared all tasks so you can build a fresh custom timetable.");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setSaving(false);
    }
  }

  const endDate = useMemo(() => addDaysPlain(startDate, Math.max(1, totalDays) - 1), [startDate, totalDays]);

  const activeStartDate = plan?.startDate ?? startDate;
  const activeTotalDays = plan?.totalDays ?? totalDays;

  const daysSummary = useMemo(() => {
    const map = new Map<number, { total: number; done: number; percent: number }>();
    const tasks = plan?.tasks ?? [];
    for (let d = 1; d <= activeTotalDays; d += 1) {
      map.set(d, { total: 0, done: 0, percent: 0 });
    }
    for (const task of tasks) {
      if (task.dayNumber < 1 || task.dayNumber > activeTotalDays) continue;
      const entry = map.get(task.dayNumber) ?? { total: 0, done: 0, percent: 0 };
      entry.total += 1;
      if (task.completed) entry.done += 1;
      map.set(task.dayNumber, entry);
    }
    for (const entry of map.values()) {
      entry.percent = entry.total > 0 ? Math.round((entry.done / entry.total) * 100) : 0;
    }
    return map;
  }, [activeTotalDays, plan?.tasks]);

  const overallStats = useMemo(() => {
    let totalTasks = 0;
    let doneTasks = 0;
    let completedDays = 0;
    let plannedDays = 0;
    for (const entry of daysSummary.values()) {
      totalTasks += entry.total;
      doneTasks += entry.done;
      if (entry.total > 0) {
        plannedDays += 1;
        if (entry.done === entry.total) completedDays += 1;
      }
    }
    const overallPercent = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    return { totalTasks, doneTasks, completedDays, plannedDays, overallPercent };
  }, [daysSummary]);

  const selectedDayTasks = useMemo(
    () =>
      (plan?.tasks ?? [])
        .filter((task) => task.dayNumber === selectedDay)
        .sort((a, b) => a.position - b.position),
    [plan?.tasks, selectedDay],
  );

  const selectedDayStat = daysSummary.get(selectedDay) ?? { total: 0, done: 0, percent: 0 };
  const selectedCalendarDate = addDaysPlain(activeStartDate, selectedDay - 1);

  return (
    <StudyShell
      active="planner"
      breadcrumb="Study Planner"
      user={user}
      loaded={sessionLoaded}
      onSignOut={() => void signOut()}
    >
      {notice && (
        <div className="app-notice" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      <section className="hero-card">
        <div>
          <div className="kicker">PERSONAL STUDY TIMETABLE</div>
          <h1>
            Plan your days, track <em>daily goals.</em>
          </h1>
          <p>
            Pick your start date, choose how many days you want to prepare (e.g., 30 days from today), set your daily study hours, build your timeline, and check off completed goals to see Day 1 progress (0% → 100%).
          </p>
          <div className="hero-actions">
            <Link className="btn btn-secondary" href="/dashboard">
              My Dashboard ↗
            </Link>
            <Link className="btn btn-secondary" href="/paper-1">
              Paper 1 Mock
            </Link>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-badge-card">
            <small>DAY {selectedDay} GOAL</small>
            <b>{selectedDayStat.percent}%</b>
            <span>
              {selectedDayStat.done}/{selectedDayStat.total} TASKS DONE
            </span>
          </div>
          <div className="hero-floating-pill">{activeTotalDays}-Day Plan</div>
        </div>
      </section>

      {sessionLoaded && !user ? (
        <div className="app-banner is-warning">
          <div className="app-banner-copy">
            <b>Sign in to save your study timetable across devices</b>
            <span>
              Your daily schedule, custom date range, and checkboxes sync directly to your account.{" "}
              <Link href="/login">Sign in</Link> · <Link href="/register">Create account</Link>
            </span>
          </div>
        </div>
      ) : loading ? (
        <div className="panel-card empty-box">Loading your Study Timetable Planner…</div>
      ) : (
        <>
          <section className="panel-card planner-panel" style={{ marginBottom: 18 }}>
            <div className="section-head" style={{ marginBottom: 14 }}>
              <div>
                <div className="kicker">1 · SCHEDULE SETTINGS</div>
                <h2>Start date, duration &amp; available study hours</h2>
              </div>
              <span className="status-pill is-active">
                {formatPlainDate(startDate)} → {formatPlainDate(endDate)} ({totalDays} days)
              </span>
            </div>

            <div className="planner-setup-grid">
              <div className="field">
                <label htmlFor="planner-title">Study plan name</label>
                <input
                  id="planner-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My 30-Day Odisha Police Plan"
                />
              </div>

              <div className="field">
                <label htmlFor="planner-start">Start date (Day 1)</label>
                <input
                  id="planner-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="planner-days">Study days (flexible 1–180)</label>
                <input
                  id="planner-days"
                  type="number"
                  min={1}
                  max={180}
                  value={totalDays}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") return;
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) setTotalDays(Math.max(1, Math.min(180, Math.round(parsed))));
                  }}
                />
                <div className="planner-preset-row">
                  {DAY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`planner-chip ${totalDays === preset ? "is-active" : ""}`}
                      onClick={() => setTotalDays(preset)}
                    >
                      {preset}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="planner-hours">Hours available per day</label>
                <input
                  id="planner-hours"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") return;
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) setDailyHours(Math.max(0.5, Math.min(16, parsed)));
                  }}
                />
                <div className="planner-preset-row">
                  {HOUR_PRESETS.map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      className={`planner-chip ${dailyHours === hrs ? "is-active" : ""}`}
                      onClick={() => setDailyHours(hrs)}
                    >
                      {hrs}h/day
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="planner-calculated-banner">
              <span>
                <strong>Day 1:</strong> {formatPlainDate(startDate, true)} ·{" "}
                <strong>Day {totalDays}:</strong> {formatPlainDate(endDate, true)} ·{" "}
                <strong>Daily budget:</strong> {dailyHours} hrs/day
              </span>
              <div className="planner-setup-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={saving}
                  onClick={() => void saveSchedule(plan === null)}
                >
                  {saving ? "Saving…" : plan ? "Update dates & hours" : "Create study plan ↗"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={saving}
                  onClick={() => void saveSchedule(true)}
                >
                  Auto-fill {totalDays}-day routine ✨
                </button>
              </div>
            </div>
          </section>

          {plan && (
            <>
              <div className="stats-grid" style={{ marginBottom: 18 }}>
                <article className="stat-card">
                  <small>Day {selectedDay} completion</small>
                  <b style={{ color: selectedDayStat.percent === 100 ? "var(--success)" : "var(--accent)" }}>
                    {selectedDayStat.percent}%
                  </b>
                  <span>
                    {selectedDayStat.done} of {selectedDayStat.total} tasks checked
                  </span>
                </article>
                <article className="stat-card">
                  <small>Overall plan progress</small>
                  <b>{overallStats.overallPercent}%</b>
                  <span>
                    {overallStats.doneTasks} / {overallStats.totalTasks} tasks completed
                  </span>
                </article>
                <article className="stat-card">
                  <small>Days finished (100%)</small>
                  <b style={{ color: "var(--success)" }}>
                    {overallStats.completedDays} <i>/ {plan.totalDays}</i>
                  </b>
                  <span>{overallStats.plannedDays} days have tasks planned</span>
                </article>
                <article className="stat-card">
                  <small>Schedule window</small>
                  <b style={{ fontSize: 18 }}>{plan.totalDays} Days</b>
                  <span>
                    {formatPlainDate(plan.startDate)} → {formatPlainDate(addDaysPlain(plan.startDate, plan.totalDays - 1))}
                  </span>
                </article>
              </div>

              <div className="panel-card" style={{ padding: "14px 18px", marginBottom: 18 }}>
                <div className="planner-progress-head">
                  <label htmlFor="overall-plan-progress">
                    <strong>{plan.title}</strong> · {overallStats.overallPercent}% total completion
                  </label>
                  <span>
                    {overallStats.doneTasks}/{overallStats.totalTasks} checked
                  </span>
                </div>
                <progress
                  id="overall-plan-progress"
                  className="planner-progress"
                  value={overallStats.overallPercent}
                  max={100}
                />
              </div>

              <section style={{ marginBottom: 18 }}>
                <div className="section-head" style={{ marginBottom: 10 }}>
                  <div>
                    <div className="kicker">2 · PICK A DAY ({plan.startDate} TO {addDaysPlain(plan.startDate, plan.totalDays - 1)})</div>
                    <h2>Daily progress &amp; timeline</h2>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowOverviewGrid((v) => !v)}
                  >
                    {showOverviewGrid ? "Hide all-days grid ▴" : `View all ${plan.totalDays} days grid ▾`}
                  </button>
                </div>

                {showOverviewGrid && (
                  <div className="planner-all-days-grid">
                    {Array.from({ length: plan.totalDays }, (_, idx) => {
                      const dayNum = idx + 1;
                      const stat = daysSummary.get(dayNum) ?? { total: 0, done: 0, percent: 0 };
                      const calDate = addDaysPlain(plan.startDate, idx);
                      const isDone = stat.total > 0 && stat.percent === 100;
                      const isSelected = dayNum === selectedDay;
                      return (
                        <button
                          key={dayNum}
                          type="button"
                          className={`planner-day-card ${isSelected ? "is-selected" : ""} ${isDone ? "is-done" : ""}`}
                          onClick={() => {
                            setSelectedDay(dayNum);
                            setShowOverviewGrid(false);
                          }}
                        >
                          <small>Day {dayNum}</small>
                          <b>{stat.percent}%</b>
                          <span>{formatPlainDate(calDate)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="filter-pills is-scrollable" role="tablist" aria-label="Study days">
                  {Array.from({ length: plan.totalDays }, (_, idx) => {
                    const dayNum = idx + 1;
                    const stat = daysSummary.get(dayNum) ?? { total: 0, done: 0, percent: 0 };
                    const dateLabel = formatPlainDate(addDaysPlain(plan.startDate, idx));
                    const isSelected = dayNum === selectedDay;
                    const isDone = stat.total > 0 && stat.percent === 100;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className={`${isSelected ? "active" : ""} ${isDone && !isSelected ? "planner-tab-done" : ""}`}
                        onClick={(event) => {
                          setSelectedDay(dayNum);
                          event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                        }}
                      >
                        Day {dayNum} · {dateLabel.replace(/ \d{4}$/, "")} ({stat.percent}%)
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="panel-card planner-panel">
                <div className="planner-day-header">
                  <div>
                    <div className="kicker">DAY {selectedDay} OF {plan.totalDays}</div>
                    <h2>{formatPlainDate(selectedCalendarDate, true)}</h2>
                    <div className="planner-day-meter">
                      <span
                        className={`status-pill ${
                          selectedDayStat.percent === 100
                            ? "is-active"
                            : selectedDayStat.total > 0
                              ? ""
                              : "is-inactive"
                        }`}
                      >
                        Day {selectedDay}: {selectedDayStat.percent}%{" "}
                        {selectedDayStat.percent === 100 && selectedDayStat.total > 0 ? "Complete ✓" : ""}
                      </span>
                      <progress
                        aria-label={`Day ${selectedDay} completion percentage`}
                        className="planner-progress is-compact"
                        value={selectedDayStat.percent}
                        max={100}
                      />
                    </div>
                  </div>
                  <div className="planner-day-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={selectedDay <= 1}
                      onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                    >
                      ← Prev day
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={selectedDay >= plan.totalDays}
                      onClick={() => setSelectedDay((d) => Math.min(plan.totalDays, d + 1))}
                    >
                      Next day →
                    </button>
                    {selectedDayTasks.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void markAllDay(selectedDayStat.percent < 100)}
                      >
                        {selectedDayStat.percent === 100 ? "Uncheck all" : "Check all 100% ✓"}
                      </button>
                    )}
                  </div>
                </div>

                <form className="planner-add-form" onSubmit={(e) => void addTask(e)}>
                  <div className="planner-add-fields">
                    <div className="field">
                      <label htmlFor="new-slot">Timeline / hours</label>
                      <input
                        id="new-slot"
                        type="text"
                        maxLength={60}
                        value={newTimeSlot}
                        onChange={(e) => setNewTimeSlot(e.target.value)}
                        placeholder="e.g. 06:30 AM – 08:00 AM"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="new-subject">Subject / focus</label>
                      <select
                        id="new-subject"
                        value={newSubject}
                        onChange={(e) => setNewSubject(e.target.value)}
                      >
                        {SUBJECT_TAGS.map((tag) => (
                          <option key={tag} value={tag}>
                            {tag}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field planner-goal-field">
                      <label htmlFor="new-goal">What to do on Day {selectedDay}</label>
                      <input
                        id="new-goal"
                        type="text"
                        maxLength={280}
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Write chapter, target Qs, revision or mock goal…"
                        required
                      />
                    </div>
                  </div>
                  <div className="planner-add-foot">
                    <div className="planner-preset-row">
                      {QUICK_TIME_SLOTS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          className={`planner-chip ${newTimeSlot === slot ? "is-active" : ""}`}
                          onClick={() => setNewTimeSlot(slot)}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !newTitle.trim()}>
                      + Add to Day {selectedDay}
                    </button>
                  </div>
                </form>

                {selectedDayTasks.length ? (
                  <div className="planner-task-list">
                    {selectedDayTasks.map((task) => {
                      const isEditing = editingTaskId === task.id;
                      return (
                        <div
                          key={task.id}
                          className={`planner-task-row ${task.completed ? "is-completed" : ""}`}
                        >
                          {isEditing ? (
                            <div className="planner-edit-inline">
                              <input
                                type="text"
                                aria-label="Edit time slot"
                                maxLength={60}
                                value={editTimeSlot}
                                onChange={(e) => setEditTimeSlot(e.target.value)}
                              />
                              <select
                                aria-label="Edit subject"
                                value={editSubject}
                                onChange={(e) => setEditSubject(e.target.value)}
                              >
                                <option value="">General</option>
                                {SUBJECT_TAGS.map((tag) => (
                                  <option key={tag} value={tag}>
                                    {tag}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                aria-label="Edit task description"
                                maxLength={280}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                              />
                              <div className="planner-edit-btns">
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => void saveTaskEdit(task.id)}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => setEditingTaskId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <label className="planner-task-check-label">
                                <input
                                  type="checkbox"
                                  className="planner-checkbox"
                                  checked={task.completed}
                                  onChange={() => void toggleTask(task)}
                                />
                                <span className="planner-task-body">
                                  <span className="planner-task-meta">
                                    <span className="planner-time-pill">{task.timeSlot}</span>
                                    {task.subject && <span className="planner-subject-pill">{task.subject}</span>}
                                  </span>
                                  <strong className="planner-task-title">{task.title}</strong>
                                </span>
                              </label>
                              <div className="planner-task-controls">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => {
                                    setEditingTaskId(task.id);
                                    setEditTimeSlot(task.timeSlot);
                                    setEditSubject(task.subject ?? "");
                                    setEditTitle(task.title);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  aria-label={`Delete task ${task.title}`}
                                  onClick={() => void deleteTask(task.id)}
                                >
                                  ✕
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty-box" style={{ padding: "24px 16px" }}>
                    No tasks planned for Day {selectedDay} ({formatPlainDate(selectedCalendarDate)}) yet. Add a time slot and goal above, or copy another day&apos;s timeline.
                  </div>
                )}

                <div className="planner-bottom-tools">
                  {selectedDayTasks.length > 0 && selectedDay < plan.totalDays && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={saving}
                        onClick={() => void runDayAction("copy_day", "next")}
                      >
                        Copy Day {selectedDay} → Day {selectedDay + 1}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={saving}
                        onClick={() => void runDayAction("copy_day", "all")}
                      >
                        Apply Day {selectedDay} to all remaining days
                      </button>
                    </>
                  )}
                  {selectedDayTasks.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={saving}
                      onClick={() => void runDayAction("clear_day")}
                    >
                      Clear Day {selectedDay}
                    </button>
                  )}
                  {plan.tasks.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={saving}
                      onClick={() => void runDayAction("clear_all")}
                    >
                      Clear entire plan
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          <footer className="app-footer">
            <span>© 2027 Exam Odia · Personal Study Planner</span>
            <SocialLinks compact />
          </footer>
        </>
      )}
    </StudyShell>
  );
}
