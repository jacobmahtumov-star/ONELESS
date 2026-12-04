import { useCallback, useEffect, useRef, useState } from "react";
import { streamClarityChat } from "../lib/aiClient";
import type { WorkspaceData } from "../types";

export interface SmoothChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
}

export function useSmoothAiChat(data: WorkspaceData, storageKey?: string) {
  const [messages, setMessages] = useState<SmoothChatMessage[]>(() => {
    if (!storageKey || typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SmoothChatMessage[];
      return Array.isArray(parsed)
        ? parsed.filter((m) => (m.role === "user" || m.role === "model") && typeof m.text === "string" && m.text.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  });
  const [phase, setPhase] = useState<"idle" | "thinking" | "streaming">("idle");
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const fullReceivedRef = useRef<string>("");
  const displayedLenRef = useRef<number>(0);
  const streamEndedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!storageKey || phase !== "idle") return;
    try {
      const toSave = messages.filter((m) => m.text.trim().length > 0).slice(-30);
      localStorage.setItem(storageKey, JSON.stringify(toSave));
    } catch {
      // Ignore storage quota limits
    }
  }, [messages, phase, storageKey]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRaf();
      abortRef.current?.abort();
    };
  }, [stopRaf]);

  const startRevealLoop = useCallback(
    (assistantId: string) => {
      stopRaf();
      let lastTick = performance.now();

      const step = (now: number) => {
        const target = fullReceivedRef.current;
        const currentLen = displayedLenRef.current;

        if (currentLen < target.length) {
          // Adaptive smooth cadence: reveal 1 word at a time when backlog is small,
          // and smoothly accelerate if a huge chunk arrived so it stays snappy (~60fps).
          const dt = Math.min(50, Math.max(8, now - lastTick));
          lastTick = now;

          const backlog = target.length - currentLen;
          const charsPerStep = Math.max(2, Math.ceil((backlog / 24) * (dt / 16)));
          let nextLen = Math.min(target.length, currentLen + charsPerStep);

          // Snap cleanly to the end of the current word boundary when close
          if (nextLen < target.length && backlog < 160) {
            const nextSpace = target.indexOf(" ", nextLen);
            if (nextSpace !== -1 && nextSpace - currentLen <= 14) {
              nextLen = nextSpace + 1;
            }
          }

          displayedLenRef.current = nextLen;
          const slice = target.slice(0, nextLen);

          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: slice } : m))
          );
          setPhase("streaming");
          rafRef.current = requestAnimationFrame(step);
          return;
        }

        if (!streamEndedRef.current) {
          rafRef.current = requestAnimationFrame(step);
          return;
        }

        stopRaf();
        setPhase("idle");
        activeIdRef.current = null;
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [stopRaf]
  );

  const sendMessage = useCallback(
    async (promptText: string, overrideMessages?: SmoothChatMessage[]) => {
      const trimmed = promptText.trim();
      if (!trimmed || phase !== "idle") return;

      const baseMessages = overrideMessages ?? messages;
      const history = baseMessages
        .filter((m) => m.text.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.text }));

      const userMsg: SmoothChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: trimmed,
      };
      const assistantId = `m-${Date.now() + 1}`;

      setMessages([...baseMessages, userMsg, { id: assistantId, role: "model", text: "" }]);
      setError(null);
      setPhase("thinking");

      activeIdRef.current = assistantId;
      fullReceivedRef.current = "";
      displayedLenRef.current = 0;
      streamEndedRef.current = false;

      const controller = new AbortController();
      abortRef.current = controller;

      startRevealLoop(assistantId);

      try {
        await streamClarityChat({
          message: trimmed,
          history,
          data,
          signal: controller.signal,
          onChunk: (chunk) => {
            fullReceivedRef.current += chunk;
          },
        });
        streamEndedRef.current = true;
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          streamEndedRef.current = true;
          stopRaf();
          setPhase("idle");
          activeIdRef.current = null;
          return;
        }
        stopRaf();
        const msg = err instanceof Error ? err.message : "Unable to reach Clarity AI.";
        setError(msg);
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantId || m.text.trim().length > 0)
        );
        setPhase("idle");
        activeIdRef.current = null;
      }
    },
    [data, messages, phase, startRevealLoop, stopRaf]
  );

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
    streamEndedRef.current = true;
    stopRaf();
    setPhase("idle");
    activeIdRef.current = null;
  }, [stopRaf]);

  const regenerateLast = useCallback(() => {
    if (phase !== "idle") return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === "user");
    if (lastUserIdx === -1) return;
    const actualIdx = messages.length - 1 - lastUserIdx;
    const promptText = messages[actualIdx].text;
    const prefix = messages.slice(0, actualIdx);
    void sendMessage(promptText, prefix);
  }, [messages, phase, sendMessage]);

  const clearMessages = useCallback(() => {
    abortRef.current?.abort();
    stopRaf();
    setMessages([]);
    setError(null);
    setPhase("idle");
    activeIdRef.current = null;
  }, [stopRaf]);

  return {
    messages,
    phase,
    isBusy: phase !== "idle",
    activeStreamingId: activeIdRef.current,
    error,
    sendMessage,
    stopGenerating,
    regenerateLast,
    clearMessages,
  };
}
