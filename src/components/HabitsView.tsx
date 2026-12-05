import React, { useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Droplets,
  HeartPulse,
  Moon,
  PauseCircle,
  Pencil,
  Pill,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { computeHabitStreak, createDefaultWellness, getWeekDates, toIsoDate } from "../data/seed";
import type {
  HabitItem,
  LifeDomain,
  SleepLogEntry,
  StepUnit,
  WeekStart,
  WellnessData,
} from "../types";
import { StepCounterCard } from "./StepCounterCard";
import { EmptyState, MetaLine, SectionHeader, SectionSurface } from "./ui/OnelessPrimitives";

interface HabitsViewProps {
  habits: HabitItem[];
  weekStart: WeekStart;
  stepLogs: Record<string, number>;
  dailyStepGoal: number;
  stepUnit?: StepUnit;
  wellness?: WellnessData;
  onAddSteps: (delta: number, dateIso?: string) => void;
  onSetStepsForDate: (steps: number, dateIso?: string) => void;
  onSetDailyStepGoal: (goal: number) => void;
  onAddHabit: (input: { name: string; domain: LifeDomain; targetPerWeek: number }) => void;
  onToggleHabitDate: (habitId: string, isoDate: string) => void;
  onToggleHabitActive: (habitId: string) => void;
  onUpdateHabit: (habitId: string, patch: Partial<Pick<HabitItem, "name" | "domain" | "targetPerWeek">>) => void;
  onDeleteHabit: (habitId: string) => void;
  onAddHydrationMl: (deltaMl: number, dateIso?: string) => void;
  onSetHydrationGoalMl: (goalMl: number) => void;
  onLogSleep: (entry: SleepLogEntry, dateIso?: string) => void;
  onAddMedication: (input: { name: string; dosage: string; time: string }) => void;
  onToggleMedicationDate: (medId: string, dateIso?: string) => void;
  onDeleteMedication: (medId: string) => void;
  onAddAppointment: (input: { title: string; date: string; time: string; notes?: string }) => void;
  onDeleteAppointment: (apptId: string) => void;
  onAddWellnessJournal: (input: { energy: 1 | 2 | 3 | 4 | 5; mood: string; note: string }) => void;
}

const DOMAINS: LifeDomain[] = ["Health", "Personal", "Home", "Work", "Finance"];

export function HabitsView({
  habits,
  weekStart,
  stepLogs,
  dailyStepGoal,
  stepUnit = "km",
  wellness: rawWellness,
  onAddSteps,
  onSetStepsForDate,
  onSetDailyStepGoal,
  onAddHabit,
  onToggleHabitDate,
  onToggleHabitActive,
  onUpdateHabit,
  onDeleteHabit,
  onAddHydrationMl,
  onSetHydrationGoalMl,
  onLogSleep,
  onAddMedication,
  onToggleMedicationDate,
  onDeleteMedication,
  onAddAppointment,
  onDeleteAppointment,
  onAddWellnessJournal,
}: HabitsViewProps) {
  const { t } = useI18n();
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));
  const wellness = rawWellness ?? createDefaultWellness();

  const [name, setName] = useState("");
  const [domain, setDomain] = useState<LifeDomain>("Health");
  const [targetPerWeek, setTargetPerWeek] = useState(5);
  const [showPaused, setShowPaused] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDomain, setEditDomain] = useState<LifeDomain>("Health");
  const [editTarget, setEditTarget] = useState(5);

  const todaySleep = wellness.sleepLogs[todayIso];
  const [sleepHours, setSleepHours] = useState<number>(todaySleep?.hours ?? 7.5);
  const [sleepQuality, setSleepQuality] = useState<1 | 2 | 3 | 4 | 5>(todaySleep?.quality ?? 4);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("1 dose");
  const [medTime, setMedTime] = useState("08:30");

  const [apptTitle, setApptTitle] = useState("");
  const [apptDate, setApptDate] = useState(todayIso);
  const [apptTime, setApptTime] = useState("10:00");

  const [journalEnergy, setJournalEnergy] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [journalMood, setJournalMood] = useState("Steady");
  const [journalNote, setJournalNote] = useState("");

  const visibleHabits = showPaused ? habits : habits.filter((h) => h.active);
  const pausedCount = habits.filter((h) => !h.active).length;

  const hydrationMl = wellness.hydrationLogs[todayIso] ?? 0;
  const hydrationPct = Math.min(100, Math.round((hydrationMl / Math.max(250, wellness.hydrationGoalMl)) * 100));

  const sleepStats = useMemo(() => {
    const entries = Object.values(wellness.sleepLogs);
    if (entries.length === 0) return { avgHours: 0, avgQuality: 0 };
    const recent = entries.slice(-7);
    const avgHours = recent.reduce((s, e) => s + e.hours, 0) / recent.length;
    const avgQuality = recent.reduce((s, e) => s + e.quality, 0) / recent.length;
    return { avgHours: Number(avgHours.toFixed(1)), avgQuality: Number(avgQuality.toFixed(1)) };
  }, [wellness.sleepLogs]);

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

      {/* Everyday Wellness Hub: Hydration + Sleep */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionSurface className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Droplets className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Daily Hydration
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Steady intake supports energy and focus.
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                {hydrationMl} / {wellness.hydrationGoalMl} ml
              </div>
              <div className="font-mono text-[11px] tabular-nums text-sky-600 dark:text-sky-400">
                {hydrationPct}% of goal
              </div>
            </div>
          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-500"
              style={{ width: `${hydrationPct}%` }}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[250, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => onAddHydrationMl(ml, todayIso)}
                  className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 font-mono text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  +{ml} ml
                </button>
              ))}
              <button
                type="button"
                onClick={() => onAddHydrationMl(-250, todayIso)}
                disabled={hydrationMl <= 0}
                className="h-9 rounded-xl border border-[var(--border-hairline)] px-3 font-mono text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                -250
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span>Goal ml:</span>
              <input
                type="number"
                min={500}
                max={6000}
                step={250}
                value={wellness.hydrationGoalMl}
                onChange={(e) => onSetHydrationGoalMl(Number(e.target.value) || 2250)}
                className="oneless-input h-9 w-20 px-2 font-mono text-xs tabular-nums"
              />
            </label>
          </div>
        </SectionSurface>

        <SectionSurface className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                <Moon className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Sleep &amp; Recovery Log
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {sleepStats.avgHours > 0
                    ? `Recent average: ${sleepStats.avgHours}h · Quality ${sleepStats.avgQuality}/5`
                    : "Log last night's sleep to connect rest with your Clarity Score."}
                </p>
              </div>
            </div>
            {todaySleep && (
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-ink)]">
                {todaySleep.hours}h · {todaySleep.quality}/5
              </span>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onLogSleep({ hours: sleepHours, quality: sleepQuality }, todayIso);
            }}
            className="mt-5 flex flex-wrap items-center gap-3"
          >
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span>Hours:</span>
              <input
                type="number"
                min={1}
                max={16}
                step={0.5}
                value={sleepHours}
                onChange={(e) => setSleepHours(Number(e.target.value) || 7)}
                className="oneless-input h-9 w-16 px-2 font-mono text-xs tabular-nums"
              />
            </label>
            <div className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
              <span>Quality:</span>
              {([1, 2, 3, 4, 5] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setSleepQuality(q)}
                  className={`h-8 w-8 rounded-lg font-mono text-xs font-medium transition-colors ${
                    sleepQuality === q
                      ? "bg-[var(--accent)] text-white"
                      : "border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="ml-auto h-9 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap hover:bg-[var(--accent-hover)]"
            >
              Save Sleep
            </button>
          </form>
        </SectionSurface>
      </div>

      {/* Medications, Health Appointments & Wellness Journal (Hairline-Divided Lists, Zero Nested Card Borders) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Medications */}
        <SectionSurface className="overflow-hidden">
          <SectionHeader
            title="Medications & Supplements"
            icon={<Pill className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!medName.trim()) return;
              onAddMedication({ name: medName, dosage: medDosage, time: medTime });
              setMedName("");
            }}
            className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-5 py-3"
          >
            <input
              type="text"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              placeholder="Name (e.g., Vitamin D)"
              className="oneless-input h-9 min-w-[115px] flex-1 px-2.5 text-xs"
            />
            <input
              type="text"
              value={medDosage}
              onChange={(e) => setMedDosage(e.target.value)}
              placeholder="Dose"
              className="oneless-input h-9 w-20 px-2 text-xs"
            />
            <input
              type="time"
              value={medTime}
              onChange={(e) => setMedTime(e.target.value)}
              className="oneless-input h-9 px-2 font-mono text-xs"
            />
            <button
              type="submit"
              disabled={!medName.trim()}
              className="h-9 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              Add
            </button>
          </form>

          {wellness.medications.length === 0 ? (
            <div className="px-5 py-6 text-xs text-[var(--text-secondary)]">
              No medication reminders added yet.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {wellness.medications.map((med) => {
                const taken = med.takenDates.includes(todayIso);
                return (
                  <li key={med.id} className="flex items-center justify-between gap-2 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleMedicationDate(med.id, todayIso)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          taken
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent"
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-xs font-medium ${
                            taken ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]"
                          }`}
                        >
                          {med.name}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {med.dosage} · {med.time}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMedication(med.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                      aria-label={`Delete ${med.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionSurface>

        {/* Health Appointments */}
        <SectionSurface className="overflow-hidden">
          <SectionHeader
            title="Health Appointments"
            icon={<Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!apptTitle.trim()) return;
              onAddAppointment({ title: apptTitle, date: apptDate, time: apptTime });
              setApptTitle("");
            }}
            className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-5 py-3"
          >
            <input
              type="text"
              value={apptTitle}
              onChange={(e) => setApptTitle(e.target.value)}
              placeholder="Doctor, dentist, checkup..."
              className="oneless-input h-9 min-w-[130px] flex-1 px-2.5 text-xs"
            />
            <input
              type="date"
              value={apptDate}
              onChange={(e) => setApptDate(e.target.value)}
              className="oneless-input h-9 px-2 font-mono text-xs"
            />
            <input
              type="time"
              value={apptTime}
              onChange={(e) => setApptTime(e.target.value)}
              className="oneless-input h-9 px-2 font-mono text-xs"
            />
            <button
              type="submit"
              disabled={!apptTitle.trim()}
              className="h-9 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              Add
            </button>
          </form>

          {wellness.appointments.length === 0 ? (
            <div className="px-5 py-6 text-xs text-[var(--text-secondary)]">
              No upcoming appointments scheduled.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {wellness.appointments.map((appt) => (
                <li key={appt.id} className="flex items-center justify-between gap-2 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {appt.title}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {appt.date} · {appt.time}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAppointment(appt.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                    aria-label={`Delete appointment ${appt.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionSurface>

        {/* Wellness Journal */}
        <SectionSurface className="flex flex-col overflow-hidden">
          <SectionHeader
            title="Energy & Wellness Journal"
            icon={<HeartPulse className="h-4 w-4 text-rose-600 dark:text-rose-400" />}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!journalNote.trim()) return;
              onAddWellnessJournal({ energy: journalEnergy, mood: journalMood, note: journalNote });
              setJournalNote("");
            }}
            className="space-y-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-5 py-3"
          >
            <div className="flex items-center gap-2">
              <select
                value={journalEnergy}
                onChange={(e) => setJournalEnergy(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="oneless-input h-9 px-2 text-xs"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    Energy {n}/5
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={journalMood}
                onChange={(e) => setJournalMood(e.target.value)}
                placeholder="Feeling (e.g. Calm)"
                className="oneless-input h-9 min-w-0 flex-1 px-2.5 text-xs"
              />
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={journalNote}
                onChange={(e) => setJournalNote(e.target.value)}
                placeholder="Quick note on body, energy, recovery..."
                className="oneless-input h-9 min-w-0 flex-1 px-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={!journalNote.trim()}
                className="h-9 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
              >
                Log
              </button>
            </div>
          </form>

          <ul className="max-h-36 flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {wellness.journal.slice(0, 3).map((j) => (
              <li key={j.id} className="px-5 py-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>
                    {j.date} · {j.mood}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--accent-ink)]">E{j.energy}/5</span>
                </div>
                <p className="mt-0.5 text-[var(--text-primary)]">{j.note}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-[var(--border-hairline)] px-5 py-2 text-[11px] text-[var(--text-muted)]">
            Personal wellness organizer only — not medical advice.
          </p>
        </SectionSurface>
      </div>

      {/* Existing Weekly Habits Section */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {t.habits.heading}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.habits.subheading}</p>
        </div>

        {pausedCount > 0 && (
          <button
            type="button"
            onClick={() => setShowPaused((v) => !v)}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
          >
            {showPaused ? "Hide Paused" : `Show Paused (${pausedCount})`}
          </button>
        )}
      </div>

      {/* Add Habit Bar */}
      <SectionSurface className="p-3.5">
        <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.habits.placeholder}
            className="min-w-[220px] flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value as LifeDomain)}
            aria-label="Habit area"
            className="oneless-input h-9 px-2.5 text-xs"
          >
            {DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span>{t.habits.target}</span>
            <input
              type="number"
              min={1}
              max={7}
              value={targetPerWeek}
              onChange={(e) => setTargetPerWeek(Number(e.target.value) || 5)}
              aria-label="Target days per week"
              className="oneless-input h-9 w-14 px-2 font-mono text-xs tabular-nums"
            />
            <span>{t.habits.perWeek}</span>
          </div>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.habits.addRoutine}</span>
          </button>
        </form>
      </SectionSurface>

      {/* Weekly Habit Matrix */}
      <SectionSurface className="overflow-hidden">
        {visibleHabits.length === 0 ? (
          <EmptyState
            title="No active routines yet."
            description="Add one small anchor routine above to begin tracking this week."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  <th className="px-5 py-3">Routine</th>
                  {week.map((day) => (
                    <th key={day.iso} className="px-2 py-3 text-center">
                      <div className={day.isToday ? "font-semibold text-[var(--accent-ink)]" : ""}>
                        {day.shortDay}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {day.dayNum}
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Weekly</th>
                  <th className="px-5 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {visibleHabits.map((habit) => {
                  const doneThisWeek = habit.completedDates.filter((d) => weekIsoSet.has(d)).length;
                  const metGoal = doneThisWeek >= habit.targetPerWeek;
                  const streak = computeHabitStreak(habit.completedDates);
                  const isEditing = editingId === habit.id;

                  return (
                    <tr
                      key={habit.id}
                      className={`transition-colors hover:bg-[var(--bg-subtle)]/40 ${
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
                              className="oneless-input h-8 min-w-[160px] flex-1 px-2.5 text-xs font-medium"
                            />
                            <select
                              value={editDomain}
                              onChange={(e) => setEditDomain(e.target.value as LifeDomain)}
                              className="oneless-input h-8 px-2 text-xs"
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
                              className="oneless-input h-8 w-12 px-2 font-mono text-xs tabular-nums"
                              title="Target days per week"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="font-medium text-[var(--text-primary)]">{habit.name}</div>
                            <MetaLine
                              className="mt-0.5"
                              items={[
                                habit.domain,
                                streak > 0 && (
                                  <span key="st" className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {streak}d streak
                                  </span>
                                ),
                                !habit.active && "Paused",
                              ]}
                            />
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
                              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                checked
                                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--border-strong)]"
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
                              : "text-[var(--text-secondary)]"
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
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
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
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                              title="Edit routine"
                              aria-label={`Edit ${habit.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleHabitActive(habit.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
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
      </SectionSurface>
    </div>
  );
}
