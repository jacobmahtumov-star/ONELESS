import React, { useState } from "react";
import { Check, PauseCircle, Pencil, PlayCircle, Plus, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { computeHabitStreak, getWeekDates, toIsoDate } from "../data/seed";
import type { HabitItem, LifeDomain, StepUnit, WeekStart } from "../types";
import { StepCounterCard } from "./StepCounterCard";

interface HabitsViewProps {
  habits: HabitItem[];
  weekStart: WeekStart;
  stepLogs: Record<string, number>;
  dailyStepGoal: number;
  stepUnit?: StepUnit;
  onAddSteps: (delta: number, dateIso?: string) => void;
  onSetStepsForDate: (steps: number, dateIso?: string) => void;
  onSetDailyStepGoal: (goal: number) => void;
  onAddHabit: (input: { name: string; domain: LifeDomain; targetPerWeek: number }) => void;
  onToggleHabitDate: (habitId: string, isoDate: string) => void;
  onToggleHabitActive: (habitId: string) => void;
  onUpdateHabit: (habitId: string, patch: Partial<Pick<HabitItem, "name" | "domain" | "targetPerWeek">>) => void;
  onDeleteHabit: (habitId: string) => void;
}

const DOMAINS: LifeDomain[] = ["Health", "Personal", "Home", "Work", "Finance"];

export function HabitsView({
  habits,
  weekStart,
  stepLogs,
  dailyStepGoal,
  stepUnit = "km",
  onAddSteps,
  onSetStepsForDate,
  onSetDailyStepGoal,
  onAddHabit,
  onToggleHabitDate,
  onToggleHabitActive,
  onUpdateHabit,
  onDeleteHabit,
}: HabitsViewProps) {
  const { t } = useI18n();
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));

  const [name, setName] = useState("");
  const [domain, setDomain] = useState<LifeDomain>("Health");
  const [targetPerWeek, setTargetPerWeek] = useState(5);
  const [showPaused, setShowPaused] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDomain, setEditDomain] = useState<LifeDomain>("Health");
  const [editTarget, setEditTarget] = useState(5);

  const visibleHabits = showPaused ? habits : habits.filter((h) => h.active);
  const pausedCount = habits.filter((h) => !h.active).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddHabit({ name, domain, targetPerWeek });
    setName("");
  };

  const startEdit = (habit: HabitItem) => {
    setEditingId(habit.id);
    setEditName(habit.name);
    setEditDomain(habit.domain);
    setEditTarget(habit.targetPerWeek);
  };

  const saveEdit = (habitId: string) => {
    if (!editName.trim()) return;
    onUpdateHabit(habitId, {
      name: editName.trim(),
      domain: editDomain,
      targetPerWeek: editTarget,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <StepCounterCard
        todaySteps={stepLogs[todayIso] ?? 0}
        dailyStepGoal={dailyStepGoal}
        stepLogs={stepLogs}
        weekStart={weekStart}
        stepUnit={stepUnit}
        onAddSteps={onAddSteps}
        onSetStepsForDate={onSetStepsForDate}
        onSetDailyStepGoal={onSetDailyStepGoal}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.habits.heading}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.habits.subheading}
          </p>
        </div>

        {pausedCount > 0 && (
          <button
            type="button"
            onClick={() => setShowPaused((v) => !v)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {showPaused ? "Hide Paused" : `Show Paused (${pausedCount})`}
          </button>
        )}
      </div>

      {/* Add Habit Bar */}
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.habits.placeholder}
          className="min-w-[220px] flex-1 bg-transparent px-2 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
        />
        <select
          value={domain}
          onChange={(e) => setDomain(e.target.value as LifeDomain)}
          aria-label="Habit area"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {DOMAINS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <span>{t.habits.target}</span>
          <input
            type="number"
            min={1}
            max={7}
            value={targetPerWeek}
            onChange={(e) => setTargetPerWeek(Number(e.target.value) || 5)}
            aria-label="Target days per week"
            className="w-14 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <span>{t.habits.perWeek}</span>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.habits.addRoutine}</span>
        </button>
      </form>

      {/* Weekly Habit Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {visibleHabits.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No active routines yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add one small anchor routine above to begin tracking this week.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-5 py-3">Routine</th>
                  {week.map((day) => (
                    <th key={day.iso} className="px-2 py-3 text-center">
                      <div className={day.isToday ? "font-semibold text-violet-600 dark:text-violet-400" : ""}>
                        {day.shortDay}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-400">{day.dayNum}</div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Weekly</th>
                  <th className="px-5 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleHabits.map((habit) => {
                  const doneThisWeek = habit.completedDates.filter((d) => weekIsoSet.has(d)).length;
                  const metGoal = doneThisWeek >= habit.targetPerWeek;
                  const streak = computeHabitStreak(habit.completedDates);
                  const isEditing = editingId === habit.id;

                  return (
                    <tr
                      key={habit.id}
                      className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
                        !habit.active ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="min-w-[160px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <select
                              value={editDomain}
                              onChange={(e) => setEditDomain(e.target.value as LifeDomain)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                            >
                              {DOMAINS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={1}
                              max={7}
                              value={editTarget}
                              onChange={(e) => setEditTarget(Number(e.target.value) || 5)}
                              className="w-12 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              title="Target days per week"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="font-medium text-slate-900 dark:text-slate-100">{habit.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span>{habit.domain}</span>
                              {streak > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {streak}d streak
                                  </span>
                                </>
                              )}
                              {!habit.active && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Paused</span>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </td>
                      {week.map((day) => {
                        const checked = habit.completedDates.includes(day.iso);
                        return (
                          <td key={day.iso} className="px-2 py-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => onToggleHabitDate(habit.id, day.iso)}
                              aria-label={`${habit.name} on ${day.shortDay} ${day.dayNum}`}
                              aria-pressed={checked}
                              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                                checked
                                  ? "border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600"
                                  : "border-slate-200 bg-white text-transparent hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:hover:border-slate-500"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={
                            metGoal
                              ? "font-semibold text-emerald-700 dark:text-emerald-400"
                              : "text-slate-700 dark:text-slate-300"
                          }
                        >
                          {doneThisWeek} / {habit.targetPerWeek}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEdit(habit.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white dark:bg-violet-600"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                              aria-label="Cancel editing routine"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(habit)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title="Edit routine"
                              aria-label={`Edit ${habit.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleHabitActive(habit.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title={habit.active ? "Pause routine" : "Resume routine"}
                              aria-label={habit.active ? `Pause ${habit.name}` : `Resume ${habit.name}`}
                            >
                              {habit.active ? (
                                <PauseCircle className="h-3.5 w-3.5" />
                              ) : (
                                <PlayCircle className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteHabit(habit.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                              aria-label={`Delete ${habit.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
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
