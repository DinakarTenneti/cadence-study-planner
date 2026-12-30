import { TaskPriority, TaskStatus, TaskType } from "./types";

export function cn(...classes: Array<string | undefined | null | false>): string {
  return classes.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toDateKey(dt);
}

export function daysUntil(dueDate: string): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = dueDate.split("-").map(Number);
  const target = new Date(y, m - 1, d).getTime();
  return Math.round((target - start) / (1000 * 60 * 60 * 24));
}

export function isWeekend(dateKey: string): boolean {
  const [y, m, d] = dateKey.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6;
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatDueLabel(dateKey: string): string {
  const diff = daysUntil(dateKey);
  if (diff < -1) return `${Math.abs(diff)}d overdue`;
  if (diff === -1) return "Due yesterday";
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  if (diff <= 7) return `In ${diff} days`;
  return formatShortDate(dateKey);
}

export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${displayH}:${mStr} ${suffix}`;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function shortCourseName(name: string): string {
  const cleaned = name
    .replace(/\s*&\s*Algorithms$/i, "")
    .replace(/\s*Management\s*Systems$/i, " Systems")
    .replace(/\s*Foundations$/i, "")
    .replace(/\s*&\s*Statistics$/i, " & Stats")
    .trim();
  return cleaned.length > 22 ? `${cleaned.slice(0, 21).trim()}…` : cleaned;
}

export const TASK_TYPE_META: Record<TaskType, { label: string; badge: string }> = {
  exam: { label: "Exam", badge: "bg-rose-50 text-rose-700 border-rose-200" },
  project: { label: "Project", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  assignment: { label: "Assignment", badge: "bg-teal-50 text-teal-800 border-teal-200" },
  lab: { label: "Lab", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  reading: { label: "Reading", badge: "bg-sky-50 text-sky-800 border-sky-200" },
  revision: { label: "Revision", badge: "bg-violet-50 text-violet-700 border-violet-200" },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; dot: string; dotHex: string; badge: string }
> = {
  critical: {
    label: "Urgent",
    dot: "bg-rose-600",
    dotHex: "#E11D48",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  high: {
    label: "High",
    dot: "bg-amber-600",
    dotHex: "#D97706",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  medium: {
    label: "Medium",
    dot: "bg-teal-600",
    dotHex: "#0D9488",
    badge: "bg-teal-50 text-teal-800 border-teal-200",
  },
  low: {
    label: "Low",
    dot: "bg-stone-400",
    dotHex: "#A8A29E",
    badge: "bg-stone-100 text-stone-600 border-stone-200",
  },
};

export const STATUS_META: Record<TaskStatus, { label: string; badge: string }> = {
  todo: { label: "To do", badge: "bg-stone-100 text-stone-700 border-stone-200" },
  in_progress: { label: "In progress", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  completed: { label: "Completed", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export const SUBJECT_COLORS = [
  "#0F5C56", // Deep forest teal
  "#4338CA", // Indigo
  "#B45309", // Warm amber
  "#BE123C", // Crimson rose
  "#6D28D9", // Violet
  "#047857", // Emerald
  "#0369A1", // Ocean blue
  "#9A3412", // Terracotta
];
