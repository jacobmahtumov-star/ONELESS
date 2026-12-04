import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ItemScope, LifeDomain, TaskItem, TaskStatus } from "../types";

interface TaskEditModalProps {
  task: TaskItem | null;
  householdMembers: string[];
  onClose: () => void;
  onSave: (id: string, patch: Partial<Omit<TaskItem, "id" | "createdAt">>) => void;
  onDelete: (id: string) => void;
}

const DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

export function TaskEditModal({ task, householdMembers, onClose, onSave, onDelete }: TaskEditModalProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [domain, setDomain] = useState<LifeDomain>("Personal");
  const [scope, setScope] = useState<ItemScope>("personal");
  const [assignee, setAssignee] = useState("Me");
  const [status, setStatus] = useState<TaskStatus>("inbox");
  const [estimateMinutes, setEstimateMinutes] = useState(25);
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setNotes(task.notes ?? "");
      setDomain(task.domain);
      setScope(task.scope ?? "personal");
      setAssignee(task.assignee ?? "Me");
      setStatus(task.status);
      setEstimateMinutes(task.estimateMinutes);
      setDueDate(task.dueDate ?? "");
    }
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [task, onClose]);

  if (!task) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave(task.id, {
      title: title.trim(),
      notes: notes.trim() || undefined,
      domain,
      scope,
      assignee: scope === "household" ? assignee : "Me",
      status,
      estimateMinutes: Math.max(5, Math.min(480, estimateMinutes || 25)),
      dueDate: dueDate || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 id="edit-task-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Edit Commitment
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close edit dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="edit-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-domain" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Life Area
              </label>
              <select
                id="edit-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as LifeDomain)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-estimate" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Estimate (min)
              </label>
              <input
                id="edit-estimate"
                type="number"
                min={5}
                max={480}
                step={5}
                value={estimateMinutes}
                onChange={(e) => setEstimateMinutes(Number(e.target.value) || 25)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="edit-due" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Due Date
              </label>
              <input
                id="edit-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Queue
              </label>
              <select
                id="edit-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="focus">Today</option>
                <option value="inbox">Inbox</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="dropped">Dropped</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-scope" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Scope
              </label>
              <select
                id="edit-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as ItemScope)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="personal">Personal</option>
                <option value="household">Household</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-assignee" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Owner
              </label>
              <select
                id="edit-assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                disabled={scope === "personal"}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {Array.from(new Set([...householdMembers, assignee])).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="edit-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea
              id="edit-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context or next step..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                onDelete(task.id);
                onClose();
              }}
              className="rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              Delete Commitment
            </button>
            <div className="flex items-center gap-2">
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
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
