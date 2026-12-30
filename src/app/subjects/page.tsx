"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Server,
  Sparkles,
  Trash2,
  UserCircle2,
} from "lucide-react";
import { usePlanner } from "@/components/PlannerContext";
import { PageError, PageLoading } from "@/components/PageState";
import { cn, hexToRgba, SUBJECT_COLORS } from "@/lib/utils";

export default function SubjectsSettingsPage() {
  const {
    loading,
    error,
    refresh,
    user,
    subjects,
    tasks,
    preferences,
    meta,
    createSubject,
    deleteSubject,
    savePreferences,
    resetDemo,
    signOut,
  } = usePlanner();

  // New subject form
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [credits, setCredits] = useState("4");
  const [instructor, setInstructor] = useState("");
  const [color, setColor] = useState(SUBJECT_COLORS[0]);

  // Preferences form
  const [studentName, setStudentName] = useState(preferences.studentName);
  const [semester, setSemester] = useState(preferences.semester);
  const [dailyStudyHours, setDailyStudyHours] = useState(preferences.dailyStudyHours);
  const [weekendStudyHours, setWeekendStudyHours] = useState(preferences.weekendStudyHours);
  const [preferredStartHour, setPreferredStartHour] = useState(preferences.preferredStartHour);
  const [focusMinutes, setFocusMinutes] = useState(preferences.focusMinutes);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(preferences.shortBreakMinutes);
  const [longBreakMinutes, setLongBreakMinutes] = useState(preferences.longBreakMinutes);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    setStudentName(preferences.studentName);
    setSemester(preferences.semester);
    setDailyStudyHours(preferences.dailyStudyHours);
    setWeekendStudyHours(preferences.weekendStudyHours);
    setPreferredStartHour(preferences.preferredStartHour);
    setFocusMinutes(preferences.focusMinutes);
    setShortBreakMinutes(preferences.shortBreakMinutes);
    setLongBreakMinutes(preferences.longBreakMinutes);
  }, [preferences]);

  if (loading) return <PageLoading />;
  if (error) return <PageError message={error} onRetry={refresh} />;

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    const ok = await createSubject({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      credits: Math.max(0.5, Number(credits) || 3),
      instructor: instructor.trim() || undefined,
      color,
    });
    if (ok) {
      setName("");
      setCode("");
      setInstructor("");
      const nextColorIdx = (SUBJECT_COLORS.indexOf(color) + 1) % SUBJECT_COLORS.length;
      setColor(SUBJECT_COLORS[nextColorIdx]);
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    await savePreferences({
      studentName: studentName.trim() || "Student",
      semester: semester.trim() || "Spring 2027",
      dailyStudyHours,
      weekendStudyHours,
      preferredStartHour,
      focusMinutes,
      shortBreakMinutes,
      longBreakMinutes,
    });
    setSavingPrefs(false);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="font-serif text-4xl text-ink">Subjects &amp; Settings</h1>
        <p className="text-sm text-ink-muted mt-1">
          Manage your courses, study capacity, Pomodoro defaults, and AI backend configuration.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Subjects List & Creator */}
        <section className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-border bg-surface shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-ink">Enrolled Subjects</h2>
              </div>
              <span className="text-xs text-ink-muted tabular-nums">
                {subjects.reduce((s, x) => s + x.credits, 0)} total credits
              </span>
            </div>

            <div className="divide-y divide-border/70">
              {subjects.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-ink-muted">
                  No courses added yet. Add your first course below to start organizing tasks and exams.
                </div>
              ) : (
                subjects.map((sub) => {
                  const count = tasks.filter((t) => t.subjectId === sub.id).length;
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-canvas/40 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-[11px] font-bold shrink-0"
                          style={{
                            backgroundColor: hexToRgba(sub.color, 0.14),
                            color: sub.color,
                          }}
                        >
                          {sub.code.replace(/\s+/g, "").slice(0, 5)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">{sub.name}</p>
                          <p className="text-xs text-ink-muted">
                            {sub.code} · {sub.credits} credits
                            {sub.instructor ? ` · ${sub.instructor}` : ""} · {count} task
                            {count === 1 ? "" : "s"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteSubject(sub.id)}
                        className="p-2 rounded-lg text-ink-subtle hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                        title="Delete subject (also removes linked tasks)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <form
            onSubmit={handleAddSubject}
            className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3.5"
          >
            <h3 className="text-sm font-semibold text-ink">Add Subject</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Course name (e.g., Computer Networks)"
                className="sm:col-span-2 rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Code (CS 350)"
                className="rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                placeholder="Instructor (optional)"
                className="sm:col-span-2 rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="12"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                placeholder="Credits"
                className="rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                {SUBJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={cn(
                      "w-6 h-6 rounded-full transition-transform",
                      color === hex && "ring-2 ring-offset-2 ring-ink scale-110"
                    )}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Subject
              </button>
            </div>
          </form>
        </section>

        {/* Preferences & Backend Status */}
        <div className="lg:col-span-2 space-y-4">
          <form
            onSubmit={handleSavePrefs}
            className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-4"
          >
            <h2 className="text-sm font-semibold text-ink">Planner &amp; Timer Preferences</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Your Name</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Semester</label>
                <input
                  type="text"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Weekday cap ({dailyStudyHours}h)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="12"
                  value={dailyStudyHours}
                  onChange={(e) => setDailyStudyHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Weekend cap ({weekendStudyHours}h)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="14"
                  value={weekendStudyHours}
                  onChange={(e) => setWeekendStudyHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-ink mb-1">Focus (m)</label>
                <input
                  type="number"
                  min="10"
                  max="90"
                  value={focusMinutes}
                  onChange={(e) => setFocusMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-2.5 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink mb-1">Short (m)</label>
                <input
                  type="number"
                  min="2"
                  max="20"
                  value={shortBreakMinutes}
                  onChange={(e) => setShortBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-2.5 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink mb-1">Long (m)</label>
                <input
                  type="number"
                  min="5"
                  max="45"
                  value={longBreakMinutes}
                  onChange={(e) => setLongBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-canvas/50 px-2.5 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPrefs}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" />
              Save Preferences
            </button>
          </form>

          {/* Account & Profile Card */}
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <UserCircle2 className="w-4 h-4 text-accent" />
              Account &amp; Profile
            </div>
            {user && (
              <div className="rounded-xl bg-canvas/70 border border-border/70 px-3.5 py-2.5 text-xs space-y-0.5">
                <div className="font-semibold text-ink">{user.name}</div>
                <div className="text-ink-muted">{user.email}</div>
                {user.isAdmin && (
                  <span className="inline-block mt-1 rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                    Administrator
                  </span>
                )}
              </div>
            )}
            <button
              onClick={() => signOut()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-medium text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </section>

          {/* Deployment / AI Status Card */}
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Server className="w-4 h-4 text-accent" />
              Backend &amp; AI Status
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-canvas/60 px-3 py-2">
                <span className="text-ink-muted">Database</span>
                <span className="font-medium text-ink">Neon PostgreSQL</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-canvas/60 px-3 py-2">
                <span className="text-ink-muted flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  AI Engine
                </span>
                <span
                  className={cn(
                    "font-medium",
                    meta.hasGeminiKey ? "text-emerald-700" : "text-amber-700"
                  )}
                >
                  {meta.hasGeminiKey ? meta.geminiModel : "Local Smart Engine"}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-ink-muted leading-relaxed">
              Your courses, tasks, study plans, and sessions are strictly isolated to your signed-in account.
            </p>

            {user?.isAdmin && (
              <button
                onClick={resetDemo}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Admin: Seed Demo Data
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
