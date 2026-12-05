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
  Mic,
  MicOff,
  Moon,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Wind,
  X,
  Zap,
} from "lucide-react";
import { useSharedAiChat } from "../context/AiChatContext";
import { useI18n } from "../context/I18nContext";
import { createDefaultAutomations, getWeekDates, toIsoDate } from "../data/seed";
import { formatClock, playSoftChime, type FocusTimerController } from "../hooks/useFocusTimer";
import { useVoiceAssistant } from "../hooks/useVoiceAssistant";
import { generateWorkflowAi, runDailyBriefAi } from "../lib/aiClient";
import { computeClarityScore } from "../lib/clarityScore";
import type {
  ActiveView,
  AutomationRule,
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
import {
  EmptyState,
  MetaLine,
  SectionHeader,
  SectionSurface,
  SegmentedSwitch,
} from "./ui/OnelessPrimitives";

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
  onOpenClarityDrawer?: () => void;
  onToggleProactiveIntelligence?: (enabled: boolean) => void;
  onAddAutomation?: (input: Omit<AutomationRule, "id">) => void;
  onToggleAutomation?: (id: string) => void;
  onRecordAutomationRun?: (id: string, summary: string) => void;
  onDeleteAutomation?: (id: string) => void;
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
  onOpenClarityDrawer,
  onToggleProactiveIntelligence,
  onAddAutomation,
  onToggleAutomation,
  onRecordAutomationRun,
  onDeleteAutomation,
}: TodayViewProps) {
  const { t, locale } = useI18n();
  const { sendMessage, isBusy: aiBusy } = useSharedAiChat();
  const [commandInput, setCommandInput] = useState("");
  const voice = useVoiceAssistant({
    locale,
    preferences: data.voicePreferences ?? {
      voiceName: "Kore",
      speechRate: 1.0,
      autoSpeak: false,
      useCloudTts: true,
    },
    onTranscriptCommit: (spoken) => {
      setCommandInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
    },
  });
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

  const [brief, setBrief] = useState<DailyBriefResult | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [sessionTab, setSessionTab] = useState<"timer" | "breathe">("timer");
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathElapsed, setBreathElapsed] = useState(0);

  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockTitle, setBlockTitle] = useState("");
  const [blockStart, setBlockStart] = useState("14:00");
  const [blockEnd, setBlockEnd] = useState("15:00");
  const [blockDomain, setBlockDomain] = useState<LifeDomain>("Work");
  const [zenOpen, setZenOpen] = useState(false);

  const [showAutoBuilder, setShowAutoBuilder] = useState(false);
  const [autoPrompt, setAutoPrompt] = useState("");
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [expandedRuleHistory, setExpandedRuleHistory] = useState<Record<string, boolean>>({});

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
      {/* Architectural Daily Command Hero: Intention, Brief, and AI Command Bar */}
      <SectionSurface className="overflow-hidden">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {greeting}, {data.userName} · {t.today.intentionPrompt}
              </div>
              <input
                id="daily-intention"
                type="text"
                value={data.dailyIntention}
                onChange={(e) => onSetDailyIntention(e.target.value)}
                placeholder={t.today.intentionPlaceholder}
                aria-label={t.today.intentionPrompt}
                className="mt-1.5 w-full border-0 bg-transparent p-0 font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-2xl"
              />
              {!data.dailyIntention.trim() && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {t.today.quickStarters}
                  </span>
                  {INTENTION_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => onSetDailyIntention(starter)}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenWindDown}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>{t.today.windDown}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateBrief()}
                disabled={briefLoading}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-colors hover:brightness-95 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {briefLoading
                    ? t.today.preparingBrief
                    : brief
                      ? t.today.refreshBrief
                      : t.today.dailyBrief}
                </span>
              </button>
            </div>
          </div>

          {briefLoading && (
            <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
              <AiThinkingIndicator label="Reading your focus slots, time blocks, and steps..." />
            </div>
          )}

          {briefError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {briefError}
            </div>
          )}

          {brief && !briefLoading && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 border-t border-[var(--border-hairline)] pt-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {brief.headline}
                </div>
                <button
                  type="button"
                  onClick={() => setBrief(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  aria-label="Dismiss brief"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {brief.guidance}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <MetaLine
                  items={[
                    <>
                      <strong className="font-medium text-[var(--text-primary)]">First anchor:</strong>{" "}
                      {brief.topAnchor}
                    </>,
                    <>
                      <strong className="font-medium text-[var(--text-primary)]">Simplify:</strong>{" "}
                      {brief.simplificationTip}
                    </>,
                  ]}
                />
                <button
                  type="button"
                  onClick={() => onSetDailyIntention(brief.topAnchor)}
                  className="shrink-0 text-xs font-medium text-[var(--accent-ink)] hover:underline"
                >
                  Set anchor as intention
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Integrated Clarity Command & Voice Strip */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {t.today.commandPrompt}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {[
                {
                  label: "Rescue overloaded day",
                  prompt: "Audit my focus tasks and day rhythm right now and build a calm realistic plan.",
                },
                {
                  label: "Discover possibilities",
                  prompt: "What overlooked possibilities or schedule improvements do you spot in my workspace?",
                },
                {
                  label: "Check bills & wellness",
                  prompt: "Summarize my upcoming bill renewals alongside my hydration, sleep, and step pace.",
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={aiBusy}
                  onClick={() => {
                    void sendMessage(chip.prompt, undefined, { studioMode: "chat", proposeActions: true });
                    if (onOpenClarityDrawer) onOpenClarityDrawer();
                    else onNavigate("clarity");
                  }}
                  className="text-[11px] font-medium text-[var(--accent-ink)] transition-colors hover:underline disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = commandInput.trim();
              if (!q || aiBusy) return;
              setCommandInput("");
              void sendMessage(q, undefined, { studioMode: "chat", proposeActions: true });
              if (onOpenClarityDrawer) onOpenClarityDrawer();
              else onNavigate("clarity");
            }}
            className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 focus-within:border-[var(--accent)]"
          >
            <button
              type="button"
              onClick={() => void voice.startListening()}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                voice.listening
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              }`}
              title={voice.listening ? "Stop voice input" : t.clarity.listenVoice}
              aria-label="Speak command"
            >
              {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder={
                voice.listening
                  ? voice.interimText || t.clarity.listening
                  : voice.transcribing
                    ? "Transcribing speech..."
                    : t.today.commandPlaceholder
              }
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!commandInput.trim() || aiBusy}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t.clarity.send}</span>
            </button>
          </form>
          {voice.micError && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{voice.micError}</p>
          )}
        </div>
      </SectionSurface>

      {/* Unified Clarity Index & Daily Telemetry Strip */}
      <SectionSurface className="overflow-hidden">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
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
                  className="text-[var(--bg-subtle)]"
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
                  className="text-[var(--accent)] transition-all duration-500"
                />
              </svg>
              <span className="absolute font-mono text-base font-bold tabular-nums text-[var(--text-primary)]">
                {clarityReport.overall}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  {t.today.clarityIndex}
                </span>
                <span className="font-mono text-xs font-semibold text-[var(--accent-ink)]">
                  · {clarityReport.grade}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {clarityReport.summary}
              </p>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5 lg:max-w-2xl">
            {clarityReport.axes.map((axis) => (
              <button
                key={axis.id}
                type="button"
                onClick={() => onNavigate(axis.targetView)}
                className="rounded-xl bg-[var(--bg-subtle)]/75 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                title={axis.detail}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                    {axis.label}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                    {axis.score}
                  </span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      axis.score >= 80
                        ? "bg-emerald-600 dark:bg-emerald-500"
                        : axis.score >= 60
                          ? "bg-[var(--accent)]"
                          : "bg-amber-600 dark:bg-amber-500"
                    }`}
                    style={{ width: `${axis.score}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Hairline 4-Column Metric Strip */}
        <div className="grid grid-cols-2 border-t border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-[var(--border-hairline)]">
          <div className="p-4 sm:px-5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.today.dailyFocusCap}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {focusTasks.length} / {data.dailyFocusLimit}
              </span>
              <span className="text-xs text-[var(--text-muted)]">{t.today.slots}</span>
            </div>
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  focusTasks.length > data.dailyFocusLimit ? "bg-amber-600" : "bg-[var(--accent)]"
                }`}
                style={{ width: `${focusCapacityRatio}%` }}
              />
            </div>
          </div>

          <div className="border-l border-[var(--border-hairline)] p-4 sm:border-l-0 sm:px-5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.today.plannedFocusTime}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {committedHours}h
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                ({committedMinutes} min)
              </span>
            </div>
            <div className="mt-2 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              {blockInsights.openMarginHours}h {t.today.openMargin}
            </div>
          </div>

          <div className="border-t border-[var(--border-hairline)] p-4 sm:border-t-0 sm:px-5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.today.completedToday}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {completedToday.length}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {deepMinutesToday > 0 ? `· ${deepMinutesToday}m deep focus` : "finished"}
              </span>
            </div>
            <div className="mt-2 text-xs text-[var(--text-muted)]">
              {droppedCount} {t.today.intentionallyDropped}
            </div>
          </div>

          <div className="border-t border-l border-[var(--border-hairline)] p-4 sm:border-t-0 sm:border-l-0 sm:px-5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.today.inboxTriage}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {inboxTasks.length}
              </span>
              <span className="text-xs text-[var(--text-muted)]">{t.today.waiting}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("clarity")}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] transition-colors hover:underline"
            >
              <span>{t.today.triageAction}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </SectionSurface>

      {/* Two-Column Core Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Essential Focus List + Focus Session Timer + Inbox */}
        <div className="space-y-6 xl:col-span-7">
          <SectionSurface>
            <SectionHeader
              title={t.today.essentialFocus}
              subtitle={`${t.today.essentialSub} ${data.dailyFocusLimit}`}
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("tasks")}
                  className="text-xs font-medium text-[var(--accent-ink)] whitespace-nowrap hover:underline"
                >
                  {t.today.allCommitments}
                </button>
              }
            />

            {focusTasks.length === 0 ? (
              <EmptyState
                title={t.today.noFocusTitle}
                description={`${t.today.essentialSub} ${data.dailyFocusLimit}`}
              />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {focusTasks.map((task, idx) => {
                  const isTimerActive = focusTimer.activeTask?.id === task.id && focusTimer.running;
                  return (
                    <li
                      key={task.id}
                      className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 transition-colors hover:bg-[var(--bg-subtle)]/45"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "completed")}
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--border-strong)] text-transparent transition-colors hover:border-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-600"
                          aria-label={`Complete ${task.title}`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="group flex items-baseline gap-2.5 text-left"
                          >
                            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                              0{idx + 1}
                            </span>
                            <span className="text-sm font-medium text-[var(--text-primary)] group-hover:underline">
                              {task.title}
                            </span>
                          </button>
                          {task.notes && (
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">{task.notes}</p>
                          )}
                          <MetaLine
                            className="mt-1.5"
                            items={[
                              task.domain,
                              (task.scope === "household" || (task.assignee && task.assignee !== "Me")) &&
                                (task.assignee || "Household"),
                              <span key="est" className="font-mono tabular-nums">
                                {task.estimateMinutes} min
                              </span>,
                              task.dueDate && (
                                <span key="due" className="font-mono tabular-nums">
                                  {task.dueDate}
                                </span>
                              ),
                            ]}
                          />
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {focusTasks.length > 1 && (
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => onReorderFocusTask(task.id, "up")}
                              disabled={idx === 0}
                              className="flex h-8 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30"
                              title="Move priority up"
                              aria-label={`Move ${task.title} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorderFocusTask(task.id, "down")}
                              disabled={idx === focusTasks.length - 1}
                              className="flex h-8 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30"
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
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                          title="Block time on Day Rhythm"
                          aria-label={`Schedule time block for ${task.title}`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => focusTimer.startOrToggleTask(task)}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                            isTimerActive
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {isTimerActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          <span>{isTimerActive ? "Pause" : "Focus"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "inbox")}
                          className="flex h-9 items-center rounded-xl px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                          title="Defer back to Inbox"
                        >
                          Defer
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateTaskStatus(task.id, "dropped")}
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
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
              className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-5 py-3.5"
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
                className="min-w-[180px] flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <select
                value={quickFocusDomain}
                onChange={(e) => setQuickFocusDomain(e.target.value as LifeDomain)}
                aria-label="Life area"
                className="oneless-input h-9 px-2.5 text-xs"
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
                className="oneless-input h-9 px-2.5 text-xs"
              >
                <option value="personal">Personal</option>
                <option value="household">Household</option>
              </select>
              <select
                value={quickFocusMinutes}
                onChange={(e) => setQuickFocusMinutes(Number(e.target.value))}
                aria-label="Estimated minutes"
                className="oneless-input h-9 px-2.5 font-mono text-xs tabular-nums"
              >
                {[15, 25, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m}m
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.today.addBtn}</span>
              </button>
            </form>
          </SectionSurface>

          {/* Persistent Deep-Work Timer & Guided Reset Breathing */}
          <SectionSurface className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
              <SegmentedSwitch
                value={sessionTab}
                onChange={setSessionTab}
                options={[
                  { id: "timer", label: t.today.focusTimer, icon: <Clock className="h-3.5 w-3.5" /> },
                  { id: "breathe", label: t.today.breathe, icon: <Wind className="h-3.5 w-3.5" /> },
                ]}
              />
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[var(--text-secondary)]">
                  {sessionTab === "timer" ? "Persists across screens" : "4-4-4-4 box reset"}
                </span>
                {sessionTab === "timer" && focusTimer.activeTask && (
                  <button
                    type="button"
                    onClick={() => setZenOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent-ink)] transition-colors hover:brightness-95"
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
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
                      <span className="font-medium text-emerald-700 dark:text-emerald-300">
                        Focus block finished! Mark &ldquo;{completedBannerTask.title}&rdquo; complete?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateTaskStatus(completedBannerTask.id, "completed");
                            focusTimer.dismissCompletedBanner();
                          }}
                          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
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
                      <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Active Commitment
                      </div>
                      <div className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                        {focusTimer.activeTask.title}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {formatClock(focusTimer.secondsLeft)}
                      </span>
                      <button
                        type="button"
                        onClick={focusTimer.toggleRunning}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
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
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        aria-label="Reset timer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="h-1.5 min-w-[140px] flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                        style={{ width: `${focusTimer.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      {[15, 25, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => focusTimer.applyPreset(mins)}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                            focusTimer.presetMinutes === mins
                              ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 text-xs text-[var(--text-secondary)]">
                  Add a commitment to Essential Focus above to launch a timed focus block, or switch to{" "}
                  <button
                    type="button"
                    onClick={() => setSessionTab("breathe")}
                    className="font-medium text-[var(--accent-ink)] hover:underline"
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
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] font-mono text-sm font-semibold tabular-nums text-[var(--accent-ink)] transition-transform duration-1000 ease-in-out ${
                          breathRunning ? phase.scale : "scale-100"
                        }`}
                      >
                        {breathRunning ? phase.count : "4s"}
                      </div>
                      <div>
                        <div className="font-display text-sm font-semibold text-[var(--text-primary)]">
                          {breathRunning ? phase.label : "Guided Box Breathing"}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          4s inhale · 4s hold · 4s exhale · 4s rest
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                        {formatClock(remainingBreath)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBreathRunning((r) => !r)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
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
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        aria-label="Reset breathing session"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </SectionSurface>

          {/* Waiting Inbox Preview */}
          {inboxTasks.length > 0 && (
            <SectionSurface>
              <SectionHeader
                title={`Inbox Queue (${inboxTasks.length})`}
                action={
                  <span className="text-xs text-[var(--text-secondary)]">
                    Promote only if today has room
                  </span>
                }
              />
              <ul className="divide-y divide-[var(--border-hairline)]">
                {inboxTasks.slice(0, 4).map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 text-left"
                    >
                      <p className="truncate text-sm font-medium text-[var(--text-primary)] hover:underline">
                        {task.title}
                      </p>
                      <MetaLine
                        className="mt-0.5"
                        items={[
                          task.domain,
                          <span key="min" className="font-mono tabular-nums">
                            {task.estimateMinutes} min
                          </span>,
                        ]}
                      />
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateTaskStatus(task.id, "focus")}
                        className="inline-flex h-8 items-center rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        Move to Today
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateTaskStatus(task.id, "dropped")}
                        className="inline-flex h-8 items-center rounded-xl px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        Drop
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </SectionSurface>
          )}
        </div>

        {/* Right: Daily Steps + Day Rhythm + Today's Habits + Everyday Automations + Radar */}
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

          <SectionSurface>
            <SectionHeader
              title={t.today.dayRhythm}
              subtitle={
                <>
                  <span className="font-mono tabular-nums">{blockInsights.openMarginHours}h</span>{" "}
                  {t.today.openMargin} · {(blockInsights.scheduledMins / 60).toFixed(1)}h blocked
                </>
              }
              action={
                <button
                  type="button"
                  onClick={() => setShowBlockForm((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.today.addBlock}</span>
                </button>
              }
            />

            {showBlockForm && (
              <form
                onSubmit={handleAddBlock}
                className="space-y-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-5 py-4"
              >
                <input
                  type="text"
                  required
                  value={blockTitle}
                  onChange={(e) => setBlockTitle(e.target.value)}
                  placeholder="Block title (e.g., Quiet reading or Deep work)"
                  className="oneless-input h-10 w-full px-3 text-sm"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="time"
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    aria-label="Start time"
                    className="oneless-input h-9 px-2.5 font-mono text-xs tabular-nums"
                  />
                  <input
                    type="time"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    aria-label="End time"
                    className="oneless-input h-9 px-2.5 font-mono text-xs tabular-nums"
                  />
                  <select
                    value={blockDomain}
                    onChange={(e) => setBlockDomain(e.target.value as LifeDomain)}
                    aria-label="Domain"
                    className="oneless-input h-9 px-2.5 text-xs"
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
                    className="h-9 rounded-xl px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
                  >
                    Save Block
                  </button>
                </div>
              </form>
            )}

            {/* Visual Waking-Day Rhythm Timeline (06:00 – 22:00) */}
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              {(() => {
                const startMin = 6 * 60;
                const spanMin = 16 * 60;
                const now = new Date();
                const nowMin = now.getHours() * 60 + now.getMinutes();
                const nowPct = Math.max(0, Math.min(100, ((nowMin - startMin) / spanMin) * 100));
                const showNow = nowMin >= startMin && nowMin <= 22 * 60;

                return (
                  <div>
                    <div className="relative h-6 overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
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
                            className={`absolute top-1 bottom-1 rounded ${
                              overlap ? "bg-amber-500/85" : "bg-[var(--accent)]/85"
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
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>22:00</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {t.today.quickProtect}
                      </span>
                      {[
                        {
                          title: "Deep Work Window",
                          startTime: "09:30",
                          endTime: "11:00",
                          domain: "Work" as LifeDomain,
                        },
                        {
                          title: "Midday Walk & Reset",
                          startTime: "13:00",
                          endTime: "13:30",
                          domain: "Health" as LifeDomain,
                        },
                        {
                          title: "Screen-Free Evening",
                          startTime: "19:00",
                          endTime: "20:30",
                          domain: "Personal" as LifeDomain,
                        },
                      ].map((preset) => (
                        <button
                          key={preset.title}
                          type="button"
                          onClick={() => onAddBlock(preset)}
                          className="text-[11px] font-medium text-[var(--accent-ink)] transition-colors hover:underline"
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
              <div className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
                {t.today.noBlocks}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {todayBlocks.map((block) => {
                  const hasOverlap = blockInsights.overlapIds.has(block.id);
                  return (
                    <li key={block.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="flex min-w-0 items-center gap-4">
                        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {block.startTime} – {block.endTime}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {block.title}
                          </p>
                          <MetaLine
                            items={[
                              block.domain,
                              hasOverlap && (
                                <span key="ov" className="text-amber-600 dark:text-amber-400">
                                  Time overlap
                                </span>
                              ),
                            ]}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteBlock(block.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        aria-label={`Remove block ${block.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionSurface>

          {/* Today's Habits */}
          <SectionSurface>
            <SectionHeader
              title={t.today.todayRoutines}
              subtitle="Quiet daily anchors with weekly progress."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("habits")}
                  className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
                >
                  {t.today.grid7d}
                </button>
              }
            />
            {activeHabits.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
                {t.today.noRoutines}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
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
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            doneToday
                              ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                              : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <span
                          className={`truncate text-sm ${
                            doneToday
                              ? "text-[var(--text-muted)] line-through"
                              : "font-medium text-[var(--text-primary)]"
                          }`}
                        >
                          {habit.name}
                        </span>
                      </button>
                      <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {weekCount} / {habit.targetPerWeek} wk
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionSurface>

          {/* Proactive Intelligence & Everyday Automations */}
          {!data.simplifiedMode && (
            <SectionSurface>
              <SectionHeader
                title="Everyday Automations"
                subtitle="Rule-based workspace checks & natural-language workflows you control."
                icon={<Zap className="h-4 w-4" />}
                action={
                  <div className="flex items-center gap-1.5">
                    {onAddAutomation && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAutoBuilder((v) => !v);
                          setAutoError(null);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap hover:bg-[var(--bg-subtle)]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>New Rule</span>
                      </button>
                    )}
                    {onToggleProactiveIntelligence && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.proactiveIntelligenceEnabled !== false}
                        onClick={() =>
                          onToggleProactiveIntelligence(data.proactiveIntelligenceEnabled === false)
                        }
                        className={`h-8 rounded-xl border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          data.proactiveIntelligenceEnabled !== false
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {data.proactiveIntelligenceEnabled !== false ? "Active" : "Paused"}
                      </button>
                    )}
                  </div>
                }
              />

              {showAutoBuilder && onAddAutomation && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = autoPrompt.trim();
                    if (!q || autoLoading) return;
                    setAutoLoading(true);
                    setAutoError(null);
                    void generateWorkflowAi({ prompt: q, data })
                      .then((res) => {
                        onAddAutomation({
                          name: res.name,
                          description: res.description,
                          trigger: res.trigger,
                          actionType: "custom_nl",
                          enabled: true,
                          conditionText: res.conditionText,
                          steps: res.steps,
                          requiresApproval: res.requiresApproval,
                        });
                        setAutoPrompt("");
                        setShowAutoBuilder(false);
                      })
                      .catch((err: unknown) => {
                        setAutoError(
                          err instanceof Error ? err.message : "Could not generate workflow rule."
                        );
                      })
                      .finally(() => setAutoLoading(false));
                  }}
                  className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-5 py-3.5"
                >
                  <label
                    htmlFor="nl-auto-input"
                    className="block text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    Describe a rule in plain language
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="nl-auto-input"
                      type="text"
                      value={autoPrompt}
                      onChange={(e) => setAutoPrompt(e.target.value)}
                      placeholder='e.g. "Every Friday afternoon check stalled projects and bills over budget"'
                      className="oneless-input h-9 min-w-0 flex-1 px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!autoPrompt.trim() || autoLoading}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white whitespace-nowrap hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{autoLoading ? "Building..." : "Build Rule"}</span>
                    </button>
                  </div>
                  {autoError && (
                    <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">{autoError}</p>
                  )}
                </form>
              )}

              <ul className="divide-y divide-[var(--border-hairline)]">
                {(data.automations ?? createDefaultAutomations()).map((rule) => {
                  const runCheckNow = () => {
                    if (!onRecordAutomationRun) return;
                    let summary = "Checked.";
                    if (rule.actionType === "focus_cap_guard") {
                      summary =
                        focusTasks.length > data.dailyFocusLimit
                          ? `Over cap: ${focusTasks.length}/${data.dailyFocusLimit} focus tasks. Consider deferring ${focusTasks.length - data.dailyFocusLimit}.`
                          : `Balanced: ${focusTasks.length}/${data.dailyFocusLimit} focus slots used.`;
                    } else if (rule.actionType === "hydration_check") {
                      const ml = data.wellness?.hydrationLogs?.[todayIso] ?? 0;
                      const goal = data.wellness?.hydrationGoalMl ?? 2250;
                      const rem = Math.max(0, goal - ml);
                      summary = rem === 0 ? `Goal reached (${ml} ml).` : `${ml}/${goal} ml logged (${rem} ml remaining).`;
                    } else if (rule.actionType === "bill_renewal_scan") {
                      const reviewCount = data.subscriptions.filter((s) => s.status === "review").length;
                      summary = `${upcomingBills.length} renewal(s) in 14 days · ${reviewCount} bill(s) flagged for review.`;
                    } else if (rule.actionType === "evening_reflection") {
                      const hasToday = data.reflections.some((r) => r.date === todayIso);
                      summary = hasToday
                        ? "Evening reflection saved for today."
                        : "No reflection logged yet today — ready in Wind-Down.";
                    } else if (rule.actionType === "custom_nl") {
                      const stalledProjects = (data.projects ?? []).filter((p) => p.status === "stalled").length;
                      const activeMonthly = data.subscriptions
                        .filter((s) => s.status !== "cancelled")
                        .reduce((acc, s) => acc + (s.cadence === "yearly" ? s.amount / 12 : s.amount), 0);
                      const capNote =
                        data.monthlyBudgetLimit && data.monthlyBudgetLimit > 0
                          ? ` · $${activeMonthly.toFixed(0)}/$${data.monthlyBudgetLimit} budget`
                          : "";
                      summary = `${focusTasks.length} focus · ${stalledProjects} stalled projects · ${(data.stepLogs[todayIso] ?? 0).toLocaleString()} steps${capNote}${rule.requiresApproval ? " (approval required for external edits)" : ""}`;
                    } else {
                      const doneCnt = data.tasks.filter((tk) => tk.status === "completed").length;
                      summary = `${doneCnt} completed, ${droppedCount} dropped, ${(data.stepLogs[todayIso] ?? 0).toLocaleString()} steps today.`;
                    }
                    onRecordAutomationRun(rule.id, summary);
                  };

                  const hasHistory = Boolean(rule.history && rule.history.length > 0);
                  const historyOpen = Boolean(expandedRuleHistory[rule.id]);

                  return (
                    <li key={rule.id} className="px-5 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {rule.name}
                            </span>
                            <MetaLine
                              items={[
                                <span key="tr" className="font-mono text-[11px]">
                                  {rule.trigger}
                                </span>,
                                rule.requiresApproval && (
                                  <span key="ap" className="font-medium text-amber-700 dark:text-amber-400">
                                    Approval gate
                                  </span>
                                ),
                              ]}
                            />
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {rule.lastSummary || rule.description}
                          </p>
                          {rule.steps && rule.steps.length > 0 && (
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              Steps: {rule.steps.join(" → ")}
                            </p>
                          )}
                          {hasHistory && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRuleHistory((prev) => ({
                                  ...prev,
                                  [rule.id]: !prev[rule.id],
                                }))
                              }
                              className="mt-1 text-[11px] font-medium text-[var(--accent-ink)] hover:underline"
                            >
                              {historyOpen ? "Hide recent checks" : `Recent checks (${rule.history!.length})`}
                            </button>
                          )}
                          {historyOpen && rule.history && (
                            <ul className="mt-2 space-y-1 border-l border-[var(--border-hairline)] pl-3">
                              {rule.history.slice(0, 4).map((entry, idx) => (
                                <li
                                  key={`${rule.id}-hist-${idx}`}
                                  className="text-[11px] text-[var(--text-secondary)]"
                                >
                                  <span className="font-mono text-[var(--text-muted)]">
                                    {entry.at.slice(11, 16)}
                                  </span>{" "}
                                  · {entry.summary}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {onRecordAutomationRun && (
                            <button
                              type="button"
                              onClick={runCheckNow}
                              className="h-8 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap hover:bg-[var(--bg-subtle)]"
                            >
                              Run Check
                            </button>
                          )}
                          {onToggleAutomation && (
                            <button
                              type="button"
                              onClick={() => onToggleAutomation(rule.id)}
                              className={`h-8 rounded-lg px-2.5 text-[11px] font-medium whitespace-nowrap ${
                                rule.enabled
                                  ? "bg-[var(--accent)] text-white"
                                  : "border border-[var(--border-hairline)] text-[var(--text-secondary)]"
                              }`}
                            >
                              {rule.enabled ? "On" : "Off"}
                            </button>
                          )}
                          {onDeleteAutomation && rule.actionType === "custom_nl" && (
                            <button
                              type="button"
                              onClick={() => onDeleteAutomation(rule.id)}
                              aria-label={`Delete rule ${rule.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </SectionSurface>
          )}

          {/* Pinned Notes & Upcoming Renewals Glance */}
          {(pinnedNotes.length > 0 || upcomingBills.length > 0) && (
            <SectionSurface>
              <SectionHeader
                title={t.today.onYourRadar}
                action={
                  <span className="text-xs text-[var(--text-secondary)]">
                    Pinned notes &amp; 14-day renewals
                  </span>
                }
              />
              <ul className="divide-y divide-[var(--border-hairline)]">
                {pinnedNotes.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate("notes")}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]/50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {note.title}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">Note</span>
                    </button>
                  </li>
                ))}
                {upcomingBills.map((bill) => (
                  <li key={bill.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate("subscriptions")}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {bill.name}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          Renews {bill.nextBillingDate}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        ${bill.amount.toFixed(2)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </SectionSurface>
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
