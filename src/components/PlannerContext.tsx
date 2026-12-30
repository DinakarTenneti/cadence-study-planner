"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  PlanOptions,
  Preferences,
  SessionMode,
  StudyPlan,
  StudySession,
  Subject,
  Task,
} from "@/lib/types";

export interface StorageMeta {
  mode: string;
  hasDatabaseUrl?: boolean;
  hasGeminiKey: boolean;
  geminiModel: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: "success" | "error" | "info";
}

interface PlannerContextValue {
  loading: boolean;
  error: string | null;
  user: SessionUser | null;
  subjects: Subject[];
  tasks: Task[];
  plan: StudyPlan | null;
  sessions: StudySession[];
  preferences: Preferences;
  meta: StorageMeta;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (text: string, tone?: ToastMessage["tone"]) => void;
  openTaskModal: (task?: Task | null) => void;
  closeTaskModal: () => void;
  taskModalOpen: boolean;
  editingTask: Task | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  createTask: (payload: Partial<Task>) => Promise<Task | null>;
  updateTask: (id: string, payload: Partial<Task>) => Promise<Task | null>;
  deleteTask: (id: string) => Promise<boolean>;
  createSubject: (payload: Omit<Subject, "id">) => Promise<boolean>;
  updateSubject: (id: string, payload: Partial<Subject>) => Promise<boolean>;
  deleteSubject: (id: string) => Promise<boolean>;
  generatePlan: (options?: PlanOptions) => Promise<StudyPlan | null>;
  toggleBlock: (blockId: string) => Promise<void>;
  clearPlan: () => Promise<void>;
  logSession: (payload: {
    taskId?: string;
    subjectId?: string;
    title: string;
    durationMinutes: number;
    mode: SessionMode;
    notes?: string;
  }) => Promise<boolean>;
  deleteSession: (id: string) => Promise<void>;
  savePreferences: (partial: Partial<Preferences>) => Promise<boolean>;
  resetDemo: () => Promise<void>;
}

const DEFAULT_PREFS: Preferences = {
  studentName: "Student",
  semester: "Spring 2027",
  dailyStudyHours: 4,
  weekendStudyHours: 6,
  preferredStartHour: 9,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  breakBetweenBlocksMinutes: 10,
};

const AUTH_ROUTES = new Set(["/login", "/register"]);

