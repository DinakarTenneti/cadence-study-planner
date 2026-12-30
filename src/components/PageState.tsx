"use client";

import React from "react";
import { Loader2, AlertCircle } from "lucide-react";

export function PageLoading({ label = "Loading your study workspace..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[55vh] gap-3 text-ink-muted">
      <Loader2 className="w-6 h-6 animate-spin text-accent" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function PageError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 flex items-start gap-3 text-rose-800">
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
      <div>
        <h3 className="font-semibold text-sm">Could not load workspace</h3>
        <p className="text-sm mt-1 text-rose-700">{message}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
