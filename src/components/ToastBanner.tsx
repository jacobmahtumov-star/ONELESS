import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { RotateCcw, X } from "lucide-react";
import type { ToastNotice } from "../types";

interface ToastBannerProps {
  toast: ToastNotice | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex max-w-sm justify-end lg:right-5 lg:bottom-5">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900"
            role="status"
            aria-live="polite"
          >
            <span className="font-medium text-slate-800 dark:text-slate-100">{toast.message}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-900 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{toast.undoLabel ?? "Undo"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
