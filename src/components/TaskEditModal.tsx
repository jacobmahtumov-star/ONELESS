import React, { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { ItemScope, LifeDomain, TaskItem, TaskStatus } from "../types";
import { ModalShell } from "./ui/OnelessPrimitives";

interface TaskEditModalProps {
  task: TaskItem | null;
  householdMembers: string[];
  onClose: () => void;
  onSave: (id: string, patch: Partial<Omit<TaskItem, "id" | "createdAt">>) => void;
  onDelete: (id: string) => void;
}

const DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

export function TaskEditModal({
  task,
  householdMembers,
  onClose,
  onSave,
  onDelete,
}: TaskEditModalProps) {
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !title.trim()) return;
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
    <ModalShell
      open={Boolean(task)}
      onClose={onClose}
      title="Edit Commitment"
      icon={<Pencil className="h-4 w-4" />}
      maxWidth="max-w-lg"
    >
      {task && (
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="edit-title"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="oneless-input mt-1.5 h-10 w-full px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-domain"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Life Area
              </label>
              <select
                id="edit-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as LifeDomain)}
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-estimate"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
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
                className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="edit-due"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Due Date
              </label>
              <input
                id="edit-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-status"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Queue
              </label>
              <select
                id="edit-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
              >
                <option value="focus">Today</option>
                <option value="inbox">Inbox</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="dropped">Dropped</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-scope"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Scope
              </label>
              <select
                id="edit-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as ItemScope)}
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
              >
                <option value="personal">Personal</option>
                <option value="household">Household</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-assignee"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Owner
              </label>
              <select
                id="edit-assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                disabled={scope === "personal"}
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm disabled:opacity-60"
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
            <label
              htmlFor="edit-notes"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Notes
            </label>
            <textarea
              id="edit-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context or next step..."
              className="oneless-input mt-1.5 w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              onClick={() => {
                onDelete(task.id);
                onClose();
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Commitment</span>
            </button>
            <div className="flex items-center gap-2">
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
                Save Changes
              </button>
            </div>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
