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
import { OnelessAuthModal } from "./components/OnelessAuthModal";
import { PlatformView } from "./components/PlatformView";
import { QuickCaptureModal } from "./components/QuickCaptureModal";
import { ReviewView } from "./components/ReviewView";
import { SettingsView } from "./components/SettingsView";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { SubscriptionsView } from "./components/SubscriptionsView";
import { TaskEditModal } from "./components/TaskEditModal";
import { TasksView } from "./components/TasksView";
import { ToastBanner } from "./components/ToastBanner";
import { TodayView } from "./components/TodayView";
import { WindDownModal } from "./components/WindDownModal";
import { AiChatProvider } from "./context/AiChatContext";
import { I18nProvider, useI18n } from "./context/I18nContext";
import { OnelessAuthProvider, useOnelessAuth } from "./context/OnelessAuthContext";
import { formatClock, useFocusTimer } from "./hooks/useFocusTimer";
import { pushServerWorkspace } from "./lib/onelessPlatformClient";
import { useOnelessStore } from "./store/useOnelessStore";
import type { ActiveView, TaskItem, TaskStatus, ToastNotice } from "./types";

function OnelessMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <radialGradient id="onelessVioletGlow" cx="72%" cy="28%" r="32%">
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.45} />
          <stop offset="60%" stopColor="#8B5CF6" stopOpacity={0.12} />
          <stop offset="100%" stopColor="#0B1120" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="#0B1120" />
      <circle cx="364" cy="148" r="140" fill="url(#onelessVioletGlow)" />
      <path
        d="M 358 176 A 128 128 0 1 1 286 131"
        fill="none"
        stroke="#F8FAFC"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <circle cx="348" cy="146" r="21" fill="#8B5CF6" />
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

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: "today", label: t.nav.today, icon: CalendarCheck, count: focusCount },
    { id: "tasks", label: t.nav.tasks, icon: CheckSquare, count: openTasksCount },
    { id: "notes", label: t.nav.notes, icon: FileText, count: data.notes.length || undefined },
    { id: "habits", label: t.nav.habits, icon: Repeat, count: activeHabitsCount },
    { id: "subscriptions", label: t.nav.subscriptions, icon: CreditCard, count: reviewSubsCount || undefined },
    { id: "review", label: t.nav.review, icon: BarChart2 },
    { id: "clarity", label: t.nav.clarity, icon: Sparkles },
    { id: "platform", label: t.nav.platform, icon: Server },
    { id: "settings", label: t.nav.settings, icon: Settings },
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center dark:bg-[#070B14]">
        <OnelessMark />
        <div className="mt-3 font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
          ONELESS
        </div>
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Initializing ONELESS workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800/90 dark:bg-[#0B1120] lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800/90">
          <button
            type="button"
            onClick={() => handleSelectView("today")}
            className="flex items-center gap-2.5 text-left"
          >
            <OnelessMark />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              ONELESS
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 pt-4 pb-1">
          <button
            type="button"
            onClick={() => {
              setCommandPaletteOpen(true);
              setMobileNavOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>{t.header.searchJump}</span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">⌘P</span>
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectView(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-slate-100 text-slate-900 dark:bg-slate-800/90 dark:text-slate-100"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-violet-600 dark:text-violet-400" : "text-slate-400 dark:text-slate-500"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === "number" && (
                  <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-800/90">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                {data.userName}
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {t.tagline}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShortcutsOpen(true);
                  setMobileNavOpen(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
              >
                <Keyboard className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={store.toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-8 dark:border-slate-800/90 dark:bg-[#0B1120]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h1 className="truncate font-display text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
                {t.nav[activeView]}
              </h1>
              <span className="hidden text-xs text-slate-400 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="hidden font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap sm:inline dark:text-slate-400">
                {formattedDate}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {focusTimer.running && activeView !== "today" && focusTimer.activeTask && (
              <button
                type="button"
                onClick={() => setActiveView("today")}
                className="hidden items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-800 whitespace-nowrap transition-colors hover:bg-violet-100 sm:inline-flex dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300"
                title={`Focus running: ${focusTimer.activeTask.title}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{formatClock(focusTimer.secondsLeft)}</span>
              </button>
            )}
            <LanguageSwitcher />
            <NotificationPopover onOpenAuth={() => setAuthModalOpen(true)} />
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 md:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              title="ONELESS Identity & SQLite Sync"
            >
              {auth.account ? (
                <>
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                    style={{ backgroundColor: auth.account.avatarColor }}
                  >
                    {auth.account.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-24 truncate">{auth.account.displayName}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  <span>{auth.bootstrapAvailable ? t.header.claimAdmin : t.header.signIn}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setClarityDrawerOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Open Clarity Assistant (Ctrl/Cmd + J)"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>{t.header.askClarity}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-3 sm:px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
              title="Quick Capture (Ctrl/Cmd + K)"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.header.quickCapture}</span>
              <span className="sm:hidden">{t.header.add}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-8 sm:pt-8 lg:pb-10">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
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
              />
            )}

            {activeView === "tasks" && (
              <TasksView
                tasks={data.tasks}
                dailyFocusLimit={data.dailyFocusLimit}
                onAddTask={store.addTask}
                onUpdateStatus={handleStatusChangeWithUndo}
                onEditTask={(task) => setEditingTask(task)}
                onDeleteTask={handleDeleteTaskWithUndo}
                onClearClosed={store.clearClosedTasks}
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
                onAddSteps={store.addSteps}
                onSetStepsForDate={store.setStepsForDate}
                onSetDailyStepGoal={store.setDailyStepGoal}
                onAddHabit={store.addHabit}
                onToggleHabitDate={store.toggleHabitDate}
                onToggleHabitActive={store.toggleHabitActive}
                onUpdateHabit={store.updateHabit}
                onDeleteHabit={store.deleteHabit}
              />
            )}

            {activeView === "subscriptions" && (
              <SubscriptionsView
                subscriptions={data.subscriptions}
                onAddSubscription={store.addSubscription}
                onUpdateStatus={store.updateSubscriptionStatus}
                onUpdateSubscription={store.updateSubscription}
                onDeleteSubscription={store.deleteSubscription}
                onArchiveCancelled={store.archiveCancelledSubscriptions}
              />
            )}

            {activeView === "review" && (
              <ReviewView
                data={data}
                onDeleteReflection={store.deleteReflection}
                onOpenWindDown={() => setWindDownOpen(true)}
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
                onRestoreSampleData={store.restoreSampleData}
                onClearAllData={store.clearAllData}
                onImportJson={store.importWorkspaceJson}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-[#0B1120]/95"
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
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                active
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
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
