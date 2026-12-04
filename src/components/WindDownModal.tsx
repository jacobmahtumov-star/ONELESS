import React, { useEffect, useState } from "react";
import { Check, Moon, X } from "lucide-react";
import { toIsoDate } from "../data/seed";
import type { ReflectionMood, WorkspaceData } from "../types";

interface WindDownModalProps {
  open: boolean;
  onClose: () => void;
  data: WorkspaceData;
  onSweepFocus: (target: "inbox" | "scheduled") => void;
  onSaveReflection: (input: {
    mood: ReflectionMood;
    win: string;
    letGo: string;
    note?: string;
  }) => void;
}

const MOODS: ReflectionMood[] = ["Calm", "Focused", "Tired", "Overloaded"];

export function WindDownModal({
  open,
  onClose,
  data,
  onSweepFocus,
  onSaveReflection,
}: WindDownModalProps) {
  const todayIso = toIsoDate(new Date());
  const existingToday = data.reflections.find((r) => r.date === todayIso);

  const [mood, setMood] = useState<ReflectionMood>("Calm");
  const [win, setWin] = useState("");
  const [letGo, setLetGo] = useState("");
  const [note, setNote] = useState("");
  const [sweptMessage, setSweptMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMood(existingToday?.mood ?? "Calm");
      setWin(existingToday?.win ?? "");
      setLetGo(existingToday?.letGo ?? "");
      setNote(existingToday?.note ?? "");
      setSweptMessage(null);
    }
  }, [open, existingToday]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const remainingFocus = data.tasks.filter((t) => t.status === "focus");
  const completedToday = data.tasks.filter(
    (t) => t.status === "completed" && t.completedAt === todayIso
  );
  const todaySteps = data.stepLogs[todayIso] ?? 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveReflection({ mood, win, letGo, note });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="winddown-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Moon className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <div>
              <h2 id="winddown-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Evening Wind-Down
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Close today deliberately so tomorrow starts clear.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close wind-down"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Today Recap Strip */}
        <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Completed Today</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {completedToday.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Steps Logged</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {todaySteps.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Focus</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {remainingFocus.length}
            </div>
          </div>
        </div>

        {/* Remaining Focus Sweep */}
        {remainingFocus.length > 0 && (
          <div className="mt-4 rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Clear remaining {remainingFocus.length} focus{" "}
              {remainingFocus.length === 1 ? "item" : "items"} for tonight
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSweepFocus("scheduled");
                  setSweptMessage("Moved remaining focus items to Tomorrow (Scheduled).");
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Schedule for Tomorrow
              </button>
              <button
                type="button"
                onClick={() => {
                  onSweepFocus("inbox");
                  setSweptMessage("Moved remaining focus items back to Inbox.");
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Move Back to Inbox
              </button>
            </div>
          </div>
        )}

        {sweptMessage && (
          <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            <span>{sweptMessage}</span>
          </div>
        )}

        {/* Daily Reflection Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              How did today feel?
            </span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    mood === m
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="wd-win" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              One meaningful win today
            </label>
            <input
              id="wd-win"
              type="text"
              required
              value={win}
              onChange={(e) => setWin(e.target.value)}
              placeholder="e.g., Finished budget summary and took an unhurried walk"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="wd-letgo" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              One thing you&apos;re letting go of tonight
            </label>
            <input
              id="wd-letgo"
              type="text"
              value={letGo}
              onChange={(e) => setLetGo(e.target.value)}
              placeholder="e.g., Unanswered non-urgent emails"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="wd-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Quiet note (optional)
            </label>
            <textarea
              id="wd-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything to remember for tomorrow morning..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              Save Evening Reflection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
