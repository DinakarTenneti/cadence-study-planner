"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  BarChart3,
  Clock,
  Flame,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { usePlanner } from "@/components/PlannerContext";
import { PageError, PageLoading } from "@/components/PageState";
import { SessionMode } from "@/lib/types";
import { addDays, cn, formatHours, shortCourseName, todayKey } from "@/lib/utils";

function FocusContent() {
  const searchParams = useSearchParams();
  const {
    loading,
    error,
    refresh,
    tasks,
    subjects,
    sessions,
    preferences,
    logSession,
    deleteSession,
  } = usePlanner();

  const initialTaskId = searchParams.get("task") || "";
  const initialMinutesParam = Number(searchParams.get("minutes") || 0);

  const [mode, setMode] = useState<SessionMode>("focus");
  const [selectedTaskId, setSelectedTaskId] = useState(initialTaskId);
  const [customMinutes, setCustomMinutes] = useState<number>(
    initialMinutesParam >= 10 && initialMinutesParam <= 90
      ? initialMinutesParam
      : preferences.focusMinutes
  );
  const [secondsLeft, setSecondsLeft] = useState(customMinutes * 60);
  const [running, setRunning] = useState(false);
  const [sessionNote, setSessionNote] = useState("");
  const [completedCycleCount, setCompletedCycleCount] = useState(0);
  const audioBeepRef = useRef<(() => void) | null>(null);

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== "completed"), [tasks]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  // Sync mode duration when preferences load (if not running)
  useEffect(() => {
    if (running) return;
    if (mode === "focus") {
      const m =
        initialMinutesParam >= 10 && initialMinutesParam <= 90
          ? initialMinutesParam
          : preferences.focusMinutes;
      setCustomMinutes(m);
      setSecondsLeft(m * 60);
    } else if (mode === "short_break") {
      setCustomMinutes(preferences.shortBreakMinutes);
      setSecondsLeft(preferences.shortBreakMinutes * 60);
    } else {
      setCustomMinutes(preferences.longBreakMinutes);
      setSecondsLeft(preferences.longBreakMinutes * 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferences.focusMinutes, preferences.shortBreakMinutes, preferences.longBreakMinutes]);

  useEffect(() => {
    if (initialTaskId && activeTasks.some((t) => t.id === initialTaskId)) {
      setSelectedTaskId(initialTaskId);
    } else if (!selectedTaskId && activeTasks[0]) {
      setSelectedTaskId(activeTasks[0].id);
    }
  }, [initialTaskId, activeTasks, selectedTaskId]);

  useEffect(() => {
    audioBeepRef.current = () => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 528;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      } catch {
        // Ignore audio errors
      }
    };
  }, []);

  const handleLogCurrent = async (minutesOverride?: number) => {
    const task = tasks.find((t) => t.id === selectedTaskId);
    const elapsedMin = Math.max(
      1,
      minutesOverride ?? Math.round((customMinutes * 60 - secondsLeft) / 60)
    );
    await logSession({
      taskId: mode === "focus" ? task?.id : undefined,
      subjectId: mode === "focus" ? task?.subjectId : undefined,
      title:
        mode === "focus"
          ? task?.title || "Deep Study Session"
          : mode === "short_break"
          ? "Short Break"
          : "Long Break",
      durationMinutes: elapsedMin,
      mode,
      notes: sessionNote.trim() || undefined,
    });
    setSessionNote("");
    if (mode === "focus") setCompletedCycleCount((c) => c + 1);
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          audioBeepRef.current?.();
          void handleLogCurrent(customMinutes);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, customMinutes, mode, selectedTaskId]);

  // Analytics data
  const analytics = useMemo(() => {
    const today = todayKey();
    const focusSessions = sessions.filter((s) => s.mode === "focus");

    // 7-day bar chart
    const dailyData = Array.from({ length: 7 }, (_, i) => {
      const dateKey = addDays(today, i - 6);
      const mins = focusSessions
        .filter((s) => s.completedAt.slice(0, 10) === dateKey)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      const [y, m, d] = dateKey.split("-").map(Number);
      const label = new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short" });
      return { day: label, hours: Math.round((mins / 60) * 10) / 10, mins };
    });

    // Hours by subject
    const bySub = new Map<string, number>();
    for (const s of focusSessions) {
      if (!s.subjectId) continue;
      bySub.set(s.subjectId, (bySub.get(s.subjectId) ?? 0) + s.durationMinutes);
    }
    const subjectData = Array.from(bySub.entries())
      .map(([subId, mins]) => {
        const sub = subjectMap.get(subId);
        return {
          name: sub ? shortCourseName(sub.name) : "Other",
          fullName: sub?.name ?? "Other",
          hours: Math.round((mins / 60) * 10) / 10,
          color: sub?.color ?? "#0F5C56",
        };
      })
      .sort((a, b) => b.hours - a.hours);

    // Estimated vs Actual effort per subject
    const effortBySub = subjects
      .map((sub) => {
        const subTasks = tasks.filter((t) => t.subjectId === sub.id);
        const est = subTasks.reduce((acc, t) => acc + t.estimatedHours, 0);
        const act = subTasks.reduce((acc, t) => acc + t.actualHours, 0);
        return {
          code: shortCourseName(sub.name),
          estimated: Math.round(est * 10) / 10,
          actual: Math.round(act * 10) / 10,
        };
      })
      .filter((r) => r.estimated > 0 || r.actual > 0);

    const totalHours7d = dailyData.reduce((s, d) => s + d.hours, 0);
    const avgMinutes = focusSessions.length
      ? Math.round(
          focusSessions.reduce((s, x) => s + x.durationMinutes, 0) / focusSessions.length
        )
      : 0;

    return {
      dailyData,
      subjectData,
      effortBySub,
      totalHours7d: Math.round(totalHours7d * 10) / 10,
      avgMinutes,
      focusCount: focusSessions.length,
    };
  }, [sessions, subjects, tasks, subjectMap]);

  if (loading) return <PageLoading />;
  if (error) return <PageError message={error} onRetry={refresh} />;

  const switchMode = (nextMode: SessionMode) => {
    setRunning(false);
    setMode(nextMode);
    const m =
      nextMode === "focus"
        ? preferences.focusMinutes
        : nextMode === "short_break"
        ? preferences.shortBreakMinutes
        : preferences.longBreakMinutes;
    setCustomMinutes(m);
    setSecondsLeft(m * 60);
  };

  const setPreset = (mins: number) => {
    setRunning(false);
    setMode("focus");
    setCustomMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const totalSec = Math.max(1, customMinutes * 60);
  const progress = (totalSec - secondsLeft) / totalSec;
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const ringColor =
    mode === "focus" ? "#0F5C56" : mode === "short_break" ? "#047857" : "#4338CA";

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="font-serif text-4xl text-ink">Focus &amp; Analytics</h1>
        <p className="text-sm text-ink-muted mt-1">
          Run Pomodoro study blocks linked to your tasks and track real effort over time.
        </p>
      </div>

      {/* Timer + Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <section className="lg:col-span-3 rounded-2xl border border-border bg-surface p-6 shadow-card flex flex-col items-center">
          {/* Mode Switcher */}
          <div className="flex rounded-xl border border-border bg-canvas/70 p-1 gap-1 mb-5">
            {(
              [
                { id: "focus", label: "Focus" },
                { id: "short_break", label: "Short Break" },
                { id: "long_break", label: "Long Break" },
              ] as Array<{ id: SessionMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => switchMode(tab.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  mode === tab.id
                    ? "bg-surface text-ink shadow-sm"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Circular SVG Timer */}
          <div className="relative w-60 h-60 flex items-center justify-center my-2">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="#F0EDE6"
                strokeWidth="10"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-5xl font-semibold tracking-tight text-ink tabular-nums">
                {mm}:{ss}
              </span>
              <span className="text-xs uppercase tracking-wider text-ink-muted mt-2">
                {mode === "focus"
                  ? running
                    ? "Stay focused"
                    : "Ready to study"
                  : "Recharge"}
              </span>
              <span className="text-[11px] text-ink-subtle mt-1 tabular-nums">
                {completedCycleCount} session{completedCycleCount === 1 ? "" : "s"} this sitting
              </span>
            </div>
          </div>

          {/* Focus presets */}
          {mode === "focus" && (
            <div className="flex items-center gap-2 mt-2 mb-4">
              {[25, 45, 50, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => setPreset(m)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums border transition-colors",
                    customMinutes === m && mode === "focus"
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-border bg-canvas/50 text-ink-muted hover:text-ink"
                  )}
                >
                  {m}m
                </button>
              ))}
            </div>
          )}

          {/* Controls */}
          <div className="flex items-center gap-3 mt-1">
            <button
              onClick={() => {
                setRunning(false);
                setSecondsLeft(customMinutes * 60);
              }}
              className="p-3 rounded-xl border border-border text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
              title="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                if (secondsLeft === 0) setSecondsLeft(customMinutes * 60);
                setRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-7 py-3 text-sm font-medium text-white hover:bg-accent-hover shadow-sm transition-colors"
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  {secondsLeft < customMinutes * 60 && secondsLeft > 0 ? "Resume" : "Start"}
                </>
              )}
            </button>

            <button
              onClick={() => {
                setRunning(false);
                void handleLogCurrent(
                  secondsLeft < customMinutes * 60
                    ? Math.max(1, Math.round((customMinutes * 60 - secondsLeft) / 60))
                    : customMinutes
                );
                setSecondsLeft(customMinutes * 60);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-3 text-xs font-medium text-ink-muted hover:text-emerald-700 hover:border-emerald-200 hover:bg-emerald-50 transition-colors"
              title="Finish and log session now"
            >
              <Check className="w-4 h-4" />
              Log
            </button>
          </div>

          {/* Linked Task Selector */}
          <div className="w-full max-w-md mt-6 space-y-2.5">
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">General study session (unlinked)</option>
              {activeTasks.map((t) => {
                const sub = subjectMap.get(t.subjectId);
                return (
                  <option key={t.id} value={t.id}>
                    {sub ? `${shortCourseName(sub.name)} — ` : ""}
                    {t.title}
                  </option>
                );
              })}
            </select>
            <input
              type="text"
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              placeholder="Quick reflection note (optional)..."
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </section>

        {/* Session Log + Mini KPIs */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card">
              <Clock className="w-4 h-4 text-accent mb-1" />
              <div className="text-xl font-semibold text-ink tabular-nums">
                {formatHours(analytics.totalHours7d)}
              </div>
              <div className="text-[11px] text-ink-muted">Last 7 days</div>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card">
              <Flame className="w-4 h-4 text-amber-600 mb-1" />
              <div className="text-xl font-semibold text-ink tabular-nums">
                {analytics.focusCount}
              </div>
              <div className="text-[11px] text-ink-muted">Sessions</div>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card">
              <TrendingUp className="w-4 h-4 text-indigo-600 mb-1" />
              <div className="text-xl font-semibold text-ink tabular-nums">
                {analytics.avgMinutes}m
              </div>
              <div className="text-[11px] text-ink-muted">Avg length</div>
            </div>
          </div>

          <section className="rounded-2xl border border-border bg-surface shadow-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Recent Sessions</h2>
              <span className="text-[11px] text-ink-muted tabular-nums">{sessions.length}</span>
            </div>
            <div className="divide-y divide-border/60 max-h-[340px] overflow-y-auto">
              {sessions.length === 0 ? (
                <p className="p-6 text-center text-xs text-ink-muted">
                  Complete a focus block to start logging study history.
                </p>
              ) : (
                sessions.slice(0, 12).map((s) => {
                  const sub = s.subjectId ? subjectMap.get(s.subjectId) : null;
                  const dt = new Date(s.completedAt);
                  return (
                    <div
                      key={s.id}
                      className="flex items-start justify-between gap-2 px-4 py-3 hover:bg-canvas/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {sub && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ink-muted shrink-0">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: sub.color }}
                              />
                              {shortCourseName(sub.name)}
                            </span>
                          )}
                          <span className="text-xs font-medium text-ink truncate">
                            {s.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                          {s.durationMinutes} min ·{" "}
                          {dt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          {s.notes ? ` — ${s.notes}` : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => deleteSession(s.id)}
                        className="text-ink-subtle hover:text-rose-600 p-1 shrink-0"
                        title="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-ink">Weekly Study Hours</h2>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2D8" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#64605A", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#64605A", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E6E2D8",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="hours" name="Study Hours" fill="#0F5C56" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-ink mb-4">Time by Subject</h2>
          {analytics.subjectData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-ink-muted">
              No subject sessions logged yet.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.subjectData}
                    dataKey="hours"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {analytics.subjectData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => `${val}h`}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#E6E2D8",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {analytics.effortBySub.length > 0 && (
          <section className="lg:col-span-3 rounded-2xl border border-border bg-surface p-5 shadow-card">
            <h2 className="text-sm font-semibold text-ink mb-1">
              Estimated vs. Actual Effort by Subject
            </h2>
            <p className="text-xs text-ink-muted mb-4">
              Helps calibrate future effort estimates so you stop underestimating exams and labs.
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.effortBySub}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6E2D8" vertical={false} />
                  <XAxis
                    dataKey="code"
                    tick={{ fill: "#64605A", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#64605A", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#E6E2D8",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="estimated"
                    name="Estimated (h)"
                    fill="#D5D0C4"
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="actual"
                    name="Actual Logged (h)"
                    fill="#0F5C56"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function FocusPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading focus timer..." />}>
      <FocusContent />
    </Suspense>
  );
}
