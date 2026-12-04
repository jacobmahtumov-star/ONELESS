import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarPlus,
  Check,
  Clock,
  Maximize2,
  Moon,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wind,
  X,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { getWeekDates, toIsoDate } from "../data/seed";
import { formatClock, playSoftChime, type FocusTimerController } from "../hooks/useFocusTimer";
import { runDailyBriefAi } from "../lib/aiClient";
import { computeClarityScore } from "../lib/clarityScore";
import type {
  ActiveView,
  DailyBriefResult,
  ItemScope,
  LifeDomain,
  TaskItem,
  TaskStatus,
  WorkspaceData,
} from "../types";
import { AiThinkingIndicator } from "./AiProse";
import { FocusZenModal } from "./FocusZenModal";
import { StepCounterCard } from "./StepCounterCard";

interface TodayViewProps {
  data: WorkspaceData;
  focusTimer: FocusTimerController;
  onSetDailyIntention: (text: string) => void;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onReorderFocusTask: (id: string, direction: "up" | "down") => void;
  onEditTask: (task: TaskItem) => void;
  onAddTask: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    scope?: ItemScope;
  }) => void;
  onToggleHabitDate: (habitId: string, isoDate: string) => void;
  onAddBlock: (input: { title: string; startTime: string; endTime: string; domain: LifeDomain }) => void;
  onDeleteBlock: (id: string) => void;
  onAddSteps: (delta: number, dateIso?: string) => void;
  onSetStepsForDate: (steps: number, dateIso?: string) => void;
  onSetDailyStepGoal: (goal: number) => void;
  onOpenWindDown: () => void;
  onNavigate: (view: ActiveView) => void;
}

const DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

