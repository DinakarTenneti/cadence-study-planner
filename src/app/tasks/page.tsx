"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Columns3,
  List,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { usePlanner } from "@/components/PlannerContext";
import { PageError, PageLoading } from "@/components/PageState";
import { Task, TaskStatus, TaskType } from "@/lib/types";
import {
  cn,
  daysUntil,
  formatDueLabel,
  formatHours,
  PRIORITY_META,
  shortCourseName,
  STATUS_META,
  TASK_TYPE_META,
} from "@/lib/utils";

type SortKey = "priority" | "due" | "time";

export default function TasksPage() {
  const {
    loading,
    error,
    refresh,
    tasks,
    subjects,
    openTaskModal,
    updateTask,
    deleteTask,
  } = usePlanner();

  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortKey>("priority");
  const [viewMode, setViewMode] = useState<"list" | "board">("list");

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (subjectFilter !== "all" && t.subjectId !== subjectFilter) return false;
        if (typeFilter !== "all" && t.type !== typeFilter) return false;
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
        if (q) {
          const sub = subjectMap.get(t.subjectId);
          const hay = `${t.title} ${sub?.name ?? ""} ${sub?.code ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === "completed" && b.status !== "completed") return 1;
        if (b.status === "completed" && a.status !== "completed") return -1;
        if (sortBy === "priority") return (b.aiPriorityScore ?? 0) - (a.aiPriorityScore ?? 0);
        if (sortBy === "due") return a.dueDate.localeCompare(b.dueDate);
        return b.estimatedHours - a.estimatedHours;
      });
  }, [tasks, query, subjectFilter, typeFilter, statusFilter, sortBy, subjectMap]);

  if (loading) return <PageLoading />;
  if (error) return <PageError message={error} onRetry={refresh} />;

  const cycleStatus = (task: Task) => {
    const next: TaskStatus =
      task.status === "todo"
        ? "in_progress"
        : task.status === "in_progress"
        ? "completed"
        : "todo";
    updateTask(task.id, { status: next });
  };

  const renderTaskRow = (task: Task, compact = false) => {
    const sub = subjectMap.get(task.subjectId);
    const dueDiff = daysUntil(task.dueDate);
    const remaining = Math.max(0, task.estimatedHours - task.actualHours);
    const doneSteps = task.subtasks.filter((s) => s.done).length;
    const totalSteps = task.subtasks.length;
    const prio = PRIORITY_META[task.priority];

    return (
      <div
        key={task.id}
        className={cn(
          "group rounded-2xl border border-border bg-surface transition-all hover:border-accent/40 hover:shadow-card",
          compact ? "p-3.5" : "px-4 py-3.5 sm:px-5",
          task.status === "completed" && "opacity-65 bg-surface/70"
        )}
      >
        <div className="flex items-start sm:items-center gap-3">
          {/* Status Checkbox */}
          <button
            onClick={() => cycleStatus(task)}
            className="mt-0.5 sm:mt-0 shrink-0 text-ink-subtle hover:text-accent transition-colors"
            title={`Status: ${STATUS_META[task.status].label} — click to change`}
            aria-label={`Toggle status for ${task.title}`}
          >
            {task.status === "completed" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : task.status === "in_progress" ? (
              <Circle className="w-5 h-5 text-amber-600 fill-amber-100" />
            ) : (
              <Circle className="w-5 h-5" />
            )}
          </button>

          {/* Main Info: strictly 2 clean lines */}
          <div className="flex-1 min-w-0">
            <button
              onClick={() => openTaskModal(task)}
              className={cn(
                "text-left font-semibold text-ink hover:text-accent transition-colors block w-full truncate",
                compact ? "text-sm leading-snug" : "text-[15px] leading-snug",
                task.status === "completed" && "line-through text-ink-muted font-medium"
              )}
            >
              {task.title}
            </button>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-ink-muted">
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
                  "font-medium tabular-nums",
                  task.status !== "completed" && dueDiff <= 0 && "text-rose-700",
                  task.status !== "completed" && dueDiff === 1 && "text-amber-700"
                )}
              >
                {formatDueLabel(task.dueDate)}
              </span>

              {task.status !== "completed" && remaining > 0 && (
                <>
                  <span className="text-border">•</span>
                  <span className="tabular-nums">{formatHours(remaining)} left</span>
                </>
              )}

              {totalSteps > 0 && (
                <>
                  <span className="text-border">•</span>
                  <span className="tabular-nums">
                    {doneSteps}/{totalSteps} steps
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right side: 1 clear priority tag + subtle action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {task.status !== "completed" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  prio.badge
                )}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: prio.dotHex }}
                />
                {prio.label}
              </span>
            )}

            {!compact && (
              <div className="flex items-center gap-0.5 pl-1 border-l border-border/70">
                <Link
                  href={`/focus?task=${task.id}`}
                  className="p-2 rounded-lg text-ink-muted hover:text-accent hover:bg-accent-soft transition-colors"
                  title="Start focus timer"
                >
                  <Play className="w-3.5 h-3.5" />
                </Link>
                <button
                  onClick={() => openTaskModal(task)}
                  className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
                  title="Edit task"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => deleteTask(task.id)}
                  className="p-2 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Delete task"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl text-ink">Tasks &amp; Deadlines</h1>
          <p className="text-sm text-ink-muted mt-1">
            All your assignments, exams, and projects — ordered by what needs attention first.
          </p>
        </div>

        <button
          onClick={() => openTaskModal(null)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-hover shadow-sm transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Task
        </button>
      </div>

      {/* Simple Filter Bar */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by task or course..."
            className="w-full rounded-xl border border-border bg-surface pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent shadow-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink focus:outline-none shadow-sm"
          >
            <option value="all">All courses</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {shortCourseName(s.name)}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TaskType | "all")}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink focus:outline-none shadow-sm"
          >
            <option value="all">All types</option>
            {Object.entries(TASK_TYPE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink focus:outline-none shadow-sm"
          >
            <option value="all">All status</option>
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink focus:outline-none shadow-sm"
          >
            <option value="priority">Sort: Priority</option>
            <option value="due">Sort: Due date</option>
            <option value="time">Sort: Time needed</option>
          </select>

          <div className="flex rounded-xl border border-border bg-surface p-0.5 shadow-sm">
            <button
              onClick={() => setViewMode("list")}
              className={cn(
                "p-1.5 rounded-lg transition-colors",
                viewMode === "list"
                  ? "bg-accent-soft text-accent"
                  : "text-ink-muted hover:text-ink"
              )}
              aria-label="List view"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("board")}
              className={cn(
                "p-1.5 rounded-lg transition-colors",
                viewMode === "board"
                  ? "bg-accent-soft text-accent"
                  : "text-ink-muted hover:text-ink"
              )}
              aria-label="Board view"
            >
              <Columns3 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Task List / Board */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface/60 p-10 text-center">
          <p className="text-sm font-medium text-ink">No tasks match your filters</p>
          <p className="text-xs text-ink-muted mt-1">
            Try clearing the search box or add a new assignment or exam.
          </p>
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-2.5">{filtered.map((t) => renderTaskRow(t))}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(["todo", "in_progress", "completed"] as TaskStatus[]).map((col) => {
            const colTasks = filtered.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="rounded-2xl border border-border bg-surface-subtle/50 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1 pb-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    {STATUS_META[col].label}
                  </h3>
                  <span className="text-xs font-medium text-ink-muted tabular-nums bg-surface px-2 py-0.5 rounded-full border border-border">
                    {colTasks.length}
                  </span>
                </div>
                {colTasks.length === 0 ? (
                  <p className="text-xs text-ink-subtle text-center py-6">Nothing here</p>
                ) : (
                  colTasks.map((t) => renderTaskRow(t, true))
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-ink-subtle px-1">
        Tip: Click a task&apos;s circle to cycle status (To do → In progress → Done). Click the title to edit steps, grade weight, or notes.
      </p>
    </div>
  );
}
