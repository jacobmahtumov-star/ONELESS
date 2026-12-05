import { getWeekDates, toIsoDate } from "../data/seed";
import type { ActiveView, WorkspaceData } from "../types";

export interface ClarityAxis {
  id: string;
  label: string;
  score: number;
  detail: string;
  targetView: ActiveView;
}

export interface ClarityScoreReport {
  overall: number;
  grade: "Serene" | "Aligned" | "Steady" | "Crowded";
  summary: string;
  axes: ClarityAxis[];
}

export function computeClarityScore(data: WorkspaceData): ClarityScoreReport {
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), data.weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));

  // 1. Focus Discipline (0..100)
  const focusTasks = data.tasks.filter((t) => t.status === "focus");
  const completedToday = data.tasks.filter(
    (t) => t.status === "completed" && t.completedAt === todayIso
  ).length;
  const overCap = Math.max(0, focusTasks.length - data.dailyFocusLimit);
  const focusScore =
    focusTasks.length === 0 && completedToday === 0
      ? 68
      : Math.max(20, Math.min(100, 88 - overCap * 22 + Math.min(12, completedToday * 6)));

  // 2. Day Margin (0..100)
  const todayBlocks = data.blocks.filter((b) => b.date === todayIso);
  const blockedMins = todayBlocks.reduce((acc, b) => {
    const [sh, sm] = b.startTime.split(":").map(Number);
    const [eh, em] = b.endTime.split(":").map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(eh)) return acc;
    return acc + Math.max(0, eh * 60 + (em || 0) - (sh * 60 + (sm || 0)));
  }, 0);
  const openHours = Math.max(0, (960 - blockedMins) / 60);
  const marginScore =
    openHours >= 10
      ? 95
      : openHours >= 7
        ? 85
        : openHours >= 4
          ? 70
          : Math.max(30, Math.round(openHours * 12));

  // 3. Movement & Wellness (0..100): blends steps, hydration, and sleep if logged
  const stepsToday = data.stepLogs[todayIso] ?? 0;
  const stepRatio = data.dailyStepGoal > 0 ? Math.min(1.15, stepsToday / data.dailyStepGoal) : 0;
  const hydrationMl = data.wellness?.hydrationLogs?.[todayIso] ?? 0;
  const hydrationGoal = data.wellness?.hydrationGoalMl ?? 2250;
  const hydrationRatio = hydrationGoal > 0 ? Math.min(1.1, hydrationMl / hydrationGoal) : 0;
  const todaySleep = data.wellness?.sleepLogs?.[todayIso];
  const sleepBonus = todaySleep ? (todaySleep.hours >= 7 ? 100 : Math.round((todaySleep.hours / 7) * 100)) : null;

  const wellnessComponents = [Math.round(stepRatio * 100)];
  if (hydrationMl > 0) wellnessComponents.push(Math.round(hydrationRatio * 100));
  if (sleepBonus !== null) wellnessComponents.push(sleepBonus);
  const movementScore = Math.max(
    25,
    Math.min(100, Math.round(wellnessComponents.reduce((a, b) => a + b, 0) / wellnessComponents.length))
  );

  // 4. Routine Rhythm (0..100)
  const activeHabits = data.habits.filter((h) => h.active);
  const habitDone = activeHabits.reduce(
    (sum, h) => sum + h.completedDates.filter((d) => weekIsoSet.has(d)).length,
    0
  );
  const habitTarget = activeHabits.reduce((sum, h) => sum + h.targetPerWeek, 0);
  const routineScore =
    habitTarget > 0 ? Math.max(30, Math.min(100, Math.round((habitDone / habitTarget) * 100))) : 75;

  // 5. Overhead Lean (0..100)
  const activeSubs = data.subscriptions.filter((s) => s.status === "active").length;
  const reviewSubs = data.subscriptions.filter((s) => s.status === "review").length;
  const cancelledSubs = data.subscriptions.filter((s) => s.status === "cancelled").length;
  const overheadScore = Math.max(
    35,
    Math.min(100, 92 - reviewSubs * 14 - Math.max(0, activeSubs - 6) * 6 + Math.min(12, cancelledSubs * 4))
  );

  const axes: ClarityAxis[] = [
    {
      id: "focus",
      label: "Focus Cap",
      score: focusScore,
      detail: `${focusTasks.length}/${data.dailyFocusLimit} slots · ${completedToday} done`,
      targetView: "tasks",
    },
    {
      id: "margin",
      label: "Day Margin",
      score: marginScore,
      detail: `${openHours.toFixed(1)}h open margin`,
      targetView: "today",
    },
    {
      id: "movement",
      label: "Wellness",
      score: movementScore,
      detail: `${stepsToday.toLocaleString()} steps · ${hydrationMl} ml`,
      targetView: "habits",
    },
    {
      id: "routines",
      label: "Routines",
      score: routineScore,
      detail: `${habitDone}/${habitTarget || 0} this week`,
      targetView: "habits",
    },
    {
      id: "overhead",
      label: "Lean Bills",
      score: overheadScore,
      detail: reviewSubs > 0 ? `${reviewSubs} flagged to trim` : `${activeSubs} active`,
      targetView: "subscriptions",
    },
  ];

  const overall = Math.round(axes.reduce((s, a) => s + a.score, 0) / axes.length);
  const grade: ClarityScoreReport["grade"] =
    overall >= 85 ? "Serene" : overall >= 72 ? "Aligned" : overall >= 55 ? "Steady" : "Crowded";

  const lowest = [...axes].sort((a, b) => a.score - b.score)[0];
  const summary =
    overall >= 85
      ? "Balanced load with healthy focus boundaries and open margin."
      : `Strongest opportunity for calm: focus on ${lowest.label.toLowerCase()} (${lowest.detail}).`;

  return { overall, grade, summary, axes };
}
