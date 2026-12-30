"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { usePlanner } from "@/components/PlannerContext";
import { PageError, PageLoading } from "@/components/PageState";
import {
  cn,
  daysUntil,
  formatDueLabel,
  formatHours,
  formatShortDate,
  formatTime12h,
  PRIORITY_META,
  shortCourseName,
  TASK_TYPE_META,
  todayKey,
} from "@/lib/utils";

export default function DashboardPage() {
  const {
    loading,
    error,
    refresh,
    tasks,
    subjects,
    plan,
    sessions,
    preferences,
    updateTask,
    toggleBlock,
    openTaskModal,
  } = usePlanner();

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const metrics = useMemo(() => {
    const today = todayKey();
    const active = tasks.filter((t) => t.status !== "completed");
    const dueThisWeek = active.filter((t) => daysUntil(t.dueDate) <= 7);
    const overdue = active.filter((t) => daysUntil(t.dueDate) < 0);
    const examsSoon = active
      .filter((t) => t.type === "exam" && daysUntil(t.dueDate) <= 10)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const remainingHoursWeek = dueThisWeek.reduce(
      (sum, t) => sum + Math.max(0, t.estimatedHours - t.actualHours),
      0
    );

    const todaySessions = sessions.filter(
      (s) => s.mode === "focus" && s.completedAt.slice(0, 10) === today
    );
    const loggedTodayMin = todaySessions.reduce((sum, s) => sum + s.durationMinutes, 0);

    const completedCount = tasks.filter((t) => t.status === "completed").length;
    const completionRate = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

    // Study streak calculation
    const daySet = new Set(
      sessions.filter((s) => s.mode === "focus").map((s) => s.completedAt.slice(0, 10))
    );
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 30; i++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (daySet.has(key)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const weekCapacity = preferences.dailyStudyHours * 5 + preferences.weekendStudyHours * 2;
    const overloaded = remainingHoursWeek > weekCapacity;

    const topTasks = [...active]
      .sort((a, b) => (b.aiPriorityScore ?? 0) - (a.aiPriorityScore ?? 0))
      .slice(0, 5);

    const todayBlocks = (plan?.blocks ?? []).filter((b) => b.date === today);

    return {
      activeCount: active.length,
      dueThisWeekCount: dueThisWeek.length,
      overdueCount: overdue.length,
      examsSoon,
      remainingHoursWeek: Math.round(remainingHoursWeek * 10) / 10,
      weekCapacity,
      overloaded,
      loggedTodayHours: Math.round((loggedTodayMin / 60) * 10) / 10,
      completionRate,
      completedCount,
      streak,
      topTasks,
      todayBlocks,
    };
  }, [tasks, sessions, plan, preferences]);

  if (loading) return <PageLoading />;
  if (error) return <PageError message={error} onRetry={refresh} />;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const hasUrgentBanner =
    metrics.overdueCount > 0 || metrics.overloaded || (plan?.warnings?.length ?? 0) > 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            {todayLabel}
          </p>
          <h1 className="font-serif text-4xl sm:text-[42px] leading-tight text-ink mt-1">
            {greeting}, <span className="italic">{preferences.studentName}</span>
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            {metrics.dueThisWeekCount} task{metrics.dueThisWeekCount === 1 ? "" : "s"} due this
            week · {formatHours(metrics.remainingHoursWeek)} of study effort remaining
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/planner"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors shadow-sm"
          >
            <Sparkles className="w-4 h-4 text-accent" />
            AI Study Plan
          </Link>
          <Link
            href="/focus"
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-3.5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover transition-colors shadow-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Focus
          </Link>
        </div>
      </div>

      {/* Overload / Deadline Alert Banner */}
      {hasUrgentBanner && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm">
              <span className="font-semibold text-amber-900">
                {metrics.overdueCount > 0
                  ? `${metrics.overdueCount} overdue task${metrics.overdueCount > 1 ? "s" : ""} need attention`
                  : metrics.overloaded
                  ? "Heavy study week detected"
                  : "Overlapping deadlines detected"}
              </span>
              <p className="text-amber-800/90 text-xs mt-0.5 leading-relaxed">
                {plan?.warnings?.[0] ||
                  `You have ${formatHours(metrics.remainingHoursWeek)} due vs ${metrics.weekCapacity}h weekly capacity. Let the AI Planner rebalance your week.`}
              </p>
            </div>
          </div>
          <Link
            href="/planner"
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 hover:underline shrink-0"
          >
            Review plan
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium">Due This Week</span>
            <CalendarClock className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-ink tabular-nums">
              {metrics.dueThisWeekCount}
            </span>
            {metrics.overdueCount > 0 && (
              <span className="text-xs font-medium text-rose-600">
                {metrics.overdueCount} overdue
              </span>
            )}
          </div>
          <p className="text-[11px] text-ink-muted mt-1">{metrics.activeCount} total active tasks</p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium">Work Remaining</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-ink tabular-nums">
              {formatHours(metrics.remainingHoursWeek)}
            </span>
            <span className="text-xs text-ink-muted">/ {metrics.weekCapacity}h cap</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                metrics.overloaded ? "bg-amber-600" : "bg-accent"
              )}
              style={{
                width: `${Math.min(
                  100,
                  Math.round((metrics.remainingHoursWeek / Math.max(1, metrics.weekCapacity)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium">Focused Today</span>
            <Flame className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-ink tabular-nums">
              {formatHours(metrics.loggedTodayHours)}
            </span>
            <span className="text-xs text-ink-muted">{metrics.streak}d streak</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">
            Goal: {preferences.dailyStudyHours}h/weekday
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium">Completion Rate</span>
            <Target className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-ink tabular-nums">
              {metrics.completionRate}%
            </span>
            <span className="text-xs text-ink-muted">
              {metrics.completedCount}/{tasks.length}
            </span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">Keep steady momentum</p>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* AI-Prioritized Up Next */}
        <section className="lg:col-span-3 rounded-2xl border border-border bg-surface shadow-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div>
              <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent" />
                Up Next
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Most important tasks to tackle first based on due date and effort.
              </p>
            </div>
            <Link
              href="/tasks"
              className="text-xs font-medium text-accent hover:text-accent-hover inline-flex items-center gap-1"
            >
              All tasks
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-border/70">
            {metrics.topTasks.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-ink-muted">All caught up! Add a new task or exam.</p>
                <button
                  onClick={() => openTaskModal(null)}
                  className="mt-3 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  Add task
                </button>
              </div>
            ) : (
              metrics.topTasks.map((task) => {
                const sub = subjectMap.get(task.subjectId);
                const dueDiff = daysUntil(task.dueDate);
                const remaining = Math.max(0.25, task.estimatedHours - task.actualHours);
                const prio = PRIORITY_META[task.priority];
                return (
                  <div
                    key={task.id}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-canvas/50 transition-colors"
                  >
                    <button
                      onClick={() => updateTask(task.id, { status: "completed" })}
                      className="text-ink-subtle hover:text-accent transition-colors shrink-0"
                      title="Mark completed"
                    >
                      <Circle className="w-[18px] h-[18px]" />
                    </button>

                    <div className="flex-1 min-w-0">
                      <button
                        onClick={() => openTaskModal(task)}
                        className="text-left text-sm font-semibold text-ink hover:text-accent transition-colors block truncate w-full"
                      >
                        {task.title}
                      </button>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-ink-muted">
                        {sub && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-ink/80">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color }}
                            />
                            {shortCourseName(sub.name)}
                          </span>
                        )}
                        <span className="text-border">•</span>
                        <span>{TASK_TYPE_META[task.type].label}</span>
                        <span className="text-border">•</span>
                        <span
                          className={cn(
                            "tabular-nums font-medium",
                            dueDiff <= 0 && "text-rose-700",
                            dueDiff === 1 && "text-amber-700"
                          )}
                        >
                          {formatDueLabel(task.dueDate)}
                        </span>
                        <span className="text-border">•</span>
                        <span className="tabular-nums">{formatHours(remaining)} left</span>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shrink-0",
                        prio.badge
                      )}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: prio.dotHex }}
                      />
                      {prio.label}
                    </span>

                    <Link
                      href={`/focus?task=${task.id}`}
                      className="shrink-0 p-2 rounded-lg border border-border text-ink-muted hover:text-accent hover:border-accent/40 hover:bg-accent-soft/50 transition-colors"
                      title="Start focus session for this task"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Today's Study Blocks + Upcoming Exams */}
        <div className="lg:col-span-2 space-y-5">
          <section className="rounded-2xl border border-border bg-surface shadow-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="text-base font-semibold text-ink">Today&apos;s Study Blocks</h2>
              <Link
                href="/planner"
                className="text-xs font-medium text-accent hover:text-accent-hover"
              >
                Full week
              </Link>
            </div>

            <div className="p-4 space-y-2.5">
              {metrics.todayBlocks.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-ink-muted">No study blocks scheduled for today yet.</p>
                  <Link
                    href="/planner"
                    className="inline-flex items-center gap-1.5 mt-3 rounded-xl bg-accent-soft text-accent px-3 py-1.5 text-xs font-medium hover:bg-accent hover:text-white transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate Plan
                  </Link>
                </div>
              ) : (
                metrics.todayBlocks.map((block) => {
                  const sub = subjectMap.get(block.subjectId);
                  return (
                    <div
                      key={block.id}
                      className={cn(
                        "rounded-xl border p-3 flex items-start gap-2.5 transition-all",
                        block.completed
                          ? "border-emerald-200/70 bg-emerald-50/40 opacity-75"
                          : "border-border bg-canvas/40 hover:bg-canvas"
                      )}
                    >
                      <button
                        onClick={() => toggleBlock(block.id)}
                        className="mt-0.5 shrink-0 text-ink-subtle hover:text-accent"
                        title="Toggle block complete"
                      >
                        {block.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-[11px] tabular-nums text-ink-muted">
                          <span className="font-medium text-ink">
                            {formatTime12h(block.startTime)}
                          </span>
                          <span>·</span>
                          <span>{block.durationMinutes}m</span>
                          {sub && (
                            <span
                              className="ml-auto font-medium truncate"
                              style={{ color: sub.color }}
                            >
                              {shortCourseName(sub.name)}
                            </span>
                          )}
                        </div>
                        <p
                          className={cn(
                            "text-sm font-medium mt-0.5 truncate",
                            block.completed && "line-through text-ink-muted"
                          )}
                        >
                          {block.title}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Exam Countdown Strip */}
          <section className="rounded-2xl border border-border bg-surface shadow-card p-5">
            <h2 className="text-sm font-semibold text-ink mb-3">Upcoming Exams & Quizzes</h2>
            {metrics.examsSoon.length === 0 ? (
              <p className="text-xs text-ink-muted">No exams scheduled in the next 10 days.</p>
            ) : (
              <div className="space-y-2.5">
                {metrics.examsSoon.map((exam) => {
                  const diff = daysUntil(exam.dueDate);
                  const sub = subjectMap.get(exam.subjectId);
                  return (
                    <button
                      key={exam.id}
                      onClick={() => openTaskModal(exam)}
                      className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas/50 px-3 py-2.5 hover:border-accent/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {sub && (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color }}
                            />
                          )}
                          <span className="text-xs font-medium text-ink truncate">
                            {exam.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          {formatShortDate(exam.dueDate)}
                          {exam.weightPercent ? ` · ${exam.weightPercent}% of grade` : ""}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-lg px-2 py-1 text-xs font-semibold tabular-nums",
                          diff <= 2
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                        )}
                      >
                        {diff < 0 ? "Past" : diff === 0 ? "Today" : `${diff}d`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
