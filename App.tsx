import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  BarChart2,
  CalendarCheck,
  CheckSquare,
  Clock,
  CreditCard,
  FileText,
  Keyboard,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  Repeat,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { ClarityDrawer } from "./components/ClarityDrawer";
import { ClarityView } from "./components/ClarityView";
import { CommandPalette } from "./components/CommandPalette";
import { HabitsView } from "./components/HabitsView";
import { LanguageSwitcher } from "./components/LanguageSwitcher";
import { NotesView } from "./components/NotesView";
import { NotificationPopover } from "./components/NotificationPopover";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { OnelessAuthModal } from "./components/OnelessAuthModal";
import { PlatformView } from "./components/PlatformView";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { QuickCaptureModal } from "./components/QuickCaptureModal";
import { ReviewView } from "./components/ReviewView";
import { SettingsView } from "./components/SettingsView";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { SubscriptionsView } from "./components/SubscriptionsView";
import { TaskEditModal } from "./components/TaskEditModal";
import { TasksView } from "./components/TasksView";
import { ToastBanner } from "./components/ToastBanner";
import { TodayView } from "./components/TodayView";
import { WelcomeModal } from "./components/WelcomeModal";
import { WindDownModal } from "./components/WindDownModal";
import { AiChatProvider, useSharedAiChat } from "./context/AiChatContext";
import { I18nProvider, useI18n } from "./context/I18nContext";
import { OnelessAuthProvider, useOnelessAuth } from "./context/OnelessAuthContext";
import { formatClock, useFocusTimer } from "./hooks/useFocusTimer";
import { pushServerWorkspace } from "./lib/onelessPlatformClient";
import { useOnelessStore } from "./store/useOnelessStore";
import type { ActiveView, TaskItem, TaskStatus, ToastNotice } from "./types";

function OnelessMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <radialGradient id="onelessOrbGlow" cx="72%" cy="28%" r="36%">
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.5} />
          <stop offset="65%" stopColor="#7C3AED" stopOpacity={0.14} />
          <stop offset="100%" stopColor="#090A0F" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width="512" height="512" rx="124" fill="#11131A" />
      <rect
        x="8"
        y="8"
        width="496"
        height="496"
        rx="118"
        fill="none"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="8"
      />
      <circle cx="360" cy="152" r="144" fill="url(#onelessOrbGlow)" />
      <path
        d="M 358 176 A 128 128 0 1 1 286 131"
        fill="none"
        stroke="#F7F6F2"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <circle cx="348" cy="146" r="22" fill="#8B5CF6" />
    </svg>
  );
}

export default function App() {
  const store = useOnelessStore();
  const { data } = store;

  return (
    <I18nProvider language={data.language ?? "en-GB"} onChangeLanguage={store.setLanguage}>
      <OnelessAuthProvider>
        <AiChatProvider data={data}>
          <AppShell store={store} />
        </AiChatProvider>
      </OnelessAuthProvider>
    </I18nProvider>
  );
}

