
import type {
  AutomationRule,
  ThemeMode,
  VoicePreferences,
  WeekStart,
  WellnessData,
  WorkspaceData,
} from "../types";

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getWeekDates(
  referenceDate = new Date(),
  weekStart: WeekStart = "monday"
): Array<{ iso: string; shortDay: string; dayNum: string; isToday: boolean }> {
  const todayIso = toIsoDate(referenceDate);
  const dayOfWeek = referenceDate.getDay();
  const offset =
    weekStart === "sunday" ? -dayOfWeek : dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const startDay = new Date(referenceDate);
  startDay.setDate(referenceDate.getDate() + offset);

  const labels =
    weekStart === "sunday"
      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return labels.map((shortDay, index) => {
    const d = new Date(startDay);
    d.setDate(startDay.getDate() + index);
    const iso = toIsoDate(d);
    return {
      iso,
      shortDay,
      dayNum: String(d.getDate()),
      isToday: iso === todayIso,
    };
  });
}

function offsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return toIsoDate(d);
}

export function computeHabitStreak(
  completedDates: string[],
  referenceDate = new Date()
): number {
  if (!completedDates || completedDates.length === 0) return 0;

  const completedSet = new Set(completedDates);
  const cursor = new Date(referenceDate);
  const todayIso = toIsoDate(cursor);

  if (!completedSet.has(todayIso)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;

  while (completedSet.has(toIsoDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function createSeedWorkspace(): WorkspaceData {
  const week = getWeekDates();
  const todayIso = toIsoDate(new Date());
  const pastDaysThisWeek = week
    .filter((d) => d.iso <= todayIso)
    .map((d) => d.iso);

  const detectedTimezone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  const stepLogs: Record<string, number> = {};
  const sampleStepCounts = [7420, 9180, 6350, 8640, 10210, 5890, 4200];

  week.forEach((day, idx) => {
    if (day.iso < todayIso) {
      stepLogs[day.iso] = sampleStepCounts[idx % sampleStepCounts.length];
    } else if (day.iso === todayIso) {
      stepLogs[day.iso] = 3450;
    }
  });

  return {
    userName: "Personal",
    dailyFocusLimit: 3,
    dailyIntention:
      "Finish the highest-leverage work before 2:00 PM and keep the evening unscheduled.",
    theme: "light",
    weekStart: "monday",
    timezone: detectedTimezone,
    notificationsEnabled: true,
    quietHoursStart: "21:30",
    quietHoursEnd: "07:30",
    focusSoundEnabled: true,
    stepUnit: "km",
    dailyStepGoal: 8000,
    stepLogs,
    focusMinutesToday: { [todayIso]: 45 },
    householdMembers: ["Me", "Household"],
    reflections: [
      {
        id: "ref-1",
        date: offsetDateIso(-1),
        mood: "Calm",
        win: "Cancelled unused cloud backup tier and finished deep work before lunch.",
        letGo: "Dropped the portfolio redesign perfectionism.",
        note: "Keeping the evening screen-free made sleep noticeably better.",
      },
    ],
    notes: [
      {
        id: "n-1",
        title: "Weekly Simplification Checklist",
        content:
          "1. Archive anything untouched for 30 days.\n2. Keep daily focus capped at 3 items.\n3. Cancel at least one unused recurring expense each quarter.",
        domain: "Personal",
        scope: "personal",
        pinned: true,
        updatedAt: todayIso,
      },
      {
        id: "n-2",
        title: "Q4 Budget Key Points",
        content:
          "Software tooling consolidation saves ~$140/month. Hold hiring expansion until January review.",
        domain: "Work",
        scope: "personal",
        pinned: false,
        updatedAt: offsetDateIso(-1),
      },
      {
        id: "n-3",
        title: "3 Simple Weeknight Dinners",
        content:
          "- Roasted salmon + greens + rice\n- White bean & tomato skillet with sourdough\n- Ginger chicken stir-fry with broccoli",
        domain: "Home",
        scope: "household",
        pinned: false,
        updatedAt: offsetDateIso(-2),
      },
    ],
    tasks: [
      {
        id: "t-focus-1",
        title: "Finalize Q4 budget review and send summary",
        notes: "Keep the memo under one page with three decision points.",
        domain: "Work",
        status: "focus",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 60,
        dueDate: todayIso,
        createdAt: offsetDateIso(-2),
      },
      {
        id: "t-focus-2",
        title: "45-minute strength & mobility session",
        notes: "No phone in the gym; focus on posterior chain.",
        domain: "Health",
        status: "focus",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 45,
        dueDate: todayIso,
        createdAt: offsetDateIso(-1),
      },
      {
        id: "t-focus-3",
        title: "Clear kitchen pantry & plan 3 simple dinners",
        domain: "Home",
        status: "focus",
        scope: "household",
        assignee: "Household",
        estimateMinutes: 30,
        dueDate: todayIso,
        createdAt: offsetDateIso(-1),
      },
      {
        id: "t-inbox-1",
        title: "Compare annual car insurance renewal quote",
        notes: "Current policy renews on the 18th.",
        domain: "Finance",
        status: "inbox",
        scope: "household",
        assignee: "Household",
        estimateMinutes: 25,
        createdAt: offsetDateIso(-3),
      },
      {
        id: "t-inbox-2",
        title: "Book dentist checkup for next month",
        domain: "Health",
        status: "inbox",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 10,
        createdAt: offsetDateIso(-2),
      },
      {
        id: "t-inbox-3",
        title: "Sort and archive tax receipts folder",
        domain: "Finance",
        status: "inbox",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 35,
        createdAt: offsetDateIso(-4),
      },
      {
        id: "t-sched-1",
        title: "Call mom for Sunday catch-up",
        domain: "Personal",
        status: "scheduled",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 30,
        dueDate: offsetDateIso(2),
        createdAt: offsetDateIso(-1),
      },
      {
        id: "t-done-1",
        title: "Cancel unused cloud backup storage tier",
        domain: "Finance",
        status: "completed",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 15,
        createdAt: offsetDateIso(-3),
        completedAt: offsetDateIso(-1),
      },
      {
        id: "t-drop-1",
        title: "Redesign personal portfolio archive page",
        notes: "Intentionally dropped — unnecessary perfectionism right now.",
        domain: "Work",
        status: "dropped",
        scope: "personal",
        assignee: "Me",
        estimateMinutes: 180,
        createdAt: offsetDateIso(-5),
      },
    ],
    habits: [
      {
        id: "h-1",
        name: "Morning walk without headphones",
        domain: "Health",
        targetPerWeek: 5,
        completedDates: pastDaysThisWeek.slice(
          0,
          Math.max(1, pastDaysThisWeek.length - 1)
        ),
        active: true,
        createdAt: offsetDateIso(-21),
      },
      {
        id: "h-2",
        name: "Zero screens after 9:30 PM",
        domain: "Personal",
        targetPerWeek: 6,
        completedDates: pastDaysThisWeek.slice(0, 2),
        active: true,
        createdAt: offsetDateIso(-14),
      },
      {
        id: "h-3",
        name: "10-minute evening kitchen reset",
        domain: "Home",
        targetPerWeek: 7,
        completedDates: pastDaysThisWeek,
        active: true,
        createdAt: offsetDateIso(-30),
      },
      {
        id: "h-4",
        name: "Read 20 pages of non-screen book",
        domain: "Personal",
        targetPerWeek: 4,
        completedDates: pastDaysThisWeek.slice(0, 1),
        active: true,
        createdAt: offsetDateIso(-10),
      },
    ],
    subscriptions: [
      {
        id: "s-1",
        name: "Cloud Storage 2TB",
        amount: 9.99,
        cadence: "monthly",
        nextBillingDate: offsetDateIso(9),
        domain: "Work",
        status: "active",
        scope: "personal",
      },
      {
        id: "s-2",
        name: "Streaming Bundle Plus",
        amount: 19.99,
        cadence: "monthly",
        nextBillingDate: offsetDateIso(4),
        domain: "Personal",
        status: "review",
        scope: "household",
        notes: "Watched once in the last 45 days.",
      },
      {
        id: "s-3",
        name: "Neighborhood Climbing Gym",
        amount: 78.0,
        cadence: "monthly",
        nextBillingDate: offsetDateIso(14),
        domain: "Health",
        status: "active",
        scope: "personal",
      },
      {
        id: "s-4",
        name: "Design Tool Pro Seat",
        amount: 144.0,
        cadence: "yearly",
        nextBillingDate: offsetDateIso(42),
        domain: "Work",
        status: "review",
        scope: "personal",
        notes: "Check if free tier covers occasional exports.",
      },
      {
        id: "s-5",
        name: "Magazine Digital Pass",
        amount: 6.0,
        cadence: "monthly",
        nextBillingDate: offsetDateIso(19),
        domain: "Personal",
        status: "cancelled",
        scope: "personal",
      },
    ],
    blocks: [
      {
        id: "b-1",
        title: "Deep Work: Q4 Budget Review",
        startTime: "09:00",
        endTime: "10:30",
        domain: "Work",
        date: todayIso,
      },
      {
        id: "b-2",
        title: "Strength & Mobility",
        startTime: "12:30",
        endTime: "13:15",
        domain: "Health",
        date: todayIso,
      },
      {
        id: "b-3",
        title: "Unscheduled Margin",
        startTime: "17:00",
        endTime: "19:00",
        domain: "Personal",
        date: todayIso,
      },
    ],
  };
}

export function createEmptyWorkspace(theme: ThemeMode = "light"): WorkspaceData {
  const detectedTimezone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  return {
    userName: "Personal",
    dailyFocusLimit: 3,
    dailyIntention: "",
    theme,
    weekStart: "monday",
    timezone: detectedTimezone,
    notificationsEnabled: true,
    quietHoursStart: "21:30",
    quietHoursEnd: "07:30",
    focusSoundEnabled: true,
    stepUnit: "km",
    dailyStepGoal: 8000,
    stepLogs: {},
    focusMinutesToday: {},
    householdMembers: ["Me", "Household"],
    reflections: [],
    tasks: [],
    notes: [],
    habits: [],
    subscriptions: [],
    blocks: [],
  };
}

// Default wellness data
export function createDefaultWellness(): WellnessData {
  return {
    hydrationGoalMl: 2250,
    hydrationLogs: {},
    sleepLogs: {},
    medications: [],
    appointments: [],
    journal: [],
  };
}

// Default voice assistant preferences
export function createDefaultVoicePreferences(): VoicePreferences {
  return {
    voiceName: "Kore",
    speechRate: 1,
    autoSpeak: false,
    useCloudTts: false,
  };
}

// Default automation rules (disabled until the user enables them)
export function createDefaultAutomations(): AutomationRule[] {
  return [
    {
      id: "morning-focus-check",
      name: "Morning Focus Check",
      description: "Review priorities and daily focus limits.",
      trigger: "morning",
      actionType: "focus_cap_guard",
      enabled: false,
      requiresApproval: true,
    },
    {
      id: "hydration-check",
      name: "Hydration Check",
      description: "Review your hydration log during the day.",
      trigger: "midday",
      actionType: "hydration_check",
      enabled: false,
      requiresApproval: true,
    },
    {
      id: "bill-renewal-scan",
      name: "Bill Renewal Scan",
      description: "Review upcoming subscription renewals.",
      trigger: "weekly",
      actionType: "bill_renewal_scan",
      enabled: false,
      requiresApproval: true,
    },
    {
      id: "evening-reflection",
      name: "Evening Reflection",
      description: "Review the day and prepare a reflection.",
      trigger: "evening",
      actionType: "evening_reflection",
      enabled: false,
      requiresApproval: true,
    },
    {
      id: "weekly-reset",
      name: "Weekly Reset",
      description: "Review tasks and prepare for the coming week.",
      trigger: "weekly",
      actionType: "weekly_reset",
      enabled: false,
      requiresApproval: true,
    },
  ];
}

