import React, { useMemo, useState } from "react";
import { Check, Copy, Sparkles, Square, Trash2 } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { getWeekDates } from "../data/seed";
import { useSmoothAiChat } from "../hooks/useSmoothAiChat";
import type { WorkspaceData } from "../types";
import { AiProse } from "./AiProse";

interface ReviewViewProps {
  data: WorkspaceData;
  onDeleteReflection: (id: string) => void;
  onOpenWindDown: () => void;
}

export function ReviewView({ data, onDeleteReflection, onOpenWindDown }: ReviewViewProps) {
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.review.heading}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.review.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenWindDown}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t.review.logReflection}
          </button>
          {synthBusy ? (
            <button
              type="button"
              onClick={stopSynth}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>{t.clarity.stop}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerateSynthesis}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{latestSynthesis ? t.review.refreshSynthesis : t.review.weeklySynthesis}</span>
            </button>
          )}
        </div>
      </section>

      {synthError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {synthError}
        </div>
      )}

      {(latestSynthesis || synthBusy) && (
        <section className="rounded-xl border border-violet-200 bg-white p-5 dark:border-violet-900/60 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Clarity Weekly Synthesis</span>
            </div>
            {latestSynthesis?.text && !synthBusy && (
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
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {copiedSynth ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="mt-3">
            <AiProse
              text={latestSynthesis?.text ?? ""}
              isThinking={synthBusy && synthPhase === "thinking" && !(latestSynthesis?.text)}
              isStreaming={synthBusy && Boolean(latestSynthesis?.text)}
            />
          </div>
        </section>
      )}

      {/* 4 Real Metric Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.review.timeReclaimed}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.reclaimedHours}h
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">freed</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {stats.droppedCount} dropped · {stats.completedCount} completed
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.review.weeklySteps}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.totalSteps.toLocaleString()}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Avg {stats.avgSteps.toLocaleString()}/day · {stats.goalDaysMet} goal days
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.review.routineRhythm}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.habitPct}%
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {stats.habitDone} / {stats.habitTarget} weekly check-ins
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.review.overheadSplit}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              ${(stats.personalMonthly + stats.householdMonthly).toFixed(0)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ mo</span>
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            ${stats.personalMonthly.toFixed(0)} me · ${stats.householdMonthly.toFixed(0)} shared
          </div>
        </div>
      </section>

      {/* Two-Column: 7-Day Step Chart + Reflections Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.review.stepDistribution}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Goal: {data.dailyStepGoal.toLocaleString()} steps/day
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
              ${stats.annualSaved.toFixed(0)}/yr trimmed
            </span>
          </div>

          <div className="mt-5 grid grid-cols-7 gap-2.5">
            {stats.weekSteps.map((day) => {
              const heightPx = Math.max(
                4,
                Math.round((day.steps / Math.max(1, stats.maxBarSteps)) * 120)
              );
              const metGoal = day.steps >= data.dailyStepGoal;
              return (
                <div key={day.iso} className="flex flex-col items-center gap-2">
                  <div className="flex h-32 w-full items-end justify-center rounded-lg bg-slate-50 p-1.5 dark:bg-slate-950">
                    <div
                      className={`w-full rounded transition-all duration-300 ${
                        metGoal
                          ? "bg-emerald-600 dark:bg-emerald-500"
                          : day.isToday
                            ? "bg-violet-600 dark:bg-violet-500"
                            : "bg-slate-300 dark:bg-slate-700"
                      }`}
                      style={{ height: `${day.steps > 0 ? heightPx : 3}px` }}
                    />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {day.shortDay}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-400">
                      {day.steps > 0 ? day.steps.toLocaleString() : "0"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.review.eveningReflections}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                What worked and what you intentionally let go.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWindDown}
              className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
            >
              + Add Today
            </button>
          </div>

          {data.reflections.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No reflections recorded yet. Use Evening Wind-Down to close a day cleanly.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.reflections.map((entry) => (
                <li key={entry.id} className="px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {entry.date}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.mood}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteReflection(entry.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      aria-label={`Delete reflection for ${entry.date}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {entry.win}
                  </p>
                  {entry.letGo && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Let go: {entry.letGo}
                    </p>
                  )}
                  {entry.note && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {entry.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
