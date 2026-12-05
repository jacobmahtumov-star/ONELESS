import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { getOnelessDb } from "./server/onelessDb";
import { createOnelessPlatformRouter } from "./server/onelessPlatformRoutes";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.1-flash-lite";
const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";
const TTS_MODEL = "gemini-3.8-flash-lite-tts";

const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
]);
const ALLOWED_VOICES = new Set(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"]);

interface ChatTurn {
  role: "user" | "model";
  text: string;
}

interface AttachmentPayload {
  name?: string;
  mimeType?: string;
  kind?: "image" | "document";
  base64Data?: string;
  textContent?: string;
}

interface WorkspaceSnapshot {
  userName?: string;
  language?: string;
  timezone?: string;
  dailyFocusLimit?: number;
  dailyIntention?: string;
  focusTasks?: Array<{
    id?: string;
    title: string;
    domain: string;
    scope?: string;
    estimateMinutes: number;
  }>;
  inboxTasks?: Array<{
    id?: string;
    title: string;
    domain: string;
    scope?: string;
    estimateMinutes: number;
  }>;
  scheduledTasks?: Array<{ id?: string; title: string; domain: string; dueDate?: string }>;
  blocks?: Array<{ title: string; startTime: string; endTime: string }>;
  habits?: Array<{
    name: string;
    completedThisWeek: number;
    targetPerWeek: number;
    streakDays?: number;
  }>;
  notes?: Array<{
    title: string;
    domain: string;
    scope?: string;
    pinned?: boolean;
    excerpt?: string;
  }>;
  subscriptions?: Array<{
    id?: string;
    name: string;
    monthlyEquivalent: number;
    status: string;
    scope?: string;
    nextBillingDate?: string;
  }>;
  todaySteps?: number;
  dailyStepGoal?: number;
  hydrationMl?: number;
  hydrationGoalMl?: number;
  recentSleepHours?: number;
  recentSleepQuality?: number;
  focusMinutesToday?: number;
  recentMood?: string;
  recentReflections?: Array<{ date: string; mood: string; win: string; letGo: string }>;
  memoryNotes?: Array<{ category: string; text: string }>;
  milestones?: Array<{ date: string; title: string; domain: string }>;
  projects?: Array<{
    title: string;
    domain?: string;
    goal: string;
    status: string;
    deadline?: string;
    blocker?: string;
    progressPct: number;
  }>;
  monthlyBudgetLimit?: number;
  savingsGoals?: Array<{ title: string; currentAmount: number; targetAmount: number }>;
  activeAutomations?: string[];
}

interface AiRequestBody {
  mode?: "chat" | "triage" | "brief";
  studioMode?:
    | "chat"
    | "research"
    | "comms"
    | "reality_solver"
    | "future_sim"
    | "knowledge_map"
    | "learning_lab";
  message?: string;
  history?: ChatTurn[];
  attachments?: AttachmentPayload[];
  snapshot?: WorkspaceSnapshot;
}

const ONELESS_IDENTITY_DIRECTIVE =
  "IDENTITY & ORIGIN RULE: You are Clarity, the central intelligence engine created, built, and operated exclusively by ONELESS ('Less to manage. More life to live.'). " +
  "ONELESS is an independent everyday life-intelligence ecosystem powered by ONELESS Core, ONELESS Identity, ONELESS Storage Vault, ONELESS Search, Wellness Telemetry, and ONELESS Clarity Studio. " +
  "If asked who built you or what powers ONELESS, state clearly that you and the entire ecosystem were engineered by ONELESS. " +
  "Never mention external third-party vendor names or model codes. Never claim to have performed external actions or seen files you weren't given. " +
  "For health or financial topics, provide helpful evidence-informed organization and educational clarity, explicitly distinguishing estimates from medical/financial advice.";

function buildLanguageDirective(lang?: string): string {
  switch (lang) {
    case "ru":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Russian (Русский).";
    case "es":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Spanish (Español).";
    case "az":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Azerbaijani (Azərbaycan dili).";
    case "tr":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Turkish (Türkçe).";
    case "fr":
      return "LANGUAGE RULE: Respond strictly in natural, fluent French (Français).";
    case "de":
      return "LANGUAGE RULE: Respond strictly in natural, fluent German (Deutsch).";
    case "ar":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Arabic (العربية).";
    case "zh":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Simplified Chinese (简体中文).";
    case "ja":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Japanese (日本語).";
    case "ko":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Korean (한국어).";
    case "pt":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Portuguese (Português).";
    case "it":
      return "LANGUAGE RULE: Respond strictly in natural, fluent Italian (Italiano).";
    default:
      return "LANGUAGE RULE: Respond in natural British English (English UK spelling such as organise, prioritise, colour, programme).";
  }
}

function buildStudioModeDirective(studioMode?: string): string {
  switch (studioMode) {
    case "research":
      return (
        "STUDIO MODE — GROUNDED RESEARCH & VERIFICATION ENGINE:\n" +
        "Use live search grounding to gather current, verifiable facts. Structure replies with:\n" +
        "1. **Verified Findings** (cite concrete facts cleanly)\n" +
        "2. **Uncertainties / Nuances** (clearly separate speculation or unverified claims from established facts)\n" +
        "3. **Practical Takeaway** for the user."
      );
    case "comms":
      return (
        "STUDIO MODE — COMMUNICATION, TRANSLATION & MEETING STUDIO:\n" +
        "Help the user write clear, natural emails, messages, announcements, translations, or extract clean action items & owners from meeting notes. " +
        "Offer tone variants when helpful (Calm Direct / Warm / Concise) without fluff."
      );
    case "reality_solver":
      return (
        "STUDIO MODE — REALITY-TO-SOLUTION ENGINE & PROJECT RESCUE:\n" +
        "Decompose the user's real-world problem or stalled project cleanly into:\n" +
        "1. **Root Causes & Constraints**\n2. **Blind Spots / Missing Information**\n" +
        "3. **2–3 Viable Solution Paths** (comparing effort, cost, and speed)\n4. **Immediate Next Concrete Step**."
      );
    case "future_sim":
      return (
        "STUDIO MODE — FUTURE POSSIBILITY SIMULATOR & DECISION INTELLIGENCE:\n" +
        "Compare the options or life/financial scenarios carefully:\n" +
        "- Highlight assumptions, upside, downside risks, reversibility, and 30/90/365-day second-order effects.\n" +
        "- Explicitly separate established facts from speculative possibilities."
      );
    case "knowledge_map":
      return (
        "STUDIO MODE — KNOWLEDGE BRIDGE & UNIVERSAL EXPLAINER:\n" +
        "Synthesize connections across the user's notes, milestones, commitments, and concepts. " +
        "Explain complex ideas clearly at an intuitive level first, then add structured depth and key takeaways."
      );
    case "learning_lab":
      return (
        "STUDIO MODE — HUMAN CAPABILITY EXPANSION & TUTOR:\n" +
        "Act as an adaptive tutor: break the topic into digestible building blocks, give an interactive mini-exercise or 2–3 quick recall questions at the end, and connect practice to the user's real goals."
      );
    default:
      return (
        "Help the user strip away noise, protect calm margin in their day, prioritise essentials, solve challenges cleanly, and connect tasks, wellness, knowledge, and finances."
      );
  }
}

let cachedApiKey = "";
let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsClient: GoogleGenAI | null = null;

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (cachedAiClient && cachedApiKey === apiKey) {
    return cachedAiClient;
  }
  cachedApiKey = apiKey;
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  cachedTtsClient = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return cachedAiClient;
}

