import { useCallback, useEffect, useState } from "react";
import { createEmptyWorkspace, createSeedWorkspace, toIsoDate } from "../data/seed";
import type {
  AppLanguage,
  BillingCadence,
  DailyReflection,
  HabitItem,
  ItemScope,
  LifeDomain,
  NoteItem,
  ReflectionMood,
  StepUnit,
  SubscriptionItem,
  SubscriptionStatus,
  TaskItem,
  TaskStatus,
  ThemeMode,
  TimeBlock,
  WeekStart,
  WorkspaceData,
} from "../types";

const STORAGE_KEY = "oneless.workspace.v1";

function loadInitialWorkspace(): WorkspaceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedWorkspace();
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
      return createSeedWorkspace();
    }
    return {
      userName: typeof parsed.userName === "string" ? parsed.userName : "Personal",
      language:
        parsed.language === "ru" || parsed.language === "es" || parsed.language === "en-GB"
          ? parsed.language
          : "en-GB",
      dailyFocusLimit:
        typeof parsed.dailyFocusLimit === "number" && parsed.dailyFocusLimit >= 1 && parsed.dailyFocusLimit <= 5
          ? parsed.dailyFocusLimit
          : 3,
      dailyIntention: typeof parsed.dailyIntention === "string" ? parsed.dailyIntention : "",
      theme:
        parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
          ? parsed.theme
          : "light",
      weekStart: parsed.weekStart === "sunday" ? "sunday" : "monday",
      timezone:
        typeof parsed.timezone === "string" && parsed.timezone
          ? parsed.timezone
          : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      notificationsEnabled: typeof parsed.notificationsEnabled === "boolean" ? parsed.notificationsEnabled : true,
      quietHoursStart: typeof parsed.quietHoursStart === "string" ? parsed.quietHoursStart : "21:30",
      quietHoursEnd: typeof parsed.quietHoursEnd === "string" ? parsed.quietHoursEnd : "07:30",
      focusSoundEnabled: typeof parsed.focusSoundEnabled === "boolean" ? parsed.focusSoundEnabled : true,
      stepUnit: parsed.stepUnit === "mi" ? "mi" : "km",
      dailyStepGoal:
        typeof parsed.dailyStepGoal === "number" && parsed.dailyStepGoal >= 1000
          ? parsed.dailyStepGoal
          : 8000,
      stepLogs:
        parsed.stepLogs && typeof parsed.stepLogs === "object" && !Array.isArray(parsed.stepLogs)
          ? (parsed.stepLogs as Record<string, number>)
          : {},
      focusMinutesToday:
        parsed.focusMinutesToday && typeof parsed.focusMinutesToday === "object" && !Array.isArray(parsed.focusMinutesToday)
          ? (parsed.focusMinutesToday as Record<string, number>)
          : {},
      householdMembers:
        Array.isArray(parsed.householdMembers) && parsed.householdMembers.length > 0
          ? parsed.householdMembers
          : ["Me", "Household"],
      reflections: Array.isArray(parsed.reflections) ? parsed.reflections : [],
      tasks: parsed.tasks,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
    };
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

  const restoreSampleData = useCallback(() => {
    setData((prev) => ({
      ...createSeedWorkspace(),
      theme: prev.theme,
    }));
  }, []);

  const clearAllData = useCallback(() => {
    setData((prev) => createEmptyWorkspace(prev.theme));
  }, []);

  const replaceWorkspaceData = useCallback((parsed: Partial<WorkspaceData>) => {
    setData((prev) => ({
      userName: typeof parsed.userName === "string" ? parsed.userName : prev.userName,
      language:
        parsed.language === "ru" || parsed.language === "es" || parsed.language === "en-GB"
          ? parsed.language
          : prev.language ?? "en-GB",
      dailyFocusLimit:
        typeof parsed.dailyFocusLimit === "number" ? Math.max(1, Math.min(5, parsed.dailyFocusLimit)) : 3,
      dailyIntention: typeof parsed.dailyIntention === "string" ? parsed.dailyIntention : "",
      theme:
        parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
          ? parsed.theme
          : prev.theme,
      weekStart: parsed.weekStart === "sunday" ? "sunday" : parsed.weekStart === "monday" ? "monday" : prev.weekStart,
      timezone: typeof parsed.timezone === "string" && parsed.timezone ? parsed.timezone : prev.timezone,
      notificationsEnabled:
        typeof parsed.notificationsEnabled === "boolean"
          ? parsed.notificationsEnabled
          : prev.notificationsEnabled,
      quietHoursStart:
        typeof parsed.quietHoursStart === "string" ? parsed.quietHoursStart : prev.quietHoursStart,
      quietHoursEnd:
        typeof parsed.quietHoursEnd === "string" ? parsed.quietHoursEnd : prev.quietHoursEnd,
      focusSoundEnabled:
        typeof parsed.focusSoundEnabled === "boolean"
          ? parsed.focusSoundEnabled
          : prev.focusSoundEnabled,
      stepUnit: parsed.stepUnit === "mi" ? "mi" : parsed.stepUnit === "km" ? "km" : prev.stepUnit,
      dailyStepGoal:
        typeof parsed.dailyStepGoal === "number" && parsed.dailyStepGoal >= 1000
          ? parsed.dailyStepGoal
          : prev.dailyStepGoal,
      stepLogs:
        parsed.stepLogs && typeof parsed.stepLogs === "object" && !Array.isArray(parsed.stepLogs)
          ? (parsed.stepLogs as Record<string, number>)
          : prev.stepLogs,
      focusMinutesToday:
        parsed.focusMinutesToday && typeof parsed.focusMinutesToday === "object" && !Array.isArray(parsed.focusMinutesToday)
          ? (parsed.focusMinutesToday as Record<string, number>)
          : prev.focusMinutesToday,
      householdMembers:
        Array.isArray(parsed.householdMembers) && parsed.householdMembers.length > 0
          ? parsed.householdMembers
          : prev.householdMembers,
      reflections: Array.isArray(parsed.reflections) ? parsed.reflections : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
    }));
  }, []);

  const importWorkspaceJson = useCallback((rawJson: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<WorkspaceData>;
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
        return { ok: false, error: "Invalid ONELESS backup format." };
      }
      setData((prev) => ({
        userName: typeof parsed.userName === "string" ? parsed.userName : prev.userName,
        language:
          parsed.language === "ru" || parsed.language === "es" || parsed.language === "en-GB"
            ? parsed.language
            : prev.language ?? "en-GB",
        dailyFocusLimit:
          typeof parsed.dailyFocusLimit === "number" ? Math.max(1, Math.min(5, parsed.dailyFocusLimit)) : 3,
        dailyIntention: typeof parsed.dailyIntention === "string" ? parsed.dailyIntention : "",
        theme:
          parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
            ? parsed.theme
            : prev.theme,
        weekStart: parsed.weekStart === "sunday" ? "sunday" : parsed.weekStart === "monday" ? "monday" : prev.weekStart,
        timezone: typeof parsed.timezone === "string" && parsed.timezone ? parsed.timezone : prev.timezone,
        notificationsEnabled:
          typeof parsed.notificationsEnabled === "boolean"
            ? parsed.notificationsEnabled
            : prev.notificationsEnabled,
        quietHoursStart:
          typeof parsed.quietHoursStart === "string" ? parsed.quietHoursStart : prev.quietHoursStart,
        quietHoursEnd:
          typeof parsed.quietHoursEnd === "string" ? parsed.quietHoursEnd : prev.quietHoursEnd,
        focusSoundEnabled:
          typeof parsed.focusSoundEnabled === "boolean"
            ? parsed.focusSoundEnabled
            : prev.focusSoundEnabled,
        stepUnit: parsed.stepUnit === "mi" ? "mi" : parsed.stepUnit === "km" ? "km" : prev.stepUnit,
        dailyStepGoal:
          typeof parsed.dailyStepGoal === "number" && parsed.dailyStepGoal >= 1000
            ? parsed.dailyStepGoal
            : prev.dailyStepGoal,
        stepLogs:
          parsed.stepLogs && typeof parsed.stepLogs === "object" && !Array.isArray(parsed.stepLogs)
            ? (parsed.stepLogs as Record<string, number>)
            : prev.stepLogs,
        focusMinutesToday:
          parsed.focusMinutesToday && typeof parsed.focusMinutesToday === "object" && !Array.isArray(parsed.focusMinutesToday)
            ? (parsed.focusMinutesToday as Record<string, number>)
            : prev.focusMinutesToday,
        householdMembers:
          Array.isArray(parsed.householdMembers) && parsed.householdMembers.length > 0
            ? parsed.householdMembers
            : prev.householdMembers,
        reflections: Array.isArray(parsed.reflections) ? parsed.reflections : [],
        tasks: parsed.tasks ?? [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        habits: Array.isArray(parsed.habits) ? parsed.habits : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      }));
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
    setDailyFocusLimit,
    setReminderSettings,
    setFocusSoundEnabled,
    setStepUnit,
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
    restoreSampleData,
    clearAllData,
    importWorkspaceJson,
    replaceWorkspaceData,
  };
}
