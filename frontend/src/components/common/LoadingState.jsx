import React from "react";
import { Loader2, AlertCircle } from "lucide-react";

export function LoadingState({ message = "Loading..." }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-text-secondary">
      <Loader2 className="w-4 h-4 animate-spin text-accent" />
      <span>{message}</span>
    </div>
  );
}

export function ErrorMessage({ message, onRetry = null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 p-4 rounded-md bg-error/10 border border-error/40 text-sm text-text-primary"
    >
      <AlertCircle className="w-4 h-4 text-error mt-0.5 shrink-0" />
      <div className="flex-1">
        <p className="leading-relaxed">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 text-xs font-medium text-accent hover:text-accent-hover underline"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
