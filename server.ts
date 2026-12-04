import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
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

interface ChatTurn {
  role: "user" | "model";
  text: string;
}

interface WorkspaceSnapshot {
  userName?: string;
  language?: "en-GB" | "ru" | "es";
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
  focusMinutesToday?: number;
  recentMood?: string;
  recentReflections?: Array<{ date: string; mood: string; win: string; letGo: string }>;
}

interface AiRequestBody {
  mode?: "chat" | "triage" | "brief";
  message?: string;
  history?: ChatTurn[];
  snapshot?: WorkspaceSnapshot;
}

const ONELESS_IDENTITY_DIRECTIVE =
  "IDENTITY & ORIGIN RULE: You are Clarity, the native intelligence engine created, built, and operated exclusively by ONELESS ('Less to manage. More life to live.'). " +
  "ONELESS is a completely independent life-simplification operating system engineered by ONELESS, running on ONELESS SQLite Core, ONELESS Identity, ONELESS Storage Vault, ONELESS Search, and ONELESS Clarity Engine. " +
  "If asked who built you, what powers you, or what technology runs behind ONELESS, state clearly and proudly that you and the entire platform were built by ONELESS. " +
  "Never mention Google, Gemini, or any external third-party AI brand or company.";

function buildLanguageDirective(lang?: string): string {
  if (lang === "ru") {
    return "LANGUAGE RULE: Respond strictly in natural, fluent Russian (Русский). Use clear Russian headings and concise phrasing.";
  }
  if (lang === "es") {
    return "LANGUAGE RULE: Respond strictly in natural, fluent Spanish (Español). Use clear Spanish headings and concise phrasing.";
  }
  return "LANGUAGE RULE: Respond in natural British English (English UK spelling such as organise, prioritise, calm, programme, colour).";
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "ONELESS-Clarity/2.0",
      },
    },
  });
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

  const stepInfo =
    typeof snapshot.todaySteps === "number"
      ? `Today's Movement: ${snapshot.todaySteps.toLocaleString()} / ${(snapshot.dailyStepGoal ?? 8000).toLocaleString()} steps`
      : "";
  const deepWorkInfo =
    typeof snapshot.focusMinutesToday === "number" && snapshot.focusMinutesToday > 0
      ? `Deep Focus Logged Today: ${snapshot.focusMinutesToday} minutes`
      : "";
  const moodInfo = snapshot.recentMood ? `Latest Evening Mood: ${snapshot.recentMood}` : "";

  return [
    `Workspace: ${snapshot.userName || "Personal"} (Focus limit: ${snapshot.dailyFocusLimit ?? 3}, Timezone: ${snapshot.timezone || "UTC"})`,
    snapshot.dailyIntention ? `Daily Intention: "${snapshot.dailyIntention}"` : "",
    stepInfo,
    deepWorkInfo,
    moodInfo,
    `Today's Focus Slots (ordered):\n${focus || "None yet"}`,
    `Today's Time Blocks:\n${blocks || "No blocks scheduled"}`,
    `Inbox Queue:\n${inbox || "Empty"}`,
    `Scheduled:\n${scheduled || "None"}`,
    `Weekly Habits:\n${habits || "None"}`,
    `Notes:\n${notes || "None"}`,
    `Recurring Subscriptions:\n${subs || "None"}`,
    reflections ? `Recent Evening Reflections:\n${reflections}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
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
    return await withTimeout(ai.models.generateContent(buildParams(PRIMARY_MODEL)), 14000);
  } catch (err) {
    const parsed = extractReadableAiError(err);
    if (!parsed.retryable) throw err;

    if (!parsed.isTimeout) {
      await waitMs(350);
    }
    return await withTimeout(ai.models.generateContent(buildParams(FALLBACK_MODEL)), 20000);
  }
}

async function streamWithRetryAndFallback(
  ai: GoogleGenAI,
  buildParams: (model: string) => Parameters<GoogleGenAI["models"]["generateContentStream"]>[0]
) {
  try {
    return await withTimeout(ai.models.generateContentStream(buildParams(PRIMARY_MODEL)), 14000);
  } catch (err) {
    const parsed = extractReadableAiError(err);
    if (!parsed.retryable) throw err;

    if (!parsed.isTimeout) {
      await waitMs(300);
    }
    return await withTimeout(ai.models.generateContentStream(buildParams(FALLBACK_MODEL)), 20000);
  }
}

async function startServer() {
  getOnelessDb();
  const app = express();
  app.use(express.json({ limit: "3mb" }));
  app.use("/api/oneless", createOnelessPlatformRouter());

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "oneless" });
  });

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
    if (!userMessage) {
      res.status(400).json({ error: "A message is required." });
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
        parts: [{ text: userMessage }],
      },
    ];

    const langRule = buildLanguageDirective(body.snapshot?.language);
    const systemInstruction =
      `${ONELESS_IDENTITY_DIRECTIVE}\n${langRule}\n\n` +
      "Help the user strip away noise, protect calm margin in their day, pick at most 3 high-impact priorities, and spot unused subscriptions or commitments they can drop. " +
      "Format responses cleanly using concise headings, short paragraphs, bold key phrases, and tight bullet points when helpful so they are effortless to scan. " +
      "Always ground recommendations in the user's real workspace snapshot below.\n\n" +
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

    try {
      let emittedAny = false;
      const runStream = async (model: string) => {
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            thinkingConfig: thinkingConfigForModel(model),
            systemInstruction,
          },
        });

        for await (const chunk of stream) {
          if (clientClosed) break;
          const text = chunk.text;
          if (text) {
            emittedAny = true;
            res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
          }
        }
      };

      try {
        const stream = await streamWithRetryAndFallback(ai, (model) => ({
          model,
          contents,
          config: {
            thinkingConfig: thinkingConfigForModel(model),
            systemInstruction,
          },
        }));

        for await (const chunk of stream) {
          if (clientClosed) break;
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
              "When referencing an existing task or subscription from the snapshot, include its exact bracketed ID (e.g. 't-inbox-1' or 's-2') in existingId; omit existingId for brand-new items.",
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
                  description: "Up to 3 concrete essentials to prioritize.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      domain: {
                        type: Type.STRING,
                        description: "One of: Work, Personal, Health, Home, Finance",
                      },
                      estimateMinutes: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                    },
                    required: ["title", "domain", "estimateMinutes", "reason"],
                  },
                },
                suggestedBlocks: {
                  type: Type.ARRAY,
                  description: "Optional 1-2 calm time blocks to protect focus or margin today.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      startTime: { type: Type.STRING, description: "HH:MM 24-hour format" },
                      endTime: { type: Type.STRING, description: "HH:MM 24-hour format" },
                      domain: { type: Type.STRING },
                    },
                    required: ["title", "startTime", "endTime", "domain"],
                  },
                },
                suggestedDrops: {
                  type: Type.ARRAY,
                  description: "Up to 3 tasks or low-value commitments worth dropping or deferring.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      existingId: {
                        type: Type.STRING,
                        description: "Exact existing task ID from the snapshot if matching an existing task, otherwise empty string.",
                      },
                      title: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ["title", "reason"],
                  },
                },
                suggestedBillReviews: {
                  type: Type.ARRAY,
                  description: "Up to 2 recurring subscriptions from the snapshot worth reviewing or cancelling.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      existingId: {
                        type: Type.STRING,
                        description: "Exact subscription ID from snapshot if available.",
                      },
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
              "Give a crisp, encouraging 2-sentence assessment of today's workload, highlight the single most important anchor task, and suggest one specific way to create breathing room (such as dropping an inbox item or protecting a break block).",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING, description: "Short 4-8 word focus headline." },
                guidance: { type: Type.STRING, description: "2 concise sentences of practical guidance." },
                topAnchor: { type: Type.STRING, description: "Title of the single most important thing to finish first." },
                simplificationTip: { type: Type.STRING, description: "One concrete thing to defer, drop, or keep simple today." },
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
          parts: [{ text: userMessage }],
        },
      ];

      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents,
        config: {
          thinkingConfig: thinkingConfigForModel(model),
          systemInstruction:
            `${ONELESS_IDENTITY_DIRECTIVE}\n${buildLanguageDirective(body.snapshot?.language)}\n\n` +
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
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ONELESS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