const INTENTION_STARTERS = [
  "Finish the top anchor before noon and keep the afternoon spacious.",
  "Do one meaningful thing well instead of five things rushed.",
  "Protect quiet evening margin after 6:00 PM.",
];

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function minutesToHhmm(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function TodayView({
  data,
  focusTimer,
  onSetDailyIntention,
  onUpdateTaskStatus,
  onReorderFocusTask,
  onEditTask,
  onAddTask,
  onToggleHabitDate,
  onAddBlock,
  onDeleteBlock,
  onAddSteps,
  onSetStepsForDate,
  onSetDailyStepGoal,
  onOpenWindDown,
  onNavigate,
}: TodayViewProps) {
  const { t } = useI18n();
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), data.weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));

  const focusTasks = data.tasks.filter((t) => t.status === "focus");
  const inboxTasks = data.tasks.filter((t) => t.status === "inbox");
  const completedToday = data.tasks.filter((t) => t.status === "completed" && t.completedAt === todayIso);
  const droppedCount = data.tasks.filter((t) => t.status === "dropped").length;
  const todayBlocks = data.blocks.filter((b) => b.date === todayIso);
  const activeHabits = data.habits.filter((h) => h.active);
  const pinnedNotes = data.notes.filter((n) => n.pinned).slice(0, 3);
  const deepMinutesToday = data.focusMinutesToday?.[todayIso] ?? 0;

  // Compute scheduled minutes + block overlap conflicts + free waking margin (16h waking day = 960m)
  const blockInsights = useMemo(() => {
    const overlapIds = new Set<string>();
    const intervals = todayBlocks.map((b) => ({
      id: b.id,
      start: timeToMinutes(b.startTime),
      end: Math.max(timeToMinutes(b.startTime), timeToMinutes(b.endTime)),
    }));
    for (let i = 0; i < intervals.length; i++) {
      for (let j = i + 1; j < intervals.length; j++) {
        if (intervals[i].start < intervals[j].end && intervals[j].start < intervals[i].end) {
          overlapIds.add(intervals[i].id);
          overlapIds.add(intervals[j].id);
        }
      }
    }
    const scheduledMins = intervals.reduce((sum, iv) => sum + (iv.end - iv.start), 0);
    const openMarginMins = Math.max(0, 960 - scheduledMins);
    const openMarginHours = (openMarginMins / 60).toFixed(1);
    return { overlapIds, scheduledMins, openMarginHours };
  }, [todayBlocks]);

  const upcomingBills = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    cutoff.setDate(now.getDate() + 14);
    const cutoffIso = toIsoDate(cutoff);
    return data.subscriptions
      .filter(
        (s) =>
          s.status !== "cancelled" &&
          s.nextBillingDate >= todayIso &&
          s.nextBillingDate <= cutoffIso
      )
      .sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate))
      .slice(0, 3);
  }, [data.subscriptions, todayIso]);

  const committedMinutes = focusTasks.reduce((sum, t) => sum + t.estimateMinutes, 0);
  const committedHours = (committedMinutes / 60).toFixed(1);

  const [quickFocusTitle, setQuickFocusTitle] = useState("");
  const [quickFocusDomain, setQuickFocusDomain] = useState<LifeDomain>("Work");
  const [quickFocusMinutes, setQuickFocusMinutes] = useState<number>(30);
  const [quickFocusScope, setQuickFocusScope] = useState<ItemScope>("personal");

  // Daily Brief AI state
  const [brief, setBrief] = useState<DailyBriefResult | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  // Focus timer / breathing tab
  const [sessionTab, setSessionTab] = useState<"timer" | "breathe">("timer");
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathElapsed, setBreathElapsed] = useState(0);

  // Add time block inline state
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockTitle, setBlockTitle] = useState("");
  const [blockStart, setBlockStart] = useState("14:00");
  const [blockEnd, setBlockEnd] = useState("15:00");
  const [blockDomain, setBlockDomain] = useState<LifeDomain>("Work");
  const [zenOpen, setZenOpen] = useState(false);

  const clarityReport = useMemo(() => computeClarityScore(data), [data]);

  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setBreathElapsed((prev) => {
        if (prev >= 63) {
          setBreathRunning(false);
          playSoftChime(data.focusSoundEnabled);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning, data.focusSoundEnabled]);

  const completedBannerTask = focusTimer.completedBannerTaskId
    ? data.tasks.find((t) => t.id === focusTimer.completedBannerTaskId) ?? null
    : null;

  const scheduleBlockForTask = (task: TaskItem) => {
    const now = new Date();
    const roundedMins = Math.ceil((now.getHours() * 60 + now.getMinutes() + 10) / 30) * 30;
    const startMins = Math.max(9 * 60, Math.min(20 * 60, roundedMins));
    const endMins = Math.min(22 * 60, startMins + Math.max(15, task.estimateMinutes));
    setBlockTitle(task.title);
    setBlockDomain(task.domain);
    setBlockStart(minutesToHhmm(startMins));
    setBlockEnd(minutesToHhmm(endMins));
    setShowBlockForm(true);
  };

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const result = await runDailyBriefAi(data);
      setBrief(result);
    } catch (err: unknown) {
      setBriefError(err instanceof Error ? err.message : "Could not generate Daily Brief.");
    } finally {
      setBriefLoading(false);
    }
  };

  const handleQuickAddFocus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFocusTitle.trim()) return;
    onAddTask({
      title: quickFocusTitle,
      domain: quickFocusDomain,
      scope: quickFocusScope,
      status: focusTasks.length < data.dailyFocusLimit ? "focus" : "inbox",
      estimateMinutes: quickFocusMinutes,
    });
    setQuickFocusTitle("");
  };

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    onAddBlock({
      title: blockTitle,
      startTime: blockStart,
      endTime: blockEnd,
      domain: blockDomain,
    });
    setBlockTitle("");
    setShowBlockForm(false);
  };

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? t.today.morning : hour < 17 ? t.today.afternoon : t.today.evening;

  const focusCapacityRatio = Math.min(100, Math.round((focusTasks.length / data.dailyFocusLimit) * 100));

  return (
    <div className="space-y-6">
      {/* Intention + AI Brief Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {greeting}, {data.userName} · {t.today.intentionPrompt}
            </div>
            <input
              id="daily-intention"
              type="text"
              value={data.dailyIntention}
              onChange={(e) => onSetDailyIntention(e.target.value)}
              placeholder={t.today.intentionPlaceholder}
              aria-label={t.today.intentionPrompt}
              className="mt-1.5 w-full border-0 bg-transparent p-0 font-display text-lg font-semibold tracking-tight text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {!data.dailyIntention.trim() && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400">{t.today.quickStarters}</span>
                {INTENTION_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => onSetDailyIntention(starter)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWindDown}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Moon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>{t.today.windDown}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateBrief()}
              disabled={briefLoading}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>{briefLoading ? t.today.preparingBrief : brief ? t.today.refreshBrief : t.today.dailyBrief}</span>
            </button>
          </div>
        </div>

        {briefLoading && (
          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <AiThinkingIndicator label="Reading your focus slots, time blocks, and steps..." />
          </div>
        )}

        {briefError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {briefError}
          </div>
        )}

        {brief && !briefLoading && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {brief.headline}
              </div>
              <button
                type="button"
                onClick={() => setBrief(null)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Dismiss brief"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {brief.guidance}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  <strong className="font-medium text-slate-800 dark:text-slate-200">First anchor:</strong>{" "}
                  {brief.topAnchor}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-medium text-slate-800 dark:text-slate-200">Simplify:</strong>{" "}
                  {brief.simplificationTip}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSetDailyIntention(brief.topAnchor)}
                className="shrink-0 text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
              >
                Set anchor as intention
              </button>
            </div>
          </motion.div>
        )}
      </section>

      {/* ONELESS Clarity Score & 5-Axis Life Balance */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <svg width="64" height="64" className="-rotate-90">
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 26}
                  strokeDashoffset={
                    2 * Math.PI * 26 - (clarityReport.overall / 100) * (2 * Math.PI * 26)
                  }
                  className="text-violet-600 transition-all duration-500 dark:text-violet-400"
                />
              </svg>
              <span className="absolute font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {clarityReport.overall}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.today.clarityIndex}
                </span>
                <span className="rounded bg-violet-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                  {clarityReport.grade}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {clarityReport.summary}
              </p>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-5 lg:max-w-2xl">
            {clarityReport.axes.map((axis) => (
              <button
                key={axis.id}
                type="button"
                onClick={() => onNavigate(axis.targetView)}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left transition-colors hover:border-violet-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-violet-700 dark:hover:bg-slate-800/70"
                title={axis.detail}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {axis.label}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {axis.score}
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      axis.score >= 80
                        ? "bg-emerald-600 dark:bg-emerald-500"
                        : axis.score >= 60
                          ? "bg-violet-600 dark:bg-violet-500"
                          : "bg-amber-600 dark:bg-amber-500"
                    }`}
                    style={{ width: `${axis.score}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Top Summary Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.today.dailyFocusCap}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {focusTasks.length} / {data.dailyFocusLimit}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.today.slots}</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full transition-all duration-200 ${
                focusTasks.length > data.dailyFocusLimit
                  ? "bg-amber-600"
                  : "bg-slate-900 dark:bg-violet-500"
              }`}
              style={{ width: `${focusCapacityRatio}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.today.plannedFocusTime}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {committedHours}h
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              ({committedMinutes} min)
            </span>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {blockInsights.openMarginHours}h {t.today.openMargin}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.today.completedToday}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {completedToday.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {deepMinutesToday > 0 ? `· ${deepMinutesToday}m deep focus` : "finished"}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {droppedCount} {t.today.intentionallyDropped}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.today.inboxTriage}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {inboxTasks.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.today.waiting}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("clarity")}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-violet-700 transition-colors hover:text-violet-800 dark:text-violet-400 dark:hover:text-violet-300"
          >
            <span>{t.today.triageAction}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Two-Column Core Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Essential Focus List + Focus Session Timer + Inbox */}
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.today.essentialFocus}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t.today.essentialSub} {data.dailyFocusLimit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("tasks")}
                className="text-xs font-medium text-slate-600 whitespace-nowrap transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {t.today.allCommitments}
              </button>
            </div>

            {focusTasks.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {t.today.noFocusTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.today.essentialSub} {data.dailyFocusLimit}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {focusTasks.map((task, idx) => {
                  const isTimerActive = focusTimer.activeTask?.id === task.id && focusTimer.running;
                  return (
                    <li
                      key={task.id}
                      className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "completed")}
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 text-transparent transition-colors hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-600 dark:border-slate-600 dark:hover:border-emerald-500 dark:hover:bg-emerald-950"
                          aria-label={`Complete ${task.title}`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="flex items-baseline gap-2 text-left group"
                          >
                            <span className="font-mono text-xs tabular-nums text-slate-400">
                              0{idx + 1}
                            </span>
                            <span className="text-sm font-medium text-slate-900 group-hover:underline dark:text-slate-100">
                              {task.title}
                            </span>
                          </button>
                          {task.notes && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {task.notes}
                            </p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>{task.domain}</span>
                            {(task.scope === "household" || (task.assignee && task.assignee !== "Me")) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{task.assignee || "Household"}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{task.estimateMinutes} min</span>
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{task.dueDate}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {focusTasks.length > 1 && (
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => onReorderFocusTask(task.id, "up")}
                              disabled={idx === 0}
                              className="flex h-7 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title="Move priority up"
                              aria-label={`Move ${task.title} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorderFocusTask(task.id, "down")}
                              disabled={idx === focusTasks.length - 1}
                              className="flex h-7 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title="Move priority down"
                              aria-label={`Move ${task.title} down`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => scheduleBlockForTask(task)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title="Block time on Day Rhythm"
                          aria-label={`Schedule time block for ${task.title}`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => focusTimer.startOrToggleTask(task)}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                            isTimerActive
                              ? "border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {isTimerActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          <span>{isTimerActive ? "Pause" : "Focus"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "inbox")}
                          className="flex h-8 items-center rounded-lg px-2 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          title="Defer back to Inbox"
                        >
                          Defer
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "dropped")}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          title="Drop intentionally (One Less)"
                          aria-label={`Drop ${task.title}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <form
              onSubmit={handleQuickAddFocus}
              className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800"
            >
              <input
                type="text"
                value={quickFocusTitle}
                onChange={(e) => setQuickFocusTitle(e.target.value)}
                placeholder={
                  focusTasks.length < data.dailyFocusLimit
                    ? t.today.focusPlaceholder
                    : t.today.focusFullPlaceholder
                }
                className="min-w-[180px] flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <select
                value={quickFocusDomain}
                onChange={(e) => setQuickFocusDomain(e.target.value as LifeDomain)}
                aria-label="Life area"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={quickFocusScope}
                onChange={(e) => setQuickFocusScope(e.target.value as ItemScope)}
                aria-label="Scope"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="personal">Personal</option>
                <option value="household">Household</option>
              </select>
              <select
                value={quickFocusMinutes}
                onChange={(e) => setQuickFocusMinutes(Number(e.target.value))}
                aria-label="Estimated minutes"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs tabular-nums text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {[15, 25, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m}m
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.today.addBtn}</span>
              </button>
            </form>
          </div>

          {/* Persistent Deep-Work Timer & Guided Reset Breathing */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSessionTab("timer")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    sessionTab === "timer"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{t.today.focusTimer}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSessionTab("breathe")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    sessionTab === "breathe"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <Wind className="h-3.5 w-3.5" />
                  <span>{t.today.breathe}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {sessionTab === "timer" ? "Persists across screens" : "4-4-4-4 box reset"}
                </span>
                {sessionTab === "timer" && focusTimer.activeTask && (
                  <button
                    type="button"
                    onClick={() => setZenOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300"
                    title="Launch full-screen distraction-free Zen Focus"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>{t.today.zenMode}</span>
                  </button>
                )}
              </div>
            </div>

            {sessionTab === "timer" ? (
              focusTimer.activeTask ? (
                <div className="mt-4">
                  {completedBannerTask && (
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs dark:border-emerald-900/70 dark:bg-emerald-950/40">
                      <span className="font-medium text-emerald-800 dark:text-emerald-300">
                        Focus block finished! Mark &ldquo;{completedBannerTask.title}&rdquo; complete?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateTaskStatus(completedBannerTask.id, "completed");
                            focusTimer.dismissCompletedBanner();
                          }}
                          className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          Mark Done
                        </button>
                        <button
                          type="button"
                          onClick={focusTimer.dismissCompletedBanner}
                          className="text-emerald-700 hover:underline dark:text-emerald-300"
                        >
                          Keep Open
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Active Commitment</div>
                      <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {focusTimer.activeTask.title}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatClock(focusTimer.secondsLeft)}
                      </span>
                      <button
                        type="button"
                        onClick={focusTimer.toggleRunning}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
                      >
                        {focusTimer.running ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{focusTimer.running ? "Pause" : "Start"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => focusTimer.applyPreset(focusTimer.presetMinutes)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                        aria-label="Reset timer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="h-1.5 min-w-[140px] flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-violet-600 transition-all duration-300 dark:bg-violet-500"
                        style={{ width: `${focusTimer.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      {[15, 25, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => focusTimer.applyPreset(mins)}
                          className={`rounded-md px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                            focusTimer.presetMinutes === mins
                              ? "bg-slate-900 text-white dark:bg-slate-700"
                              : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  Add a commitment to Essential Focus above to launch a timed focus block, or switch to{" "}
                  <button
                    type="button"
                    onClick={() => setSessionTab("breathe")}
                    className="font-medium text-violet-700 hover:underline dark:text-violet-400"
                  >
                    Breathe (60s)
                  </button>
                  .
                </div>
              )
            ) : (
              (() => {
                const cyclePos = breathElapsed % 16;
                const phase =
                  cyclePos < 4
                    ? { label: "Inhale", count: 4 - cyclePos, scale: "scale-110" }
                    : cyclePos < 8
                      ? { label: "Hold", count: 8 - cyclePos, scale: "scale-110" }
                      : cyclePos < 12
                        ? { label: "Exhale", count: 12 - cyclePos, scale: "scale-90" }
                        : { label: "Rest", count: 16 - cyclePos, scale: "scale-90" };
                const remainingBreath = Math.max(0, 64 - breathElapsed);
                return (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-violet-500/70 bg-violet-50 font-mono text-sm font-semibold tabular-nums text-violet-700 transition-transform duration-1000 ease-in-out dark:bg-violet-950/60 dark:text-violet-300 ${
                          breathRunning ? phase.scale : "scale-100"
                        }`}
                      >
                        {breathRunning ? phase.count : "4s"}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {breathRunning ? phase.label : "Guided Box Breathing"}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          4s inhale · 4s hold · 4s exhale · 4s rest
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-lg font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                        {formatClock(remainingBreath)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBreathRunning((r) => !r)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
                      >
                        {breathRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{breathRunning ? "Pause" : "Start Reset"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBreathRunning(false);
                          setBreathElapsed(0);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                        aria-label="Reset breathing session"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          {/* Waiting Inbox Preview */}
          {inboxTasks.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Inbox Queue ({inboxTasks.length})
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Promote only if today has room
                </span>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {inboxTasks.slice(0, 4).map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 text-left"
                    >
                      <p className="truncate text-sm text-slate-800 hover:underline dark:text-slate-200">
                        {task.title}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{task.domain}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{task.estimateMinutes} min</span>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateTaskStatus(task.id, "focus")}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Move to Today
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateTaskStatus(task.id, "dropped")}
                        className="rounded-lg px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        Drop
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Daily Steps + Day Rhythm + Today's Habits + Pinned Notes & Renewals */}
        <div className="space-y-6 xl:col-span-5">
          <StepCounterCard
            compact
            todaySteps={data.stepLogs[todayIso] ?? 0}
            dailyStepGoal={data.dailyStepGoal}
            stepLogs={data.stepLogs}
            weekStart={data.weekStart}
            stepUnit={data.stepUnit}
            onAddSteps={onAddSteps}
            onSetStepsForDate={onSetStepsForDate}
            onSetDailyStepGoal={onSetDailyStepGoal}
          />

          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.today.dayRhythm}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{blockInsights.openMarginHours}h</span> {t.today.openMargin} ·{" "}
                  {(blockInsights.scheduledMins / 60).toFixed(1)}h blocked
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBlockForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.today.addBlock}</span>
              </button>
            </div>

            {showBlockForm && (
              <form
                onSubmit={handleAddBlock}
                className="space-y-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <input
                  type="text"
                  required
                  value={blockTitle}
                  onChange={(e) => setBlockTitle(e.target.value)}
                  placeholder="Block title (e.g., Quiet reading or Deep work)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="time"
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    aria-label="Start time"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="time"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    aria-label="End time"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <select
                    value={blockDomain}
                    onChange={(e) => setBlockDomain(e.target.value as LifeDomain)}
                    aria-label="Domain"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBlockForm(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-violet-600"
                  >
                    Save Block
                  </button>
                </div>
              </form>
            )}

            {/* Visual Waking-Day Rhythm Timeline (06:00 – 22:00) */}
            <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              {(() => {
                const startMin = 6 * 60;
                const spanMin = 16 * 60;
                const now = new Date();
                const nowMin = now.getHours() * 60 + now.getMinutes();
                const nowPct = Math.max(0, Math.min(100, ((nowMin - startMin) / spanMin) * 100));
                const showNow = nowMin >= startMin && nowMin <= 22 * 60;

                return (
                  <div>
                    <div className="relative h-6 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-950">
                      {todayBlocks.map((b) => {
                        const s = Math.max(startMin, timeToMinutes(b.startTime));
                        const e = Math.min(22 * 60, Math.max(s + 15, timeToMinutes(b.endTime)));
                        const left = ((s - startMin) / spanMin) * 100;
                        const width = Math.max(2.5, ((e - s) / spanMin) * 100);
                        const overlap = blockInsights.overlapIds.has(b.id);
                        return (
                          <div
                            key={b.id}
                            title={`${b.title} (${b.startTime}–${b.endTime})`}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            className={`absolute top-1 bottom-1 rounded-sm ${
                              overlap
                                ? "bg-amber-500/85"
                                : "bg-violet-600/85 dark:bg-violet-500/85"
                            }`}
                          />
                        );
                      })}
                      {showNow && (
                        <div
                          style={{ left: `${nowPct}%` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-emerald-500"
                          title="Current time"
                        />
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>22:00</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">{t.today.quickProtect}</span>
                      {[
                        { title: "Deep Work Window", startTime: "09:30", endTime: "11:00", domain: "Work" as LifeDomain },
                        { title: "Midday Walk & Reset", startTime: "13:00", endTime: "13:30", domain: "Health" as LifeDomain },
                        { title: "Screen-Free Evening", startTime: "19:00", endTime: "20:30", domain: "Personal" as LifeDomain },
                      ].map((preset) => (
                        <button
                          key={preset.title}
                          type="button"
                          onClick={() => onAddBlock(preset)}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          + {preset.title}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {todayBlocks.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.today.noBlocks}
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {todayBlocks.map((block) => {
                  const hasOverlap = blockInsights.overlapIds.has(block.id);
                  return (
                    <li key={block.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="flex min-w-0 items-center gap-4">
                        <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap dark:text-slate-400">
                          {block.startTime} – {block.endTime}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {block.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {block.domain}
                            {hasOverlap && (
                              <span className="text-amber-600 dark:text-amber-400"> · Time overlap</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteBlock(block.id)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        aria-label={`Remove block ${block.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Today's Habits */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.today.todayRoutines}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Quiet daily anchors with weekly progress.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("habits")}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {t.today.grid7d}
              </button>
            </div>
            {activeHabits.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.today.noRoutines}
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeHabits.map((habit) => {
                  const doneToday = habit.completedDates.includes(todayIso);
                  const weekCount = habit.completedDates.filter((d) => weekIsoSet.has(d)).length;
                  return (
                    <li key={habit.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onToggleHabitDate(habit.id, todayIso)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            doneToday
                              ? "border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600"
                              : "border-slate-300 bg-white text-transparent dark:border-slate-600 dark:bg-slate-950"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <span
                          className={`truncate text-sm ${
                            doneToday
                              ? "text-slate-500 line-through dark:text-slate-400"
                              : "font-medium text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {habit.name}
                        </span>
                      </button>
                      <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap dark:text-slate-400">
                        {weekCount} / {habit.targetPerWeek} wk
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Pinned Notes & Upcoming Renewals Glance */}
          {(pinnedNotes.length > 0 || upcomingBills.length > 0) && (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.today.onYourRadar}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Pinned notes &amp; 14-day renewals
                </span>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {pinnedNotes.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate("notes")}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Pin className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                        <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                          {note.title}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">Note</span>
                    </button>
                  </li>
                ))}
                {upcomingBills.map((bill) => (
                  <li key={bill.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate("subscriptions")}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                          {bill.name}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          Renews {bill.nextBillingDate}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-700 whitespace-nowrap dark:text-slate-300">
                        ${bill.amount.toFixed(2)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <FocusZenModal
        open={zenOpen}
        onClose={() => setZenOpen(false)}
        focusTimer={focusTimer}
        onUpdateTaskStatus={onUpdateTaskStatus}
      />
    </div>
  );
}