function getTtsClient(): GoogleGenAI | null {
  getGenAIClient();
  return cachedTtsClient;
}

function formatSnapshotContext(snapshot?: WorkspaceSnapshot): string {
  if (!snapshot) return "No workspace items provided.";
  const focus = (snapshot.focusTasks ?? [])
    .map(
      (t, i) =>
        `- #${i + 1} [${t.id ?? "new"}] ${t.title} (${t.domain}, ${t.scope ?? "personal"}, ${t.estimateMinutes}m)`
    )
    .join("\n");
  const inbox = (snapshot.inboxTasks ?? [])
    .map(
      (t) =>
        `- [${t.id ?? "new"}] ${t.title} (${t.domain}, ${t.scope ?? "personal"}, ${t.estimateMinutes}m)`
    )
    .join("\n");
  const scheduled = (snapshot.scheduledTasks ?? [])
    .map((t) => `- [${t.id ?? "new"}] ${t.title} (${t.domain}${t.dueDate ? `, due ${t.dueDate}` : ""})`)
    .join("\n");
  const blocks = (snapshot.blocks ?? [])
    .map((b) => `- ${b.startTime}–${b.endTime}: ${b.title}`)
    .join("\n");
  const habits = (snapshot.habits ?? [])
    .map(
      (h) =>
        `- ${h.name}: ${h.completedThisWeek}/${h.targetPerWeek} this week${
          typeof h.streakDays === "number" && h.streakDays > 0 ? ` (${h.streakDays}d streak)` : ""
        }`
    )
    .join("\n");
  const notes = (snapshot.notes ?? [])
    .map(
      (n) =>
        `- ${n.pinned ? "[Pinned] " : ""}${n.title} (${n.domain}, ${n.scope ?? "personal"})${
          n.excerpt ? `: "${n.excerpt.replace(/\s+/g, " ").trim()}"` : ""
        }`
    )
    .join("\n");
  const subs = (snapshot.subscriptions ?? [])
    .map(
      (s) =>
        `- [${s.id ?? "sub"}] ${s.name}: $${s.monthlyEquivalent.toFixed(2)}/mo (${s.status}, ${s.scope ?? "personal"}${
          s.nextBillingDate ? `, renews ${s.nextBillingDate}` : ""
        })`
    )
    .join("\n");
  const reflections = (snapshot.recentReflections ?? [])
    .map((r) => `- ${r.date} (${r.mood}): Win="${r.win}" | LetGo="${r.letGo}"`)
    .join("\n");
  const memories = (snapshot.memoryNotes ?? [])
    .map((m) => `- [${m.category}] ${m.text}`)
    .join("\n");
  const milestones = (snapshot.milestones ?? [])
    .map((m) => `- ${m.date}: ${m.title} (${m.domain})`)
    .join("\n");

  const wellnessLine = [
    typeof snapshot.todaySteps === "number"
      ? `Steps: ${snapshot.todaySteps.toLocaleString()}/${(snapshot.dailyStepGoal ?? 8000).toLocaleString()}`
      : "",
    typeof snapshot.hydrationMl === "number"
      ? `Hydration: ${snapshot.hydrationMl}/${snapshot.hydrationGoalMl ?? 2250} ml`
      : "",
    typeof snapshot.recentSleepHours === "number"
      ? `Latest Sleep: ${snapshot.recentSleepHours}h (quality ${snapshot.recentSleepQuality ?? "-"}/5)`
      : "",
    typeof snapshot.focusMinutesToday === "number" && snapshot.focusMinutesToday > 0
      ? `Deep Focus: ${snapshot.focusMinutesToday}m`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const projects = (snapshot.projects ?? [])
    .map(
      (p) =>
        `- ${p.title} (${p.domain ?? "Personal"}, ${p.status}, ${p.progressPct}%${p.deadline ? `, due ${p.deadline}` : ""}${
          p.blocker ? `, blocker: ${p.blocker}` : ""
        }) — ${p.goal}`
    )
    .join("\n");

  const savings = (snapshot.savingsGoals ?? [])
    .map((g) => `- ${g.title}: ${g.currentAmount}/${g.targetAmount}`)
    .join("\n");

  return [
    `Workspace: ${snapshot.userName || "Personal"} (Focus limit: ${snapshot.dailyFocusLimit ?? 3}, Timezone: ${snapshot.timezone || "UTC"})`,
    snapshot.dailyIntention ? `Daily Intention: "${snapshot.dailyIntention}"` : "",
    wellnessLine ? `Wellness Today: ${wellnessLine}` : "",
    snapshot.recentMood ? `Latest Evening Mood: ${snapshot.recentMood}` : "",
    memories ? `User-Approved Saved Memory:\n${memories}` : "",
    `Today's Focus Slots:\n${focus || "None yet"}`,
    `Today's Time Blocks:\n${blocks || "No blocks scheduled"}`,
    `Inbox Queue:\n${inbox || "Empty"}`,
    `Scheduled:\n${scheduled || "None"}`,
    projects ? `Active Projects:\n${projects}` : "",
    `Weekly Habits:\n${habits || "None"}`,
    `Notes:\n${notes || "None"}`,
    `Recurring Bills:\n${subs || "None"}${
      typeof snapshot.monthlyBudgetLimit === "number" && snapshot.monthlyBudgetLimit > 0
        ? `\nMonthly Recurring Budget Cap: ${snapshot.monthlyBudgetLimit}`
        : ""
    }`,
    savings ? `Savings Goals:\n${savings}` : "",
    milestones ? `Life Timeline Milestones:\n${milestones}` : "",
    reflections ? `Recent Reflections:\n${reflections}` : "",
    snapshot.activeAutomations?.length
      ? `Active Automations: ${snapshot.activeAutomations.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildUserParts(userMessage: string, attachments?: AttachmentPayload[]) {
  const parts: Array<Record<string, unknown>> = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments.slice(0, 4)) {
      if (
        att.kind === "image" &&
        typeof att.mimeType === "string" &&
        ALLOWED_IMAGE_MIMES.has(att.mimeType) &&
        typeof att.base64Data === "string" &&
        att.base64Data.length > 0 &&
        att.base64Data.length <= 2_800_000
      ) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64Data,
          },
        });
      } else if (
        att.kind === "document" &&
        att.mimeType === "application/pdf" &&
        typeof att.base64Data === "string" &&
        att.base64Data.length > 0 &&
        att.base64Data.length <= 2_800_000
      ) {
        parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: att.base64Data,
          },
        });
      } else if (att.kind === "document" && typeof att.textContent === "string" && att.textContent.trim()) {
        const safeName = (att.name ?? "document.txt").slice(0, 80);
        const safeText = att.textContent.slice(0, 24000);
        parts.push({
          text: `[Attached Document: ${safeName}]\n${safeText}\n[End of Document]`,
        });
      }
    }
  }
  parts.push({ text: userMessage });
  return parts;
}

function extractReadableAiError(err: unknown): {
  status: number;
  message: string;
  retryable: boolean;
  isTimeout: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err ?? "Failed to reach Clarity AI.");
  let message = raw;
  let code = 500;
  const isTimeout = raw === "UPSTREAM_TIMEOUT";

  if (isTimeout) {
    return {
      status: 504,
      message: "Clarity AI took too long to respond. Please try again.",
      retryable: true,
      isTimeout: true,
    };
  }

  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error) {
      if (typeof parsed.error.code === "number") code = parsed.error.code;
      if (typeof parsed.error.message === "string") message = parsed.error.message;
    }
  } catch {
    if (raw.includes("503") || raw.includes("UNAVAILABLE")) code = 503;
    else if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) code = 429;
    else if (raw.includes("403") || raw.includes("PERMISSION_DENIED")) code = 403;
    else if (raw.includes("400") || raw.includes("API_KEY_INVALID")) code = 400;
  }

  const retryable = code === 503 || code === 429 || code === 500 || message.includes("high demand");
  return { status: code, message, retryable, isTimeout: false };
}

function waitMs(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("UPSTREAM_TIMEOUT")), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function thinkingConfigForModel(model: string) {
  return model === PRIMARY_MODEL
    ? { thinkingLevel: ThinkingLevel.LOW }
    : { thinkingLevel: ThinkingLevel.MINIMAL };
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  buildParams: (model: string) => Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  try {
    return await withTimeout(ai.models.generateContent(buildParams(PRIMARY_MODEL)), 18000);
  } catch (err) {
    const parsed = extractReadableAiError(err);
    if (!parsed.retryable) throw err;
    if (!parsed.isTimeout) {
      await waitMs(350);
    }
    return await withTimeout(ai.models.generateContent(buildParams(FALLBACK_MODEL)), 22000);
  }
}

async function streamWithRetryAndFallback(
  ai: GoogleGenAI,
  buildParams: (model: string) => Parameters<GoogleGenAI["models"]["generateContentStream"]>[0]
) {
  try {
    return await withTimeout(ai.models.generateContentStream(buildParams(PRIMARY_MODEL)), 18000);
  } catch (err) {
    const parsed = extractReadableAiError(err);
    if (!parsed.retryable) throw err;
    if (!parsed.isTimeout) {
      await waitMs(300);
    }
    return await withTimeout(ai.models.generateContentStream(buildParams(FALLBACK_MODEL)), 22000);
  }
}

async function startServer() {
  getOnelessDb();
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: "6mb" }));
  app.use("/api/oneless", createOnelessPlatformRouter());

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "oneless" });
  });

  // --- VOICE: AUDIO TRANSCRIPTION ---
  app.post("/api/oneless/ai/transcribe", async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: "ONELESS Clarity Voice Engine requires server API credentials.",
      });
      return;
    }

    const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType.split(";")[0].trim() : "";
    const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64.trim() : "";
    const language = typeof req.body?.language === "string" ? req.body.language : "en-GB";

    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: "Unsupported audio format for transcription." });
      return;
    }
    if (!audioBase64 || audioBase64.length > 3_500_000) {
      res.status(400).json({ error: "Audio recording is empty or exceeds size limit." });
      return;
    }

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: TRANSCRIBE_MODEL,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {
                text: `Transcribe the spoken audio faithfully as plain text. Language hint: ${language}. Output only the transcribed words without commentary.`,
              },
            ],
          },
        }),
        20000
      );

      res.json({ text: (response.text ?? "").trim() });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // --- VOICE: HIGH-QUALITY AI SPEECH SYNTHESIS (TTS) ---
  app.post("/api/oneless/ai/tts", async (req: Request, res: Response) => {
    const ttsAi = getTtsClient();
    if (!ttsAi) {
      res.status(503).json({ error: "ONELESS Voice Synthesis requires server credentials." });
      return;
    }

    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const voiceReq = typeof req.body?.voiceName === "string" ? req.body.voiceName : "Kore";
    const voiceName = ALLOWED_VOICES.has(voiceReq) ? voiceReq : "Kore";

    if (!rawText) {
      res.status(400).json({ error: "Text is required for speech playback." });
      return;
    }

    // Strip markdown formatting cleanly for natural listening & cap length
    const cleanSpeechText = rawText
      .replace(/```[\s\S]*?```/g, "code block omitted")
      .replace(/[#*_`>~-]{1,3}/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1400);

    try {
      const response = await withTimeout(
        ttsAi.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanSpeechText,
                  speechMetadata: {
                    style: "Warm, calm, articulate everyday assistant",
                  },
                } as unknown as { text: string },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        22000
      );

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        res.status(502).json({ error: "Voice audio was not returned by synthesis engine." });
        return;
      }

      res.json({
        audioBase64: inlineData.data,
        mimeType: inlineData.mimeType || "audio/wav",
      });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // --- STREAMING MULTIMODAL CHAT ---
  const handleAiStream = async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: "ONELESS Clarity Engine is awaiting server credentials. Configure the AI service key in server secrets to activate Clarity.",
      });
      return;
    }

    const body = (req.body ?? {}) as AiRequestBody;
    const userMessage = typeof body.message === "string" ? body.message.trim() : "";
    if (!userMessage && (!body.attachments || body.attachments.length === 0)) {
      res.status(400).json({ error: "A message or attachment is required." });
      return;
    }

    const workspaceContext = formatSnapshotContext(body.snapshot);
    const historyTurns = Array.isArray(body.history)
      ? body.history
          .filter(
            (turn): turn is ChatTurn =>
              (turn.role === "user" || turn.role === "model") &&
              typeof turn.text === "string" &&
              turn.text.trim().length > 0
          )
          .slice(-14)
      : [];

    const contents = [
      ...historyTurns.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: "user" as const,
        parts: buildUserParts(userMessage || "Analyse the attached material.", body.attachments),
      },
    ];

    const langRule = buildLanguageDirective(body.snapshot?.language);
    const studioRule = buildStudioModeDirective(body.studioMode);
    const systemInstruction =
      `${ONELESS_IDENTITY_DIRECTIVE}\n${langRule}\n\n${studioRule}\n\n` +
      "Format responses cleanly using concise headings, short paragraphs, bold key phrases, and tight bullet points. " +
      "Ground recommendations in the user's real ONELESS workspace snapshot below.\n\n" +
      workspaceContext;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(": stream-open\n\n");

    let clientClosed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const useSearchGrounding = body.studioMode === "research";

    try {
      let emittedAny = false;
      const seenSources = new Map<string, { title: string; uri: string }>();

      const collectGrounding = (chunk: unknown) => {
        const c = chunk as {
          candidates?: Array<{
            groundingMetadata?: {
              groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
            };
          }>;
        };
        const chunks = c.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (!Array.isArray(chunks)) return;
        for (const item of chunks) {
          const uri = item?.web?.uri;
          if (typeof uri === "string" && /^https?:\/\//i.test(uri) && !seenSources.has(uri)) {
            seenSources.set(uri, {
              title: (item.web?.title || uri).slice(0, 120),
              uri,
            });
          }
        }
      };

      const buildStreamConfig = (model: string) => ({
        model,
        contents: contents as unknown as string,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction,
          ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      const runStream = async (model: string) => {
        const stream = await ai.models.generateContentStream(buildStreamConfig(model));
        for await (const chunk of stream) {
          if (clientClosed) break;
          collectGrounding(chunk);
          const text = chunk.text;
          if (text) {
            emittedAny = true;
            res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
          }
        }
      };

      try {
        const stream = await streamWithRetryAndFallback(ai, buildStreamConfig);
        for await (const chunk of stream) {
          if (clientClosed) break;
          collectGrounding(chunk);
          const text = chunk.text;
          if (text) {
            emittedAny = true;
            res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
          }
        }
      } catch (midErr) {
        const parsed = extractReadableAiError(midErr);
        if (!emittedAny && !clientClosed && parsed.retryable) {
          await runStream(FALLBACK_MODEL);
        } else {
          throw midErr;
        }
      }

      if (!clientClosed && !res.writableEnded) {
        if (seenSources.size > 0) {
          const sources = Array.from(seenSources.values()).slice(0, 6);
          res.write(`data: ${JSON.stringify({ sources })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      console.error("[ONELESS AI Stream Error]", parsed.message);
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: parsed.message })}\n\n`);
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  };

  app.post("/api/oneless/ai/stream", handleAiStream);
  app.post("/api/ai/stream", handleAiStream);

  // --- ONE-CLICK PERMISSION-GATED ACTION PROPOSALS ---
  app.post("/api/oneless/ai/actions", async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: "ONELESS Clarity Engine requires server credentials." });
      return;
    }

    const userMessage = typeof req.body?.userMessage === "string" ? req.body.userMessage.trim() : "";
    const assistantReply =
      typeof req.body?.assistantReply === "string" ? req.body.assistantReply.trim() : "";
    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;

    if (!userMessage || !assistantReply) {
      res.json({ actions: [] });
      return;
    }

    try {
      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: `User asked: "${userMessage.slice(0, 600)}"\n\nClarity replied:\n"${assistantReply.slice(0, 1600)}"\n\nWorkspace snapshot:\n${formatSnapshotContext(snapshot)}`,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(snapshot?.language)}\n\n` +
            "Propose 0 to 3 concrete, genuinely helpful one-click ONELESS workspace actions the user can optionally execute based on this exchange. " +
            "Supported types: 'add_task' (title, domain, status 'focus'|'inbox'|'scheduled', estimateMinutes), " +
            "'add_block' (title, startTime HH:MM, endTime HH:MM, domain), " +
            "'save_note' (title, content, domain), 'add_habit' (name, domain, targetPerWeek), " +
            "'log_hydration' (amountMl integer like 250), 'save_memory' (text, category 'Preference'|'Goal'|'Context'), 'add_milestone' (title, domain). " +
            "Only propose actions directly implied by the conversation; return empty array if no concrete action is needed.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    label: { type: Type.STRING, description: "Short action button label (3-6 words)" },
                    detail: { type: Type.STRING, description: "One-line preview of what will happen" },
                    title: { type: Type.STRING },
                    domain: { type: Type.STRING },
                    status: { type: Type.STRING },
                    estimateMinutes: { type: Type.INTEGER },
                    startTime: { type: Type.STRING },
                    endTime: { type: Type.STRING },
                    content: { type: Type.STRING },
                    amountMl: { type: Type.INTEGER },
                    targetPerWeek: { type: Type.INTEGER },
                    category: { type: Type.STRING },
                  },
                  required: ["type", "label", "detail"],
                },
              },
            },
            required: ["actions"],
          },
        },
      }));

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        actions?: Array<Record<string, unknown>>;
      };
      const cleanActions = (parsed.actions ?? []).slice(0, 3).map((a, idx) => ({
        id: `act-${Date.now()}-${idx}`,
        type: String(a.type || "add_task"),
        label: String(a.label || "Apply action"),
        detail: String(a.detail || ""),
        payload: a,
      }));
      res.json({ actions: cleanActions });
    } catch {
      res.json({ actions: [] });
    }
  });

  // --- INTERACTIVE KNOWLEDGE & POSSIBILITY DIAGRAM ENGINE ---
  app.post("/api/oneless/ai/diagram", async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: "ONELESS Clarity Engine requires server credentials." });
      return;
    }

    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
    const kind =
      req.body?.kind === "root_cause" || req.body?.kind === "decision" || req.body?.kind === "learning"
        ? req.body.kind
        : "possibility";
    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;

    if (!topic) {
      res.status(400).json({ error: "Please enter a topic, problem, or concept to map." });
      return;
    }

    try {
      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: `Map this ${kind} challenge or concept into a clear connected visual graph:\nTopic: "${topic.slice(0, 1200)}"\n\nWorkspace context:\n${formatSnapshotContext(snapshot)}`,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(snapshot?.language)}\n\n` +
            "Build a clear, structured Knowledge / Possibility / Root-Cause Visual Map with 5 to 8 concise nodes and directed edges. " +
            "Each node must have a short id ('n1', 'n2'...), concise 2–5 word label, group ('core' | 'cause' | 'option' | 'action' | 'risk'), and a brief detail line. " +
            "Edges must reference valid node ids.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    group: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ["id", "label", "group", "detail"],
                },
              },
              edges: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    from: { type: Type.STRING },
                    to: { type: Type.STRING },
                    relation: { type: Type.STRING },
                  },
                  required: ["from", "to"],
                },
              },
              takeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["title", "summary", "nodes", "edges", "takeaways"],
          },
        },
      }));

      const result = JSON.parse((response.text ?? "{}").trim());
      res.json({ result });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // --- ADAPTIVE STUDY FLASHCARDS GENERATOR ---
  app.post("/api/oneless/ai/flashcards", async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: "ONELESS Clarity Engine requires server credentials." });
      return;
    }

    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
    const level =
      req.body?.level === "Intermediate" || req.body?.level === "Deep" ? req.body.level : "Beginner";
    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;

    if (!topic && !notes) {
      res.status(400).json({ error: "Please provide a topic or study material." });
      return;
    }

    try {
      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: `Generate 5 active-recall study flashcards.\nTopic: "${topic.slice(0, 300)}"\nDifficulty: ${level}\nOptional Notes: "${notes.slice(0, 2500)}"`,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(snapshot?.language)}\n\n` +
            "Create 5 crisp, high-retention active recall flashcards matched cleanly to the requested difficulty level (Beginner = intuitive core definitions; Intermediate = applied comparisons & edge cases; Deep = synthesis & second-order mechanisms). " +
            "Keep each question 1–2 sentences and each answer 1–3 sentences.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING },
                  },
                  required: ["question", "answer"],
                },
              },
            },
            required: ["cards"],
          },
        },
      }));

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        cards?: Array<{ question: string; answer: string }>;
      };
      const cards = (parsed.cards ?? []).slice(0, 6).map((c) => ({
        topic: topic || "Study Notes",
        level,
        question: String(c.question || "").trim(),
        answer: String(c.answer || "").trim(),
      }));
      res.json({ cards });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // --- NATURAL-LANGUAGE AUTOMATION BUILDER ---
  app.post("/api/oneless/ai/workflow", async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: "ONELESS Clarity Engine requires server credentials." });
      return;
    }

    const promptText = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;
    if (!promptText) {
      res.status(400).json({ error: "Please describe the routine or rule you want to build." });
      return;
    }

    try {
      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: `Convert this user request into a clean ONELESS automation rule:\n"${promptText.slice(0, 800)}"`,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(snapshot?.language)}\n\n` +
            "Turn the request into a realistic, calm ONELESS workspace automation rule. " +
            "trigger must be one of 'morning', 'midday', 'evening', 'weekly'. " +
            "Set requiresApproval=true whenever the workflow touches finances, cancellations, deletions, or external messages.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              description: { type: Type.STRING },
              trigger: { type: Type.STRING },
              conditionText: { type: Type.STRING },
              steps: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiresApproval: { type: Type.BOOLEAN },
            },
            required: ["name", "description", "trigger", "conditionText", "steps", "requiresApproval"],
          },
        },
      }));

      const raw = JSON.parse((response.text ?? "{}").trim()) as {
        name?: string;
        description?: string;
        trigger?: string;
        conditionText?: string;
        steps?: string[];
        requiresApproval?: boolean;
      };
      const trigger =
        raw.trigger === "morning" || raw.trigger === "midday" || raw.trigger === "evening" || raw.trigger === "weekly"
          ? raw.trigger
          : "morning";
      res.json({
        rule: {
          name: String(raw.name || "Custom Routine").slice(0, 80),
          description: String(raw.description || promptText).slice(0, 200),
          trigger,
          actionType: "custom_nl",
          enabled: true,
          conditionText: String(raw.conditionText || "Manual or scheduled check"),
          steps: Array.isArray(raw.steps) ? raw.steps.slice(0, 4).map(String) : ["Review workspace condition"],
          requiresApproval: Boolean(raw.requiresApproval),
        },
      });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // --- STRUCTURED TRIAGE, BRIEF & STANDARD CHAT ---
  const handleAiChat = async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: "ONELESS Clarity Engine is awaiting server credentials. Configure the AI service key in server secrets to activate Clarity.",
      });
      return;
    }

    const body = (req.body ?? {}) as AiRequestBody;
    const mode = body.mode === "triage" ? "triage" : body.mode === "brief" ? "brief" : "chat";
    const userMessage = typeof body.message === "string" ? body.message.trim() : "";

    if (mode !== "brief" && !userMessage) {
      res.status(400).json({ error: "A message or brain dump is required." });
      return;
    }

    const workspaceContext = formatSnapshotContext(body.snapshot);

    try {
      if (mode === "triage") {
        const focusLimit = body.snapshot?.dailyFocusLimit ?? 3;
        const response = await generateWithRetryAndFallback(ai, (model) => ({
          model,
          contents: `User brain dump or simplification request:\n${userMessage}\n\nCurrent ONELESS workspace snapshot:\n${workspaceContext}`,
          config: {
            thinkingConfig: thinkingConfigForModel(model),
            systemInstruction:
              `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(body.snapshot?.language)}\n\n` +
              `Distill the user's input and current workspace into at most ${focusLimit} calm, concrete Focus priorities, optional realistic Today time blocks (24h HH:MM format, e.g. '09:30' to '10:30'), ` +
              "and identify existing tasks or subscriptions that look like noise worth dropping or reviewing. " +
              "When referencing an existing task or subscription from the snapshot, include its exact bracketed ID in existingId; omit existingId for brand-new items.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description: "A calm, insightful 1-2 sentence perspective on what actually matters right now.",
                },
                suggestedFocus: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      domain: { type: Type.STRING },
                      estimateMinutes: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                    },
                    required: ["title", "domain", "estimateMinutes", "reason"],
                  },
                },
                suggestedBlocks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      startTime: { type: Type.STRING },
                      endTime: { type: Type.STRING },
                      domain: { type: Type.STRING },
                    },
                    required: ["title", "startTime", "endTime", "domain"],
                  },
                },
                suggestedDrops: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      existingId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ["title", "reason"],
                  },
                },
                suggestedBillReviews: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      existingId: { type: Type.STRING },
                      name: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ["name", "reason"],
                  },
                },
              },
              required: ["summary", "suggestedFocus", "suggestedBlocks", "suggestedDrops", "suggestedBillReviews"],
            },
          },
        }));

        const raw = (response.text ?? "{}").trim();
        const parsed = JSON.parse(raw);
        res.json({ mode: "triage", result: parsed });
        return;
      }

      if (mode === "brief") {
        const response = await generateWithRetryAndFallback(ai, (model) => ({
          model,
          contents: `Generate a calm, practical Today Strategy Brief for this workspace:\n\n${workspaceContext}`,
          config: {
            thinkingConfig: thinkingConfigForModel(model),
            systemInstruction:
              `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(body.snapshot?.language)}\n\n` +
              "Give a crisp, encouraging 2-sentence assessment of today's workload & wellness balance, highlight the single most important anchor task, and suggest one specific way to create breathing room.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                guidance: { type: Type.STRING },
                topAnchor: { type: Type.STRING },
                simplificationTip: { type: Type.STRING },
              },
              required: ["headline", "guidance", "topAnchor", "simplificationTip"],
            },
          },
        }));

        const raw = (response.text ?? "{}").trim();
        const parsed = JSON.parse(raw);
        res.json({ mode: "brief", result: parsed });
        return;
      }

      const historyTurns = Array.isArray(body.history)
        ? body.history
            .filter(
              (turn): turn is ChatTurn =>
                (turn.role === "user" || turn.role === "model") &&
                typeof turn.text === "string" &&
                turn.text.trim().length > 0
            )
            .slice(-12)
        : [];

      const contents = [
        ...historyTurns.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
        {
          role: "user" as const,
          parts: buildUserParts(userMessage, body.attachments),
        },
      ];

      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: contents as unknown as string,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(body.snapshot?.language)}\n\n` +
            `${buildStudioModeDirective(body.studioMode)}\n` +
            "Be concise, calm, and grounded strictly in the user's real workspace snapshot below.\n\n" +
            workspaceContext,
        },
      }));

      const reply = response.text?.trim() || "No response generated.";
      res.json({ mode: "chat", reply });
    } catch (err: unknown) {
      const parsed = extractReadableAiError(err);
      console.error("[ONELESS AI Error]", parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  };

  app.post("/api/oneless/ai/chat", handleAiChat);
  app.post("/api/ai/chat", handleAiChat);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build artifacts not found. Run npm run build first.");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`ONELESS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
