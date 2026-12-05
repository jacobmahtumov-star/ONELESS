import { useCallback, useEffect, useRef, useState } from "react";
import { proposeAiActions, streamClarityChat } from "../lib/aiClient";
import type {
  AiActionProposal,
  ChatAttachment,
  GroundingSource,
  StudioMode,
  WorkspaceData,
} from "../types";

export interface SmoothChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  attachments?: Array<{ name: string; kind: "image" | "document" }>;
  suggestedActions?: AiActionProposal[];
  sources?: GroundingSource[];
}

export function useSmoothAiChat(data: WorkspaceData, storageKey?: string) {
  const [messages, setMessages] = useState<SmoothChatMessage[]>(() => {
    if (!storageKey || typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SmoothChatMessage[];
      return Array.isArray(parsed)
        ? parsed.filter(
            (m) =>
              (m.role === "user" || m.role === "model") &&
              typeof m.text === "string" &&
              m.text.trim().length > 0
          )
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
          const dt = Math.min(50, Math.max(8, now - lastTick));
          lastTick = now;

          const backlog = target.length - currentLen;
          const charsPerStep = Math.max(2, Math.ceil((backlog / 20) * (dt / 16)));
          let nextLen = Math.min(target.length, currentLen + charsPerStep);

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
    async (
      promptText: string,
      overrideMessages?: SmoothChatMessage[],
      options?: {
        studioMode?: StudioMode;
        attachments?: ChatAttachment[];
        proposeActions?: boolean;
        onCompleteReply?: (replyText: string) => void;
      }
    ) => {
      const trimmed = promptText.trim();
      const atts = options?.attachments ?? [];
      if ((!trimmed && atts.length === 0) || phase !== "idle") return;

      const baseMessages = overrideMessages ?? messages;
      const history = baseMessages
        .filter((m) => m.text.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.text }));

      const effectivePrompt = trimmed || `Analyse the attached file: ${atts.map((a) => a.name).join(", ")}`;
      const userMsg: SmoothChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: effectivePrompt,
        attachments:
          atts.length > 0 ? atts.map((a) => ({ name: a.name, kind: a.kind })) : undefined,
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
          message: effectivePrompt,
          history,
          data,
          studioMode: options?.studioMode,
          attachments: atts,
          signal: controller.signal,
          onChunk: (chunk) => {
            fullReceivedRef.current += chunk;
          },
          onSources: (sources) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, sources } : m))
            );
          },
        });
        streamEndedRef.current = true;
        const completedText = fullReceivedRef.current;

        if (completedText.trim()) {
          options?.onCompleteReply?.(completedText);
        }

        if (options?.proposeActions !== false && completedText.trim() && storageKey) {
          void proposeAiActions({
            userMessage: effectivePrompt,
            assistantReply: completedText,
            data,
          }).then((actions) => {
            if (actions.length > 0) {
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, suggestedActions: actions } : m))
              );
            }
          });
        }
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
    [data, messages, phase, startRevealLoop, stopRaf, storageKey]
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