const PlannerContext = createContext<PlannerContextValue | null>(null);

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = AUTH_ROUTES.has(pathname);

  const [loading, setLoading] = useState(!isAuthPage);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFS);
  const [meta, setMeta] = useState<StorageMeta>({
    mode: "neon-postgres",
    hasDatabaseUrl: false,
    hasGeminiKey: false,
    geminiModel: "gemini-2.5-flash",
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      setTimeout(() => dismissToast(id), 3200);
    },
    [dismissToast]
  );

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (res.status === 401) {
        setUser(null);
        setSubjects([]);
        setTasks([]);
        setPlan(null);
        setSessions([]);
        if (!AUTH_ROUTES.has(window.location.pathname)) {
          router.replace("/login");
        }
        return;
      }
      if (!res.ok) throw new Error("Failed to load study data");
      const data = await res.json();
      setUser(data.user ?? null);
      setSubjects(data.subjects ?? []);
      setTasks(data.tasks ?? []);
      setPlan(data.plan ?? null);
      setSessions(data.sessions ?? []);
      if (data.preferences) setPreferences(data.preferences);
      if (data.meta) setMeta(data.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect to server");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (isAuthPage) {
      setLoading(false);
      return;
    }
    refresh();
  }, [isAuthPage, refresh]);

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      setUser(null);
      setSubjects([]);
      setTasks([]);
      setPlan(null);
      setSessions([]);
      setPreferences(DEFAULT_PREFS);
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  const openTaskModal = useCallback((task?: Task | null) => {
    setEditingTask(task ?? null);
    setTaskModalOpen(true);
  }, []);

  const closeTaskModal = useCallback(() => {
    setTaskModalOpen(false);
    setEditingTask(null);
  }, []);

  const handleUnauthorized = useCallback(
    (res: Response) => {
      if (res.status === 401) {
        pushToast("Your session expired. Please sign in again.", "info");
        router.replace("/login");
        return true;
      }
      return false;
    },
    [pushToast, router]
  );

  const createTask = useCallback(
    async (payload: Partial<Task>) => {
      try {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (handleUnauthorized(res)) return null;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not create task");
        setTasks(data.tasks);
        pushToast("Task added to your planner");
        return data.task as Task;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error adding task", "error");
        return null;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const updateTask = useCallback(
    async (id: string, payload: Partial<Task>) => {
      try {
        const res = await fetch(`/api/tasks/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (handleUnauthorized(res)) return null;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not update task");
        setTasks(data.tasks);
        return data.task as Task;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error updating task", "error");
        return null;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not delete task");
        setTasks(data.tasks);
        pushToast("Task removed", "info");
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error deleting task", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const createSubject = useCallback(
    async (payload: Omit<Subject, "id">) => {
      try {
        const res = await fetch("/api/subjects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not add subject");
        setSubjects(data.subjects);
        pushToast(`Added ${payload.name}`);
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error adding subject", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const updateSubject = useCallback(
    async (id: string, payload: Partial<Subject>) => {
      try {
        const res = await fetch(`/api/subjects/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not update subject");
        setSubjects(data.subjects);
        pushToast("Subject updated");
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error updating subject", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/subjects/${id}`, { method: "DELETE" });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not delete subject");
        setSubjects(data.subjects);
        setTasks(data.tasks);
        setPlan(data.plan);
        pushToast("Subject removed", "info");
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error deleting subject", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const generatePlan = useCallback(
    async (options: PlanOptions = {}) => {
      try {
        const res = await fetch("/api/ai/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(options),
        });
        if (handleUnauthorized(res)) return null;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to generate plan");
        setPlan(data.plan);
        pushToast(
          data.plan.engine === "gemini"
            ? "Study plan generated with Gemini AI"
            : "Study plan generated with Smart Scheduler"
        );
        return data.plan as StudyPlan;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error generating plan", "error");
        return null;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const toggleBlock = useCallback(
    async (blockId: string) => {
      try {
        const res = await fetch("/api/plan", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "toggle_block", blockId }),
        });
        if (handleUnauthorized(res)) return;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not update block");
        setPlan(data.plan);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error updating block", "error");
      }
    },
    [handleUnauthorized, pushToast]
  );

  const clearPlan = useCallback(async () => {
    try {
      const res = await fetch("/api/plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear" }),
      });
      if (handleUnauthorized(res)) return;
      if (!res.ok) throw new Error("Could not clear plan");
      setPlan(null);
      pushToast("Study plan cleared", "info");
    } catch {
      pushToast("Error clearing plan", "error");
    }
  }, [handleUnauthorized, pushToast]);

  const logSession = useCallback(
    async (payload: {
      taskId?: string;
      subjectId?: string;
      title: string;
      durationMinutes: number;
      mode: SessionMode;
      notes?: string;
    }) => {
      try {
        const res = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not log session");
        setSessions(data.sessions);
        if (data.tasks) setTasks(data.tasks);
        pushToast(
          payload.mode === "focus"
            ? `Logged ${payload.durationMinutes}m focus session`
            : `Completed ${payload.durationMinutes}m break`
        );
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error logging session", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const deleteSession = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
        if (handleUnauthorized(res)) return;
        const data = await res.json();
        if (!res.ok) throw new Error("Could not remove session");
        setSessions(data.sessions);
        pushToast("Session removed", "info");
      } catch {
        pushToast("Error removing session", "error");
      }
    },
    [handleUnauthorized, pushToast]
  );

  const savePreferences = useCallback(
    async (partial: Partial<Preferences>) => {
      try {
        const res = await fetch("/api/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(partial),
        });
        if (handleUnauthorized(res)) return false;
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not save preferences");
        setPreferences(data.preferences);
        pushToast("Preferences saved");
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Error saving preferences", "error");
        return false;
      }
    },
    [handleUnauthorized, pushToast]
  );

  const resetDemo = useCallback(async () => {
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (handleUnauthorized(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reset not permitted");
      setUser(data.user ?? user);
      setSubjects(data.subjects ?? []);
      setTasks(data.tasks ?? []);
      setPlan(data.plan ?? null);
      setSessions(data.sessions ?? []);
      if (data.preferences) setPreferences(data.preferences);
      if (data.meta) setMeta(data.meta);
      pushToast("Demo workspace restored", "info");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Error resetting data", "error");
    }
  }, [handleUnauthorized, pushToast, user]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      loading,
      error,
      user,
      subjects,
      tasks,
      plan,
      sessions,
      preferences,
      meta,
      toasts,
      dismissToast,
      pushToast,
      openTaskModal,
      closeTaskModal,
      taskModalOpen,
      editingTask,
      refresh,
      signOut,
      createTask,
      updateTask,
      deleteTask,
      createSubject,
      updateSubject,
      deleteSubject,
      generatePlan,
      toggleBlock,
      clearPlan,
      logSession,
      deleteSession,
      savePreferences,
      resetDemo,
    }),
    [
      loading,
      error,
      user,
      subjects,
      tasks,
      plan,
      sessions,
      preferences,
      meta,
      toasts,
      dismissToast,
      pushToast,
      openTaskModal,
      closeTaskModal,
      taskModalOpen,
      editingTask,
      refresh,
      signOut,
      createTask,
      updateTask,
      deleteTask,
      createSubject,
      updateSubject,
      deleteSubject,
      generatePlan,
      toggleBlock,
      clearPlan,
      logSession,
      deleteSession,
      savePreferences,
      resetDemo,
    ]
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner() {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error("usePlanner must be used inside PlannerProvider");
  return ctx;
}
