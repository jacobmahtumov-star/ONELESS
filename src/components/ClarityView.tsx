import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarPlus, Check, Copy, FilePlus2, Plus, RotateCcw, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import { useSharedAiChat } from "../context/AiChatContext";
import { useI18n } from "../context/I18nContext";
import { normalizeDomain, runTriageAi } from "../lib/aiClient";
import type {
  LifeDomain,
  SubscriptionStatus,
  TaskStatus,
  TriageResult,
  WorkspaceData,
} from "../types";
import { AiProse, AiThinkingIndicator } from "./AiProse";

interface ClarityViewProps {
  data: WorkspaceData;
  onAddTask: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    notes?: string;
  }) => void;
  onAddBlock: (input: {
    title: string;
    startTime: string;
    endTime: string;
    domain: LifeDomain;
  }) => void;
  onSaveNote: (input: { title: string; content: string; domain: LifeDomain }) => string;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onUpdateSubscriptionStatus: (id: string, status: SubscriptionStatus) => void;
}

export function ClarityView({
  data,
  onAddTask,
  onAddBlock,
  onSaveNote,
  onUpdateTaskStatus,
  onUpdateSubscriptionStatus,
}: ClarityViewProps) {
  const { t } = useI18n();
  const [activeMode, setActiveMode] = useState<"triage" | "chat">("chat");

  // Brain-dump triage state
  const [dumpText, setDumpText] = useState("");
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [addedItems, setAddedItems] = useState<Record<string, boolean>>({});
  const [actedDrops, setActedDrops] = useState<Record<string, boolean>>({});
  const [actedBills, setActedBills] = useState<Record<string, boolean>>({});

  // Smooth streaming chat state
  const {
    messages,
    phase,
    isBusy,
    activeStreamingId,
    error: chatError,
    sendMessage,
    stopGenerating,
    regenerateLast,
    clearMessages,
  } = useSharedAiChat();

  const [chatInput, setChatInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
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

  const handleRunTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dumpText.trim();
    if (!trimmed || triageLoading) return;

    setTriageLoading(true);
    setTriageError(null);

    try {
      const result = await runTriageAi(trimmed, data);
      setTriageResult(result);
      setAddedItems({});
      setActedDrops({});
      setActedBills({});
    } catch (err: unknown) {
      setTriageError(err instanceof Error ? err.message : "Could not process brain dump.");
    } finally {
      setTriageLoading(false);
    }
  };

  const starterPrompts = [
    "Review my Focus list and inbox — what should I simplify or drop today?",
    "Which recurring bills look like candidates to cancel or trim?",
    "Plan a calm, realistic afternoon schedule from my open tasks and steps.",
    "Explain the ONELESS ecosystem and how Clarity was built.",
  ];

  const lastModelIdx = [...messages].reverse().findIndex((m) => m.role === "model");
  const lastModelActualIdx = lastModelIdx === -1 ? -1 : messages.length - 1 - lastModelIdx;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.clarity.heading}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.clarity.subheading}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setActiveMode("chat")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeMode === "chat"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            {t.clarity.chatTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveMode("triage")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeMode === "triage"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            {t.clarity.triageTab}
          </button>
        </div>
      </div>

      {activeMode === "triage" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleRunTriage}
            className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5"
          >
            <label htmlFor="brain-dump" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Unfiltered Brain Dump
            </label>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Paste messy reminders, worries, or ask ONELESS to audit your existing tasks and bills together.
            </p>
            <textarea
              id="brain-dump"
              rows={9}
              value={dumpText}
              onChange={(e) => setDumpText(e.target.value)}
              placeholder="Example: Need to finalize Q4 memo before 2pm, book dentist, groceries for dinner, cancel that streaming trial before Friday, clean garage shelf..."
              className="mt-4 w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-400"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setDumpText(
                      "Reply to Sarah about Tuesday's workshop, fix leaky kitchen faucet, cancel unused cloud design seat, renew car registration, sort receipts."
                    )
                  }
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Example notes
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDumpText(
                      "Audit my current workspace: pick the top 3 essentials for today, suggest 2 calm time blocks, and tell me which existing inbox tasks or subscriptions to drop."
                    )
                  }
                  className="text-xs font-medium text-violet-700 hover:text-violet-800 dark:text-violet-400 dark:hover:text-violet-300"
                >
                  Audit my workspace
                </button>
              </div>
              <button
                type="submit"
                disabled={triageLoading || !dumpText.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{triageLoading ? "Distilling..." : "Simplify & Plan"}</span>
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            {triageError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {triageError}
              </div>
            )}

            {!triageResult && !triageLoading && (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Ready to simplify
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Clarity Studio extracts up to {data.dailyFocusLimit} essentials, suggests calm time blocks, and matches existing items you can drop in one click.
                </p>
              </div>
            )}

            {triageLoading && (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-2 text-center">
                <AiThinkingIndicator label="Organizing your priorities and spotting noise..." />
              </div>
            )}

            {triageResult && !triageLoading && (
              <div className="space-y-6">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Perspective</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                    {triageResult.summary}
                  </p>
                </div>

                {/* Focus Suggestions */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Suggested Essentials ({triageResult.suggestedFocus.length})
                    </div>
                    {triageResult.suggestedFocus.some((item, i) => !addedItems[`focus-${i}-${item.title}`]) && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextAdded: Record<string, boolean> = {};
                          triageResult.suggestedFocus.forEach((item, i) => {
                            const key = `focus-${i}-${item.title}`;
                            if (!addedItems[key]) {
                              onAddTask({
                                title: item.title,
                                domain: normalizeDomain(item.domain),
                                status: "inbox",
                                estimateMinutes: Math.max(5, Number(item.estimateMinutes) || 25),
                                notes: item.reason,
                              });
                            }
                            nextAdded[key] = true;
                          });
                          setAddedItems((prev) => ({ ...prev, ...nextAdded }));
                        }}
                        className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
                      >
                        Add all to Inbox
                      </button>
                    )}
                  </div>
                  <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {triageResult.suggestedFocus.map((item, idx) => {
                      const key = `focus-${idx}-${item.title}`;
                      const alreadyAdded = Boolean(addedItems[key]);
                      const estMins = Math.max(5, Number(item.estimateMinutes) || 25);
                      return (
                        <li key={key} className="flex items-start justify-between gap-4 p-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {item.reason}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span>{normalizeDomain(item.domain)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{estMins} min</span>
                            </div>
                          </div>
                          {alreadyAdded ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                              <span>Added</span>
                            </span>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onAddTask({
                                    title: item.title,
                                    domain: normalizeDomain(item.domain),
                                    status: "focus",
                                    estimateMinutes: estMins,
                                    notes: item.reason,
                                  });
                                  setAddedItems((prev) => ({ ...prev, [key]: true }));
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Add to Today</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onAddTask({
                                    title: item.title,
                                    domain: normalizeDomain(item.domain),
                                    status: "inbox",
                                    estimateMinutes: estMins,
                                    notes: item.reason,
                                  });
                                  setAddedItems((prev) => ({ ...prev, [key]: true }));
                                }}
                                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                Inbox
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Suggested Time Blocks */}
                {triageResult.suggestedBlocks && triageResult.suggestedBlocks.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Suggested Day Rhythm Blocks
                    </div>
                    <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {triageResult.suggestedBlocks.map((blk, idx) => {
                        const key = `blk-${idx}-${blk.title}-${blk.startTime}`;
                        const scheduled = Boolean(addedItems[key]);
                        return (
                          <li key={key} className="flex items-center justify-between gap-3 p-3.5">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {blk.title}
                              </p>
                              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                {blk.startTime} – {blk.endTime} · {normalizeDomain(blk.domain)}
                              </p>
                            </div>
                            {scheduled ? (
                              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                <Check className="h-3.5 w-3.5" />
                                <span>Scheduled</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddBlock({
                                    title: blk.title,
                                    startTime: blk.startTime,
                                    endTime: blk.endTime,
                                    domain: normalizeDomain(blk.domain),
                                  });
                                  setAddedItems((prev) => ({ ...prev, [key]: true }));
                                }}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                                <span>Schedule Today</span>
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Suggested Drops */}
                {triageResult.suggestedDrops.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Candidates to Defer or Drop
                    </div>
                    <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
                      {triageResult.suggestedDrops.map((drop, idx) => {
                        const matchedTask = drop.existingId
                          ? data.tasks.find((t) => t.id === drop.existingId)
                          : undefined;
                        const droppedNow = Boolean(actedDrops[drop.title]);
                        return (
                          <li key={`${idx}-${drop.title}`} className="flex items-start justify-between gap-3 p-3.5">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                                {drop.title}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {drop.reason}
                              </p>
                            </div>
                            {matchedTask && matchedTask.status !== "dropped" && !droppedNow && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateTaskStatus(matchedTask.id, "dropped");
                                  setActedDrops((prev) => ({ ...prev, [drop.title]: true }));
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 whitespace-nowrap hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                              >
                                <X className="h-3 w-3" />
                                <span>Drop Now</span>
                              </button>
                            )}
                            {droppedNow && (
                              <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                Dropped
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Suggested Subscription Reviews */}
                {triageResult.suggestedBillReviews && triageResult.suggestedBillReviews.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Recurring Bills to Review
                    </div>
                    <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
                      {triageResult.suggestedBillReviews.map((bill, idx) => {
                        const matchedSub = bill.existingId
                          ? data.subscriptions.find((s) => s.id === bill.existingId)
                          : undefined;
                        const reviewed = Boolean(actedBills[bill.name]);
                        return (
                          <li key={`${idx}-${bill.name}`} className="flex items-start justify-between gap-3 p-3.5">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                                {bill.name}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {bill.reason}
                              </p>
                            </div>
                            {matchedSub && matchedSub.status === "active" && !reviewed && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateSubscriptionStatus(matchedSub.id, "review");
                                  setActedBills((prev) => ({ ...prev, [bill.name]: true }));
                                }}
                                className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                Flag for Review
                              </button>
                            )}
                            {reviewed && (
                              <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                Flagged
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex h-[580px] flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {messages.length > 0 && (
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-2.5 text-xs dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                Grounded in {data.tasks.filter((t) => t.status === "focus").length} focus items ·{" "}
                {data.subscriptions.filter((s) => s.status !== "cancelled").length} active bills
              </span>
              <button
                type="button"
                onClick={clearMessages}
                className="inline-flex items-center gap-1 text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>New chat</span>
              </button>
            </div>
          )}

          <div ref={chatScrollRef} className="flex-1 space-y-5 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Ask about your live workspace
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                  Smooth real-time responses grounded in your current Focus tasks, steps, time blocks, routines, and recurring bills.
                </p>
                <div className="mt-5 flex w-full max-w-lg flex-col gap-2">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800"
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
                      className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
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

            {chatError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {chatError}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim() || isBusy) return;
              const val = chatInput;
              setChatInput("");
              void sendMessage(val);
            }}
            className="flex items-center gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.clarity.askPlaceholder}
              className="flex-1 bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {isBusy ? (
              <button
                type="button"
                onClick={stopGenerating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.clarity.stop}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.clarity.send}</span>
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
