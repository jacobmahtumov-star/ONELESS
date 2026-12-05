import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  Brain,
  CalendarPlus,
  Check,
  Compass,
  Copy,
  ExternalLink,
  FilePlus2,
  GitFork,
  GraduationCap,
  Layers,
  Loader2,
  Mail,
  Mic,
  MicOff,
  Paperclip,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { useSharedAiChat } from "../context/AiChatContext";
import { useI18n } from "../context/I18nContext";
import { useVoiceAssistant } from "../hooks/useVoiceAssistant";
import {
  generateDiagramAi,
  generateFlashcardsAi,
  normalizeDomain,
  runTriageAi,
} from "../lib/aiClient";
import type {
  AiActionProposal,
  AiVoiceName,
  AutomationRule,
  ChatAttachment,
  DiagramAnalysisResult,
  FlashcardItem,
  FlashcardLevel,
  LifeDomain,
  MemoryNote,
  StudioMode,
  SubscriptionStatus,
  TaskStatus,
  TriageResult,
  VoicePreferences,
  WorkspaceData,
} from "../types";
import { AiProse, AiThinkingIndicator } from "./AiProse";
import { DiagramCanvas } from "./DiagramCanvas";
import {
  EmptyState,
  MetaLine,
  SectionHeader,
  SectionSurface,
  SegmentedSwitch,
} from "./ui/OnelessPrimitives";

const VOICE_OPTIONS: AiVoiceName[] = ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"];
const SPEED_OPTIONS = [0.9, 1.0, 1.15, 1.3];

export interface ClarityActionHandlers {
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
  onAddHabit?: (input: { name: string; domain: LifeDomain; targetPerWeek: number }) => void;
  onAddHydrationMl?: (deltaMl: number) => void;
  onAddMemoryNote?: (input: { text: string; category?: MemoryNote["category"] }) => void;
  onDeleteMemoryNote?: (id: string) => void;
  onAddMilestone?: (input: { title: string; domain: LifeDomain; date?: string; note?: string }) => void;
  onUpdateVoicePreferences?: (patch: Partial<VoicePreferences>) => void;
  onAddFlashcards?: (cards: Array<Omit<FlashcardItem, "id" | "confidence" | "createdAt">>) => void;
  onRateFlashcard?: (id: string, confidence: 1 | 2 | 3) => void;
  onDeleteFlashcard?: (id: string) => void;
  onAddAutomation?: (input: Omit<AutomationRule, "id">) => void;
}

interface ClarityViewProps extends ClarityActionHandlers {
  data: WorkspaceData;
}

export async function readAttachmentFile(file: File): Promise<ChatAttachment> {
  if (file.type.startsWith("image/")) {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error("Please select an image smaller than 2 MB.");
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.readAsDataURL(file);
    });
    const comma = dataUrl.indexOf(",");
    return {
      name: file.name,
      mimeType: file.type,
      kind: "image",
      base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
      previewUrl: dataUrl,
    };
  }

  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error("Please select a PDF smaller than 2 MB.");
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read PDF file."));
      reader.readAsDataURL(file);
    });
    const comma = dataUrl.indexOf(",");
    return {
      name: file.name,
      mimeType: "application/pdf",
      kind: "document",
      base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
    };
  }

  if (file.size > 512 * 1024) {
    throw new Error("Please select a text/markdown/CSV document under 512 KB.");
  }
  const textContent = await file.text();
  return {
    name: file.name,
    mimeType: file.type || "text/plain",
    kind: "document",
    textContent: textContent.slice(0, 12000),
  };
}

