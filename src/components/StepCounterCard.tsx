import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Footprints, Pause, Pencil, Play, Plus } from "lucide-react";
import { getWeekDates, toIsoDate } from "../data/seed";
import type { StepUnit, WeekStart } from "../types";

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

  // Live accelerometer walk counter state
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
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-violet-400">
            <Footprints className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {activeDayLabel}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ~{distanceValue} {stepUnit} · ~{walkMinutes}m walk · 7d avg{" "}
                <span className="font-mono tabular-nums">{weekAvg.toLocaleString()}</span>
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {activeSteps.toLocaleString()}
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                / {dailyStepGoal.toLocaleString()} goal ({progressPct}%)
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!compact && activeIso !== todayIso && (
            <button
              type="button"
              onClick={() => setSelectedDateIso(todayIso)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Back to Today
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleWalkMode()}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              walkActive
                ? "border-violet-600 bg-violet-50 text-violet-800 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            {walkActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{walkActive ? `Walking (+${sessionSteps.toLocaleString()})` : "Live Walk"}</span>
          </button>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Edit steps or goal"
            title="Edit selected day's steps or daily goal"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-full transition-all duration-300 ${
            progressPct >= 100 ? "bg-emerald-600 dark:bg-emerald-500" : "bg-slate-900 dark:bg-violet-500"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {sensorStatus && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{sensorStatus}</p>
      )}

      {editing && (
        <form
          onSubmit={handleSaveManual}
          className="mt-3.5 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3.5 dark:border-slate-800"
        >
          <div>
            <label
              htmlFor="edit-today-steps"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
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
              className="mt-1 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="edit-step-goal"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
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
              className="mt-1 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </form>
      )}

      {/* Quick Log Buttons */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[500, 1000, 2500].map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onAddSteps(amount, activeIso)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-[11px] font-medium tabular-nums text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3 w-3" />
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
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>This Week&apos;s Movement (click any day to log or edit)</span>
            <span className="font-mono tabular-nums">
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
                  className={`flex flex-col items-center gap-1.5 rounded-lg p-1 transition-colors ${
                    isSelected
                      ? "bg-slate-100 ring-1 ring-slate-300 dark:bg-slate-800/80 dark:ring-violet-500/60"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                  title={`${day.shortDay}: ${day.steps.toLocaleString()} steps (click to edit)`}
                >
                  <div className="flex h-16 w-full items-end justify-center rounded-md bg-slate-50 px-1.5 pb-1 dark:bg-slate-950">
                    <div
                      className={`w-full rounded-sm transition-all duration-300 ${
                        met
                          ? "bg-emerald-600 dark:bg-emerald-500"
                          : day.isToday
                            ? "bg-violet-600 dark:bg-violet-500"
                            : "bg-slate-300 dark:bg-slate-700"
                      }`}
                      style={{ height: `${day.steps > 0 ? barHeight : 3}px` }}
                    />
                  </div>
                  <div className="text-center">
                    <div
                      className={`text-[11px] font-medium ${
                        day.isToday
                          ? "text-violet-600 dark:text-violet-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {day.shortDay}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-slate-400">
                      {day.steps > 0 ? `${(day.steps / 1000).toFixed(1)}k` : "—"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
