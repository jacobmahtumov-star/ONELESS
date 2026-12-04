import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export const ONELESS_DATA_DIR = path.resolve(ROOT_DIR, "data");
export const ONELESS_DB_PATH = path.join(ONELESS_DATA_DIR, "oneless.db");
export const ONELESS_STORAGE_DIR = path.join(ONELESS_DATA_DIR, "storage");

export const ONELESS_PLATFORM_VERSION = "2.0.0";
export const ONELESS_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ONELESS_MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB per vault object

export function ensureOnelessDirectories() {
  fs.mkdirSync(ONELESS_DATA_DIR, { recursive: true });
  fs.mkdirSync(ONELESS_STORAGE_DIR, { recursive: true });
}

export function getAdminEnvPasscode(): string {
  return (process.env.ONELESS_ADMIN_PASSCODE ?? "").trim();
}

export function getExternalProvidersSummary() {
  const clarityConfigured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== "" &&
      process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY"
  );

  return [
    {
      id: "clarity-ai-engine",
      name: "ONELESS Clarity Intelligence Engine",
      ownership: "ONELESS Server-Side AI Runtime",
      operator: "ONELESS Clarity Core (Server-Side Only)",
      models: ["clarity-2-pro", "clarity-2-fast"],
      configured: clarityConfigured,
      browserExposed: false,
      purpose: "Natural-language daily briefs, brain-dump triage, note distillation, and real-time workspace guidance.",
    },
  ];
}
