import { computeHabitStreak, getWeekDates, toIsoDate } from "../data/seed";
import type {
  AiActionProposal,
  AiVoiceName,
  AutomationRule,
  ChatAttachment,
  DailyBriefResult,
  DiagramAnalysisResult,
  FlashcardLevel,
  GroundingSource,
  LifeDomain,
  StudioMode,
  TriageResult,
  WorkspaceData,
} from "../types";

const VALID_DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

export function normalizeDomain(raw: string): LifeDomain {
  const match = VALID_DOMAINS.find((d) => d.toLowerCase() === raw.trim().toLowerCase());
  return match ?? "Personal";
}

export function buildWorkspaceSnapshot(data: WorkspaceData) {
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), data.weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));
  const sleepEntries = Object.entries(data.wellness?.sleepLogs ?? {}).sort((a, b) =>
    b[0].localeCompare(a[0])
  );
  const latestSleep = sleepEntries[0]?.[1];

  return {
    userName: data.userName,
    language: data.language ?? "en-GB",
    timezone: data.timezone,
    dailyFocusLimit: data.dailyFocusLimit,
    dailyIntention: data.dailyIntention,
    todaySteps: data.stepLogs[todayIso] ?? 0,
    dailyStepGoal: data.dailyStepGoal,
    hydrationMl: data.wellness?.hydrationLogs?.[todayIso] ?? 0,
    hydrationGoalMl: data.wellness?.hydrationGoalMl ?? 2250,
    recentSleepHours: latestSleep?.hours,
    recentSleepQuality: latestSleep?.quality,
    focusMinutesToday: data.focusMinutesToday?.[todayIso] ?? 0,
    recentMood: data.reflections[0]?.mood,
    recentReflections: data.reflections.slice(0, 3).map((r) => ({
      date: r.date,
      mood: r.mood,
      win: r.win,
      letGo: r.letGo,
    })),
    memoryNotes: (data.memoryNotes ?? []).map((m) => ({
      category: m.category,
      text: m.text,
    })),
    milestones: (data.milestones ?? []).slice(0, 6).map((m) => ({
      date: m.date,
      title: m.title,
      domain: m.domain,
    })),
    activeAutomations: (data.automations ?? [])
      .filter((a) => a.enabled)
      .map((a) => `${a.name} (${a.trigger})`),
    focusTasks: data.tasks
      .filter((t) => t.status === "focus")
      .map((t) => ({
        id: t.id,
        title: t.title,
        domain: t.domain,
        scope: t.scope ?? "personal",
        estimateMinutes: t.estimateMinutes,
      })),
    inboxTasks: data.tasks
      .filter((t) => t.status === "inbox")
      .map((t) => ({
        id: t.id,
        title: t.title,
        domain: t.domain,
        scope: t.scope ?? "personal",
        estimateMinutes: t.estimateMinutes,
      })),
    scheduledTasks: data.tasks
      .filter((t) => t.status === "scheduled")
      .map((t) => ({ id: t.id, title: t.title, domain: t.domain, dueDate: t.dueDate })),
    blocks: data.blocks
      .filter((b) => b.date === todayIso)
      .map((b) => ({ title: b.title, startTime: b.startTime, endTime: b.endTime })),
    habits: data.habits
      .filter((h) => h.active)
      .map((h) => ({
        name: h.name,
        completedThisWeek: h.completedDates.filter((d) => weekIsoSet.has(d)).length,
        targetPerWeek: h.targetPerWeek,
        streakDays: computeHabitStreak(h.completedDates),
      })),
    notes: data.notes.slice(0, 8).map((n) => ({
      title: n.title,
      domain: n.domain,
      scope: n.scope ?? "personal",
      pinned: n.pinned,
      excerpt: n.content.slice(0, 180),
    })),
    subscriptions: data.subscriptions.map((s) => ({
      id: s.id,
      name: s.name,
      monthlyEquivalent: s.cadence === "yearly" ? s.amount / 12 : s.amount,
      status: s.status,
      scope: s.scope ?? "personal",
      nextBillingDate: s.nextBillingDate,
    })),
    projects: (data.projects ?? []).slice(0, 8).map((p) => ({
      title: p.title,
      domain: p.domain,
      goal: p.goal,
      status: p.status,
      deadline: p.deadline,
      blocker: p.blocker,
      progressPct: p.progressPct,
    })),
    monthlyBudgetLimit: data.monthlyBudgetLimit ?? 0,
    savingsGoals: (data.savingsGoals ?? []).map((g) => ({
      title: g.title,
      currentAmount: g.currentAmount,
      targetAmount: g.targetAmount,
    })),
  };
}

