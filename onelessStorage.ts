import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  ensureOnelessDirectories,
  ONELESS_MAX_UPLOAD_BYTES,
  ONELESS_STORAGE_DIR,
} from "./onelessConfig";
import { getOnelessDb, type OnelessStorageRow } from "./onelessDb";

const ALLOWED_EXTENSIONS = new Set([".json", ".md", ".txt", ".csv"]);

const MIME_BY_EXT: Record<string, string> = {
  ".json": "application/json",
  ".md": "text/markdown",
  ".txt": "text/plain",
  ".csv": "text/csv",
};

export function sanitizeVaultFilename(rawName: string): string {
  const base = path.basename(rawName.trim() || "document.txt");
  const clean = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
  const ext = path.extname(clean).toLowerCase();
  if (!ext) {
    return `${clean || "note"}.txt`;
  }
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error("Unsupported file type. Allowed extensions: .json, .md, .txt, .csv.");
  }
  return clean;
}

export function resolveConfinedStoragePath(diskName: string): string {
  ensureOnelessDirectories();
  const safeBase = path.basename(diskName);
  const resolved = path.resolve(ONELESS_STORAGE_DIR, safeBase);
  const baseWithSep = ONELESS_STORAGE_DIR.endsWith(path.sep)
    ? ONELESS_STORAGE_DIR
    : ONELESS_STORAGE_DIR + path.sep;
  if (!resolved.startsWith(baseWithSep)) {
    throw new Error("Invalid storage path.");
  }
  return resolved;
}

export function saveVaultObject(params: {
  accountId: string;
  filename: string;
  content: string;
}): OnelessStorageRow {
  const buf = Buffer.from(params.content, "utf8");
  if (buf.byteLength === 0) {
    throw new Error("Cannot store an empty file.");
  }
  if (buf.byteLength > ONELESS_MAX_UPLOAD_BYTES) {
    throw new Error("File exceeds the 2 MB ONELESS Vault object limit.");
  }

  const safeName = sanitizeVaultFilename(params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] ?? "text/plain";
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const id = `obj-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const diskName = `${id}-${safeName}`;
  const targetPath = resolveConfinedStoragePath(diskName);

  fs.writeFileSync(targetPath, buf);

  const createdAt = new Date().toISOString();
  const db = getOnelessDb();
  db.prepare(
    `INSERT INTO oneless_storage_objects (id, account_id, filename, mime_type, size_bytes, sha256, disk_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, params.accountId, safeName, mimeType, buf.byteLength, sha256, diskName, createdAt);

  return {
    id,
    account_id: params.accountId,
    filename: safeName,
    mime_type: mimeType,
    size_bytes: buf.byteLength,
    sha256,
    disk_name: diskName,
    created_at: createdAt,
  };
}

export function listVaultObjects(accountId: string): OnelessStorageRow[] {
  const db = getOnelessDb();
  return db
    .prepare(
      `SELECT id, account_id, filename, mime_type, size_bytes, sha256, disk_name, created_at
       FROM oneless_storage_objects
       WHERE account_id = ?
       ORDER BY created_at DESC`
    )
    .all(accountId) as unknown as OnelessStorageRow[];
}

export function readVaultObjectForAccount(id: string, accountId: string): {
  meta: OnelessStorageRow;
  buffer: Buffer;
} | null {
  const db = getOnelessDb();
  const meta = db
    .prepare(
      `SELECT id, account_id, filename, mime_type, size_bytes, sha256, disk_name, created_at
       FROM oneless_storage_objects
       WHERE id = ? AND account_id = ?`
    )
    .get(id, accountId) as OnelessStorageRow | undefined;

  if (!meta) return null;
  const fullPath = resolveConfinedStoragePath(meta.disk_name);
  if (!fs.existsSync(fullPath)) return null;
  return { meta, buffer: fs.readFileSync(fullPath) };
}

export function deleteVaultObjectForAccount(id: string, accountId: string): boolean {
  const db = getOnelessDb();
  const meta = db
    .prepare("SELECT disk_name FROM oneless_storage_objects WHERE id = ? AND account_id = ?")
    .get(id, accountId) as { disk_name: string } | undefined;
  if (!meta) return false;

  const fullPath = resolveConfinedStoragePath(meta.disk_name);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
  db.prepare("DELETE FROM oneless_storage_objects WHERE id = ? AND account_id = ?").run(
    id,
    accountId
  );
  return true;
}