export function executeSuggestedAction(
  action: AiActionProposal,
  handlers: Pick<
    ClarityActionHandlers,
    | "onAddTask"
    | "onAddBlock"
    | "onSaveNote"
    | "onAddHabit"
    | "onAddHydrationMl"
    | "onAddMemoryNote"
    | "onAddMilestone"
    | "onAddAutomation"
  >
) {
  const p = action.payload ?? {};
  switch (action.type) {
    case "add_task": {
      handlers.onAddTask({
        title: String(p.title || action.label || "Untitled Task"),
        domain: normalizeDomain(String(p.domain || "Personal")),
        status: p.status === "focus" || p.status === "scheduled" ? p.status : "inbox",
        estimateMinutes: Math.max(5, Math.min(240, Number(p.estimateMinutes) || 25)),
        notes: p.notes ? String(p.notes) : action.detail,
      });
      return;
    }
    case "add_block": {
      handlers.onAddBlock({
        title: String(p.title || action.label || "Focus Block"),
        startTime: String(p.startTime || "14:00"),
        endTime: String(p.endTime || "15:00"),
        domain: normalizeDomain(String(p.domain || "Work")),
      });
      return;
    }
    case "save_note": {
      handlers.onSaveNote({
        title: String(p.title || action.label || "Clarity Note"),
        content: String(p.content || action.detail || action.label),
        domain: normalizeDomain(String(p.domain || "Personal")),
      });
      return;
    }
    case "log_hydration": {
      const ml = Math.max(100, Math.min(2000, Number(p.amountMl) || 250));
      handlers.onAddHydrationMl?.(ml);
      return;
    }
    case "add_habit": {
      handlers.onAddHabit?.({
        name: String(p.name || p.title || action.label),
        domain: normalizeDomain(String(p.domain || "Health")),
        targetPerWeek: Math.max(1, Math.min(7, Number(p.targetPerWeek) || 4)),
      });
      return;
    }
    case "save_memory": {
      const catRaw = String(p.category || "Preference");
      const category: MemoryNote["category"] =
        catRaw === "Goal" || catRaw === "Context" || catRaw === "Constraint" ? catRaw : "Preference";
      handlers.onAddMemoryNote?.({
        text: String(p.text || action.detail || action.label),
        category,
      });
      return;
    }
    case "add_milestone": {
      handlers.onAddMilestone?.({
        title: String(p.title || action.label),
        domain: normalizeDomain(String(p.domain || "Personal")),
        note: action.detail,
      });
      return;
    }
    case "create_automation": {
      const trig = String(p.trigger || "morning");
      const trigger =
        trig === "midday" || trig === "evening" || trig === "weekly" ? trig : "morning";
      const steps = Array.isArray(p.steps)
        ? p.steps.map((s) => String(s)).filter(Boolean).slice(0, 5)
        : [action.detail].filter(Boolean);
      handlers.onAddAutomation?.({
        name: String(p.name || action.label || "Custom Rule"),
        description: String(p.description || action.detail || "Workspace rule"),
        trigger,
        actionType: "custom_nl",
        enabled: true,
        conditionText: p.conditionText ? String(p.conditionText) : undefined,
        steps,
        requiresApproval: Boolean(p.requiresApproval),
      });
      return;
    }
    default: {
      handlers.onAddTask({
        title: String(p.title || action.label || "Next Step"),
        domain: "Personal",
        status: "inbox",
        estimateMinutes: 20,
        notes: action.detail,
      });
    }
  }
}

