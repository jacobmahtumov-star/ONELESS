import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Copy, FilePlus2, RotateCcw, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import { useSharedAiChat } from "../context/AiChatContext";
import { useI18n } from "../context/I18nContext";
import type { LifeDomain, WorkspaceData } from "../types";
import { AiProse } from "./AiProse";

interface ClarityDrawerProps {
  open: boolean;
  onClose: () => void;
  data: WorkspaceData;
  onOpenFullStudio: () => void;
  onSaveNote: (input: { title: string; content: string; domain: LifeDomain }) => string;
}

export function ClarityDrawer({
  open,
  onClose,
  data,
  onOpenFullStudio,
  onSaveNote,
}: ClarityDrawerProps) {
  const { t } = useI18n();
  const {
    messages,
    phase,
    isBusy,
    activeStreamingId,
    error,
    sendMessage,
    stopGenerating,
    regenerateLast,
    clearMessages,
  } = useSharedAiChat();

  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (nearBottom || isBusy) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isBusy]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const quickPrompts = [
    "What should I drop or defer today to protect margin?",
    "Review my recurring bills and spot savings.",
    "Order my Today tasks from highest impact to lowest.",
  ];

  const lastModelIdx = [...messages].reverse().findIndex((m) => m.role === "model");
  const lastModelActualIdx = lastModelIdx === -1 ? -1 : messages.length - 1 - lastModelIdx;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Clarity Assistant Drawer"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Clarity Assistant
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Reads your live tasks, steps, routines &amp; bills
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearMessages}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    title="New conversation"
                    aria-label="New conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  aria-label="Close Clarity drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
              <span className="text-slate-500 dark:text-slate-400">Need structured Brain-Dump Triage?</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullStudio();
                }}
                className="font-medium text-violet-700 hover:text-violet-800 dark:text-violet-400 dark:hover:text-violet-300"
              >
                Open Full Studio
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="space-y-4 py-4">
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Ask anything from any screen—simplifying today&apos;s priorities, trimming unused subscriptions, or reorganizing your afternoon.
                  </p>
                  <div className="space-y-2">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <span>{prompt}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isActiveStream = isBusy && msg.id === activeStreamingId;
                  const isLastModel = idx === lastModelActualIdx && !isBusy && msg.text.length > 0;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-slate-900 text-white whitespace-pre-wrap dark:bg-violet-600"
                            : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                        }`}
                      >
                        {msg.role === "user" ? (
                          msg.text
                        ) : (
                          <AiProse
                            text={msg.text}
                            isThinking={isActiveStream && phase === "thinking" && !msg.text}
                            isStreaming={isActiveStream && (phase === "streaming" || msg.text.length > 0)}
                          />
                        )}
                      </div>

                      {msg.role === "model" && msg.text.length > 0 && !isActiveStream && (
                        <div className="mt-1.5 flex items-center gap-3 pl-1">
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const firstLine = msg.text.split("\n").find((l) => l.trim()) ?? "Clarity Insight";
                              const cleanTitle = firstLine.replace(/^#+\s*|\*\*/g, "").slice(0, 56);
                              onSaveNote({
                                title: cleanTitle || "Clarity Insight",
                                content: msg.text,
                                domain: "Personal",
                              });
                              setSavedNoteId(msg.id);
                              window.setTimeout(() => setSavedNoteId((c) => (c === msg.id ? null : c)), 1800);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {savedNoteId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-600 dark:text-emerald-400">{t.clarity.savedNote}</span>
                              </>
                            ) : (
                              <>
                                <FilePlus2 className="h-3 w-3" />
                                <span>{t.clarity.saveAsNote}</span>
                              </>
                            )}
                          </button>
                          {isLastModel && (
                            <button
                              type="button"
                              onClick={regenerateLast}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Regenerate</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!input.trim() || isBusy) return;
                const val = input;
                setInput("");
                void sendMessage(val);
              }}
              className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.clarity.askPlaceholder}
                className="flex-1 bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              {isBusy ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-xs font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>{t.clarity.stop}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{t.clarity.send}</span>
                </button>
              )}
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
