import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ItemScope, LifeDomain, TaskStatus } from "../types";

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  focusCount: number;
  focusLimit: number;
  householdMembers: string[];
  onAddTask: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    scope?: ItemScope;
    assignee?: string;
    dueDate?: string;
    notes?: string;
  }) => void;
}

const DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

export function QuickCaptureModal({
  open,
  onClose,
  focusCount,
  focusLimit,
  householdMembers,
  onAddTask,
}: QuickCaptureModalProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [domain, setDomain] = useState<LifeDomain>("Personal");
  const [scope, setScope] = useState<ItemScope>("personal");
  const [assignee, setAssignee] = useState("Me");
  const [status, setStatus] = useState<TaskStatus>(focusCount < focusLimit ? "focus" : "inbox");
  const [estimateMinutes, setEstimateMinutes] = useState(25);
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (open) {
      setStatus(focusCount < focusLimit ? "focus" : "inbox");
      setScope("personal");
      setAssignee(householdMembers[0] ?? "Me");
    }
  }, [open, focusCount, focusLimit, householdMembers]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask({
      title,
      notes,
      domain,
      scope,
      assignee: scope === "household" ? assignee : "Me",
      status,
      estimateMinutes,
      dueDate: dueDate || undefined,
    });
    setTitle("");
    setNotes("");
    setEstimateMinutes(25);
    setDueDate("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-capture-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2 id="quick-capture-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Capture Commitment
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Place into Today&apos;s Focus or hold in your Inbox for later triage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="qc-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What needs your attention?
            </label>
            <input
              id="qc-title"
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Review lease renewal terms"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="qc-domain" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Life Area
              </label>
              <select
                id="qc-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as LifeDomain)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qc-estimate" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Estimate (min)
              </label>
              <input
                id="qc-estimate"
                type="number"
                min={5}
                max={480}
                step={5}
                value={estimateMinutes}
                onChange={(e) => setEstimateMinutes(Number(e.target.value) || 25)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="qc-due" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Due Date (optional)
              </label>
              <input
                id="qc-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Scope</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(["personal", "household"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setScope(s);
                      if (s === "household" && assignee === "Me") {
                        setAssignee(householdMembers[1] ?? householdMembers[0] ?? "Household");
                      } else if (s === "personal") {
                        setAssignee("Me");
                      }
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      scope === s
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="qc-assignee" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Owner
              </label>
              <select
                id="qc-assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                disabled={scope === "personal"}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {householdMembers.map((member) => (
                  <option key={member} value={member}>
                    {member}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Destination</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["focus", "inbox", "scheduled"] as const).map((target) => {
                const label =
                  target === "focus"
                    ? `Today (${focusCount}/${focusLimit})`
                    : target === "inbox"
                      ? "Inbox"
                      : "Scheduled";
                return (
                  <button
                    key={target}
                    type="button"
                    onClick={() => setStatus(target)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      status === target
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="qc-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes (optional)
            </label>
            <textarea
              id="qc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Next concrete step or context..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-400"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              Save Commitment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
