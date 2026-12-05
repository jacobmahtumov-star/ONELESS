import React, { useMemo, useState } from "react";
import { Check, Copy, Flag, Footprints, MessageSquareHeart, Plus, Sparkles, Square, Trash2 } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { getWeekDates, toIsoDate } from "../data/seed";
import { useSmoothAiChat } from "../hooks/useSmoothAiChat";
import type { LifeDomain, WorkspaceData } from "../types";
import { AiProse } from "./AiProse";
import { EmptyState, MetaLine, SectionHeader, SectionSurface } from "./ui/OnelessPrimitives";

interface ReviewViewProps {
  data: WorkspaceData;
  onDeleteReflection: (id: string) => void;
  onOpenWindDown: () => void;
  onAddMilestone: (input: { title: string; domain: LifeDomain; date?: string; note?: string }) => void;
  onDeleteMilestone: (id: string) => void;
}

const DOMAINS: LifeDomain[] = ["Personal", "Work", "Health", "Home", "Finance"];

export function ReviewView({
  data,
  onDeleteReflection,
  onOpenWindDown,
  onAddMilestone,
  onDeleteMilestone,
}: ReviewViewProps) {
  const { t } = useI18n();
  const week = useMemo(() => getWeekDates(new Date(), data.weekStart), [data.weekStart]);
  const weekIsoSet = useMemo(() => new Set(week.map((w) => w.iso)), [week]);

  const {
    messages: synthMessages,
    phase: synthPhase,
    isBusy: synthBusy,
    error: synthError,
    sendMessage: sendSynthPrompt,
    stopGenerating: stopSynth,
    clearMessages: clearSynth,
  } = useSmoothAiChat(data);
  const [copiedSynth, setCopiedSynth] = useState(false);

  const [msTitle, setMsTitle] = useState("");
  const [msDate, setMsDate] = useState(toIsoDate(new Date()));
  const [msDomain, setMsDomain] = useState<LifeDomain>("Personal");
  const [msNote, setMsNote] = useState("");

  const stats = useMemo(() => {
    const completed = data.tasks.filter((t) => t.status === "completed");
    const dropped = data.tasks.filter((t) => t.status === "dropped");
    const reclaimedMinutes = dropped.reduce((sum, t) => sum + t.estimateMinutes, 0);

    const weekSteps = week.map((d) => ({
      ...d,
      steps: data.stepLogs[d.iso] ?? 0,
    }));
    const totalSteps = weekSteps.reduce((sum, d) => sum + d.steps, 0);
    const activeStepDays = weekSteps.filter((d) => d.steps > 0).length;
    const avgSteps = activeStepDays > 0 ? Math.round(totalSteps / activeStepDays) : 0;
    const goalDaysMet = weekSteps.filter((d) => d.steps >= data.dailyStepGoal).length;
    const maxBarSteps = Math.max(data.dailyStepGoal, ...weekSteps.map((d) => d.steps));

    const activeHabits = data.habits.filter((h) => h.active);
    const habitDone = activeHabits.reduce(
      (sum, h) => sum + h.completedDates.filter((d) => weekIsoSet.has(d)).length,
      0
    );
    const habitTarget = activeHabits.reduce((sum, h) => sum + h.targetPerWeek, 0);
    const habitPct = habitTarget > 0 ? Math.min(100, Math.round((habitDone / habitTarget) * 100)) : 0;

    const activeBills = data.subscriptions.filter((s) => s.status !== "cancelled");
    const cancelledBills = data.subscriptions.filter((s) => s.status === "cancelled");
    const personalMonthly = activeBills
      .filter((s) => s.scope !== "household")
      .reduce((sum, s) => sum + (s.cadence === "yearly" ? s.amount / 12 : s.amount), 0);
    const householdMonthly = activeBills
      .filter((s) => s.scope === "household")
      .reduce((sum, s) => sum + (s.cadence === "yearly" ? s.amount / 12 : s.amount), 0);
    const annualSaved =
      cancelledBills.reduce((sum, s) => sum + (s.cadence === "yearly" ? s.amount / 12 : s.amount), 0) * 12;

    return {
      completedCount: completed.length,
      droppedCount: dropped.length,
      reclaimedHours: (reclaimedMinutes / 60).toFixed(1),
      weekSteps,
      totalSteps,
      avgSteps,
      goalDaysMet,
      maxBarSteps,
      habitDone,
      habitTarget,
      habitPct,
      personalMonthly,
      householdMonthly,
      annualSaved,
    };
  }, [data, week, weekIsoSet]);

  const latestSynthesis = [...synthMessages].reverse().find((m) => m.role === "model");

  const handleGenerateSynthesis = () => {
    clearSynth();
    void sendSynthPrompt(
      `Give me a crisp Weekly Review & Simplification Synthesis with clean headings and bullet points: ` +
        `(1) Wins across my ${stats.completedCount} completed commitments, ${stats.totalSteps.toLocaleString()} weekly steps, and ${stats.habitPct}% routine consistency; ` +
        `(2) Time & Money Freed (${stats.droppedCount} dropped items saving ${stats.reclaimedHours}h, $${stats.annualSaved.toFixed(0)}/yr cancelled bills); ` +
        `(3) One gentle simplification focus for next week.`,
      []
    );
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    onAddMilestone({
      title: msTitle.trim(),
      domain: msDomain,
      date: msDate,
      note: msNote.trim() || undefined,
    });
    setMsTitle("");
    setMsNote("");
  };

  return (
    <div className="space-y-6">
      {/* Header Surface */}
      <SectionSurface className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {t.review.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.review.subheading}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenWindDown}
              className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
            >
              {t.review.logReflection}
            </button>
            {synthBusy ? (
              <button
                type="button"
                onClick={stopSynth}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.clarity.stop}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerateSynthesis}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{latestSynthesis ? t.review.refreshSynthesis : t.review.weeklySynthesis}</span>
              </button>
            )}
          </div>
        </div>
      </SectionSurface>

      {synthError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {synthError}
        </div>
      )}

      {(latestSynthesis || synthBusy) && (
        <SectionSurface>
          <SectionHeader
            title="Clarity Weekly Synthesis"
            icon={<Sparkles className="h-4 w-4" />}
            action={
              latestSynthesis?.text &&
              !synthBusy && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(latestSynthesis.text);
                      setCopiedSynth(true);
                      window.setTimeout(() => setCopiedSynth(false), 1600);
                    } catch {
                      // Ignore clipboard failures
                    }
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  {copiedSynth ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              )
            }
          />
          <div className="p-5">
            <AiProse
              text={latestSynthesis?.text ?? ""}
              isThinking={synthBusy && synthPhase === "thinking" && !latestSynthesis?.text}
              isStreaming={synthBusy && Boolean(latestSynthesis?.text)}
            />
          </div>
        </SectionSurface>
      )}

      {/* Unified 4-Column Hairline Metrics Strip */}
      <SectionSurface className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.review.timeReclaimed}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.reclaimedHours}h
            </span>
            <span className="text-xs text-[var(--text-muted)]">freed</span>
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {stats.droppedCount} dropped · {stats.completedCount} completed
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.review.weeklySteps}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {stats.totalSteps.toLocaleString()}
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            Avg {stats.avgSteps.toLocaleString()}/day · {stats.goalDaysMet} goal days
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.review.routineRhythm}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {stats.habitPct}%
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {stats.habitDone} / {stats.habitTarget} weekly check-ins
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.review.overheadSplit}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              ${(stats.personalMonthly + stats.householdMonthly).toFixed(0)}
            </span>
            <span className="text-xs text-[var(--text-muted)]">/ mo</span>
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            ${stats.personalMonthly.toFixed(0)} me · ${stats.householdMonthly.toFixed(0)} shared
          </div>
        </div>
      </SectionSurface>

      {/* Two-Column: 7-Day Step Chart + Reflections Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionSurface className="lg:col-span-6">
          <SectionHeader
            title={t.review.stepDistribution}
            subtitle={`Goal: ${data.dailyStepGoal.toLocaleString()} steps/day`}
            icon={<Footprints className="h-4 w-4" />}
            action={
              <span className="font-mono text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                ${stats.annualSaved.toFixed(0)}/yr trimmed
              </span>
            }
          />

          <div className="p-5">
            <div className="grid grid-cols-7 gap-2.5">
              {stats.weekSteps.map((day) => {
                const heightPx = Math.max(
                  4,
                  Math.round((day.steps / Math.max(1, stats.maxBarSteps)) * 120)
                );
                const metGoal = day.steps >= data.dailyStepGoal;
                return (
                  <div key={day.iso} className="flex flex-col items-center gap-2">
                    <div className="flex h-32 w-full items-end justify-center rounded-xl bg-[var(--bg-subtle)] p-1.5">
                      <div
                        className={`w-full rounded-md transition-all duration-300 ${
                          metGoal
                            ? "bg-emerald-600 dark:bg-emerald-500"
                            : day.isToday
                              ? "bg-[var(--accent)]"
                              : "bg-slate-300 dark:bg-slate-700"
                        }`}
                        style={{ height: `${day.steps > 0 ? heightPx : 3}px` }}
                      />
                    </div>
                    <div className="text-center">
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        {day.shortDay}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {day.steps > 0 ? day.steps.toLocaleString() : "0"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </SectionSurface>

        <SectionSurface className="lg:col-span-6">
          <SectionHeader
            title={t.review.eveningReflections}
            subtitle="What worked and what you intentionally let go."
            icon={<MessageSquareHeart className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={onOpenWindDown}
                className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
              >
                + Add Today
              </button>
            }
          />

          {data.reflections.length === 0 ? (
            <EmptyState
              title="No reflections recorded yet"
              description="Use Evening Wind-Down to close a day cleanly."
              icon={<MessageSquareHeart className="h-4 w-4" />}
            />
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {data.reflections.map((entry) => (
                <li key={entry.id} className="px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <MetaLine
                      items={[
                        <span
                          key="date"
                          className="font-mono font-medium tabular-nums text-[var(--text-primary)]"
                        >
                          {entry.date}
                        </span>,
                        entry.mood,
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => onDeleteReflection(entry.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      aria-label={`Delete reflection for ${entry.date}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                    {entry.win}
                  </p>
                  {entry.letGo && (
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Let go: {entry.letGo}
                    </p>
                  )}
                  {entry.note && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{entry.note}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionSurface>
      </div>

      {/* Personal Life Timeline & Milestones */}
      <SectionSurface>
        <SectionHeader
          title="Personal Life Timeline & Milestones"
          subtitle="Record turning points, shipped launches, health breakthroughs, and personal achievements."
          icon={<Flag className="h-4 w-4" />}
          action={
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {(data.milestones ?? []).length} milestones
            </span>
          }
        />

        <div className="p-5">
          <form onSubmit={handleAddMilestone} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="Milestone title (e.g., Shipped v2 launch, Ran 10K, Paid off card)"
              className="oneless-input h-10 px-3 text-xs sm:col-span-5"
            />
            <input
              type="date"
              value={msDate}
              onChange={(e) => setMsDate(e.target.value)}
              aria-label="Milestone date"
              className="oneless-input h-10 px-2.5 font-mono text-xs sm:col-span-2"
            />
            <select
              value={msDomain}
              onChange={(e) => setMsDomain(e.target.value as LifeDomain)}
              aria-label="Milestone area"
              className="oneless-input h-10 px-2.5 text-xs sm:col-span-2"
            >
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={msNote}
              onChange={(e) => setMsNote(e.target.value)}
              placeholder="Optional short note..."
              className="oneless-input h-10 px-3 text-xs sm:col-span-2"
            />
            <button
              type="submit"
              disabled={!msTitle.trim()}
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 sm:col-span-1"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          {(data.milestones ?? []).length === 0 ? (
            <EmptyState
              title="No milestones recorded yet"
              description="Add your first achievement above."
              className="py-8"
            />
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {(data.milestones ?? []).map((ms) => (
                <li key={ms.id} className="flex items-start justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <MetaLine
                      items={[
                        <span key="date" className="font-mono font-medium tabular-nums">
                          {ms.date}
                        </span>,
                        ms.domain,
                      ]}
                    />
                    <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                      {ms.title}
                    </p>
                    {ms.note && (
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{ms.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMilestone(ms.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    aria-label={`Delete milestone ${ms.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SectionSurface>
    </div>
  );
}
