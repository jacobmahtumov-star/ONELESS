import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart2,
  CalendarCheck,
  CheckSquare,
  CreditCard,
  FileText,
  Globe,
  Keyboard,
  Moon,
  Plus,
  Repeat,
  Search,
  Server,
  Settings,
  Sparkles,
  SunMoon,
  X,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { LANGUAGE_OPTIONS } from "../lib/i18n";
import type { ActiveView, TaskItem, WorkspaceData } from "../types";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  data: WorkspaceData;
  onNavigate: (view: ActiveView) => void;
  onOpenQuickCapture: () => void;
  onOpenClarityDrawer: () => void;
  onOpenWindDown: () => void;
  onOpenShortcuts: () => void;
  onToggleTheme: () => void;
  onEditTask: (task: TaskItem) => void;
}

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  data,
  onNavigate,
  onOpenQuickCapture,
  onOpenClarityDrawer,
  onOpenWindDown,
  onOpenShortcuts,
  onToggleTheme,
  onEditTask,
}: CommandPaletteProps) {
  const { language, setLanguage, t } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const navEntries: PaletteItem[] = [
      { id: "nav-today", section: "Navigate", label: t.nav.today, hint: "Focus & Day Rhythm", icon: CalendarCheck, onSelect: () => onNavigate("today") },
      { id: "nav-tasks", section: "Navigate", label: t.nav.tasks, hint: "Inbox & Focus queues", icon: CheckSquare, onSelect: () => onNavigate("tasks") },
      { id: "nav-notes", section: "Navigate", label: t.nav.notes, hint: "Thoughts & AI distill", icon: FileText, onSelect: () => onNavigate("notes") },
      { id: "nav-habits", section: "Navigate", label: t.nav.habits, hint: "7-day habits & movement", icon: Repeat, onSelect: () => onNavigate("habits") },
      { id: "nav-subs", section: "Navigate", label: t.nav.subscriptions, hint: "Subscriptions & trims", icon: CreditCard, onSelect: () => onNavigate("subscriptions") },
      { id: "nav-review", section: "Navigate", label: t.nav.review, hint: "Insights & reflections", icon: BarChart2, onSelect: () => onNavigate("review") },
      { id: "nav-clarity", section: "Navigate", label: t.nav.clarity, hint: "AI brain-dump triage", icon: Sparkles, onSelect: () => onNavigate("clarity") },
      { id: "nav-platform", section: "Navigate", label: t.nav.platform, hint: "Account, SQLite sync, Vault & Admin", icon: Server, onSelect: () => onNavigate("platform") },
      { id: "nav-settings", section: "Navigate", label: t.nav.settings, hint: "Goals, household & backup", icon: Settings, onSelect: () => onNavigate("settings") },
    ];

    const actionEntries: PaletteItem[] = [
      { id: "act-capture", section: "Actions", label: t.header.quickCapture, hint: "Cmd/Ctrl + K", icon: Plus, onSelect: onOpenQuickCapture },
      { id: "act-clarity", section: "Actions", label: t.header.askClarity, hint: "Cmd/Ctrl + J", icon: Sparkles, onSelect: onOpenClarityDrawer },
      { id: "act-winddown", section: "Actions", label: t.today.windDown, hint: "Sweep & reflect", icon: SunMoon, onSelect: onOpenWindDown },
      { id: "act-theme", section: "Actions", label: "Toggle Light / Dark Mode", hint: `Current: ${data.theme}`, icon: Moon, onSelect: onToggleTheme },
      { id: "act-shortcuts", section: "Actions", label: "Keyboard Shortcuts", hint: "Press ?", icon: Keyboard, onSelect: onOpenShortcuts },
      ...LANGUAGE_OPTIONS.map((opt) => ({
        id: `lang-${opt.code}`,
        section: t.header.languageLabel,
        label: `${t.header.languageLabel}: ${opt.nativeName}`,
        hint: opt.code === language ? `${opt.shortCode} · Active` : opt.shortCode,
        icon: Globe,
        onSelect: () => setLanguage(opt.code),
      })),
    ];

    const taskEntries: PaletteItem[] = data.tasks.slice(0, 15).map((task) => ({
      id: `task-${task.id}`,
      section: "Commitments",
      label: task.title,
      hint: `${task.domain} · ${task.status}`,
      icon: CheckSquare,
      onSelect: () => onEditTask(task),
    }));

    const noteEntries: PaletteItem[] = data.notes.slice(0, 10).map((note) => ({
      id: `note-${note.id}`,
      section: "Notes",
      label: note.title,
      hint: note.domain,
      icon: FileText,
      onSelect: () => onNavigate("notes"),
    }));

    const subEntries: PaletteItem[] = data.subscriptions.slice(0, 8).map((sub) => ({
      id: `sub-${sub.id}`,
      section: "Recurring Bills",
      label: sub.name,
      hint: `$${sub.amount.toFixed(2)} / ${sub.cadence === "monthly" ? "mo" : "yr"}`,
      icon: CreditCard,
      onSelect: () => onNavigate("subscriptions"),
    }));

    return [...actionEntries, ...navEntries, ...taskEntries, ...noteEntries, ...subEntries];
  }, [
    data.tasks,
    data.notes,
    data.subscriptions,
    data.theme,
    language,
    setLanguage,
    t,
    onNavigate,
    onOpenQuickCapture,
    onOpenClarityDrawer,
    onOpenWindDown,
    onOpenShortcuts,
    onToggleTheme,
    onEditTask,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.hint ?? "").toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((idx) =>
          filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search and command palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, commitment, note, bill, or action..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching views, actions, or items found.
            </div>
          ) : (
            <ul>
              {filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        active
                          ? "bg-slate-100 dark:bg-slate-800"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? "text-violet-600 dark:text-violet-400"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {item.label}
                          </div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.section}
                            {item.hint ? ` · ${item.hint}` : ""}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? "text-slate-600 dark:text-slate-300" : "text-transparent"
                        }`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <span>Use ↑ ↓ to navigate · Enter to open</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
