import React, { useEffect, useState } from "react";
import { Check, Moon } from "lucide-react";
import { toIsoDate } from "../data/seed";
import type { ReflectionMood, WorkspaceData } from "../types";
import { ModalShell, SegmentedSwitch } from "./ui/OnelessPrimitives";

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
    <ModalShell
      open={open}
      onClose={onClose}
      title="Evening Wind-Down"
      subtitle="Close today deliberately so tomorrow starts clear."
      icon={<Moon className="h-4 w-4" />}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 p-6">
        {/* Hairline 3-Column Recap Strip */}
        <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-xl bg-[var(--bg-subtle)]">
          <div className="px-3.5 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Completed Today</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {completedToday.length}
            </div>
          </div>
          <div className="px-3.5 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Steps Logged</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
              {todaySteps.toLocaleString()}
            </div>
          </div>
          <div className="px-3.5 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Open Focus</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
              {remainingFocus.length}
            </div>
          </div>
        </div>

        {/* Remaining Focus Sweep */}
        {remainingFocus.length > 0 && (
          <div className="rounded-xl bg-[var(--bg-subtle)] p-4">
            <div className="text-xs font-medium text-[var(--text-primary)]">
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
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
              >
                Schedule for Tomorrow
              </button>
              <button
                type="button"
                onClick={() => {
                  onSweepFocus("inbox");
                  setSweptMessage("Moved remaining focus items back to Inbox.");
                }}
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
              >
                Move Back to Inbox
              </button>
            </div>
          </div>
        )}

        {sweptMessage && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            <span>{sweptMessage}</span>
          </div>
        )}

        {/* Daily Reflection Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              How did today feel?
            </span>
            <SegmentedSwitch
              value={mood}
              onChange={setMood}
              className="w-full"
              options={MOODS.map((m) => ({ id: m, label: m }))}
            />
          </div>

          <div>
            <label
              htmlFor="wd-win"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              One meaningful win today
            </label>
            <input
              id="wd-win"
              type="text"
              required
              value={win}
              onChange={(e) => setWin(e.target.value)}
              placeholder="e.g., Finished budget summary and took an unhurried walk"
              className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="wd-letgo"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              One thing you&apos;re letting go of tonight
            </label>
            <input
              id="wd-letgo"
              type="text"
              value={letGo}
              onChange={(e) => setLetGo(e.target.value)}
              placeholder="e.g., Unanswered non-urgent emails"
              className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="wd-note"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Quiet note (optional)
            </label>
            <textarea
              id="wd-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything to remember for tomorrow morning..."
              className="oneless-input mt-1.5 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl px-4 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[var(--accent)] px-5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Save Evening Reflection
            </button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}