function AppShell({ store }: { store: ReturnType<typeof useOnelessStore> }) {
  const { data } = store;
  const auth = useOnelessAuth();
  const { t, locale } = useI18n();
  const { sendMessage } = useSharedAiChat();

  const [activeView, setActiveView] = useState<ActiveView>("today");
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [clarityDrawerOpen, setClarityDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [windDownOpen, setWindDownOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const skipNextSyncRef = useRef(false);

  // Debounced SQLite workspace sync whenever authenticated
  useEffect(() => {
    if (!auth.token) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      auth.setSyncState("syncing");
      void pushServerWorkspace(auth.token!, data)
        .then((res) => {
          auth.setLastSyncedAt(res.updatedAt);
          auth.setSyncState("synced");
        })
        .catch(() => {
          auth.setSyncState("error");
        });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [auth.token, data]);

  // First-party analytics tracking on navigation when authenticated
  useEffect(() => {
    if (!auth.token) return;
    auth.trackEvent("view_open", activeView);
  }, [auth.token, activeView]);

  const focusTasks = useMemo(
    () => data.tasks.filter((t) => t.status === "focus"),
    [data.tasks]
  );

  const focusTimer = useFocusTimer({
    focusTasks,
    soundEnabled: data.focusSoundEnabled,
    onLogMinutes: store.logFocusMinutes,
  });

  const showToast = useCallback((notice: Omit<ToastNotice, "id">) => {
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    const id = `toast-${Date.now()}`;
    setToast({ id, ...notice });
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 5500);
  }, []);

  const handleStatusChangeWithUndo = useCallback(
    (id: string, nextStatus: TaskStatus) => {
      const existing = data.tasks.find((t) => t.id === id);
      store.updateTaskStatus(id, nextStatus);
      if (!existing) return;

      if (nextStatus === "dropped" || nextStatus === "completed") {
        const verb = nextStatus === "dropped" ? "Dropped" : "Completed";
        showToast({
          message: `${verb} "${existing.title}"`,
          undoLabel: "Undo",
          onUndo: () => store.restoreTask(existing),
        });
      }
    },
    [data.tasks, store, showToast]
  );

  const handleDeleteTaskWithUndo = useCallback(
    (id: string) => {
      const existing = data.tasks.find((t) => t.id === id);
      store.deleteTask(id);
      if (existing) {
        showToast({
          message: `Removed "${existing.title}"`,
          undoLabel: "Undo",
          onUndo: () => store.restoreTask(existing),
        });
      }
    },
    [data.tasks, store, showToast]
  );

  const focusCount = focusTasks.length;
  const openTasksCount = data.tasks.filter(
    (t) => t.status === "focus" || t.status === "inbox" || t.status === "scheduled"
  ).length;
  const activeHabitsCount = data.habits.filter((h) => h.active).length;
  const reviewSubsCount = data.subscriptions.filter((s) => s.status === "review").length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setClarityDrawerOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (e.key === "?" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target?.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
          setShortcutsOpen((v) => !v);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const formattedDate = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  type NavItem = {
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  };

  const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: "Daily Workspace",
      items: [
        { id: "today", label: t.nav.today, icon: CalendarCheck, count: focusCount },
        { id: "tasks", label: t.nav.tasks, icon: CheckSquare, count: openTasksCount },
        { id: "habits", label: t.nav.habits, icon: Repeat, count: activeHabitsCount },
      ],
    },
    {
      label: "Knowledge & Money",
      items: [
        { id: "notes", label: t.nav.notes, icon: FileText, count: data.notes.length || undefined },
        { id: "subscriptions", label: t.nav.subscriptions, icon: CreditCard, count: reviewSubsCount || undefined },
        ...(!data.simplifiedMode ? [{ id: "review" as const, label: t.nav.review, icon: BarChart2 }] : []),
      ],
    },
    {
      label: "Intelligence & System",
      items: [
        { id: "clarity", label: t.nav.clarity, icon: Sparkles },
        ...(!data.simplifiedMode ? [{ id: "platform" as const, label: t.nav.platform, icon: Server }] : []),
        { id: "settings", label: t.nav.settings, icon: Settings },
      ],
    },
  ];

  const handleSelectView = (view: ActiveView) => {
    setActiveView(view);
    setMobileNavOpen(false);
  };

  const isDarkActive =
    data.theme === "dark" ||
    (data.theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);

  if (!auth.ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center">
        <OnelessMark />
        <div className="mt-3 font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
          ONELESS
        </div>
        <div className="mt-1 text-xs text-[var(--text-secondary)]">
          Initializing ONELESS workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-hairline)] px-5">
          <button
            type="button"
            onClick={() => handleSelectView("today")}
            className="flex items-center gap-3 text-left"
          >
            <OnelessMark />
            <div>
              <div className="font-display text-sm font-bold tracking-[0.06em] text-[var(--text-primary)]">
                ONELESS
              </div>
              <div className="text-[11px] leading-none text-[var(--text-muted)]">
                {t.tagline}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3.5 pt-4 pb-2">
          <button
            type="button"
            onClick={() => {
              setCommandPaletteOpen(true);
              setMobileNavOpen(false);
            }}
            className="flex h-10 w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>{t.header.searchJump}</span>
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">⌘P</span>
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-3" aria-label="Primary navigation">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectView(item.id)}
                      className={`relative flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-1 top-2 bottom-2 w-0.5 rounded-full bg-[var(--accent)]"
                        />
                      )}
                      <span className="flex items-center gap-2.5 pl-1">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)]"
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.count === "number" && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border-hairline)] px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSelectView("settings")}
              className="min-w-0 flex-1 text-left"
            >
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {data.userName}
              </div>
              <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                {auth.account ? auth.account.email : `${data.dailyFocusLimit} focus cap`}
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShortcutsOpen(true);
                  setMobileNavOpen(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
              >
                <Keyboard className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={store.toggleTheme}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                aria-label={isDarkActive ? "Switch to light mode" : "Switch to dark mode"}
                title={isDarkActive ? "Switch to light mode" : "Switch to dark mode"}
              >
                {isDarkActive ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-4 backdrop-blur-md sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h1 className="truncate font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-lg">
                {t.nav[activeView]}
              </h1>
              <span className="hidden text-xs text-[var(--text-muted)] sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap sm:inline">
                {formattedDate}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {focusTimer.running && activeView !== "today" && focusTimer.activeTask && (
              <button
                type="button"
                onClick={() => setActiveView("today")}
                className="hidden h-10 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent-ink)] whitespace-nowrap transition-colors hover:opacity-90 sm:inline-flex"
                title={`Focus running: ${focusTimer.activeTask.title}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{formatClock(focusTimer.secondsLeft)}</span>
              </button>
            )}
            <PWAInstallButton label={t.header.installApp} />
            <LanguageSwitcher />
            <NotificationPopover onOpenAuth={() => setAuthModalOpen(true)} />
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hidden h-10 shrink-0 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)] md:inline-flex"
              title="ONELESS Identity & SQLite Sync"
            >
              {auth.account ? (
                <>
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: auth.account.avatarColor }}
                  >
                    {auth.account.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-24 truncate">{auth.account.displayName}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                  <span>{auth.bootstrapAvailable ? t.header.claimAdmin : t.header.signIn}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setClarityDrawerOpen(true)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
              title="Open Clarity Assistant (Ctrl/Cmd + J)"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span>{t.header.askClarity}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--text-primary)] px-3.5 text-xs font-semibold text-[var(--bg-surface)] whitespace-nowrap transition-opacity hover:opacity-90 dark:bg-[var(--accent)] dark:text-white"
              title="Quick Capture (Ctrl/Cmd + K)"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.header.quickCapture}</span>
              <span className="sm:hidden">{t.header.add}</span>
            </button>
          </div>
        </header>

        <OfflineIndicator />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-8 sm:pt-8 lg:pb-12">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeView === "today" && (
              <TodayView
                data={data}
                focusTimer={focusTimer}
                onSetDailyIntention={store.setDailyIntention}
                onUpdateTaskStatus={handleStatusChangeWithUndo}
                onReorderFocusTask={store.reorderFocusTask}
                onEditTask={(task) => setEditingTask(task)}
                onAddTask={store.addTask}
                onToggleHabitDate={store.toggleHabitDate}
                onAddBlock={store.addBlock}
                onDeleteBlock={store.deleteBlock}
                onAddSteps={store.addSteps}
                onSetStepsForDate={store.setStepsForDate}
                onSetDailyStepGoal={store.setDailyStepGoal}
                onOpenWindDown={() => setWindDownOpen(true)}
                onNavigate={(view) => setActiveView(view)}
                onOpenClarityDrawer={() => setClarityDrawerOpen(true)}
                onToggleProactiveIntelligence={store.setProactiveIntelligenceEnabled}
                onAddAutomation={store.addAutomation}
                onToggleAutomation={store.toggleAutomation}
                onRecordAutomationRun={store.recordAutomationRun}
                onDeleteAutomation={store.deleteAutomation}
              />
            )}

            {activeView === "tasks" && (
              <TasksView
                tasks={data.tasks}
                projects={data.projects ?? []}
                householdMembers={data.householdMembers}
                dailyFocusLimit={data.dailyFocusLimit}
                onAddTask={store.addTask}
                onUpdateStatus={handleStatusChangeWithUndo}
                onEditTask={(task) => setEditingTask(task)}
                onDeleteTask={handleDeleteTaskWithUndo}
                onClearClosed={store.clearClosedTasks}
                onAddProject={store.addProject}
                onUpdateProject={store.updateProject}
                onDeleteProject={store.deleteProject}
                onAskClarityProject={(prompt) => {
                  void sendMessage(prompt, undefined, {
                    studioMode: "reality_solver",
                    proposeActions: true,
                  });
                  setClarityDrawerOpen(true);
                }}
              />
            )}

            {activeView === "notes" && (
              <NotesView
                data={data}
                notes={data.notes}
                onAddNote={store.addNote}
                onUpdateNote={store.updateNote}
                onDeleteNote={store.deleteNote}
                onAddTask={store.addTask}
              />
            )}

            {activeView === "habits" && (
              <HabitsView
                habits={data.habits}
                weekStart={data.weekStart}
                stepLogs={data.stepLogs}
                dailyStepGoal={data.dailyStepGoal}
                stepUnit={data.stepUnit}
                wellness={data.wellness}
                onAddSteps={store.addSteps}
                onSetStepsForDate={store.setStepsForDate}
                onSetDailyStepGoal={store.setDailyStepGoal}
                onAddHabit={store.addHabit}
                onToggleHabitDate={store.toggleHabitDate}
                onToggleHabitActive={store.toggleHabitActive}
                onUpdateHabit={store.updateHabit}
                onDeleteHabit={store.deleteHabit}
                onAddHydrationMl={store.addHydrationMl}
                onSetHydrationGoalMl={store.setHydrationGoalMl}
                onLogSleep={store.logSleep}
                onAddMedication={store.addMedication}
                onToggleMedicationDate={store.toggleMedicationDate}
                onDeleteMedication={store.deleteMedication}
                onAddAppointment={store.addAppointment}
                onDeleteAppointment={store.deleteAppointment}
                onAddWellnessJournal={store.addWellnessJournal}
              />
            )}

            {activeView === "subscriptions" && (
              <SubscriptionsView
                subscriptions={data.subscriptions}
                monthlyBudgetLimit={data.monthlyBudgetLimit ?? 0}
                savingsGoals={data.savingsGoals ?? []}
                onAddSubscription={store.addSubscription}
                onUpdateStatus={store.updateSubscriptionStatus}
                onUpdateSubscription={store.updateSubscription}
                onDeleteSubscription={store.deleteSubscription}
                onArchiveCancelled={store.archiveCancelledSubscriptions}
                onSetMonthlyBudgetLimit={store.setMonthlyBudgetLimit}
                onAddSavingsGoal={store.addSavingsGoal}
                onUpdateSavingsGoal={store.updateSavingsGoal}
                onDeleteSavingsGoal={store.deleteSavingsGoal}
              />
            )}

            {activeView === "review" && (
              <ReviewView
                data={data}
                onDeleteReflection={store.deleteReflection}
                onOpenWindDown={() => setWindDownOpen(true)}
                onAddMilestone={store.addMilestone}
                onDeleteMilestone={store.deleteMilestone}
              />
            )}

            {activeView === "clarity" && (
              <ClarityView
                data={data}
                onAddTask={store.addTask}
                onAddBlock={store.addBlock}
                onSaveNote={store.addNote}
                onUpdateTaskStatus={handleStatusChangeWithUndo}
                onUpdateSubscriptionStatus={store.updateSubscriptionStatus}
                onAddHabit={store.addHabit}
                onAddHydrationMl={store.addHydrationMl}
                onAddMemoryNote={store.addMemoryNote}
                onDeleteMemoryNote={store.deleteMemoryNote}
                onAddMilestone={store.addMilestone}
                onUpdateVoicePreferences={store.updateVoicePreferences}
                onAddFlashcards={store.addFlashcards}
                onRateFlashcard={store.rateFlashcard}
                onDeleteFlashcard={store.deleteFlashcard}
                onAddAutomation={store.addAutomation}
              />
            )}

            {activeView === "platform" && (
              <PlatformView
                workspace={data}
                onOpenAuth={() => setAuthModalOpen(true)}
                onNavigate={handleSelectView}
                onShowNotice={(message) => showToast({ message })}
              />
            )}

            {activeView === "settings" && (
              <SettingsView
                data={data}
                onSetUserName={store.setUserName}
                onSetDailyFocusLimit={store.setDailyFocusLimit}
                onSetDailyStepGoal={store.setDailyStepGoal}
                onSetHouseholdMembers={store.setHouseholdMembers}
                onSetTheme={store.setTheme}
                onSetWeekStart={store.setWeekStart}
                onSetTimezone={store.setTimezone}
                onSetFocusSoundEnabled={store.setFocusSoundEnabled}
                onSetStepUnit={store.setStepUnit}
                onSetReminderSettings={store.setReminderSettings}
                onUpdateVoicePreferences={store.updateVoicePreferences}
                onToggleProactiveIntelligence={store.setProactiveIntelligenceEnabled}
                onSetTextScale={store.setTextScale}
                onSetHighContrast={store.setHighContrast}
                onSetSimplifiedMode={store.setSimplifiedMode}
                onRestoreSampleData={store.restoreSampleData}
                onClearAllData={store.clearAllData}
                onImportJson={store.importWorkspaceJson}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Dock (compact <=12% viewport height, >=44px targets) */}
      <nav
        aria-label="Mobile quick navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: "today" as const, label: t.mobileNav.today, icon: CalendarCheck },
            { id: "tasks" as const, label: t.mobileNav.tasks, icon: CheckSquare },
            { id: "habits" as const, label: t.mobileNav.habits, icon: Repeat },
            { id: "clarity" as const, label: t.mobileNav.clarity, icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectView(tab.id)}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? "text-[var(--accent-ink)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-4 right-4 h-0.5 rounded-full bg-[var(--accent)]"
                />
              )}
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <MoreHorizontal className="h-4 w-4" />
          <span>{t.mobileNav.more}</span>
        </button>
      </nav>

      <QuickCaptureModal
        open={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        focusCount={focusCount}
        focusLimit={data.dailyFocusLimit}
        householdMembers={data.householdMembers}
        onAddTask={store.addTask}
      />

      <TaskEditModal
        task={editingTask}
        householdMembers={data.householdMembers}
        onClose={() => setEditingTask(null)}
        onSave={store.updateTask}
        onDelete={handleDeleteTaskWithUndo}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        data={data}
        onNavigate={handleSelectView}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        onOpenClarityDrawer={() => setClarityDrawerOpen(true)}
        onOpenWindDown={() => setWindDownOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleTheme={store.toggleTheme}
        onEditTask={(task) => setEditingTask(task)}
      />

      <WindDownModal
        open={windDownOpen}
        onClose={() => setWindDownOpen(false)}
        data={data}
        onSweepFocus={store.sweepFocusTasks}
        onSaveReflection={store.saveReflection}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ClarityDrawer
        open={clarityDrawerOpen}
        onClose={() => setClarityDrawerOpen(false)}
        data={data}
        onOpenFullStudio={() => setActiveView("clarity")}
        onSaveNote={store.addNote}
        onAddTask={store.addTask}
        onAddBlock={store.addBlock}
        onAddHabit={store.addHabit}
        onAddHydrationMl={store.addHydrationMl}
        onAddMemoryNote={store.addMemoryNote}
        onAddMilestone={store.addMilestone}
        onUpdateVoicePreferences={store.updateVoicePreferences}
      />

      <WelcomeModal
        open={data.onboardingCompleted === false}
        userName={data.userName}
        dailyFocusLimit={data.dailyFocusLimit}
        onSavePreferences={(patch) => {
          store.setUserName(patch.userName);
          store.setDailyFocusLimit(patch.dailyFocusLimit);
          store.setLanguage(patch.language);
        }}
        onComplete={() => store.setOnboardingCompleted(true)}
      />

      <OnelessAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        workspace={data}
        onHydrateWorkspace={(remote) => {
          skipNextSyncRef.current = true;
          store.replaceWorkspaceData(remote);
        }}
        onSuccessNotice={(message) => showToast({ message })}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
