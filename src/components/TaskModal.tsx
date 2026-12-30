"use client";

import React, { useEffect, useState } from "react";
import { X, Sparkles, Plus, Trash2, Loader2 } from "lucide-react";
import { usePlanner } from "./PlannerContext";
import { Subtask, TaskPriority, TaskStatus, TaskType } from "@/lib/types";
import { addDays, todayKey, uid } from "@/lib/utils";

export function TaskModal() {
  const {
    taskModalOpen,
    closeTaskModal,
    editingTask,
    subjects,
    createTask,
    updateTask,
    deleteTask,
    pushToast,
  } = usePlanner();

  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [type, setType] = useState<TaskType>("assignment");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [dueDate, setDueDate] = useState(addDays(todayKey(), 3));
  const [estimatedHours, setEstimatedHours] = useState("2");
  const [difficulty, setDifficulty] = useState(3);
  const [weightPercent, setWeightPercent] = useState("");
  const [notes, setNotes] = useState("");
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [estimateRationale, setEstimateRationale] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!taskModalOpen) return;
    setEstimateRationale(null);
    setNewSubtask("");
    if (editingTask) {
      setTitle(editingTask.title);
      setSubjectId(editingTask.subjectId);
      setType(editingTask.type);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setDueDate(editingTask.dueDate);
      setEstimatedHours(String(editingTask.estimatedHours));
      setDifficulty(editingTask.difficulty);
      setWeightPercent(editingTask.weightPercent ? String(editingTask.weightPercent) : "");
      setNotes(editingTask.notes || "");
      setSubtasks(editingTask.subtasks || []);
    } else {
      setTitle("");
      setSubjectId(subjects[0]?.id || "");
      setType("assignment");
      setPriority("medium");
      setStatus("todo");
      setDueDate(addDays(todayKey(), 3));
      setEstimatedHours("2");
      setDifficulty(3);
      setWeightPercent("");
      setNotes("");
      setSubtasks([]);
    }
  }, [taskModalOpen, editingTask, subjects]);

  if (!taskModalOpen) return null;

  const handleEstimate = async () => {
    if (!title.trim()) {
      pushToast("Enter a task title first so AI can estimate it", "info");
      return;
    }
    setEstimating(true);
    setEstimateRationale(null);
    try {
      const res = await fetch("/api/ai/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, type, dueDate, subjectId, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Estimate failed");
      const est = data.estimate;
      setEstimatedHours(String(est.estimatedHours));
      setDifficulty(est.difficulty);
      setPriority(est.priority);
      if (est.suggestedSubtasks?.length && subtasks.length === 0) {
        setSubtasks(
          est.suggestedSubtasks.map((s: string) => ({ id: uid("st"), title: s, done: false }))
        );
      }
      setEstimateRationale(
        `${est.rationale} (${est.engine === "gemini" ? "Gemini AI" : "Smart Estimator"})`
      );
      pushToast("Applied AI effort & priority estimate");
    } catch {
      pushToast("Could not estimate task right now", "error");
    } finally {
      setEstimating(false);
    }
  };

  const handleAddSubtask = () => {
    if (!newSubtask.trim()) return;
    setSubtasks((prev) => [...prev, { id: uid("st"), title: newSubtask.trim(), done: false }]);
    setNewSubtask("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subjectId) return;
    setSaving(true);
    const payload = {
      title: title.trim(),
      subjectId,
      type,
      priority,
      status,
      dueDate,
      estimatedHours: Math.max(0.25, Number(estimatedHours) || 2),
      difficulty,
      weightPercent: weightPercent ? Math.min(100, Math.max(0, Number(weightPercent))) : undefined,
      notes: notes.trim(),
      subtasks,
    };

    const ok = editingTask
      ? await updateTask(editingTask.id, payload)
      : await createTask(payload);
    setSaving(false);
    if (ok) closeTaskModal();
  };

  const handleDelete = async () => {
    if (!editingTask) return;
    setSaving(true);
    const ok = await deleteTask(editingTask.id);
    setSaving(false);
    if (ok) closeTaskModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/35 backdrop-blur-[2px]">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border shadow-elevated animate-fade-up">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-surface/95 backdrop-blur border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {editingTask ? "Edit Academic Task" : "New Academic Task"}
            </h2>
            <p className="text-xs text-ink-muted">
              Track assignments, exams, labs, and let AI estimate study effort.
            </p>
          </div>
          <button
            onClick={closeTaskModal}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-ink">Task Title</label>
              <button
                type="button"
                onClick={handleEstimate}
                disabled={estimating}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover disabled:opacity-50"
              >
                {estimating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {estimating ? "Estimating..." : "AI Estimate Effort"}
              </button>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Midterm Exam: Graph Algorithms"
              className="w-full rounded-xl border border-border bg-canvas/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
            {estimateRationale && (
              <p className="mt-1.5 text-xs text-accent bg-accent-soft/70 border border-accent/15 rounded-lg px-2.5 py-1.5">
                {estimateRationale}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Course</label>
              {subjects.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Add a course first on{" "}
                  <a href="/subjects" onClick={closeTaskModal} className="underline font-semibold">
                    Subjects &amp; Settings
                  </a>
                  .
                </div>
              ) : (
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TaskType)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              >
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
                <option value="project">Project</option>
                <option value="lab">Lab</option>
                <option value="reading">Reading</option>
                <option value="revision">Revision</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-ink mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              >
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Est. Hours</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="80"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">
                Difficulty ({difficulty}/5)
              </label>
              <input
                type="range"
                min="1"
                max="5"
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value))}
                className="w-full mt-2.5 accent-[#0F5C56]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">Grade Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="Optional"
                value={weightPercent}
                onChange={(e) => setWeightPercent(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">Notes & Topics</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key chapters, rubric reminders, or formulas to cover..."
              className="w-full rounded-xl border border-border bg-canvas/50 px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Subtasks / Study Checklist
            </label>
            <div className="space-y-1.5 mb-2">
              {subtasks.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-canvas/40 px-2.5 py-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={st.done}
                    onChange={() =>
                      setSubtasks((prev) =>
                        prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x))
                      )
                    }
                    className="rounded accent-[#0F5C56]"
                  />
                  <span className={st.done ? "flex-1 line-through text-ink-subtle" : "flex-1"}>
                    {st.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                    className="text-ink-subtle hover:text-rose-600"
                    aria-label="Remove subtask"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Add a step (e.g., Practice 5 recursion problems)"
                className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface-subtle px-3 py-2 text-sm font-medium text-ink hover:bg-border/60 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            {editingTask ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeTaskModal}
                className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60 transition-colors"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingTask ? "Save Changes" : "Create Task"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