export function ClarityView({
  data,
  onAddTask,
  onAddBlock,
  onSaveNote,
  onUpdateTaskStatus,
  onUpdateSubscriptionStatus,
  onAddHabit,
  onAddHydrationMl,
  onAddMemoryNote,
  onDeleteMemoryNote,
  onAddMilestone,
  onUpdateVoicePreferences,
  onAddFlashcards,
  onRateFlashcard,
  onDeleteFlashcard,
  onAddAutomation,
}: ClarityViewProps) {
  const { t, locale } = useI18n();
  const [studioMode, setStudioMode] = useState<StudioMode>("chat");
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [newMemoryCategory, setNewMemoryCategory] = useState<MemoryNote["category"]>("Preference");

  const [dumpText, setDumpText] = useState("");
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [addedItems, setAddedItems] = useState<Record<string, boolean>>({});
  const [actedDrops, setActedDrops] = useState<Record<string, boolean>>({});
  const [actedBills, setActedBills] = useState<Record<string, boolean>>({});

  const [diagramTopic, setDiagramTopic] = useState("");
  const [diagramKind, setDiagramKind] = useState<
    "possibility" | "root_cause" | "decision" | "learning"
  >("possibility");
  const [diagramLoading, setDiagramLoading] = useState(false);
  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [diagramResult, setDiagramResult] = useState<DiagramAnalysisResult | null>(null);
  const [knowledgeQuery, setKnowledgeQuery] = useState("");

  const [flashTopic, setFlashTopic] = useState("");
  const [flashNotes, setFlashNotes] = useState("");
  const [flashLevel, setFlashLevel] = useState<FlashcardLevel>("Beginner");
  const [flashLoading, setFlashLoading] = useState(false);
  const [flashError, setFlashError] = useState<string | null>(null);
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({});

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
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [appliedActions, setAppliedActions] = useState<Record<string, boolean>>({});
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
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
      if (studioMode === "triage") {
        setDumpText((prev) => (prev ? `${prev} ${spoken}` : spoken));
      } else {
        setChatInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    },
  });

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

  const handleGenerateDiagram = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = diagramTopic.trim();
    if (!topic || diagramLoading) return;
    setDiagramLoading(true);
    setDiagramError(null);
    try {
      const res = await generateDiagramAi({ topic, kind: diagramKind, data });
      setDiagramResult(res);
    } catch (err: unknown) {
      setDiagramError(err instanceof Error ? err.message : "Could not generate visual map.");
    } finally {
      setDiagramLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setAttachmentError(null);
    try {
      const next: ChatAttachment[] = [];
      for (const file of files.slice(0, 3)) {
        next.push(await readAttachmentFile(file));
      }
      setAttachments((prev) => [...prev, ...next].slice(0, 4));
    } catch (err: unknown) {
      setAttachmentError(err instanceof Error ? err.message : "Could not attach file.");
    }
  };

  const sendWithMode = (promptText: string) => {
    if ((!promptText.trim() && attachments.length === 0) || isBusy) return;
    const filesToSend = attachments;
    setChatInput("");
    setAttachments([]);
    setAttachmentError(null);
    void sendMessage(promptText, undefined, {
      studioMode,
      attachments: filesToSend,
      proposeActions: true,
      onCompleteReply: (replyText) => {
        if (voicePrefs.autoSpeak) {
          void voice.speakMessage(`auto-${Date.now()}`, replyText);
        }
      },
    });
  };

  const handleGenerateFlashcards = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!flashTopic.trim() && !flashNotes.trim()) || flashLoading || !onAddFlashcards) return;
    setFlashLoading(true);
    setFlashError(null);
    try {
      const cards = await generateFlashcardsAi({
        topic: flashTopic.trim(),
        level: flashLevel,
        notes: flashNotes.trim() || undefined,
        data,
      });
      onAddFlashcards(cards);
      setFlashTopic("");
      setFlashNotes("");
    } catch (err: unknown) {
      setFlashError(err instanceof Error ? err.message : "Could not generate flashcards.");
    } finally {
      setFlashLoading(false);
    }
  };

  const modeMeta: Array<{
    id: StudioMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    description: string;
    starters: string[];
  }> = [
    {
      id: "chat",
      label: t.clarity.chatTab,
      icon: Sparkles,
      description:
        "Unified everyday intelligence grounded in your tasks, schedule, wellness, notes, and bills.",
      starters: [
        "Review my Focus list and inbox — what should I simplify or drop today?",
        "Which recurring bills look like candidates to cancel or trim?",
        "Plan a calm, realistic afternoon schedule from my open tasks, sleep, and steps.",
      ],
    },
    {
      id: "research",
      label: "Research",
      icon: Search,
      description:
        "Web-search grounded research with verifiable sources and clear separation of confirmed facts vs nuances.",
      starters: [
        "Research the latest evidence-based recommendations on afternoon caffeine timing and sleep quality.",
        "Compare standard savings account benchmarks and current inflation considerations calmly.",
        "Summarize verified facts and common misconceptions around ultra-processed foods.",
      ],
    },
    {
      id: "comms",
      label: "Comms & Drafts",
      icon: Mail,
      description:
        "Draft and polish emails, translate clearly across 13 languages, or extract clean action items from meeting notes.",
      starters: [
        "Draft a polite, concise email declining a non-essential meeting while proposing an async update.",
        "Turn messy meeting notes into clear Decisions, Action Items, and Owners (I will paste notes next).",
        "Translate my short message cleanly into Spanish, French, and German with natural tone.",
      ],
    },
    {
      id: "reality_solver",
      label: "Reality Solver",
      icon: Wrench,
      description:
        "Diagnose messy real-world obstacles, rescue stalled projects, and turn them into concrete action plans.",
      starters: [
        "My week feels overloaded and behind schedule — diagnose the bottleneck and build a rescue plan.",
        "Break down a complex project I have been avoiding into tiny 15-minute first steps.",
        "Spot blind spots and recurring friction patterns in my current workspace.",
      ],
    },
    {
      id: "future_sim",
      label: "Scenario Lab",
      icon: Compass,
      description:
        "Discover overlooked possibilities, stress-test big choices, and compare best, likely, and fallback paths.",
      starters: [
        "Explore 3 unconventional possibilities for freeing up 5 hours a week without cutting quality.",
        "Compare best-case, realistic, and risk scenarios before I commit to a new side project.",
        "How would my monthly runway change if I rebalance my bills and energy this quarter?",
      ],
    },
    {
      id: "knowledge_map",
      label: "Knowledge & Maps",
      icon: GitFork,
      description:
        "Generate interactive visual diagrams, connect notes across subjects, and explore root causes.",
      starters: [
        "Connect themes across my current Notes, Tasks, and Milestones and point out missing links.",
        "Explain how behavioural psychology, sleep, and task limits interact to prevent burnout.",
      ],
    },
    {
      id: "learning_lab",
      label: "Learning Lab",
      icon: GraduationCap,
      description:
        "Adaptive learning coach with interactive flashcards, spaced confidence rating, and Beginner-to-Deep mastery.",
      starters: [
        "Teach me the fundamentals of personal cash-flow forecasting in 3 simple mental models.",
        "Turn my pinned notes into a 5-question active recall quiz.",
      ],
    },
    {
      id: "triage",
      label: t.clarity.triageTab,
      icon: Layers,
      description:
        "Paste unfiltered worries or voice notes to extract essentials, time blocks, drops, and bill reviews.",
      starters: [],
    },
  ];

  const activeMeta = modeMeta.find((m) => m.id === studioMode) ?? modeMeta[0];
  const lastModelIdx = [...messages].reverse().findIndex((m) => m.role === "model");
  const lastModelActualIdx = lastModelIdx === -1 ? -1 : messages.length - 1 - lastModelIdx;

  const crossWorkspaceMatches = useMemo(() => {
    const q = knowledgeQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ kind: string; title: string; detail: string }> = [];
    data.notes.forEach((n) => {
      if (n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)) {
        results.push({ kind: "Note", title: n.title, detail: n.content.slice(0, 120) });
      }
    });
    data.tasks.forEach((tk) => {
      if (tk.title.toLowerCase().includes(q) || (tk.notes ?? "").toLowerCase().includes(q)) {
        results.push({ kind: `Task (${tk.status})`, title: tk.title, detail: tk.notes ?? tk.domain });
      }
    });
    (data.milestones ?? []).forEach((ms) => {
      if (ms.title.toLowerCase().includes(q) || (ms.note ?? "").toLowerCase().includes(q)) {
        results.push({ kind: "Milestone", title: ms.title, detail: `${ms.date} · ${ms.domain}` });
      }
    });
    return results.slice(0, 8);
  }, [data.milestones, data.notes, data.tasks, knowledgeQuery]);

  return (
    <div className="space-y-6">
      {/* Studio Header & Mode Switcher */}
      <SectionSurface className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {t.clarity.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{activeMeta.description}</p>
          </div>

          <button
            type="button"
            onClick={() => setMemoryOpen((v) => !v)}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
              memoryOpen
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            }`}
          >
            <Brain className="h-4 w-4" />
            <span>Memory</span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {(data.memoryNotes ?? []).length}
            </span>
          </button>
        </div>

        <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
          <SegmentedSwitch
            value={studioMode}
            onChange={setStudioMode}
            options={modeMeta.map((mode) => {
              const Icon = mode.icon;
              return {
                id: mode.id,
                label: mode.label,
                icon: <Icon className="h-3.5 w-3.5" />,
              };
            })}
          />
        </div>
      </SectionSurface>

      {/* User-Controlled Memory Drawer */}
      {memoryOpen && (
        <SectionSurface>
          <SectionHeader
            title="User-Controlled Clarity Memory"
            subtitle="Explicit preferences, goals, and constraints Clarity respects across every session. Edit or delete anytime."
            icon={<Brain className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => setMemoryOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                aria-label="Close memory panel"
              >
                <X className="h-4 w-4" />
              </button>
            }
          />

          <div className="p-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newMemoryText.trim() || !onAddMemoryNote) return;
                onAddMemoryNote({ text: newMemoryText, category: newMemoryCategory });
                setNewMemoryText("");
              }}
              className="flex flex-wrap gap-2"
            >
              <select
                value={newMemoryCategory}
                onChange={(e) => setNewMemoryCategory(e.target.value as MemoryNote["category"])}
                className="oneless-input h-10 px-3 text-xs font-medium"
              >
                <option value="Preference">Preference</option>
                <option value="Goal">Goal</option>
                <option value="Context">Context</option>
                <option value="Constraint">Constraint</option>
              </select>
              <input
                type="text"
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                placeholder="e.g., I do best with deep analytical work before 11:30 AM and avoid late meetings..."
                className="oneless-input h-10 min-w-[220px] flex-1 px-3 text-xs"
              />
              <button
                type="submit"
                disabled={!newMemoryText.trim() || !onAddMemoryNote}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Save Memory</span>
              </button>
            </form>

            {(data.memoryNotes ?? []).length === 0 ? (
              <EmptyState
                title="No memory notes saved yet"
                description="Add a preference, goal, or constraint above so Clarity tailors advice automatically."
                className="py-8"
              />
            ) : (
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                {(data.memoryNotes ?? []).map((mem) => (
                  <li key={mem.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
                        {mem.category}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-primary)]">
                        {mem.text}
                      </p>
                    </div>
                    {onDeleteMemoryNote && (
                      <button
                        type="button"
                        onClick={() => onDeleteMemoryNote(mem.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        aria-label="Delete memory note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SectionSurface>
      )}

      {/* Knowledge & Maps Visual Diagrammer + Cross-Workspace Search */}
      {studioMode === "knowledge_map" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <SectionSurface className="lg:col-span-7">
              <SectionHeader
                title="Visual Knowledge & Possibility Diagrammer"
                subtitle="Turn any question, problem, or idea into an interactive node-and-edge diagram connected to your workspace."
                icon={<GitFork className="h-4 w-4" />}
              />
              <form onSubmit={handleGenerateDiagram} className="p-5">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={diagramTopic}
                    onChange={(e) => setDiagramTopic(e.target.value)}
                    placeholder="e.g., How can I ship my product faster while keeping evening calm?"
                    className="oneless-input h-10 min-w-[200px] flex-1 px-3 text-xs"
                  />
                  <select
                    value={diagramKind}
                    onChange={(e) =>
                      setDiagramKind(
                        e.target.value as "possibility" | "root_cause" | "decision" | "learning"
                      )
                    }
                    className="oneless-input h-10 px-3 text-xs font-medium"
                  >
                    <option value="possibility">Possibility Discovery Map</option>
                    <option value="root_cause">Root-Cause Analysis</option>
                    <option value="decision">Decision &amp; Trade-Offs</option>
                    <option value="learning">Concept Learning Map</option>
                  </select>
                  <button
                    type="submit"
                    disabled={diagramLoading || !diagramTopic.trim()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  >
                    {diagramLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{diagramLoading ? "Mapping..." : "Generate Map"}</span>
                  </button>
                </div>
                {diagramError && (
                  <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{diagramError}</p>
                )}
              </form>
            </SectionSurface>

            <SectionSurface className="lg:col-span-5">
              <SectionHeader
                title="Cross-Workspace Knowledge Search"
                icon={<BookOpen className="h-4 w-4" />}
              />
              <div className="p-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={knowledgeQuery}
                    onChange={(e) => setKnowledgeQuery(e.target.value)}
                    placeholder="Search across notes, tasks & milestones..."
                    className="oneless-input h-10 w-full pr-3 pl-9 text-xs"
                  />
                </div>
                {knowledgeQuery.trim() && (
                  <div className="mt-3 max-h-40 divide-y divide-[var(--border-hairline)] overflow-y-auto border-t border-[var(--border-hairline)]">
                    {crossWorkspaceMatches.length === 0 ? (
                      <p className="py-3 text-xs text-[var(--text-secondary)]">
                        No workspace items match &quot;{knowledgeQuery}&quot;.
                      </p>
                    ) : (
                      crossWorkspaceMatches.map((m, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            void sendWithMode(
                              `Connect this workspace item (${m.kind}: "${m.title}") with my other goals and show next steps.`
                            )
                          }
                          className="flex w-full items-start justify-between gap-2 py-2.5 text-left text-xs transition-colors hover:bg-[var(--bg-subtle)]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] font-medium text-[var(--accent-ink)]">
                              {m.kind}:{" "}
                            </span>
                            <span className="font-medium text-[var(--text-primary)]">{m.title}</span>
                          </div>
                          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </SectionSurface>
          </div>

          {diagramResult && (
            <DiagramCanvas
              diagram={diagramResult}
              onSaveAsNote={(title, content) => onSaveNote({ title, content, domain: "Personal" })}
              onExploreNode={(nodeLabel) =>
                sendWithMode(
                  `Explain "${nodeLabel}" in depth in relation to "${diagramResult.title}".`
                )
              }
            />
          )}
        </div>
      )}

      {/* Learning Lab Interactive Active-Recall Flashcard Deck */}
      {studioMode === "learning_lab" && onAddFlashcards && (
        <SectionSurface>
          <SectionHeader
            title="Adaptive Flashcard & Active Recall Studio"
            subtitle="Generate difficulty-tailored recall cards from any topic or pasted notes, flip to test memory, and track mastery."
            icon={<GraduationCap className="h-4 w-4" />}
            action={
              <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                {(data.flashcards ?? []).length} saved cards
              </span>
            }
          />

          <div className="p-5">
            <form
              onSubmit={handleGenerateFlashcards}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
            >
              <input
                type="text"
                value={flashTopic}
                onChange={(e) => setFlashTopic(e.target.value)}
                placeholder="Topic (e.g., Compound Interest, Cognitive Load, Python Async)..."
                className="oneless-input h-10 px-3 text-xs sm:col-span-5"
              />
              <input
                type="text"
                value={flashNotes}
                onChange={(e) => setFlashNotes(e.target.value)}
                placeholder="Optional study excerpt or notes..."
                className="oneless-input h-10 px-3 text-xs sm:col-span-4"
              />
              <select
                value={flashLevel}
                onChange={(e) => setFlashLevel(e.target.value as FlashcardLevel)}
                aria-label="Study difficulty level"
                className="oneless-input h-10 px-2.5 text-xs font-medium sm:col-span-1"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Deep">Deep</option>
              </select>
              <button
                type="submit"
                disabled={flashLoading || (!flashTopic.trim() && !flashNotes.trim())}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 sm:col-span-2"
              >
                {flashLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{flashLoading ? "Generating..." : "Create Deck"}</span>
              </button>
            </form>

            {flashError && (
              <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{flashError}</p>
            )}

            {(data.flashcards ?? []).length > 0 && (
              <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(data.flashcards ?? []).slice(0, 9).map((card) => {
                  const flipped = Boolean(flippedCardIds[card.id]);
                  return (
                    <div
                      key={card.id}
                      className="flex flex-col justify-between rounded-xl bg-[var(--bg-subtle)] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <MetaLine
                            items={[card.topic, card.level]}
                            className="font-mono text-[10px]"
                          />
                          {onDeleteFlashcard && (
                            <button
                              type="button"
                              onClick={() => onDeleteFlashcard(card.id)}
                              className="text-[var(--text-muted)] hover:text-rose-600"
                              aria-label="Delete flashcard"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFlippedCardIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                          }
                          className="mt-2.5 w-full text-left"
                        >
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
                            {flipped ? "Answer" : "Question (click to flip)"}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                            {flipped ? card.answer : card.question}
                          </p>
                        </button>
                      </div>

                      {onRateFlashcard && (
                        <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
                          <span className="text-[11px] text-[var(--text-muted)]">Mastery</span>
                          <div className="flex items-center gap-1">
                            {([1, 2, 3] as const).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => onRateFlashcard(card.id, lvl)}
                                className={`rounded-lg px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                                  card.confidence === lvl
                                    ? "bg-[var(--accent)] text-white"
                                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                }`}
                              >
                                {lvl === 1 ? "Review" : lvl === 2 ? "Good" : "Solid"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SectionSurface>
      )}

      {studioMode === "triage" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionSurface className="lg:col-span-5">
            <SectionHeader
              title="Unfiltered Brain Dump"
              subtitle="Speak or paste messy reminders, worries, or ask ONELESS to audit your existing tasks and bills together."
              icon={<Layers className="h-4 w-4" />}
              action={
                <button
                  type="button"
                  onClick={() => void voice.startListening()}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    voice.listening
                      ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                      : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {voice.listening ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  <span>{voice.listening ? "Stop Mic" : "Dictate"}</span>
                </button>
              }
            />

            <form onSubmit={handleRunTriage} className="flex flex-col p-5">
              {(voice.listening || voice.transcribing || voice.interimText) && (
                <div className="mb-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-ink)]">
                  {voice.transcribing
                    ? "Transcribing speech..."
                    : voice.interimText || t.clarity.listening}
                </div>
              )}
              <textarea
                id="brain-dump"
                rows={9}
                value={dumpText}
                onChange={(e) => setDumpText(e.target.value)}
                placeholder="Example: Need to finalize Q4 memo before 2pm, book dentist, groceries for dinner, cancel that streaming trial before Friday, clean garage shelf..."
                className="oneless-input w-full flex-1 resize-y p-3.5 text-sm"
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
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                    className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
                  >
                    Audit my workspace
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={triageLoading || !dumpText.trim()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{triageLoading ? "Distilling..." : "Simplify & Plan"}</span>
                </button>
              </div>
            </form>
          </SectionSurface>

          <SectionSurface className="p-5 lg:col-span-7">
            {triageError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {triageError}
              </div>
            )}

            {!triageResult && !triageLoading && (
              <EmptyState
                title="Ready to simplify"
                description={`Clarity Studio extracts up to ${data.dailyFocusLimit} essentials, suggests calm time blocks, and matches existing items you can drop in one click.`}
                icon={<Layers className="h-5 w-5" />}
                className="min-h-[300px]"
              />
            )}

            {triageLoading && (
              <div className="flex min-h-[300px] flex-col items-center justify-center gap-2 text-center">
                <AiThinkingIndicator label="Organizing your priorities and spotting noise..." />
              </div>
            )}

            {triageResult && !triageLoading && (
              <div className="space-y-6">
                <div className="rounded-xl bg-[var(--bg-subtle)] p-4">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">Perspective</div>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--text-primary)]">
                    {triageResult.summary}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      Suggested Essentials ({triageResult.suggestedFocus.length})
                    </div>
                    {triageResult.suggestedFocus.some(
                      (item, i) => !addedItems[`focus-${i}-${item.title}`]
                    ) && (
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
                        className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
                      >
                        Add all to Inbox
                      </button>
                    )}
                  </div>
                  <ul className="mt-2 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                    {triageResult.suggestedFocus.map((item, idx) => {
                      const key = `focus-${idx}-${item.title}`;
                      const alreadyAdded = Boolean(addedItems[key]);
                      const estMins = Math.max(5, Number(item.estimateMinutes) || 25);
                      return (
                        <li key={key} className="flex items-start justify-between gap-4 py-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {item.reason}
                            </p>
                            <MetaLine
                              items={[
                                normalizeDomain(item.domain),
                                <span key="est" className="font-mono tabular-nums">
                                  {estMins} min
                                </span>,
                              ]}
                              className="mt-1.5"
                            />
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
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white whitespace-nowrap hover:bg-[var(--accent-hover)]"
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
                                className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap hover:border-[var(--border-strong)]"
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

                {triageResult.suggestedBlocks && triageResult.suggestedBlocks.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      Suggested Day Rhythm Blocks
                    </div>
                    <ul className="mt-2 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                      {triageResult.suggestedBlocks.map((blk, idx) => {
                        const key = `blk-${idx}-${blk.title}-${blk.startTime}`;
                        const scheduled = Boolean(addedItems[key]);
                        return (
                          <li key={key} className="flex items-center justify-between gap-3 py-3.5">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {blk.title}
                              </p>
                              <MetaLine
                                items={[
                                  <span key="t" className="font-mono tabular-nums">
                                    {blk.startTime} – {blk.endTime}
                                  </span>,
                                  normalizeDomain(blk.domain),
                                ]}
                                className="mt-0.5"
                              />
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
                                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap hover:border-[var(--border-strong)]"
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

                {triageResult.suggestedDrops.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      Candidates to Defer or Drop
                    </div>
                    <ul className="mt-2 divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--bg-subtle)]">
                      {triageResult.suggestedDrops.map((drop, idx) => {
                        const matchedTask = drop.existingId
                          ? data.tasks.find((tk) => tk.id === drop.existingId)
                          : undefined;
                        const droppedNow = Boolean(actedDrops[drop.title]);
                        return (
                          <li
                            key={`${idx}-${drop.title}`}
                            className="flex items-start justify-between gap-3 px-4 py-3.5"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {drop.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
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
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-800 whitespace-nowrap hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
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

                {triageResult.suggestedBillReviews && triageResult.suggestedBillReviews.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      Recurring Bills to Review
                    </div>
                    <ul className="mt-2 divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--bg-subtle)]">
                      {triageResult.suggestedBillReviews.map((bill, idx) => {
                        const matchedSub = bill.existingId
                          ? data.subscriptions.find((s) => s.id === bill.existingId)
                          : undefined;
                        const reviewed = Boolean(actedBills[bill.name]);
                        return (
                          <li
                            key={`${idx}-${bill.name}`}
                            className="flex items-start justify-between gap-3 px-4 py-3.5"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {bill.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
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
                                className="h-8 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap hover:border-[var(--border-strong)]"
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
          </SectionSurface>
        </div>
      ) : (
        <SectionSurface className="flex h-[580px] flex-col overflow-hidden">
          {/* Voice & Grounding Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <MetaLine
                items={[
                  `${data.tasks.filter((tk) => tk.status === "focus").length} focus`,
                  `${(data.memoryNotes ?? []).length} memory`,
                  `${data.notes.length} notes`,
                ]}
              />
              {voice.speakingId && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent-ink)]">
                  <span>
                    {voice.speechState === "loading"
                      ? "Synthesizing voice..."
                      : voice.speechState === "paused"
                        ? "Paused"
                        : "Speaking"}
                  </span>
                  {voice.speechState !== "loading" && (
                    <button
                      type="button"
                      onClick={voice.togglePauseSpeech}
                      className="p-0.5 hover:opacity-75"
                      title="Pause / Resume"
                    >
                      {voice.speechState === "paused" ? (
                        <Play className="h-3 w-3" />
                      ) : (
                        <Pause className="h-3 w-3" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={voice.stopSpeaking}
                    className="p-0.5 hover:opacity-75"
                    title="Stop speaking"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onUpdateVoicePreferences && (
                <>
                  <select
                    aria-label="Voice"
                    value={voicePrefs.voiceName}
                    onChange={(e) =>
                      onUpdateVoicePreferences({ voiceName: e.target.value as AiVoiceName })
                    }
                    className="oneless-input h-8 px-2 text-xs font-medium"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        Voice: {v}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Speech rate"
                    value={voicePrefs.speechRate}
                    onChange={(e) =>
                      onUpdateVoicePreferences({ speechRate: Number(e.target.value) })
                    }
                    className="oneless-input h-8 px-2 font-mono text-xs font-medium tabular-nums"
                  >
                    {SPEED_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}x
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onUpdateVoicePreferences({ autoSpeak: !voicePrefs.autoSpeak })}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      voicePrefs.autoSpeak
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {voicePrefs.autoSpeak ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    <span>Auto-Speak</span>
                  </button>
                </>
              )}

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearMessages}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>New chat</span>
                </button>
              )}
            </div>
          </div>

          <div ref={chatScrollRef} className="flex-1 space-y-5 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {activeMeta.label} — Connected to Your Live ONELESS Ecosystem
                </p>
                <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                  Speak with the microphone, attach images or documents, or pick a starter below.
                </p>
                {activeMeta.starters.length > 0 && (
                  <div className="mt-5 w-full max-w-lg divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)]">
                    {activeMeta.starters.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendWithMode(prompt)}
                        className="flex w-full items-center justify-between gap-3 bg-[var(--bg-subtle)] px-4 py-3 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface)]"
                      >
                        <span>{prompt}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                )}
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
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[var(--accent)] text-white whitespace-pre-wrap"
                          : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      }`}
                    >
                      {msg.role === "user" ? (
                        <div>
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                              {msg.attachments.map((att, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px]"
                                >
                                  <Paperclip className="h-2.5 w-2.5" />
                                  <span>{att.name}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          <span>{msg.text}</span>
                        </div>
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
                        <div className="mt-2 flex max-w-[85%] flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            Sources:
                          </span>
                          {msg.sources.map((src, sIdx) => (
                            <a
                              key={`${src.uri}-${sIdx}`}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-ink)]"
                            >
                              <span className="max-w-[180px] truncate">{src.title}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}

                    {msg.role === "model" &&
                      !isActiveStream &&
                      msg.suggestedActions &&
                      msg.suggestedActions.length > 0 && (
                        <div className="mt-2 flex max-w-[85%] flex-wrap gap-1.5">
                          {msg.suggestedActions.map((act) => {
                            const key = `${msg.id}-${act.id}`;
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
                                    onAddAutomation,
                                  });
                                  setAppliedActions((prev) => ({ ...prev, [key]: true }));
                                }}
                                title={act.detail}
                                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
                                  done
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                                    : "border-[var(--border-hairline)] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                {done ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <BookmarkCheck className="h-3.5 w-3.5" />
                                )}
                                <span>{done ? `Applied: ${act.label}` : act.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                    {msg.role === "model" && msg.text.length > 0 && !isActiveStream && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 pl-1">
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

            {(chatError || voice.micError || voice.ttsError || attachmentError) && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {chatError || voice.micError || voice.ttsError || attachmentError}
              </div>
            )}
          </div>

          {(attachments.length > 0 || voice.listening || voice.transcribing) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-xs">
              {(voice.listening || voice.transcribing) && (
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {voice.transcribing
                      ? "Transcribing speech..."
                      : voice.interimText || t.clarity.listening}
                  </span>
                  {voice.listening && (
                    <button
                      type="button"
                      onClick={() => voice.stopListening(true)}
                      className="text-[var(--text-secondary)] underline hover:text-[var(--text-primary)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
              {attachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  <Paperclip className="h-3 w-3 text-[var(--accent-ink)]" />
                  <span className="max-w-36 truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--text-muted)] hover:text-rose-600"
                    aria-label="Remove attachment"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendWithMode(chatInput);
            }}
            className="flex items-center gap-2 border-t border-[var(--border-hairline)] px-3 py-3"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf,.txt,.md,.csv,.json"
              multiple
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              title="Attach image, PDF, or text document"
              aria-label="Attach image, PDF, or text document"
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
              aria-label={voice.listening ? "Stop voice input" : t.clarity.listenVoice}
            >
              {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.clarity.askPlaceholder}
              className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {isBusy ? (
              <button
                type="button"
                onClick={stopGenerating}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.clarity.stop}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!chatInput.trim() && attachments.length === 0}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.clarity.send}</span>
              </button>
            )}
          </form>
        </SectionSurface>
      )}
    </div>
  );
}
