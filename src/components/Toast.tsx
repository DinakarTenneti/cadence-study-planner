"use client";

import React from "react";
import { CheckCircle2, Info, AlertCircle, X } from "lucide-react";
import { usePlanner } from "./PlannerContext";
import { cn } from "@/lib/utils";

export function ToastContainer() {
  const { toasts, dismissToast } = usePlanner();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-auto animate-slide-in flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-elevated bg-surface",
            toast.tone === "success" && "border-emerald-200 text-ink",
            toast.tone === "error" && "border-rose-200 text-rose-800 bg-rose-50",
            toast.tone === "info" && "border-border text-ink"
          )}
        >
          {toast.tone === "success" && (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          {toast.tone === "error" && (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          {toast.tone === "info" && (
            <Info className="w-4 h-4 text-accent shrink-0" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            onClick={() => dismissToast(toast.id)}
            className="text-ink-subtle hover:text-ink transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
