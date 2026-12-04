import { computeHabitStreak, getWeekDates, toIsoDate } from "../data/seed";
import type { DailyBriefResult, LifeDomain, TriageResult, WorkspaceData } from "../types";

const VALID_DOMAINS: LifeDomain[] = ["Work", "Personal", "Health", "Home", "Finance"];

export function normalizeDomain(raw: string): LifeDomain {
  const match = VALID_DOMAINS.find((d) => d.toLowerCase() === raw.trim().toLowerCase());
  return match ?? "Personal";
}

export function buildWorkspaceSnapshot(data: WorkspaceData) {
  const todayIso = toIsoDate(new Date());
  const week = getWeekDates(new Date(), data.weekStart);
  const weekIsoSet = new Set(week.map((w) => w.iso));
  return {
    userName: data.userName,
    language: data.language ?? "en-GB",
    timezone: data.timezone,
    dailyFocusLimit: data.dailyFocusLimit,
    dailyIntention: data.dailyIntention,
    todaySteps: data.stepLogs[todayIso] ?? 0,
    dailyStepGoal: data.dailyStepGoal,
    focusMinutesToday: data.focusMinutesToday?.[todayIso] ?? 0,
    recentMood: data.reflections[0]?.mood,
    recentReflections: data.reflections.slice(0, 3).map((r) => ({
      date: r.date,
      mood: r.mood,
      win: r.win,
      letGo: r.letGo,
    })),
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
    notes: data.notes.slice(0, 6).map((n) => ({
      title: n.title,
      domain: n.domain,
      scope: n.scope ?? "personal",
      pinned: n.pinned,
      excerpt: n.content.slice(0, 140),
    })),
    subscriptions: data.subscriptions.map((s) => ({
      id: s.id,
      name: s.name,
      monthlyEquivalent: s.cadence === "yearly" ? s.amount / 12 : s.amount,
      status: s.status,
      scope: s.scope ?? "personal",
      nextBillingDate: s.nextBillingDate,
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

function processSseBlock(block: string, onChunk: (chunk: string) => void) {
  const dataLines = block
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => line.slice(6).trim())
    .filter(Boolean);

  for (const payloadRaw of dataLines) {
    let payload: { chunk?: string; done?: boolean; error?: string };
    try {
      payload = JSON.parse(payloadRaw) as {
        chunk?: string;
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
  }
}

export async function streamClarityChat(params: {
  message: string;
  history: Array<{ role: "user" | "model"; text: string }>;
  data: WorkspaceData;
  onChunk: (chunk: string) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const res = await fetch("/api/oneless/ai/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      history: params.history,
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
      processSseBlock(block, params.onChunk);
    }
  }

  // Flush any trailing bytes/block after stream ends
  const trailing = buffer + decoder.decode();
  if (trailing.trim()) {
    for (const block of trailing.split("\n\n")) {
      if (block.trim()) {
        processSseBlock(block, params.onChunk);
      }
    }
  }
}
