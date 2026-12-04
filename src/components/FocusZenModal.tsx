import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Pause, Play, Plus, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { formatClock, type FocusTimerController } from "../hooks/useFocusTimer";
import type { TaskStatus } from "../types";

interface FocusZenModalProps {
  open: boolean;
  onClose: () => void;
  focusTimer: FocusTimerController;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
}

export function FocusZenModal({
  open,
  onClose,
  focusTimer,
  onUpdateTaskStatus,
}: FocusZenModalProps) {
  const [ambientOn, setAmbientOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Clean up subtle brown-noise synthesizer on close or toggle
  useEffect(() => {
    if (!open || !ambientOn) {
      if (gainNodeRef.current && audioCtxRef.current) {
        try {
          gainNodeRef.current.gain.setTargetAtTime(0.0001, audioCtxRef.current.currentTime, 0.15);
        } catch {
          // Ignore
        }
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 3.2;
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 340;

        const gain = ctx.createGain();
        gain.gain.value = 0.05;

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start();

        audioCtxRef.current = ctx;
        gainNodeRef.current = gain;
      } else {
        if (audioCtxRef.current.state === "suspended") {
          void audioCtxRef.current.resume();
        }
        gainNodeRef.current?.gain.setTargetAtTime(0.05, audioCtxRef.current.currentTime, 0.2);
      }
    } catch {
      // Ignore audio permission issues
    }
  }, [open, ambientOn]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  if (!open || !focusTimer.activeTask) return null;

  const task = focusTimer.activeTask;
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (focusTimer.progressPct / 100) * circumference;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        role="dialog"
        aria-modal="true"
        aria-label="ONELESS Deep Focus Zen Mode"
        className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#060913] px-6 py-8 text-slate-100"
      >
        {/* Top bar */}
        <div className="flex w-full max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-display font-semibold tracking-wide text-slate-200">ONELESS</span>
            <span>/</span>
            <span>Deep Focus Sanctuary</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAmbientOn((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                ambientOn
                  ? "border-violet-500/70 bg-violet-950/60 text-violet-200"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
              }`}
              title="Toggle warm low-pass brown noise"
            >
              {ambientOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{ambientOn ? "Warm Sound On" : "Ambient Sound"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Center Ring */}
        <div className="flex flex-col items-center text-center">
          <span className="rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-violet-400">
            {task.domain} · Single Priority
          </span>
          <h2 className="mt-4 max-w-xl font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {task.title}
          </h2>
          {task.notes && (
            <p className="mt-2 max-w-md text-sm text-slate-400">{task.notes}</p>
          )}

          <div className="relative mt-8 flex h-64 w-64 items-center justify-center">
            <svg width="256" height="256" className="-rotate-90">
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke="#1E293B"
                strokeWidth="8"
              />
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-white">
                {formatClock(focusTimer.secondsLeft)}
              </span>
              <span className="mt-1.5 text-xs text-slate-400">
                {focusTimer.running ? "In deep flow" : "Ready when you are"}
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={focusTimer.toggleRunning}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
            >
              {focusTimer.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{focusTimer.running ? "Pause" : "Resume Focus"}</span>
            </button>
            <button
              type="button"
              onClick={() => focusTimer.applyPreset(focusTimer.presetMinutes + 5)}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-4 text-xs font-medium text-slate-300 hover:bg-slate-800"
              title="Reset with +5 minutes"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>5m</span>
            </button>
            <button
              type="button"
              onClick={() => focusTimer.applyPreset(focusTimer.presetMinutes)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              aria-label="Reset timer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateTaskStatus(task.id, "completed");
                onClose();
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-emerald-700/70 bg-emerald-950/60 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60"
            >
              <Check className="h-4 w-4" />
              <span>Complete Task</span>
            </button>
          </div>
        </div>

        {/* Footer hint */}
        <p className="text-xs text-slate-500">
          One commitment. Zero notifications. Press Esc anytime to return.
        </p>
      </motion.div>
    </AnimatePresence>
  );
}