export async function runTriageAi(message: string, data: WorkspaceData): Promise<TriageResult> {
  const res = await fetch("/api/oneless/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "triage",
      message,
      snapshot: buildWorkspaceSnapshot(data),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.result as TriageResult;
}

export async function runDailyBriefAi(data: WorkspaceData): Promise<DailyBriefResult> {
  const res = await fetch("/api/oneless/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "brief",
      snapshot: buildWorkspaceSnapshot(data),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.result as DailyBriefResult;
}

export async function proposeAiActions(params: {
  userMessage: string;
  assistantReply: string;
  data: WorkspaceData;
}): Promise<AiActionProposal[]> {
  try {
    const res = await fetch("/api/oneless/ai/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userMessage: params.userMessage,
        assistantReply: params.assistantReply,
        snapshot: buildWorkspaceSnapshot(params.data),
      }),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { actions?: AiActionProposal[] };
    return Array.isArray(json.actions) ? json.actions : [];
  } catch {
    return [];
  }
}

export async function generateDiagramAi(params: {
  topic: string;
  kind: "possibility" | "root_cause" | "decision" | "learning";
  data: WorkspaceData;
}): Promise<DiagramAnalysisResult> {
  const res = await fetch("/api/oneless/ai/diagram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic: params.topic,
      kind: params.kind,
      snapshot: buildWorkspaceSnapshot(params.data),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Failed to generate map (${res.status})`);
  }
  return json.result as DiagramAnalysisResult;
}

export async function transcribeAudioBlob(params: {
  audioBase64: string;
  mimeType: string;
  language: string;
}): Promise<string> {
  const res = await fetch("/api/oneless/ai/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Transcription failed (${res.status})`);
  }
  return typeof json.text === "string" ? json.text : "";
}

export async function synthesizeVoiceWav(params: {
  text: string;
  voiceName: AiVoiceName;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch("/api/oneless/ai/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Speech synthesis failed (${res.status})`);
  }
  return {
    audioBase64: String(json.audioBase64 || ""),
    mimeType: String(json.mimeType || "audio/wav"),
  };
}

export async function generateFlashcardsAi(params: {
  topic: string;
  level: FlashcardLevel;
  notes?: string;
  data: WorkspaceData;
}): Promise<Array<{ topic: string; level: FlashcardLevel; question: string; answer: string }>> {
  const res = await fetch("/api/oneless/ai/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic: params.topic,
      level: params.level,
      notes: params.notes,
      snapshot: buildWorkspaceSnapshot(params.data),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Flashcard generation failed (${res.status})`);
  }
  return Array.isArray(json.cards) ? json.cards : [];
}

export async function generateWorkflowAi(params: {
  prompt: string;
  data: WorkspaceData;
}): Promise<Omit<AutomationRule, "id">> {
  const res = await fetch("/api/oneless/ai/workflow", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: params.prompt,
      snapshot: buildWorkspaceSnapshot(params.data),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || `Workflow builder failed (${res.status})`);
  }
  return json.rule as Omit<AutomationRule, "id">;
}

function processSseBlock(
  block: string,
  onChunk: (chunk: string) => void,
  onSources?: (sources: GroundingSource[]) => void
) {
  const dataLines = block
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => line.slice(6).trim())
    .filter(Boolean);

  for (const payloadRaw of dataLines) {
    let payload: {
      chunk?: string;
      sources?: GroundingSource[];
      done?: boolean;
      error?: string;
    };
    try {
      payload = JSON.parse(payloadRaw) as {
        chunk?: string;
        sources?: GroundingSource[];
        done?: boolean;
        error?: string;
      };
    } catch {
      continue;
    }
    if (payload.error) {
      throw new Error(payload.error);
    }
    if (payload.chunk) {
      onChunk(payload.chunk);
    }
    if (Array.isArray(payload.sources) && payload.sources.length > 0) {
      onSources?.(payload.sources);
    }
  }
}

export async function streamClarityChat(params: {
  message: string;
  history: Array<{ role: "user" | "model"; text: string }>;
  data: WorkspaceData;
  studioMode?: StudioMode;
  attachments?: ChatAttachment[];
  onChunk: (chunk: string) => void;
  onSources?: (sources: GroundingSource[]) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const sanitizedAttachments = (params.attachments ?? []).map((a) => ({
    name: a.name,
    mimeType: a.mimeType,
    kind: a.kind,
    base64Data: a.base64Data,
    textContent: a.textContent,
  }));

  const res = await fetch("/api/oneless/ai/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      studioMode: params.studioMode,
      attachments: sanitizedAttachments,
      snapshot: buildWorkspaceSnapshot(params.data),
    }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || `Request failed (${res.status})`);
  }

  if (!res.body) {
    throw new Error("Streaming response not supported by browser.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      processSseBlock(block, params.onChunk, params.onSources);
    }
  }

  const trailing = buffer + decoder.decode();
  if (trailing.trim()) {
    for (const block of trailing.split("\n\n")) {
      if (block.trim()) {
        processSseBlock(block, params.onChunk, params.onSources);
      }
    }
  }
}
