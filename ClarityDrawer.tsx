import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSharedAiChat } from "../context/AiChatContext";
import { useI18n } from "../context/I18nContext";
import { useVoiceAssistant } from "../hooks/useVoiceAssistant";
import type {
  ChatAttachment,
  LifeDomain,
  MemoryNote,
  TaskStatus,
  VoicePreferences,
  WorkspaceData,
} from "../types";
import { AiProse } from "./AiProse";
import { executeSuggestedAction, readAttachmentFile } from "./ClarityView";

interface ClarityDrawerProps {
  open: boolean;
  onClose: () => void;
  data: WorkspaceData;
  onOpenFullStudio: () => void;
  onSaveNote: (input: { title: string; content: string; domain: LifeDomain }) => string;
  onAddTask?: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    notes?: string;
  }) => void;
  onAddBlock?: (input: {
    title: string;
    startTime: string;
    endTime: string;
    domain: LifeDomain;
  }) => void;
  onAddHabit?: (input: { name: string; domain: LifeDomain; targetPerWeek: number }) => void;
  onAddHydrationMl?: (deltaMl: number) => void;
  onAddMemoryNote?: (input: { text: string; category?: MemoryNote["category"] }) => void;
  onAddMilestone?: (input: { title: string; domain: LifeDomain; date?: string; note?: string }) => void;
  onUpdateVoicePreferences?: (patch: Partial<VoicePreferences>) => void;
}

