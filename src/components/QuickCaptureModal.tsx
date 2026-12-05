import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { ItemScope, LifeDomain, TaskStatus } from "../types";
import { ModalShell, SegmentedSwitch } from "./ui/OnelessPrimitives";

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
    <ModalShell
      open={open}
      onClose={onClose}
      title="Capture Commitment"
      subtitle="Place into Today's Focus or hold in your Inbox for later triage."
      icon={<Plus className="h-4 w-4" />}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-6">
        <div>
          <label
            htmlFor="qc-title"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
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
            className="oneless-input mt-1.5 h-10 w-full px-3.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="qc-domain"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Life Area
            </label>
            <select
              id="qc-domain"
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
              htmlFor="qc-estimate"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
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
              className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="qc-due"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Due Date (optional)
            </label>
            <input
              id="qc-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Scope
            </span>
            <SegmentedSwitch
              value={scope}
              onChange={(s) => {
                setScope(s);
                if (s === "household" && assignee === "Me") {
                  setAssignee(householdMembers[1] ?? householdMembers[0] ?? "Household");
                } else if (s === "personal") {
                  setAssignee("Me");
                }
              }}
              className="w-full"
              options={[
                { id: "personal", label: "Personal" },
                { id: "household", label: "Household" },
              ]}
            />
          </div>

          <div>
            <label
              htmlFor="qc-assignee"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Owner
            </label>
            <select
              id="qc-assignee"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              disabled={scope === "personal"}
              className="oneless-input mt-1.5 h-10 w-full px-3 text-sm disabled:opacity-60"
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
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Destination
          </span>
          <SegmentedSwitch
            value={status === "focus" || status === "inbox" || status === "scheduled" ? status : "inbox"}
            onChange={(target) => setStatus(target)}
            className="w-full"
            options={[
              { id: "focus", label: `Today (${focusCount}/${focusLimit})` },
              { id: "inbox", label: "Inbox" },
              { id: "scheduled", label: "Scheduled" },
            ]}
          />
        </div>

        <div>
          <label
            htmlFor="qc-notes"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Notes (optional)
          </label>
          <textarea
            id="qc-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Next concrete step or context..."
            className="oneless-input mt-1.5 w-full px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] pt-4">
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
            Save Commitment
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
