"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CheckSquare,
  Sparkles,
  Timer,
  BookOpen,
  Plus,
  Compass,
  LogOut,
} from "lucide-react";
import { usePlanner } from "./PlannerContext";
import { TaskModal } from "./TaskModal";
import { ToastContainer } from "./Toast";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/tasks", label: "Tasks & Deadlines", shortLabel: "Tasks", icon: CheckSquare },
  { href: "/planner", label: "AI Study Planner", shortLabel: "Planner", icon: Sparkles },
  { href: "/focus", label: "Focus & Analytics", shortLabel: "Focus", icon: Timer },
  { href: "/subjects", label: "Subjects & Settings", shortLabel: "Subjects", icon: BookOpen },
];

const AUTH_ROUTES = new Set(["/login", "/register"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { openTaskModal, preferences, meta, tasks, user, signOut } = usePlanner();

  if (AUTH_ROUTES.has(pathname)) {
    return (
      <>
        {children}
        <ToastContainer />
      </>
    );
  }

  const activeCount = tasks.filter((t) => t.status !== "completed").length;

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-border bg-surface/85 backdrop-blur">
        <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
          <div className="w-9 h-9 rounded-xl bg-accent text-white flex items-center justify-center shadow-sm">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-semibold tracking-tight text-ink leading-none">
              Cadence
            </div>
            <div className="text-[11px] text-ink-muted mt-1">{preferences.semester}</div>
          </div>
        </div>

        <div className="px-4 mb-4">
          <button
            onClick={() => openTaskModal(null)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-3.5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Task or Exam
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-ink-muted hover:text-ink hover:bg-surface-subtle/70"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.href === "/tasks" && activeCount > 0 && (
                  <span
                    className={cn(
                      "text-[11px] px-1.5 py-0.5 rounded-md tabular-nums",
                      active
                        ? "bg-accent/15 text-accent"
                        : "bg-surface-subtle text-ink-muted"
                    )}
                  >
                    {activeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 m-3 rounded-xl border border-border bg-canvas/70 space-y-2.5">
          {user && (
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/70">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
                <div className="text-[11px] text-ink-muted truncate">{user.email}</div>
              </div>
              <button
                onClick={() => signOut()}
                className="p-1.5 rounded-lg text-ink-muted hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  meta.hasGeminiKey ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              {meta.hasGeminiKey ? "Gemini AI Active" : "Smart Local Engine"}
            </div>
            <p className="text-[11px] text-ink-muted mt-1 leading-relaxed">
              {meta.hasGeminiKey
                ? `Powered by ${meta.geminiModel} for scheduling & coaching.`
                : "Heuristic AI active. Add GEMINI_API_KEY in Vercel for live LLM plans."}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-surface/90 backdrop-blur border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent text-white flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
            <span className="font-semibold text-ink tracking-tight">Cadence</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => openTaskModal(null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
            {user && (
              <button
                onClick={() => signOut()}
                className="p-1.5 rounded-lg border border-border text-ink-muted hover:text-rose-700"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around bg-surface/95 backdrop-blur border-t border-border py-2 px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium transition-colors",
                active ? "text-accent" : "text-ink-muted"
              )}
            >
              <Icon className="w-4 h-4" />
              {item.shortLabel || item.label}
            </Link>
          );
        })}
      </nav>

      <TaskModal />
      <ToastContainer />
    </div>
  );
}
