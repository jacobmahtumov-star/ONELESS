import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Footprints, Pause, Pencil, Play, Plus } from "lucide-react";
import { getWeekDates, toIsoDate } from "../data/seed";
import type { StepUnit, WeekStart } from "../types";
import { MetaLine, SectionSurface } from "./ui/OnelessPrimitives";

interface StepCounterCardProps {
  todaySteps: number;
  dailyStepGoal: number;
  stepLogs: Record<string, number>;
  weekStart: WeekStart;
  stepUnit?: StepUnit;
  onAddSteps: (delta: number, dateIso?: string) => void;
  onSetStepsForDate: (steps: number, dateIso?: string) => void;
  onSetDailyStepGoal: (goal: number) => void;
  compact?: boolean;
}

export function StepCounterCard({
  todaySteps,
  dailyStepGoal,
  stepLogs,
  weekStart,
  stepUnit = "km",
  onAddSteps,
  onSetStepsForDate,
  onSetDailyStepGoal,
  compact = false,
}: StepCounterCardProps) {
  const todayIso = toIsoDate(new Date());
  const week = useMemo(() => getWeekDates(new Date(), weekStart), [weekStart]);

  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [editing, setEditing] = useState(false);

  const activeIso = compact ? todayIso : selectedDateIso;
  const activeSteps = activeIso === todayIso ? todaySteps : stepLogs[activeIso] ?? 0;

  const [draftSteps, setDraftSteps] = useState(String(activeSteps));
  const [draftGoal, setDraftGoal] = useState(String(dailyStepGoal));

  const [walkActive, setWalkActive] = useState(false);
  const [sessionSteps, setSessionSteps] = useState(0);
  const [sensorStatus, setSensorStatus] = useState<string | null>(null);

  const lastStepTimeRef = useRef<number>(0);
  const emaBaselineRef = useRef<number | null>(null);
  const gotSensorEventRef = useRef<boolean>(false);
  const onAddStepsRef = useRef(onAddSteps);
  onAddStepsRef.current = onAddSteps;

  useEffect(() => {
    if (!editing) {
      setDraftSteps(String(activeSteps));
      setDraftGoal(String(dailyStepGoal));
    }
  }, [activeSteps, dailyStepGoal, editing]);

  useEffect(() => {
    if (!walkActive) return;

    gotSensorEventRef.current = false;
    emaBaselineRef.current = null;

    const handleMotion = (event: DeviceMotionEvent) => {
      const accel = event.accelerationIncludingGravity ?? event.acceleration;
      if (!accel) return;
      const x = accel.x ?? 0;
      const y = accel.y ?? 0;
      const z = accel.z ?? 0;
      if (x === 0 && y === 0 && z === 0) return;

      gotSensorEventRef.current = true;
      setSensorStatus("Listening to device motion sensor...");

      const magnitude = Math.sqrt(x * x + y * y + z * z);
      if (emaBaselineRef.current === null) {
        emaBaselineRef.current = magnitude;
        return;
      }

      emaBaselineRef.current = emaBaselineRef.current * 0.85 + magnitude * 0.15;
      const delta = magnitude - emaBaselineRef.current;
      const now = Date.now();

      if (delta > 2.1 && now - lastStepTimeRef.current > 320) {
        lastStepTimeRef.current = now;
        setSessionSteps((s) => s + 1);
        onAddStepsRef.current(1, todayIso);
      }
    };

    window.addEventListener("devicemotion", handleMotion);

    const checkTimer = window.setTimeout(() => {
      if (!gotSensorEventRef.current) {
        setSensorStatus(
          "No motion sensor signal detected on this browser — use the quick-log buttons or open ONELESS on a mobile device to count live footsteps."
        );
      }
    }, 3200);

    return () => {
      window.removeEventListener("devicemotion", handleMotion);
      window.clearTimeout(checkTimer);
    };
  }, [walkActive, todayIso]);

  const toggleWalkMode = async () => {
    if (walkActive) {
      setWalkActive(false);
      setSensorStatus(null);
      return;
    }

    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setSensorStatus(
        "Device motion sensors are unavailable in this browser. Use the quick-log buttons to record your walk."
      );
      return;
    }

    try {
      const dm = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (typeof dm.requestPermission === "function") {
        const permission = await dm.requestPermission();
        if (permission !== "granted") {
          setSensorStatus(
            "Motion permission was declined. Enable motion access in browser settings or log steps manually."
          );
          return;
        }
      }
      setSessionSteps(0);
      setSensorStatus("Starting live walk counter...");
      setWalkActive(true);
    } catch {
      setSensorStatus("Could not access motion sensor. Use the quick-log buttons instead.");
    }
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSteps = Number(draftSteps);
    const parsedGoal = Number(draftGoal);
    if (Number.isFinite(parsedSteps) && parsedSteps >= 0) {
      onSetStepsForDate(parsedSteps, activeIso);
    }
    if (Number.isFinite(parsedGoal) && parsedGoal >= 1000) {
      onSetDailyStepGoal(parsedGoal);
    }
    setEditing(false);
  };

  const progressPct = Math.min(100, Math.round((activeSteps / Math.max(1, dailyStepGoal)) * 100));
  const distanceValue =
    stepUnit === "mi"
      ? (activeSteps * 0.000472).toFixed(1)
      : (activeSteps * 0.00076).toFixed(1);
  const walkMinutes = Math.round(activeSteps / 100);

  const weekCounts = week.map((d) => ({
    ...d,
    steps: stepLogs[d.iso] ?? 0,
  }));
  const daysWithLogs = weekCounts.filter((d) => d.steps > 0);
  const weekAvg =
    daysWithLogs.length > 0
      ? Math.round(daysWithLogs.reduce((sum, d) => sum + d.steps, 0) / daysWithLogs.length)
      : 0;
  const maxWeekSteps = Math.max(dailyStepGoal, ...weekCounts.map((d) => d.steps));
  const activeDayLabel =
    activeIso === todayIso
      ? "Daily Steps"
      : `Steps · ${week.find((w) => w.iso === activeIso)?.shortDay ?? activeIso}`;

  return (
    <SectionSurface className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--accent-ink)]">
            <Footprints className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--text-primary)] sm:text-[15px]">
              {activeDayLabel}
            </h2>
            <MetaLine
              className="mt-0.5"
              items={[
                `~${distanceValue} ${stepUnit}`,
                `~${walkMinutes}m walk`,
                <>
                  7d avg{" "}
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {weekAvg.toLocaleString()}
                  </span>
                </>,
              ]}
            />
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                {activeSteps.toLocaleString()}
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                / {dailyStepGoal.toLocaleString()} goal ({progressPct}%)
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!compact && activeIso !== todayIso && (
            <button
              type="button"
              onClick={() => setSelectedDateIso(todayIso)}
              className="inline-flex h-9 items-center rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              Back to Today
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleWalkMode()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              walkActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            {walkActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{walkActive ? `Walking (+${sessionSteps.toLocaleString()})` : "Live Walk"}</span>
          </button>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            aria-label="Edit steps or goal"
            title="Edit selected day's steps or daily goal"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            progressPct >= 100
              ? "bg-emerald-600 dark:bg-emerald-500"
              : "bg-[var(--accent)]"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {sensorStatus && (
        <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">{sensorStatus}</p>
      )}

      {editing && (
        <form
          onSubmit={handleSaveManual}
          className="mt-4 flex flex-wrap items-end gap-3 border-t border-[var(--border-hairline)] pt-4"
        >
          <div>
            <label
              htmlFor="edit-today-steps"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {activeIso === todayIso ? "Today's Steps" : `Steps (${activeIso})`}
            </label>
            <input
              id="edit-today-steps"
              type="number"
              min={0}
              max={100000}
              value={draftSteps}
              onChange={(e) => setDraftSteps(e.target.value)}
              className="oneless-input mt-1 h-9 w-28 px-2.5 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="edit-step-goal"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Daily Goal
            </label>
            <input
              id="edit-step-goal"
              type="number"
              min={1000}
              max={50000}
              step={500}
              value={draftGoal}
              onChange={(e) => setDraftGoal(e.target.value)}
              className="oneless-input mt-1 h-9 w-28 px-2.5 font-mono text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </form>
      )}

      {/* Quick Log Buttons */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[500, 1000, 2500].map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onAddSteps(amount, activeIso)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
            >
              <Plus className="h-3 w-3 text-[var(--accent-ink)]" />
              <span>{amount.toLocaleString()}</span>
            </button>
          ))}
        </div>

        {progressPct >= 100 && (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Daily step goal reached
          </span>
        )}
      </div>

      {/* Full interactive 7-day breakdown in non-compact mode */}
      {!compact && (
        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>This Week&apos;s Movement (click any day to log or edit)</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              Total {weekCounts.reduce((sum, d) => sum + d.steps, 0).toLocaleString()} steps
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {weekCounts.map((day) => {
              const barHeight = Math.max(4, Math.round((day.steps / Math.max(1, maxWeekSteps)) * 56));
              const met = day.steps >= dailyStepGoal;
              const isSelected = day.iso === activeIso;
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => setSelectedDateIso(day.iso)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl p-1.5 transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                      : "hover:bg-[var(--bg-subtle)]"
                  }`}
                  title={`${day.shortDay}: ${day.steps.toLocaleString()} steps (click to edit)`}
                >
                  <div className="flex h-16 w-full items-end justify-center rounded-lg bg-[var(--bg-subtle)] px-1.5 pb-1">
                    <div
                      className={`w-full rounded-sm transition-all duration-300 ${
                        met
                          ? "bg-emerald-600 dark:bg-emerald-500"
                          : day.isToday
                            ? "bg-[var(--accent)]"
                            : "bg-[var(--border-strong)]"
                      }`}
                      style={{ height: `${day.steps > 0 ? barHeight : 3}px` }}
                    />
                  </div>
                  <div className="text-center">
                    <div
                      className={`text-[11px] font-medium ${
                        day.isToday ? "text-[var(--accent-ink)]" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {day.shortDay}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {day.steps > 0 ? `${(day.steps / 1000).toFixed(1)}k` : "—"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </SectionSurface>
  );
}
