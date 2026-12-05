import { useCallback, useEffect, useState } from "react";
import {
  createDefaultAutomations,
  createDefaultVoicePreferences,
  createDefaultWellness,
  createEmptyWorkspace,
  createSeedWorkspace,
  toIsoDate,
} from "../data/seed";
import { detectPreferredLanguage, LANGUAGE_OPTIONS } from "../lib/i18n";
import type {
  AppLanguage,
  AutomationRule,
  BillingCadence,
  DailyReflection,
  FlashcardItem,
  HabitItem,
  ItemScope,
  LifeDomain,
  LifeMilestone,
  MemoryNote,
  NoteItem,
  ProjectItem,
  ReflectionMood,
  SavingsGoal,
  SleepLogEntry,
  StepUnit,
  SubscriptionItem,
  SubscriptionStatus,
  TaskItem,
  TaskStatus,
  TextScale,
  ThemeMode,
  TimeBlock,
  VoicePreferences,
  WeekStart,
  WorkspaceData,
} from "../types";

const STORAGE_KEY = "oneless.workspace.v1";
const VALID_LANGS = new Set(LANGUAGE_OPTIONS.map((o) => o.code));

function normalizeWorkspace(parsed: Partial<WorkspaceData>, fallback?: WorkspaceData): WorkspaceData {
  const base = fallback ?? createSeedWorkspace();
  const parsedLang =
    parsed.language && VALID_LANGS.has(parsed.language)
      ? parsed.language
      : base.language ?? "en-GB";

  return {
    userName: typeof parsed.userName === "string" ? parsed.userName : base.userName,
    language: parsedLang,
    onboardingCompleted:
      typeof parsed.onboardingCompleted === "boolean"
        ? parsed.onboardingCompleted
        : base.onboardingCompleted ?? true,
    proactiveIntelligenceEnabled:
      typeof parsed.proactiveIntelligenceEnabled === "boolean"
        ? parsed.proactiveIntelligenceEnabled
        : base.proactiveIntelligenceEnabled ?? true,
    textScale:
      parsed.textScale === "large" || parsed.textScale === "xl" || parsed.textScale === "normal"
        ? parsed.textScale
        : base.textScale ?? "normal",
    highContrast:
      typeof parsed.highContrast === "boolean"
        ? parsed.highContrast
        : base.highContrast ?? false,
    simplifiedMode:
      typeof parsed.simplifiedMode === "boolean"
        ? parsed.simplifiedMode
        : base.simplifiedMode ?? false,
    dailyFocusLimit:
      typeof parsed.dailyFocusLimit === "number" && parsed.dailyFocusLimit >= 1 && parsed.dailyFocusLimit <= 5
        ? parsed.dailyFocusLimit
        : base.dailyFocusLimit,
    dailyIntention: typeof parsed.dailyIntention === "string" ? parsed.dailyIntention : base.dailyIntention,
    theme:
      parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
        ? parsed.theme
        : base.theme,
    weekStart:
      parsed.weekStart === "sunday" ? "sunday" : parsed.weekStart === "monday" ? "monday" : base.weekStart,
    timezone:
      typeof parsed.timezone === "string" && parsed.timezone ? parsed.timezone : base.timezone,
    notificationsEnabled:
      typeof parsed.notificationsEnabled === "boolean"
        ? parsed.notificationsEnabled
        : base.notificationsEnabled,
    quietHoursStart:
      typeof parsed.quietHoursStart === "string" ? parsed.quietHoursStart : base.quietHoursStart,
    quietHoursEnd:
      typeof parsed.quietHoursEnd === "string" ? parsed.quietHoursEnd : base.quietHoursEnd,
    focusSoundEnabled:
      typeof parsed.focusSoundEnabled === "boolean"
        ? parsed.focusSoundEnabled
        : base.focusSoundEnabled,
    stepUnit: parsed.stepUnit === "mi" ? "mi" : parsed.stepUnit === "km" ? "km" : base.stepUnit,
    dailyStepGoal:
      typeof parsed.dailyStepGoal === "number" && parsed.dailyStepGoal >= 1000
        ? parsed.dailyStepGoal
        : base.dailyStepGoal,
    stepLogs:
      parsed.stepLogs && typeof parsed.stepLogs === "object" && !Array.isArray(parsed.stepLogs)
        ? (parsed.stepLogs as Record<string, number>)
        : base.stepLogs,
    focusMinutesToday:
      parsed.focusMinutesToday &&
      typeof parsed.focusMinutesToday === "object" &&
      !Array.isArray(parsed.focusMinutesToday)
        ? (parsed.focusMinutesToday as Record<string, number>)
        : base.focusMinutesToday,
    householdMembers:
      Array.isArray(parsed.householdMembers) && parsed.householdMembers.length > 0
        ? parsed.householdMembers
        : base.householdMembers,
    reflections: Array.isArray(parsed.reflections) ? parsed.reflections : base.reflections,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : base.tasks,
    projects: Array.isArray(parsed.projects) ? parsed.projects : base.projects ?? [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : base.notes,
    habits: Array.isArray(parsed.habits) ? parsed.habits : base.habits,
    subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : base.subscriptions,
    monthlyBudgetLimit:
      typeof parsed.monthlyBudgetLimit === "number" && parsed.monthlyBudgetLimit >= 0
        ? parsed.monthlyBudgetLimit
        : base.monthlyBudgetLimit ?? 0,
    savingsGoals: Array.isArray(parsed.savingsGoals)
      ? parsed.savingsGoals
      : base.savingsGoals ?? [],
    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : base.flashcards ?? [],
    blocks: Array.isArray(parsed.blocks) ? parsed.blocks : base.blocks,
    wellness:
      parsed.wellness && typeof parsed.wellness === "object"
        ? {
            hydrationGoalMl:
              typeof parsed.wellness.hydrationGoalMl === "number"
                ? parsed.wellness.hydrationGoalMl
                : 2250,
            hydrationLogs:
              parsed.wellness.hydrationLogs && typeof parsed.wellness.hydrationLogs === "object"
                ? parsed.wellness.hydrationLogs
                : {},
            sleepLogs:
              parsed.wellness.sleepLogs && typeof parsed.wellness.sleepLogs === "object"
                ? parsed.wellness.sleepLogs
                : {},
            medications: Array.isArray(parsed.wellness.medications)
              ? parsed.wellness.medications
              : [],
            appointments: Array.isArray(parsed.wellness.appointments)
              ? parsed.wellness.appointments
              : [],
            journal: Array.isArray(parsed.wellness.journal) ? parsed.wellness.journal : [],
          }
        : base.wellness ?? createDefaultWellness(),
    automations: Array.isArray(parsed.automations)
      ? parsed.automations
      : base.automations ?? createDefaultAutomations(),
    memoryNotes: Array.isArray(parsed.memoryNotes) ? parsed.memoryNotes : base.memoryNotes ?? [],
    milestones: Array.isArray(parsed.milestones) ? parsed.milestones : base.milestones ?? [],
    voicePreferences:
      parsed.voicePreferences && typeof parsed.voicePreferences === "object"
        ? {
            voiceName: parsed.voicePreferences.voiceName ?? "Kore",
            speechRate:
              typeof parsed.voicePreferences.speechRate === "number"
                ? parsed.voicePreferences.speechRate
                : 1.0,
            autoSpeak: Boolean(parsed.voicePreferences.autoSpeak),
            useCloudTts:
              typeof parsed.voicePreferences.useCloudTts === "boolean"
                ? parsed.voicePreferences.useCloudTts
                : true,
          }
        : base.voicePreferences ?? createDefaultVoicePreferences(),
  };
}

function loadInitialWorkspace(): WorkspaceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      seed.language = detectPreferredLanguage();
      seed.onboardingCompleted = false;
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
      return createSeedWorkspace();
    }
    return normalizeWorkspace(parsed);
  } catch {
    return createSeedWorkspace();
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function useOnelessStore() {
  const [data, setData] = useState<WorkspaceData>(loadInitialWorkspace);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }, [data]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      if (isDark) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    };

    if (data.theme === "system" && typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      apply(mq.matches);
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }

    apply(data.theme === "dark");
    return undefined;
  }, [data.theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("a11y-text-lg", "a11y-text-xl");
    if (data.textScale === "large") root.classList.add("a11y-text-lg");
    else if (data.textScale === "xl") root.classList.add("a11y-text-xl");

    if (data.highContrast) root.classList.add("a11y-contrast");
    else root.classList.remove("a11y-contrast");
  }, [data.textScale, data.highContrast]);

  const setTheme = useCallback((theme: ThemeMode) => {
    setData((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setData((prev) => {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      const currentlyDark = prev.theme === "dark" || (prev.theme === "system" && prefersDark);
      return { ...prev, theme: currentlyDark ? "light" : "dark" };
    });
  }, []);

  const setWeekStart = useCallback((weekStart: WeekStart) => {
    setData((prev) => ({ ...prev, weekStart }));
  }, []);

  const setTimezone = useCallback((timezone: string) => {
    setData((prev) => ({ ...prev, timezone }));
  }, []);

  const setDailyIntention = useCallback((dailyIntention: string) => {
    setData((prev) => ({ ...prev, dailyIntention }));
  }, []);

  const setUserName = useCallback((userName: string) => {
    setData((prev) => ({ ...prev, userName }));
  }, []);

  const setLanguage = useCallback((language: AppLanguage) => {
    setData((prev) => ({ ...prev, language }));
  }, []);

  const setOnboardingCompleted = useCallback((onboardingCompleted: boolean) => {
    setData((prev) => ({ ...prev, onboardingCompleted }));
  }, []);

  const setProactiveIntelligenceEnabled = useCallback((proactiveIntelligenceEnabled: boolean) => {
    setData((prev) => ({ ...prev, proactiveIntelligenceEnabled }));
  }, []);

  const setTextScale = useCallback((textScale: TextScale) => {
    setData((prev) => ({ ...prev, textScale }));
  }, []);

  const setHighContrast = useCallback((highContrast: boolean) => {
    setData((prev) => ({ ...prev, highContrast }));
  }, []);

  const setSimplifiedMode = useCallback((simplifiedMode: boolean) => {
    setData((prev) => ({ ...prev, simplifiedMode }));
  }, []);

  const setDailyFocusLimit = useCallback((dailyFocusLimit: number) => {
    const clamped = Math.max(1, Math.min(5, dailyFocusLimit));
    setData((prev) => ({ ...prev, dailyFocusLimit: clamped }));
  }, []);

  const setReminderSettings = useCallback(
    (patch: { notificationsEnabled?: boolean; quietHoursStart?: string; quietHoursEnd?: string }) => {
      setData((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const setFocusSoundEnabled = useCallback((focusSoundEnabled: boolean) => {
    setData((prev) => ({ ...prev, focusSoundEnabled }));
  }, []);

  const setStepUnit = useCallback((stepUnit: StepUnit) => {
    setData((prev) => ({ ...prev, stepUnit }));
  }, []);

  const updateVoicePreferences = useCallback((patch: Partial<VoicePreferences>) => {
    setData((prev) => ({
      ...prev,
      voicePreferences: {
        ...(prev.voicePreferences ?? createDefaultVoicePreferences()),
        ...patch,
      },
    }));
  }, []);

  const addNote = useCallback(
    (input: { title: string; content: string; domain: LifeDomain; scope?: ItemScope }) => {
      const title = input.title.trim() || "Untitled Note";
      const note: NoteItem = {
        id: makeId("note"),
        title,
        content: input.content,
        domain: input.domain,
        scope: input.scope ?? "personal",
        pinned: false,
        updatedAt: toIsoDate(new Date()),
      };
      setData((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
      return note.id;
    },
    []
  );

  const updateNote = useCallback((id: string, patch: Partial<Omit<NoteItem, "id">>) => {
    setData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: toIsoDate(new Date()) } : n
      ),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  const addTask = useCallback(
    (input: {
      title: string;
      domain: LifeDomain;
      status?: TaskStatus;
      estimateMinutes?: number;
      dueDate?: string;
      notes?: string;
      scope?: ItemScope;
      assignee?: string;
    }) => {
      const title = input.title.trim();
      if (!title) return;
      const newTask: TaskItem = {
        id: makeId("task"),
        title,
        notes: input.notes?.trim() || undefined,
        domain: input.domain,
        status: input.status ?? "inbox",
        scope: input.scope ?? "personal",
        assignee: input.assignee || (input.scope === "household" ? "Household" : "Me"),
        estimateMinutes: Math.max(5, Math.min(480, input.estimateMinutes ?? 25)),
        dueDate: input.dueDate || undefined,
        createdAt: toIsoDate(new Date()),
      };
      setData((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    },
    []
  );

  const updateTaskStatus = useCallback((id: string, status: TaskStatus) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status,
              completedAt: status === "completed" ? toIsoDate(new Date()) : undefined,
            }
          : task
      ),
    }));
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<Omit<TaskItem, "id" | "createdAt">>) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((task) => task.id !== id),
    }));
  }, []);

  const restoreTask = useCallback((task: TaskItem) => {
    setData((prev) => {
      if (prev.tasks.some((t) => t.id === task.id)) {
        return {
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === task.id ? task : t)),
        };
      }
      return { ...prev, tasks: [task, ...prev.tasks] };
    });
  }, []);

  const clearClosedTasks = useCallback((status: "completed" | "dropped") => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.status !== status),
    }));
  }, []);

  const reorderFocusTask = useCallback((id: string, direction: "up" | "down") => {
    setData((prev) => {
      const focusIndices = prev.tasks
        .map((t, index) => (t.status === "focus" ? index : -1))
        .filter((idx) => idx !== -1);
      const posInFocus = focusIndices.findIndex((idx) => prev.tasks[idx].id === id);
      if (posInFocus === -1) return prev;
      const targetPos = direction === "up" ? posInFocus - 1 : posInFocus + 1;
      if (targetPos < 0 || targetPos >= focusIndices.length) return prev;

      const idxA = focusIndices[posInFocus];
      const idxB = focusIndices[targetPos];
      const nextTasks = [...prev.tasks];
      const temp = nextTasks[idxA];
      nextTasks[idxA] = nextTasks[idxB];
      nextTasks[idxB] = temp;
      return { ...prev, tasks: nextTasks };
    });
  }, []);

  const addHabit = useCallback((input: { name: string; domain: LifeDomain; targetPerWeek: number }) => {
    const name = input.name.trim();
    if (!name) return;
    const habit: HabitItem = {
      id: makeId("habit"),
      name,
      domain: input.domain,
      targetPerWeek: Math.max(1, Math.min(7, input.targetPerWeek)),
      completedDates: [],
      active: true,
      createdAt: toIsoDate(new Date()),
    };
    setData((prev) => ({ ...prev, habits: [...prev.habits, habit] }));
  }, []);

  const toggleHabitDate = useCallback((habitId: string, isoDate: string) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((habit) => {
        if (habit.id !== habitId) return habit;
        const exists = habit.completedDates.includes(isoDate);
        return {
          ...habit,
          completedDates: exists
            ? habit.completedDates.filter((d) => d !== isoDate)
            : [...habit.completedDates, isoDate],
        };
      }),
    }));
  }, []);

  const toggleHabitActive = useCallback((habitId: string) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === habitId ? { ...h, active: !h.active } : h)),
    }));
  }, []);

  const updateHabit = useCallback(
    (habitId: string, patch: Partial<Pick<HabitItem, "name" | "domain" | "targetPerWeek">>) => {
      setData((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                ...(typeof patch.name === "string" && patch.name.trim()
                  ? { name: patch.name.trim() }
                  : {}),
                ...(patch.domain ? { domain: patch.domain } : {}),
                ...(typeof patch.targetPerWeek === "number"
                  ? { targetPerWeek: Math.max(1, Math.min(7, patch.targetPerWeek)) }
                  : {}),
              }
            : h
        ),
      }));
    },
    []
  );

  const deleteHabit = useCallback((habitId: string) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== habitId),
    }));
  }, []);

  const addSubscription = useCallback(
    (input: {
      name: string;
      amount: number;
      cadence: BillingCadence;
      nextBillingDate: string;
      domain: LifeDomain;
      scope?: ItemScope;
      notes?: string;
    }) => {
      const name = input.name.trim();
      if (!name || Number.isNaN(input.amount) || input.amount < 0) return;
      const item: SubscriptionItem = {
        id: makeId("sub"),
        name,
        amount: Number(input.amount.toFixed(2)),
        cadence: input.cadence,
        nextBillingDate: input.nextBillingDate || toIsoDate(new Date()),
        domain: input.domain,
        status: "active",
        scope: input.scope ?? "personal",
        notes: input.notes?.trim() || undefined,
      };
      setData((prev) => ({ ...prev, subscriptions: [item, ...prev.subscriptions] }));
    },
    []
  );

  const updateSubscriptionStatus = useCallback((id: string, status: SubscriptionStatus) => {
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, status } : s)),
    }));
  }, []);

  const updateSubscription = useCallback(
    (id: string, patch: Partial<Omit<SubscriptionItem, "id">>) => {
      setData((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
    },
    []
  );

  const deleteSubscription = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.id !== id),
    }));
  }, []);

  const archiveCancelledSubscriptions = useCallback(() => {
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.status !== "cancelled"),
    }));
  }, []);

  const addBlock = useCallback(
    (input: { title: string; startTime: string; endTime: string; domain: LifeDomain; date?: string }) => {
      const title = input.title.trim();
      if (!title) return;
      const block: TimeBlock = {
        id: makeId("blk"),
        title,
        startTime: input.startTime,
        endTime: input.endTime,
        domain: input.domain,
        date: input.date || toIsoDate(new Date()),
      };
      setData((prev) => ({
        ...prev,
        blocks: [...prev.blocks, block].sort((a, b) => a.startTime.localeCompare(b.startTime)),
      }));
    },
    []
  );

  const deleteBlock = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== id),
    }));
  }, []);

  const addSteps = useCallback((delta: number, dateIso = toIsoDate(new Date())) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    setData((prev) => {
      const current = prev.stepLogs[dateIso] ?? 0;
      return {
        ...prev,
        stepLogs: {
          ...prev.stepLogs,
          [dateIso]: Math.max(0, Math.round(current + delta)),
        },
      };
    });
  }, []);

  const setStepsForDate = useCallback((steps: number, dateIso = toIsoDate(new Date())) => {
    const clean = Math.max(0, Math.round(Number.isFinite(steps) ? steps : 0));
    setData((prev) => ({
      ...prev,
      stepLogs: {
        ...prev.stepLogs,
        [dateIso]: clean,
      },
    }));
  }, []);

  const setDailyStepGoal = useCallback((goal: number) => {
    const clamped = Math.max(1000, Math.min(50000, Math.round(goal)));
    setData((prev) => ({ ...prev, dailyStepGoal: clamped }));
  }, []);

  const logFocusMinutes = useCallback((minutes: number, dateIso = toIsoDate(new Date())) => {
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    setData((prev) => ({
      ...prev,
      focusMinutesToday: {
        ...prev.focusMinutesToday,
        [dateIso]: (prev.focusMinutesToday?.[dateIso] ?? 0) + Math.round(minutes),
      },
    }));
  }, []);

  const setHouseholdMembers = useCallback((members: string[]) => {
    const cleaned = members.map((m) => m.trim()).filter(Boolean);
    setData((prev) => ({
      ...prev,
      householdMembers: cleaned.length > 0 ? cleaned : ["Me"],
    }));
  }, []);

  const saveReflection = useCallback(
    (input: { mood: ReflectionMood; win: string; letGo: string; note?: string }) => {
      const todayIso = toIsoDate(new Date());
      const entry: DailyReflection = {
        id: makeId("ref"),
        date: todayIso,
        mood: input.mood,
        win: input.win.trim(),
        letGo: input.letGo.trim(),
        note: input.note?.trim() || undefined,
      };
      setData((prev) => ({
        ...prev,
        reflections: [entry, ...prev.reflections.filter((r) => r.date !== todayIso)],
      }));
    },
    []
  );

  const deleteReflection = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      reflections: prev.reflections.filter((r) => r.id !== id),
    }));
  }, []);

  const sweepFocusTasks = useCallback((target: "inbox" | "scheduled") => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowIso = toIsoDate(tomorrow);
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.status === "focus"
          ? {
              ...t,
              status: target,
              dueDate: target === "scheduled" ? tomorrowIso : t.dueDate,
            }
          : t
      ),
    }));
  }, []);

  // --- WELLNESS ACTIONS ---
  const addHydrationMl = useCallback((deltaMl: number, dateIso = toIsoDate(new Date())) => {
    if (!Number.isFinite(deltaMl) || deltaMl === 0) return;
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      const curr = w.hydrationLogs[dateIso] ?? 0;
      return {
        ...prev,
        wellness: {
          ...w,
          hydrationLogs: {
            ...w.hydrationLogs,
            [dateIso]: Math.max(0, Math.min(8000, Math.round(curr + deltaMl))),
          },
        },
      };
    });
  }, []);

  const setHydrationGoalMl = useCallback((goalMl: number) => {
    const clamped = Math.max(500, Math.min(6000, Math.round(goalMl)));
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return { ...prev, wellness: { ...w, hydrationGoalMl: clamped } };
    });
  }, []);

  const logSleep = useCallback((entry: SleepLogEntry, dateIso = toIsoDate(new Date())) => {
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return {
        ...prev,
        wellness: {
          ...w,
          sleepLogs: {
            ...w.sleepLogs,
            [dateIso]: entry,
          },
        },
      };
    });
  }, []);

  const addMedication = useCallback((input: { name: string; dosage: string; time: string }) => {
    const name = input.name.trim();
    if (!name) return;
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return {
        ...prev,
        wellness: {
          ...w,
          medications: [
            ...w.medications,
            {
              id: makeId("med"),
              name,
              dosage: input.dosage.trim() || "1 dose",
              time: input.time || "08:30",
              takenDates: [],
            },
          ],
        },
      };
    });
  }, []);

  const toggleMedicationDate = useCallback((medId: string, dateIso = toIsoDate(new Date())) => {
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return {
        ...prev,
        wellness: {
          ...w,
          medications: w.medications.map((m) => {
            if (m.id !== medId) return m;
            const taken = m.takenDates.includes(dateIso);
            return {
              ...m,
              takenDates: taken ? m.takenDates.filter((d) => d !== dateIso) : [...m.takenDates, dateIso],
            };
          }),
        },
      };
    });
  }, []);

  const deleteMedication = useCallback((medId: string) => {
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return {
        ...prev,
        wellness: {
          ...w,
          medications: w.medications.filter((m) => m.id !== medId),
        },
      };
    });
  }, []);

  const addAppointment = useCallback(
    (input: { title: string; date: string; time: string; notes?: string }) => {
      const title = input.title.trim();
      if (!title) return;
      setData((prev) => {
        const w = prev.wellness ?? createDefaultWellness();
        return {
          ...prev,
          wellness: {
            ...w,
            appointments: [
              ...w.appointments,
              {
                id: makeId("appt"),
                title,
                date: input.date || toIsoDate(new Date()),
                time: input.time || "10:00",
                notes: input.notes?.trim() || undefined,
              },
            ].sort((a, b) => a.date.localeCompare(b.date)),
          },
        };
      });
    },
    []
  );

  const deleteAppointment = useCallback((apptId: string) => {
    setData((prev) => {
      const w = prev.wellness ?? createDefaultWellness();
      return {
        ...prev,
        wellness: {
          ...w,
          appointments: w.appointments.filter((a) => a.id !== apptId),
        },
      };
    });
  }, []);

  const addWellnessJournal = useCallback(
    (input: { energy: 1 | 2 | 3 | 4 | 5; mood: string; note: string }) => {
      const note = input.note.trim();
      if (!note) return;
      setData((prev) => {
        const w = prev.wellness ?? createDefaultWellness();
        return {
          ...prev,
          wellness: {
            ...w,
            journal: [
              {
                id: makeId("wj"),
                date: toIsoDate(new Date()),
                energy: input.energy,
                mood: input.mood.trim() || "Balanced",
                note,
              },
              ...w.journal,
            ].slice(0, 30),
          },
        };
      });
    },
    []
  );

  // --- PROJECTS & MILESTONES ---
  const addProject = useCallback(
    (input: {
      title: string;
      goal: string;
      domain: LifeDomain;
      deadline?: string;
      blocker?: string;
      assignee?: string;
    }) => {
      const title = input.title.trim();
      if (!title) return;
      const proj: ProjectItem = {
        id: makeId("proj"),
        title,
        goal: input.goal.trim() || "Move forward calmly step by step.",
        domain: input.domain,
        status: "active",
        deadline: input.deadline || undefined,
        blocker: input.blocker?.trim() || undefined,
        assignee: input.assignee || "Me",
        progressPct: 0,
        createdAt: toIsoDate(new Date()),
      };
      setData((prev) => ({ ...prev, projects: [proj, ...(prev.projects ?? [])] }));
    },
    []
  );

  const updateProject = useCallback((id: string, patch: Partial<Omit<ProjectItem, "id" | "createdAt">>) => {
    setData((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const deleteProject = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).filter((p) => p.id !== id),
    }));
  }, []);

  // --- BUDGET CAP & SAVINGS GOALS ---
  const setMonthlyBudgetLimit = useCallback((limit: number) => {
    const clean = Math.max(0, Math.round(Number.isFinite(limit) ? limit : 0));
    setData((prev) => ({ ...prev, monthlyBudgetLimit: clean }));
  }, []);

  const addSavingsGoal = useCallback(
    (input: { title: string; targetAmount: number; currentAmount?: number; targetDate?: string }) => {
      const title = input.title.trim();
      if (!title || !Number.isFinite(input.targetAmount) || input.targetAmount <= 0) return;
      const goal: SavingsGoal = {
        id: makeId("goal"),
        title,
        targetAmount: Math.round(input.targetAmount * 100) / 100,
        currentAmount: Math.max(0, Math.round((input.currentAmount ?? 0) * 100) / 100),
        targetDate: input.targetDate || undefined,
      };
      setData((prev) => ({ ...prev, savingsGoals: [...(prev.savingsGoals ?? []), goal] }));
    },
    []
  );

  const updateSavingsGoal = useCallback((id: string, patch: Partial<Omit<SavingsGoal, "id">>) => {
    setData((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals ?? []).map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  }, []);

  const deleteSavingsGoal = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals ?? []).filter((g) => g.id !== id),
    }));
  }, []);

  // --- INTERACTIVE FLASHCARDS ---
  const addFlashcards = useCallback(
    (cards: Array<Omit<FlashcardItem, "id" | "confidence" | "createdAt">>) => {
      if (!Array.isArray(cards) || cards.length === 0) return;
      const todayIso = toIsoDate(new Date());
      const created: FlashcardItem[] = cards.map((c) => ({
        ...c,
        id: makeId("fc"),
        confidence: 1,
        createdAt: todayIso,
      }));
      setData((prev) => ({
        ...prev,
        flashcards: [...created, ...(prev.flashcards ?? [])].slice(0, 60),
      }));
    },
    []
  );

  const rateFlashcard = useCallback((id: string, confidence: 1 | 2 | 3) => {
    setData((prev) => ({
      ...prev,
      flashcards: (prev.flashcards ?? []).map((c) => (c.id === id ? { ...c, confidence } : c)),
    }));
  }, []);

  const deleteFlashcard = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      flashcards: (prev.flashcards ?? []).filter((c) => c.id !== id),
    }));
  }, []);

  // --- AUTOMATION RULES ---
  const addAutomation = useCallback(
    (input: Omit<AutomationRule, "id">) => {
      setData((prev) => ({
        ...prev,
        automations: [
          { ...input, id: makeId("auto"), history: input.history ?? [] },
          ...(prev.automations ?? createDefaultAutomations()),
        ],
      }));
    },
    []
  );

  const updateAutomation = useCallback((id: string, patch: Partial<Omit<AutomationRule, "id">>) => {
    setData((prev) => ({
      ...prev,
      automations: (prev.automations ?? createDefaultAutomations()).map((a) =>
        a.id === id ? { ...a, ...patch } : a
      ),
    }));
  }, []);

  const toggleAutomation = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      automations: (prev.automations ?? createDefaultAutomations()).map((a) =>
        a.id === id ? { ...a, enabled: !a.enabled } : a
      ),
    }));
  }, []);

  const recordAutomationRun = useCallback((id: string, summary: string) => {
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      automations: (prev.automations ?? createDefaultAutomations()).map((a) =>
        a.id === id
          ? {
              ...a,
              lastRunAt: nowIso,
              lastSummary: summary,
              history: [{ at: nowIso, summary }, ...(a.history ?? [])].slice(0, 6),
            }
          : a
      ),
    }));
  }, []);

  const deleteAutomation = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      automations: (prev.automations ?? []).filter((a) => a.id !== id),
    }));
  }, []);

  // --- USER-CONTROLLED MEMORY & TIMELINE MILESTONES ---
  const addMemoryNote = useCallback(
    (input: { text: string; category?: MemoryNote["category"] }) => {
      const text = input.text.trim();
      if (!text) return;
      setData((prev) => ({
        ...prev,
        memoryNotes: [
          {
            id: makeId("mem"),
            text,
            category: input.category ?? "Preference",
            pinned: true,
            createdAt: toIsoDate(new Date()),
          },
          ...(prev.memoryNotes ?? []),
        ],
      }));
    },
    []
  );

  const deleteMemoryNote = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      memoryNotes: (prev.memoryNotes ?? []).filter((m) => m.id !== id),
    }));
  }, []);

  const addMilestone = useCallback(
    (input: { title: string; domain: LifeDomain; date?: string; note?: string }) => {
      const title = input.title.trim();
      if (!title) return;
      setData((prev) => ({
        ...prev,
        milestones: [
          {
            id: makeId("ms"),
            title,
            domain: input.domain,
            date: input.date || toIsoDate(new Date()),
            note: input.note?.trim() || undefined,
          },
          ...(prev.milestones ?? []),
        ].sort((a, b) => b.date.localeCompare(a.date)),
      }));
    },
    []
  );

  const deleteMilestone = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      milestones: (prev.milestones ?? []).filter((m) => m.id !== id),
    }));
  }, []);

  const restoreSampleData = useCallback(() => {
    setData((prev) => ({
      ...createSeedWorkspace(),
      theme: prev.theme,
      language: prev.language,
      onboardingCompleted: true,
    }));
  }, []);

  const clearAllData = useCallback(() => {
    setData((prev) => ({
      ...createEmptyWorkspace(prev.theme),
      language: prev.language,
      onboardingCompleted: true,
    }));
  }, []);

  const replaceWorkspaceData = useCallback((parsed: Partial<WorkspaceData>) => {
    setData((prev) => normalizeWorkspace(parsed, prev));
  }, []);

  const importWorkspaceJson = useCallback((rawJson: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<WorkspaceData>;
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
        return { ok: false, error: "Invalid ONELESS backup format." };
      }
      setData((prev) => normalizeWorkspace(parsed, prev));
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not parse JSON file." };
    }
  }, []);

  return {
    data,
    setTheme,
    toggleTheme,
    setWeekStart,
    setTimezone,
    setDailyIntention,
    setUserName,
    setLanguage,
    setOnboardingCompleted,
    setProactiveIntelligenceEnabled,
    setTextScale,
    setHighContrast,
    setSimplifiedMode,
    setDailyFocusLimit,
    setReminderSettings,
    setFocusSoundEnabled,
    setStepUnit,
    updateVoicePreferences,
    logFocusMinutes,
    addSteps,
    setStepsForDate,
    setDailyStepGoal,
    setHouseholdMembers,
    saveReflection,
    deleteReflection,
    sweepFocusTasks,
    addNote,
    updateNote,
    deleteNote,
    addTask,
    updateTaskStatus,
    updateTask,
    deleteTask,
    restoreTask,
    clearClosedTasks,
    reorderFocusTask,
    addProject,
    updateProject,
    deleteProject,
    setMonthlyBudgetLimit,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    addFlashcards,
    rateFlashcard,
    deleteFlashcard,
    addHabit,
    toggleHabitDate,
    toggleHabitActive,
    updateHabit,
    deleteHabit,
    addSubscription,
    updateSubscriptionStatus,
    updateSubscription,
    deleteSubscription,
    archiveCancelledSubscriptions,
    addBlock,
    deleteBlock,
    addHydrationMl,
    setHydrationGoalMl,
    logSleep,
    addMedication,
    toggleMedicationDate,
    deleteMedication,
    addAppointment,
    deleteAppointment,
    addWellnessJournal,
    addAutomation,
    updateAutomation,
    toggleAutomation,
    recordAutomationRun,
    deleteAutomation,
    addMemoryNote,
    deleteMemoryNote,
    addMilestone,
    deleteMilestone,
    restoreSampleData,
    clearAllData,
    importWorkspaceJson,
    replaceWorkspaceData,
  };
}
