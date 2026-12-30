"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  MessageSquareText,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePlanner } from "@/components/PlannerContext";
import { PageError, PageLoading } from "@/components/PageState";
import { CoachResponse, StudyBlock } from "@/lib/types";
import {
  cn,
  formatShortDate,
  formatTime12h,
  shortCourseName,
  TASK_TYPE_META,
  todayKey,
} from "@/lib/utils";

const QUICK_PROMPTS = [
  "What should I study first today?",
  "I have overlapping exams — how should I split my hours?",
  "Which low-priority tasks can wait until next week?",
];

export default function PlannerPage() {
  const {
    loading,
    error,
    refresh,
    plan,
    subjects,
    preferences,
    meta,
    generatePlan,
    toggleBlock,
    clearPlan,
    pushToast,
  } = usePlanner();

  const [daysAhead, setDaysAhead] = useState(7);
  const [dailyHours, setDailyHours] = useState(preferences.dailyStudyHours);
  const [weekendHours, setWeekendHours] = useState(preferences.weekendStudyHours);
  const [startHour, setStartHour] = useState(preferences.preferredStartHour);
  const [focusGoal, setFocusGoal] = useState("");
  const [generating, setGenerating] = useState(false);

  // AI Coach state
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [coachReply, setCoachReply] = useState<CoachResponse | null>(null);

  useEffect(() => {
    setDailyHours(preferences.dailyStudyHours);
    setWeekendHours(preferences.weekendStudyHours);
    setStartHour(preferences.preferredStartHour);
  }, [preferences]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const groupedByDate = useMemo(() => {
    if (!plan) return [];
    const map = new Map<string, StudyBlock[]>();
    for (const block of plan.blocks) {
      map.set(block.date, [...(map.get(block.date) ?? []), block]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [plan]);

  if (loading) return <PageLoading />;
  if (error) return <PageError message={error} onRetry={refresh} />;

  const handleGenerate = async () => {
    setGenerating(true);
    await generatePlan({
      daysAhead,
      dailyHours,
      weekendHours,
      startHour,
      breakMinutes: preferences.breakBetweenBlocksMinutes,
      focusGoal: focusGoal.trim() || undefined,
    });
    setGenerating(false);
  };

  const handleAskCoach = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (q.length < 3) return;
    setQuestion(q);
    setAsking(true);
    try {
      const res = await fetch("/api/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Coach unavailable");
      setCoachReply(data);
    } catch {
      pushToast("Could not reach AI Study Coach", "error");
    } finally {
      setAsking(false);
    }
  };

  const completedBlocks = plan ? plan.blocks.filter((b) => b.completed).length : 0;
  const totalBlocks = plan ? plan.blocks.length : 0;
  const today = todayKey();

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl text-ink">AI Study Planner</h1>
          <p className="text-sm text-ink-muted mt-1">
            Auto-builds a balanced, interleaved schedule around overlapping deadlines and exams.
          </p>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium self-start sm:self-auto",
            meta.hasGeminiKey
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          )}
        >
          <span
            className={cn(
              "w-2 h-2 rounded-full",
              meta.hasGeminiKey ? "bg-emerald-500" : "bg-amber-500"
            )}
          />
          {meta.hasGeminiKey ? `Gemini (${meta.geminiModel})` : "Smart Local Scheduler"}
        </span>
      </div>

      {/* Generator Controls */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">Horizon</label>
            <select
              value={daysAhead}
              onChange={(e) => setDaysAhead(Number(e.target.value))}
              className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value={3}>Next 3 days</option>
              <option value={7}>Next 7 days</option>
              <option value={14}>Next 14 days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Weekday Hours ({dailyHours}h)
            </label>
            <input
              type="range"
              min="1"
              max="10"
              step="0.5"
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
              className="w-full mt-2 accent-[#0F5C56]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Weekend Hours ({weekendHours}h)
            </label>
            <input
              type="range"
              min="1"
              max="12"
              step="0.5"
              value={weekendHours}
              onChange={(e) => setWeekendHours(Number(e.target.value))}
              className="w-full mt-2 accent-[#0F5C56]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">Start Time</label>
            <select
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="w-full rounded-xl border border-border bg-canvas/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              {[6, 7, 8, 9, 10, 11, 13, 14, 16, 18].map((h) => (
                <option key={h} value={h}>
                  {formatTime12h(`${String(h).padStart(2, "0")}:00`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={focusGoal}
            onChange={(e) => setFocusGoal(e.target.value)}
            placeholder="Optional focus goal (e.g., Prioritize DP midterm before Friday)..."
            className="flex-1 rounded-xl border border-border bg-canvas/50 px-3.5 py-2.5 text-sm placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
          />
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60 transition-colors shrink-0 shadow-sm"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : plan ? (
              <RefreshCw className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {generating ? "Generating..." : plan ? "Regenerate AI Plan" : "Generate AI Plan"}
          </button>
        </div>
      </section>

      {/* AI Plan Summary & Warnings */}
      {plan && (
        <section className="rounded-2xl border border-accent/20 bg-accent-soft/60 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-accent">
              <Sparkles className="w-4 h-4" />
              {plan.engine === "gemini" ? "Generated by Gemini AI" : "Smart Interleaved Schedule"}
            </div>
            <div className="flex items-center gap-3 text-xs text-ink-muted tabular-nums">
              <span>{plan.totalPlannedHours}h planned</span>
              <span>
                {completedBlocks}/{totalBlocks} blocks done
              </span>
              <button
                onClick={clearPlan}
                className="inline-flex items-center gap-1 text-rose-700 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
          </div>

          <p className="text-sm text-ink leading-relaxed">{plan.summary}</p>

          {plan.warnings.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {plan.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Content Grid: Schedule Timeline + AI Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          {!plan || groupedByDate.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface/60 p-10 text-center">
              <Sparkles className="w-7 h-7 text-accent mx-auto mb-2 opacity-75" />
              <p className="text-sm font-medium text-ink">No active study plan yet</p>
              <p className="text-xs text-ink-muted mt-1">
                Configure your daily hours above and click Generate AI Plan.
              </p>
            </div>
          ) : (
            groupedByDate.map(([dateKey, blocks]) => {
              const isToday = dateKey === today;
              const dayMin = blocks.reduce((acc, b) => acc + b.durationMinutes, 0);
              return (
                <section
                  key={dateKey}
                  className="rounded-2xl border border-border bg-surface shadow-card overflow-hidden"
                >
                  <div
                    className={cn(
                      "flex items-center justify-between px-5 py-3 border-b border-border",
                      isToday ? "bg-accent-soft/45" : "bg-canvas/40"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">
                        {formatShortDate(dateKey)}
                      </h3>
                      {isToday && (
                        <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          TODAY
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-ink-muted tabular-nums">
                      {blocks.length} block{blocks.length > 1 ? "s" : ""} ·{" "}
                      {(dayMin / 60).toFixed(1)}h
                    </span>
                  </div>

                  <div className="divide-y divide-border/60">
                    {blocks.map((block) => {
                      const sub = subjectMap.get(block.subjectId);
                      return (
                        <div
                          key={block.id}
                          className={cn(
                            "flex items-start gap-3 px-5 py-3.5 transition-colors",
                            block.completed ? "bg-emerald-50/30 opacity-75" : "hover:bg-canvas/40"
                          )}
                        >
                          <div className="w-20 shrink-0 pt-0.5 text-xs tabular-nums">
                            <div className="font-semibold text-ink">
                              {formatTime12h(block.startTime)}
                            </div>
                            <div className="text-ink-subtle text-[11px]">
                              {block.durationMinutes} min
                            </div>
                          </div>

                          <div
                            className="w-1 self-stretch rounded-full shrink-0"
                            style={{ backgroundColor: sub?.color ?? "#0F5C56" }}
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mb-0.5">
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
                              <span>{TASK_TYPE_META[block.type].label}</span>
                            </div>
                            <p
                              className={cn(
                                "text-sm font-medium text-ink",
                                block.completed && "line-through text-ink-muted"
                              )}
                            >
                              {block.title}
                            </p>
                            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                              {block.focusTip}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            <Link
                              href={`/focus?task=${block.taskId}&minutes=${Math.min(
                                60,
                                block.durationMinutes
                              )}`}
                              className="p-2 rounded-lg text-ink-muted hover:text-accent hover:bg-accent-soft transition-colors"
                              title="Launch Focus Timer for this block"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              onClick={() => toggleBlock(block.id)}
                              className="p-1.5 rounded-lg text-ink-subtle hover:text-accent transition-colors"
                              title="Mark block complete"
                            >
                              {block.completed ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                              ) : (
                                <Circle className="w-5 h-5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* AI Study Coach */}
        <aside className="rounded-2xl border border-border bg-surface shadow-card p-5 h-fit lg:sticky lg:top-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
              <MessageSquareText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">AI Study Coach</h2>
              <p className="text-[11px] text-ink-muted">
                Ask about priorities or overlapping deadlines.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => handleAskCoach(p)}
                disabled={asking}
                className="w-full text-left rounded-xl border border-border bg-canvas/50 px-3 py-2 text-xs text-ink-muted hover:text-accent hover:border-accent/40 hover:bg-accent-soft/40 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskCoach();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask Cadence anything..."
              className="flex-1 min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
            <button
              type="submit"
              disabled={asking || question.trim().length < 3}
              className="rounded-xl bg-accent px-3 py-2 text-white hover:bg-accent-hover disabled:opacity-50 transition-colors"
              aria-label="Send question"
            >
              {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>

          {coachReply && (
            <div className="rounded-xl border border-accent/15 bg-accent-soft/50 p-3.5 space-y-2.5 animate-fade-up">
              <p className="text-xs text-ink leading-relaxed">{coachReply.answer}</p>
              {coachReply.recommendations.length > 0 && (
                <ul className="space-y-1.5 text-xs text-ink-muted list-disc pl-4">
                  {coachReply.recommendations.map((rec, i) => (
                    <li key={i} className="leading-snug">
                      {rec}
                    </li>
                  ))}
                </ul>
              )}
              <div className="text-[10px] text-ink-subtle pt-1 border-t border-accent/10">
                Engine: {coachReply.engine === "gemini" ? coachReply.model || "Gemini" : "Smart Advisor"}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
