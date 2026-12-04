import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { getAdminEnvPasscode, ONELESS_SESSION_TTL_MS } from "./onelessConfig";
import {
  getOnelessDb,
  recordAuditLog,
  toPublicAccount,
  type OnelessAccountRow,
  type OnelessPublicAccount,
} from "./onelessDb";

export interface AuthenticatedRequest extends Request {
  onelessAccount?: OnelessPublicAccount;
  onelessTokenHash?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, "hex");
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function getClientIpHint(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress ?? "").slice(0, 64);
}

export function hasAnyAdminAccount(): boolean {
  const db = getOnelessDb();
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM oneless_accounts WHERE role = 'admin'")
    .get() as { cnt: number };
  return Number(row?.cnt ?? 0) > 0;
}

export function isAdminBootstrapAvailable(): boolean {
  // Always locks once an admin account exists; if ONELESS_ADMIN_PASSCODE is set in env,
  // claiming requires providing that env passcode or signing in.
  return !hasAnyAdminAccount();
}

export function createSessionForAccount(accountId: string, req: Request): {
  token: string;
  expiresAt: number;
} {
  const db = getOnelessDb();
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const expiresAt = Date.now() + ONELESS_SESSION_TTL_MS;
  const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 180);

  db.prepare(
    `INSERT INTO oneless_sessions (token_hash, account_id, expires_at, created_at, user_agent)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, accountId, expiresAt, new Date().toISOString(), userAgent);

  db.prepare("UPDATE oneless_accounts SET last_login_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    accountId
  );

  // Prune expired sessions opportunistically
  db.prepare("DELETE FROM oneless_sessions WHERE expires_at < ?").run(Date.now());

  return { token, expiresAt };
}

export function resolveSessionAccount(req: Request): {
  account: OnelessPublicAccount | null;
  tokenHash: string | null;
} {
  const rawToken = extractBearerToken(req);
  if (!rawToken) return { account: null, tokenHash: null };

  const tokenHash = hashSessionToken(rawToken);
  const db = getOnelessDb();
  const row = db
    .prepare(
      `SELECT a.*, s.expires_at
       FROM oneless_sessions s
       JOIN oneless_accounts a ON a.id = s.account_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (OnelessAccountRow & { expires_at: number }) | undefined;

  if (!row) return { account: null, tokenHash: null };
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM oneless_sessions WHERE token_hash = ?").run(tokenHash);
    return { account: null, tokenHash: null };
  }

  return { account: toPublicAccount(row), tokenHash };
}

export function requireOnelessAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const { account, tokenHash } = resolveSessionAccount(req);
  if (!account || !tokenHash) {
    res.status(401).json({ error: "ONELESS authentication required." });
    return;
  }
  req.onelessAccount = account;
  req.onelessTokenHash = tokenHash;
  next();
}

export function requireOnelessAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  requireOnelessAuth(req, res, () => {
    if (req.onelessAccount?.role !== "admin") {
      res.status(403).json({ error: "ONELESS administrator privileges required." });
      return;
    }
    next();
  });
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

export function verifyEnvAdminPasscodeIfConfigured(providedPasscode?: string): boolean {
  const configured = getAdminEnvPasscode();
  if (!configured) return true;
  if (!providedPasscode) return false;
  const a = Buffer.from(configured, "utf8");
  const b = Buffer.from(providedPasscode, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function makeAccountId(): string {
  return `acct-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

export { recordAuditLog };
