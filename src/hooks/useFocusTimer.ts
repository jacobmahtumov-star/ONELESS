import { useCallback, useEffect, useRef, useState } from "react";
import { toIsoDate } from "../data/seed";
import type { TaskItem } from "../types";

export function playSoftChime(enabled = true) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.1);
  } catch {
    // Ignore browser audio restrictions
  }
}

export function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface FocusTimerController {
  activeTaskId: string | null;
  activeTask: TaskItem | null;
  presetMinutes: number;
  secondsLeft: number;
  running: boolean;
  progressPct: number;
  completedBannerTaskId: string | null;
  startOrToggleTask: (task: TaskItem) => void;
  toggleRunning: () => void;
  applyPreset: (minutes: number) => void;
  dismissCompletedBanner: () => void;
}

export function useFocusTimer(params: {
  focusTasks: TaskItem[];
  soundEnabled: boolean;
  onLogMinutes: (minutes: number, dateIso?: string) => void;
}): FocusTimerController {
  const { focusTasks, soundEnabled, onLogMinutes } = params;
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completedBannerTaskId, setCompletedBannerTaskId] = useState<string | null>(null);

  const activeTask = focusTasks.find((t) => t.id === activeTaskId) ?? focusTasks[0] ?? null;

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const presetRef = useRef(presetMinutes);
  presetRef.current = presetMinutes;
  const activeTaskRef = useRef(activeTask);
  activeTaskRef.current = activeTask;
  const logRef = useRef(onLogMinutes);
  logRef.current = onLogMinutes;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playSoftChime(soundRef.current);
          logRef.current(presetRef.current, toIsoDate(new Date()));
          if (activeTaskRef.current) {
            setCompletedBannerTaskId(activeTaskRef.current.id);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // Keep tab title reflecting live timer while active
  useEffect(() => {
    const baseTitle = "ONELESS — Less to manage. More life to live.";
    if (running && activeTask) {
      document.title = `[${formatClock(secondsLeft)}] ${activeTask.title} · ONELESS`;
    } else {
      document.title = baseTitle;
    }
    return () => {
      document.title = baseTitle;
    };
  }, [running, secondsLeft, activeTask]);

  const startOrToggleTask = useCallback(
    (task: TaskItem) => {
      setCompletedBannerTaskId(null);
      if (activeTaskId !== task.id) {
        const mins = Math.min(90, Math.max(5, task.estimateMinutes));
        setActiveTaskId(task.id);
        setPresetMinutes(mins);
        setSecondsLeft(mins * 60);
        setRunning(true);
      } else {
        if (secondsLeft === 0) {
          setSecondsLeft(presetMinutes * 60);
        }
        setRunning((r) => !r);
      }
    },
    [activeTaskId, presetMinutes, secondsLeft]
  );

  const toggleRunning = useCallback(() => {
    setCompletedBannerTaskId(null);
    if (secondsLeft === 0) {
      setSecondsLeft(presetMinutes * 60);
      setRunning(true);
      return;
    }
    setRunning((r) => !r);
  }, [presetMinutes, secondsLeft]);

  const applyPreset = useCallback((minutes: number) => {
    setRunning(false);
    setCompletedBannerTaskId(null);
    setPresetMinutes(minutes);
    setSecondsLeft(minutes * 60);
  }, []);

  const dismissCompletedBanner = useCallback(() => {
    setCompletedBannerTaskId(null);
  }, []);

  const progressPct =
    presetMinutes > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(((presetMinutes * 60 - secondsLeft) / (presetMinutes * 60)) * 100))
        )
      : 0;

  return {
    activeTaskId: activeTask?.id ?? null,
    activeTask,
    presetMinutes,
    secondsLeft,
    running,
    progressPct,
    completedBannerTaskId,
    startOrToggleTask,
    toggleRunning,
    applyPreset,
    dismissCompletedBanner,
  };
}
