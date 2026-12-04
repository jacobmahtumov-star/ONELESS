import fs from "fs";
import { DatabaseSync } from "node:sqlite";
import { ensureOnelessDirectories, ONELESS_DB_PATH } from "./onelessConfig";

export type AccountRole = "admin" | "member";

export interface OnelessAccountRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: AccountRole;
  avatar_color: string;
  created_at: string;
  last_login_at: string | null;
}

export interface OnelessPublicAccount {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  avatarColor: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface OnelessNotificationRow {
  id: string;
  account_id: string;
  title: string;
  body: string;
  category: string;
  read_at: string | null;
  created_at: string;
}

export interface OnelessStorageRow {
  id: string;
  account_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  disk_name: string;
  created_at: string;
}

export interface OnelessAuditRow {
  id: string;
  account_id: string | null;
  actor_email: string;
  action: string;
  resource: string;
  ip_hint: string;
  created_at: string;
}

let dbInstance: DatabaseSync | null = null;

export function getOnelessDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureOnelessDirectories();
  const db = new DatabaseSync(ONELESS_DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS oneless_system_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oneless_accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      avatar_color TEXT NOT NULL DEFAULT '#7C3AED',
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS oneless_sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (account_id) REFERENCES oneless_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oneless_workspaces (
      account_id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES oneless_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oneless_storage_objects (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      disk_name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES oneless_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oneless_notifications (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      read_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES oneless_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oneless_analytics_events (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      event_name TEXT NOT NULL,
      view_name TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES oneless_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oneless_audit_logs (
      id TEXT PRIMARY KEY,
      account_id TEXT,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      ip_hint TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

export function toPublicAccount(row: OnelessAccountRow): OnelessPublicAccount {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role === "admin" ? "admin" : "member",
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function recordAuditLog(params: {
  accountId: string | null;
  actorEmail: string;
  action: string;
  resource: string;
  ipHint?: string;
}) {
  const db = getOnelessDb();
  const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  db.prepare(
    `INSERT INTO oneless_audit_logs (id, account_id, actor_email, action, resource, ip_hint, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.accountId,
    params.actorEmail,
    params.action,
    params.resource,
    params.ipHint ?? "",
    new Date().toISOString()
  );
}

export function createNotificationIfMissing(params: {
  id: string;
  accountId: string;
  title: string;
  body: string;
  category: string;
}) {
  const db = getOnelessDb();
  const existing = db
    .prepare("SELECT id FROM oneless_notifications WHERE id = ? AND account_id = ?")
    .get(params.id, params.accountId);
  if (existing) return false;

  db.prepare(
    `INSERT INTO oneless_notifications (id, account_id, title, body, category, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?)`
  ).run(params.id, params.accountId, params.title, params.body, params.category, new Date().toISOString());
  return true;
}

export function getDatabaseStats() {
  const db = getOnelessDb();
  const countTable = (table: string): number => {
    const allowed = new Set([
      "oneless_accounts",
      "oneless_sessions",
      "oneless_workspaces",
      "oneless_storage_objects",
      "oneless_notifications",
      "oneless_analytics_events",
      "oneless_audit_logs",
    ]);
    if (!allowed.has(table)) return 0;
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  };

  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(ONELESS_DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  return {
    engine: "SQLite (node:sqlite WAL)",
    dbSizeBytes,
    tables: {
      accounts: countTable("oneless_accounts"),
      activeSessions: countTable("oneless_sessions"),
      workspaces: countTable("oneless_workspaces"),
      storageObjects: countTable("oneless_storage_objects"),
      notifications: countTable("oneless_notifications"),
      analyticsEvents: countTable("oneless_analytics_events"),
      auditLogs: countTable("oneless_audit_logs"),
    },
  };
}