export function ClarityDrawer({
  open,
  onClose,
  data,
  onOpenFullStudio,
  onSaveNote,
  onAddTask,
  onAddBlock,
  onAddHabit,
  onAddHydrationMl,
  onAddMemoryNote,
  onAddMilestone,
  onUpdateVoicePreferences,
}: ClarityDrawerProps) {
  const { t, locale } = useI18n();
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
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [appliedActions, setAppliedActions] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const voicePrefs: VoicePreferences = data.voicePreferences ?? {
    voiceName: "Kore",
    speechRate: 1.0,
    autoSpeak: false,
    useCloudTts: true,
  };

  const voice = useVoiceAssistant({
    locale,
    preferences: voicePrefs,
    onTranscriptCommit: (spoken) => {
      setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
    },
  });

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setAttachmentError(null);
    try {
      const next: ChatAttachment[] = [];
      for (const file of files.slice(0, 2)) {
        next.push(await readAttachmentFile(file));
      }
      setAttachments((prev) => [...prev, ...next].slice(0, 3));
    } catch (err: unknown) {
      setAttachmentError(err instanceof Error ? err.message : "Could not attach file.");
    }
  };

  const handleSend = (promptText: string) => {
    if ((!promptText.trim() && attachments.length === 0) || isBusy) return;
    const filesToSend = attachments;
    setInput("");
    setAttachments([]);
    setAttachmentError(null);
    void sendMessage(promptText, undefined, {
      studioMode: "chat",
      attachments: filesToSend,
      proposeActions: Boolean(onAddTask && onAddBlock),
      onCompleteReply: (replyText) => {
        if (voicePrefs.autoSpeak) {
          void voice.speakMessage(`drawer-auto-${Date.now()}`, replyText);
        }
      },
    });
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
            className="fixed inset-0 bg-black/45 backdrop-blur-[3px]"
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
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--accent-ink)]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Clarity Assistant
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Voice, files, live tasks, wellness &amp; bills
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {onUpdateVoicePreferences && (
                  <button
                    type="button"
                    onClick={() => onUpdateVoicePreferences({ autoSpeak: !voicePrefs.autoSpeak })}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                      voicePrefs.autoSpeak
                        ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    }`}
                    title={voicePrefs.autoSpeak ? "Auto-speak enabled" : "Enable auto-speak"}
                    aria-label="Toggle auto-speak"
                  >
                    {voicePrefs.autoSpeak ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                  </button>
                )}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearMessages}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    title="New conversation"
                    aria-label="New conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  aria-label="Close Clarity drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                Need Diagrams, Scenarios or Triage?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullStudio();
                }}
                className="font-medium text-[var(--accent-ink)] hover:underline"
              >
                Open Full Studio
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="space-y-4 py-4">
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Speak or type from any screen—simplifying today&apos;s priorities, trimming
                    unused subscriptions, or reorganizing your afternoon.
                  </p>
                  <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)]">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSend(prompt)}
                        className="flex w-full items-center justify-between gap-3 bg-[var(--bg-subtle)] px-4 py-3 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface)]"
                      >
                        <span>{prompt}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isActiveStream = isBusy && msg.id === activeStreamingId;
                  const isLastModel = idx === lastModelActualIdx && !isBusy && msg.text.length > 0;
                  const isSpeakingThis = voice.speakingId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-[var(--accent)] text-white whitespace-pre-wrap"
                            : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        }`}
                      >
                        {msg.role === "user" ? (
                          msg.text
                        ) : (
                          <AiProse
                            text={msg.text}
                            isThinking={isActiveStream && phase === "thinking" && !msg.text}
                            isStreaming={
                              isActiveStream && (phase === "streaming" || msg.text.length > 0)
                            }
                          />
                        )}
                      </div>

                      {msg.role === "model" &&
                        !isActiveStream &&
                        msg.sources &&
                        msg.sources.length > 0 && (
                          <div className="mt-1.5 flex max-w-[90%] flex-wrap items-center gap-1.5">
                            {msg.sources.map((src, sIdx) => (
                              <a
                                key={`${src.uri}-${sIdx}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-ink)]"
                              >
                                <span className="max-w-[140px] truncate">{src.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}

                      {msg.role === "model" &&
                        !isActiveStream &&
                        onAddTask &&
                        onAddBlock &&
                        msg.suggestedActions &&
                        msg.suggestedActions.length > 0 && (
                          <div className="mt-2 flex max-w-[90%] flex-wrap gap-1.5">
                            {msg.suggestedActions.map((act) => {
                              const key = `dr-${msg.id}-${act.id}`;
                              const done = Boolean(appliedActions[key]);
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  disabled={done}
                                  onClick={() => {
                                    executeSuggestedAction(act, {
                                      onAddTask,
                                      onAddBlock,
                                      onSaveNote,
                                      onAddHabit,
                                      onAddHydrationMl,
                                      onAddMemoryNote,
                                      onAddMilestone,
                                    });
                                    setAppliedActions((prev) => ({ ...prev, [key]: true }));
                                  }}
                                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    done
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                                      : "border-[var(--border-hairline)] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:border-[var(--border-strong)]"
                                  }`}
                                >
                                  {done ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <BookmarkCheck className="h-3 w-3" />
                                  )}
                                  <span>{done ? "Applied" : act.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                      {msg.role === "model" && msg.text.length > 0 && !isActiveStream && (
                        <div className="mt-1.5 flex items-center gap-3 pl-1">
                          <button
                            type="button"
                            onClick={() => void voice.speakMessage(msg.id, msg.text)}
                            className={`inline-flex items-center gap-1 text-[11px] transition-colors ${
                              isSpeakingThis
                                ? "font-medium text-[var(--accent-ink)]"
                                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {isSpeakingThis ? (
                              <Square className="h-2.5 w-2.5 fill-current" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            <span>{isSpeakingThis ? "Stop" : t.clarity.speakReply}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  Copied
                                </span>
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
                              const firstLine =
                                msg.text.split("\n").find((l) => l.trim()) ?? "Clarity Insight";
                              const cleanTitle = firstLine
                                .replace(/^#+\s*|\*\*/g, "")
                                .slice(0, 56);
                              onSaveNote({
                                title: cleanTitle || "Clarity Insight",
                                content: msg.text,
                                domain: "Personal",
                              });
                              setSavedNoteId(msg.id);
                              window.setTimeout(
                                () => setSavedNoteId((c) => (c === msg.id ? null : c)),
                                1800
                              );
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            {savedNoteId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {t.clarity.savedNote}
                                </span>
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
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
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

              {(error || voice.micError || attachmentError) && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  {error || voice.micError || attachmentError}
                </div>
              )}
            </div>

            {(attachments.length > 0 || voice.listening || voice.transcribing) && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-xs">
                {(voice.listening || voice.transcribing) && (
                  <div className="flex items-center gap-1.5 text-[var(--accent-ink)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>
                      {voice.transcribing
                        ? "Transcribing..."
                        : voice.interimText || t.clarity.listening}
                    </span>
                  </div>
                )}
                {attachments.map((att, idx) => (
                  <span
                    key={`${att.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
                  >
                    <span className="max-w-28 truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove attachment"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="flex items-center gap-1.5 border-t border-[var(--border-hairline)] px-3 py-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf,.txt,.md,.csv,.json"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                title="Attach file"
                aria-label="Attach file"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void voice.startListening()}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  voice.listening
                    ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400"
                    : "border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
                title={voice.listening ? "Stop voice input" : t.clarity.listenVoice}
                aria-label="Voice input"
              >
                {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.clarity.askPlaceholder}
                className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {isBusy ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>{t.clarity.stop}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && attachments.length === 0}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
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
