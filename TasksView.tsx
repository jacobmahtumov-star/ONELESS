import React, { useMemo, useState } from "react";
import { Check, FolderKanban, Pencil, Plus, RotateCcw, Search, Sparkles, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import type { ItemScope, LifeDomain, ProjectItem, ProjectStatus, TaskItem, TaskStatus } from "../types";
import { EmptyState, MetaLine, SectionSurface, SegmentedSwitch } from "./ui/OnelessPrimitives";

interface TasksViewProps {
  tasks: TaskItem[];
  projects?: ProjectItem[];
  householdMembers?: string[];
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
  onAddProject?: (input: {
    title: string;
    goal: string;
    domain: LifeDomain;
    deadline?: string;
    blocker?: string;
    assignee?: string;
  }) => void;
  onUpdateProject?: (id: string, patch: Partial<Omit<ProjectItem, "id" | "createdAt">>) => void;
  onDeleteProject?: (id: string) => void;
  onAskClarityProject?: (prompt: string) => void;
}

const DOMAINS: Array<"All" | LifeDomain> = ["All", "Work", "Personal", "Health", "Home", "Finance"];

export function TasksView({
  tasks,
  projects = [],
  householdMembers = ["Me"],
  dailyFocusLimit,
  onAddTask,
  onUpdateStatus,
  onEditTask,
  onDeleteTask,
  onClearClosed,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onAskClarityProject,
}: TasksViewProps) {
  const { t } = useI18n();
  const [sectionTab, setSectionTab] = useState<"commitments" | "projects">("commitments");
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

  const [projTitle, setProjTitle] = useState("");
  const [projGoal, setProjGoal] = useState("");
  const [projDomain, setProjDomain] = useState<LifeDomain>("Work");
  const [projDeadline, setProjDeadline] = useState("");
  const [projBlocker, setProjBlocker] = useState("");
  const [projAssignee, setProjAssignee] = useState("Me");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((tItem) => {
      if (statusFilter !== "all" && tItem.status !== statusFilter) return false;
      if (domainFilter !== "All" && tItem.domain !== domainFilter) return false;
      if (scopeFilter !== "all" && (tItem.scope ?? "personal") !== scopeFilter) return false;
      if (q && !tItem.title.toLowerCase().includes(q) && !(tItem.notes ?? "").toLowerCase().includes(q)) {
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
    () => tasks.filter((tItem) => tItem.status === "focus").length,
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

  const localizedTabs: Array<{ id: "all" | TaskStatus; label: string; count: number }> = [
    { id: "all", label: t.subscriptions.all, count: tasks.length },
    { id: "focus", label: t.tasks.focus, count: tasks.filter((tk) => tk.status === "focus").length },
    { id: "inbox", label: t.tasks.inbox, count: tasks.filter((tk) => tk.status === "inbox").length },
    { id: "scheduled", label: t.tasks.scheduled, count: tasks.filter((tk) => tk.status === "scheduled").length },
    { id: "completed", label: t.tasks.completed, count: tasks.filter((tk) => tk.status === "completed").length },
    { id: "dropped", label: t.tasks.dropped, count: tasks.filter((tk) => tk.status === "dropped").length },
  ];

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim() || !onAddProject) return;
    onAddProject({
      title: projTitle,
      goal: projGoal,
      domain: projDomain,
      deadline: projDeadline || undefined,
      blocker: projBlocker || undefined,
      assignee: projAssignee || "Me",
    });
    setProjTitle("");
    setProjGoal("");
    setProjDeadline("");
    setProjBlocker("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {t.tasks.heading}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.tasks.subheading}</p>
        </div>

        {onAddProject && (
          <SegmentedSwitch
            value={sectionTab}
            onChange={setSectionTab}
            options={[
              { id: "commitments", label: "Commitments", count: tasks.length },
              {
                id: "projects",
                label: "Projects",
                count: projects.length,
                icon: <FolderKanban className="h-3.5 w-3.5" />,
              },
            ]}
          />
        )}
      </div>

      {sectionTab === "projects" && onAddProject ? (
        <div className="space-y-5">
          <SectionSurface className="p-4">
            <form onSubmit={handleAddProject} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                required
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project name (e.g., Launch Q3 customer portal)..."
                className="oneless-input h-10 px-3 text-xs sm:col-span-4"
              />
              <input
                type="text"
                value={projGoal}
                onChange={(e) => setProjGoal(e.target.value)}
                placeholder="Target outcome / milestone..."
                className="oneless-input h-10 px-3 text-xs sm:col-span-4"
              />
              <select
                value={projDomain}
                onChange={(e) => setProjDomain(e.target.value as LifeDomain)}
                aria-label="Project area"
                className="oneless-input h-10 px-2.5 text-xs sm:col-span-2"
              >
                {DOMAINS.filter((d) => d !== "All").map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={projDeadline}
                onChange={(e) => setProjDeadline(e.target.value)}
                aria-label="Project deadline"
                className="oneless-input h-10 px-2.5 font-mono text-xs tabular-nums sm:col-span-2"
              />
              <input
                type="text"
                value={projBlocker}
                onChange={(e) => setProjBlocker(e.target.value)}
                placeholder="Optional current blocker or risk..."
                className="oneless-input h-10 px-3 text-xs sm:col-span-7"
              />
              <select
                value={projAssignee}
                onChange={(e) => setProjAssignee(e.target.value)}
                aria-label="Project owner"
                className="oneless-input h-10 px-2.5 text-xs sm:col-span-3"
              >
                {householdMembers.map((m) => (
                  <option key={m} value={m}>
                    Owner: {m}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Project</span>
              </button>
            </form>
          </SectionSurface>

          {projects.length === 0 ? (
            <SectionSurface>
              <EmptyState
                title="No projects tracked yet."
                description="Create a multi-step goal above to track progress, deadlines, and blockers in one calm view."
                icon={<FolderKanban className="h-4 w-4" />}
              />
            </SectionSurface>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {projects.map((proj) => (
                <SectionSurface key={proj.id} as="article" className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                          {proj.title}
                        </h3>
                        <MetaLine
                          className="mt-1"
                          items={[
                            proj.domain,
                            proj.assignee,
                            proj.deadline && (
                              <span key="dl" className="font-mono tabular-nums">
                                Due {proj.deadline}
                              </span>
                            ),
                          ]}
                        />
                      </div>
                      {onUpdateProject && (
                        <select
                          value={proj.status}
                          onChange={(e) =>
                            onUpdateProject(proj.id, { status: e.target.value as ProjectStatus })
                          }
                          aria-label={`Status for ${proj.title}`}
                          className={`oneless-input h-8 px-2.5 text-xs font-medium ${
                            proj.status === "completed"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : proj.status === "stalled"
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-[var(--accent-ink)]"
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="stalled">Stalled</option>
                          <option value="completed">Completed</option>
                        </select>
                      )}
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {proj.goal}
                    </p>

                    {proj.blocker && (
                      <div className="mt-3 rounded-xl bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
                        <strong>Blocker:</strong> {proj.blocker}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-3.5">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span>Progress</span>
                        <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {proj.progressPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              proj.status === "completed" ? "bg-emerald-600" : "bg-[var(--accent)]"
                            }`}
                            style={{ width: `${proj.progressPct}%` }}
                          />
                        </div>
                        {onUpdateProject && (
                          <div className="flex items-center gap-1">
                            {[25, 50, 75, 100].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() =>
                                  onUpdateProject(proj.id, {
                                    progressPct: pct,
                                    status: pct === 100 ? "completed" : proj.status,
                                  })
                                }
                                className="rounded-lg border border-[var(--border-hairline)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                              >
                                {pct}%
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {onAskClarityProject && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskClarityProject(
                              `Help me unblock and outline the next 3 concrete 25-minute steps for my project "${proj.title}" (Goal: ${proj.goal}${
                                proj.blocker ? `; Current blocker: ${proj.blocker}` : ""
                              }).`
                            )
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent-ink)] hover:brightness-95"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>Unblock with Clarity</span>
                        </button>
                      )}
                      {onDeleteProject && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          aria-label={`Delete project ${proj.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </SectionSurface>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter & Search Toolbar */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <SegmentedSwitch
              value={statusFilter}
              onChange={setStatusFilter}
              options={localizedTabs}
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter commitments..."
                  className="oneless-input h-10 w-full pr-3 pl-9 text-xs"
                />
              </div>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value as "All" | LifeDomain)}
                aria-label="Filter by life area"
                className="oneless-input h-10 px-3 text-xs"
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
                className="oneless-input h-10 px-3 text-xs"
              >
                <option value="all">All Scopes</option>
                <option value="personal">Personal Only</option>
                <option value="household">Household Shared</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "default" | "duration" | "due")}
                aria-label="Sort commitments"
                className="oneless-input h-10 px-3 text-xs"
              >
                <option value="default">Sort: Recent</option>
                <option value="duration">Sort: Quickest</option>
                <option value="due">Sort: Due Date</option>
              </select>
              {(statusFilter === "completed" || statusFilter === "dropped") && filtered.length > 0 && (
                <button
                  type="button"
                  onClick={() => onClearClosed(statusFilter)}
                  className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  Clear {statusFilter === "completed" ? "Done" : "Dropped"}
                </button>
              )}
            </div>
          </div>

          {/* Count & Cap Metadata */}
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>
              Showing{" "}
              <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                {filtered.length}
              </strong>{" "}
              {filtered.length === 1 ? "commitment" : "commitments"}
            </span>
            <span className={focusCount > dailyFocusLimit ? "text-amber-600 dark:text-amber-400" : ""}>
              Today Focus:{" "}
              <span className="font-mono font-medium tabular-nums">
                {focusCount} / {dailyFocusLimit}
              </span>
              {focusCount >= dailyFocusLimit ? " (cap reached)" : ""}
            </span>
          </div>

          {/* Inline Add Bar */}
          <SectionSurface className="p-3.5">
            <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.tasks.placeholder}
                className="min-w-[220px] flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <select
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value as LifeDomain)}
                aria-label="Life area"
                className="oneless-input h-9 px-2.5 text-xs"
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
                className="oneless-input h-9 px-2.5 text-xs"
              >
                <option value="personal">Personal</option>
                <option value="household">Household</option>
              </select>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                aria-label="Initial status"
                className="oneless-input h-9 px-2.5 text-xs"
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
                className="oneless-input h-9 w-20 px-2.5 font-mono text-xs tabular-nums"
              />
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.tasks.addCommitment}</span>
              </button>
            </form>
          </SectionSurface>

          {/* Commitments Ledger Table */}
          <SectionSurface className="overflow-hidden">
            {filtered.length === 0 ? (
              <EmptyState
                title="No commitments match this view."
                description="Adjust your filters or add a new commitment above."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      <th className="px-5 py-3">Commitment</th>
                      <th className="px-4 py-3">Area</th>
                      <th className="px-4 py-3">Queue</th>
                      <th className="px-4 py-3">Due</th>
                      <th className="px-4 py-3 text-right">Estimate</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filtered.map((task) => {
                      const isDone = task.status === "completed";
                      const isDropped = task.status === "dropped";
                      return (
                        <tr
                          key={task.id}
                          className="transition-colors hover:bg-[var(--bg-subtle)]/40"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(task.id, isDone ? "inbox" : "completed")}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  isDone
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-[var(--border-strong)] text-transparent hover:border-emerald-600"
                                }`}
                                aria-label={`Toggle completion for ${task.title}`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onEditTask(task)}
                                  className={`text-left font-medium hover:underline ${
                                    isDone || isDropped
                                      ? "text-[var(--text-muted)] line-through"
                                      : "text-[var(--text-primary)]"
                                  }`}
                                >
                                  {task.title}
                                </button>
                                {task.notes && (
                                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                    {task.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {task.domain}
                            {(task.scope === "household" || (task.assignee && task.assignee !== "Me")) && (
                              <span className="text-[var(--text-muted)]">
                                {" "}
                                · {task.assignee || "Household"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                            <select
                              value={task.status}
                              onChange={(e) => onUpdateStatus(task.id, e.target.value as TaskStatus)}
                              aria-label={`Queue for ${task.title}`}
                              className={`oneless-input h-8 px-2.5 text-xs font-medium ${
                                task.status === "focus"
                                  ? "text-[var(--accent-ink)]"
                                  : task.status === "completed"
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : task.status === "dropped"
                                      ? "text-[var(--text-muted)]"
                                      : "text-[var(--text-primary)]"
                              }`}
                            >
                              <option value="focus">{statusLabel("focus")}</option>
                              <option value="inbox">{statusLabel("inbox")}</option>
                              <option value="scheduled">{statusLabel("scheduled")}</option>
                              <option value="completed">{statusLabel("completed")}</option>
                              <option value="dropped">{statusLabel("dropped")}</option>
                            </select>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                            {task.dueDate ?? "—"}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                            {task.estimateMinutes} min
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              {task.status !== "focus" && !isDone && !isDropped && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(task.id, "focus")}
                                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                                >
                                  Today
                                </button>
                              )}
                              {(isDone || isDropped) && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(task.id, "inbox")}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-300"
                                  title="Drop intentionally"
                                >
                                  <X className="h-3 w-3" />
                                  <span>Drop</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditTask(task)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                                aria-label={`Edit ${task.title}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTask(task.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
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
          </SectionSurface>
        </>
      )}
    </div>
  );
}
