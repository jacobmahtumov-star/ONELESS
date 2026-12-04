import React, { useMemo, useState } from "react";
import { Check, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import type { ItemScope, LifeDomain, TaskItem, TaskStatus } from "../types";

interface TasksViewProps {
  tasks: TaskItem[];
  dailyFocusLimit: number;
  onAddTask: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    scope?: ItemScope;
    dueDate?: string;
  }) => void;
  onUpdateStatus: (id: string, status: TaskStatus) => void;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (id: string) => void;
  onClearClosed: (status: "completed" | "dropped") => void;
}

const STATUS_TABS: Array<{ id: "all" | TaskStatus; label: string }> = [
  { id: "all", label: "All" },
  { id: "focus", label: "Focus" },
  { id: "inbox", label: "Inbox" },
  { id: "scheduled", label: "Scheduled" },
  { id: "completed", label: "Completed" },
  { id: "dropped", label: "Dropped" },
];

const DOMAINS: Array<"All" | LifeDomain> = ["All", "Work", "Personal", "Health", "Home", "Finance"];

export function TasksView({
  tasks,
  dailyFocusLimit,
  onAddTask,
  onUpdateStatus,
  onEditTask,
  onDeleteTask,
  onClearClosed,
}: TasksViewProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [domainFilter, setDomainFilter] = useState<"All" | LifeDomain>("All");
  const [scopeFilter, setScopeFilter] = useState<"all" | ItemScope>("all");
  const [sortBy, setSortBy] = useState<"default" | "duration" | "due">("default");

  const [newTitle, setNewTitle] = useState("");
  const [newDomain, setNewDomain] = useState<LifeDomain>("Personal");
  const [newScope, setNewScope] = useState<ItemScope>("personal");
  const [newStatus, setNewStatus] = useState<TaskStatus>("inbox");
  const [newMinutes, setNewMinutes] = useState(25);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (domainFilter !== "All" && t.domain !== domainFilter) return false;
      if (scopeFilter !== "all" && (t.scope ?? "personal") !== scopeFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !(t.notes ?? "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortBy === "duration") {
      return [...list].sort((a, b) => a.estimateMinutes - b.estimateMinutes);
    }
    if (sortBy === "due") {
      return [...list].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
    }
    return list;
  }, [tasks, search, statusFilter, domainFilter, scopeFilter, sortBy]);

  const focusCount = useMemo(
    () => tasks.filter((t) => t.status === "focus").length,
    [tasks]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask({
      title: newTitle,
      domain: newDomain,
      scope: newScope,
      status: newStatus,
      estimateMinutes: newMinutes,
    });
    setNewTitle("");
  };

  const statusLabel = (s: TaskStatus) => {
    switch (s) {
      case "focus":
        return t.tasks.focus;
      case "inbox":
        return t.tasks.inbox;
      case "scheduled":
        return t.tasks.scheduled;
      case "completed":
        return t.tasks.completed;
      case "dropped":
        return t.tasks.dropped;
    }
  };

  const localizedTabs: Array<{ id: "all" | TaskStatus; label: string }> = [
    { id: "all", label: t.subscriptions.all },
    { id: "focus", label: t.tasks.focus },
    { id: "inbox", label: t.tasks.inbox },
    { id: "scheduled", label: t.tasks.scheduled },
    { id: "completed", label: t.tasks.completed },
    { id: "dropped", label: t.tasks.dropped },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.tasks.heading}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {t.tasks.subheading}
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {localizedTabs.map((tab) => {
            const count =
              tab.id === "all" ? tasks.length : tasks.filter((tItem) => tItem.status === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter commitments..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as "All" | LifeDomain)}
            aria-label="Filter by life area"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d === "All" ? "All Life Areas" : d}
              </option>
            ))}
          </select>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as "all" | ItemScope)}
            aria-label="Filter by personal or household"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Scopes</option>
            <option value="personal">Personal Only</option>
            <option value="household">Household Shared</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "default" | "duration" | "due")}
            aria-label="Sort commitments"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="default">Sort: Recent</option>
            <option value="duration">Sort: Quickest</option>
            <option value="due">Sort: Due Date</option>
          </select>
          {(statusFilter === "completed" || statusFilter === "dropped") && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => onClearClosed(statusFilter)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear {statusFilter === "completed" ? "Done" : "Dropped"}
            </button>
          )}
        </div>
      </div>

      {/* Inline Add Bar */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          Showing <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{filtered.length}</strong>{" "}
          {filtered.length === 1 ? "commitment" : "commitments"}
        </span>
        <span className={focusCount > dailyFocusLimit ? "text-amber-600 dark:text-amber-400" : ""}>
          Today Focus: <span className="font-mono tabular-nums font-medium">{focusCount} / {dailyFocusLimit}</span>
          {focusCount >= dailyFocusLimit ? " (cap reached)" : ""}
        </span>
      </div>
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={t.tasks.placeholder}
          className="min-w-[220px] flex-1 bg-transparent px-2 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
        />
        <select
          value={newDomain}
          onChange={(e) => setNewDomain(e.target.value as LifeDomain)}
          aria-label="Life area"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {DOMAINS.filter((d) => d !== "All").map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={newScope}
          onChange={(e) => setNewScope(e.target.value as ItemScope)}
          aria-label="Scope"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="personal">Personal</option>
          <option value="household">Household</option>
        </select>
        <select
          value={newStatus}
          onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
          aria-label="Initial status"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="inbox">Inbox</option>
          <option value="focus">Today</option>
          <option value="scheduled">Scheduled</option>
        </select>
        <input
          type="number"
          min={5}
          max={480}
          step={5}
          value={newMinutes}
          onChange={(e) => setNewMinutes(Number(e.target.value) || 25)}
          aria-label="Estimate minutes"
          className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.tasks.addCommitment}</span>
        </button>
      </form>

      {/* Commitments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No commitments match this view.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust your filters or add a new commitment above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-5 py-3">Commitment</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Queue</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3 text-right">Estimate</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((task) => {
                  const isDone = task.status === "completed";
                  const isDropped = task.status === "dropped";
                  return (
                    <tr
                      key={task.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(task.id, isDone ? "inbox" : "completed")}
                            className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                              isDone
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 text-transparent hover:border-emerald-600 dark:border-slate-600"
                            }`}
                            aria-label={`Toggle completion for ${task.title}`}
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className={`text-left font-medium hover:underline ${
                                isDone || isDropped
                                  ? "text-slate-400 line-through dark:text-slate-500"
                                  : "text-slate-900 dark:text-slate-100"
                              }`}
                            >
                              {task.title}
                            </button>
                            {task.notes && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {task.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap dark:text-slate-300">
                        {task.domain}
                        {(task.scope === "household" || (task.assignee && task.assignee !== "Me")) && (
                          <span className="text-slate-400 dark:text-slate-500">
                            {" "}· {task.assignee || "Household"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <select
                          value={task.status}
                          onChange={(e) => onUpdateStatus(task.id, e.target.value as TaskStatus)}
                          aria-label={`Queue for ${task.title}`}
                          className={`rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium focus:outline-none dark:border-slate-700 dark:bg-slate-950 ${
                            task.status === "focus"
                              ? "text-violet-700 dark:text-violet-400"
                              : task.status === "completed"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : task.status === "dropped"
                                  ? "text-slate-400 dark:text-slate-500"
                                  : "text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          <option value="focus">{statusLabel("focus")}</option>
                          <option value="inbox">{statusLabel("inbox")}</option>
                          <option value="scheduled">{statusLabel("scheduled")}</option>
                          <option value="completed">{statusLabel("completed")}</option>
                          <option value="dropped">{statusLabel("dropped")}</option>
                        </select>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap dark:text-slate-400">
                        {task.dueDate ?? "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap dark:text-slate-400">
                        {task.estimateMinutes} min
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {task.status !== "focus" && !isDone && !isDropped && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(task.id, "focus")}
                              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Today
                            </button>
                          )}
                          {(isDone || isDropped) && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(task.id, "inbox")}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              title="Restore to Inbox"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Restore</span>
                            </button>
                          )}
                          {!isDone && !isDropped && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(task.id, "dropped")}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-amber-50 hover:text-amber-700 dark:text-slate-400 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
                              title="Drop intentionally"
                            >
                              <X className="h-3 w-3" />
                              <span>Drop</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={`Edit ${task.title}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                            aria-label={`Delete ${task.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
