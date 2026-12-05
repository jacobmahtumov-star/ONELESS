import crypto from "crypto";
import express from "express";
import type { Request, Response } from "express";
import {
  createSessionForAccount,
  getClientIpHint,
  hashPassword,
  isAdminBootstrapAvailable,
  isValidEmail,
  makeAccountId,
  normalizeEmail,
  recordAuditLog,
  requireOnelessAdmin,
  requireOnelessAuth,
  resolveSessionAccount,
  verifyEnvAdminPasscodeIfConfigured,
  verifyPassword,
  type AuthenticatedRequest,
} from "./onelessAuth";
import {
  getAdminEnvPasscode,
  getExternalProvidersSummary,
  ONELESS_PLATFORM_VERSION,
} from "./onelessConfig";
import {
  createNotificationIfMissing,
  getDatabaseStats,
  getOnelessDb,
  toPublicAccount,
  type OnelessAccountRow,
  type OnelessAuditRow,
  type OnelessNotificationRow,
} from "./onelessDb";
import { searchAccountEcosystem } from "./onelessSearch";
import {
  deleteVaultObjectForAccount,
  listVaultObjects,
  readVaultObjectForAccount,
  saveVaultObject,
} from "./onelessStorage";

export function createOnelessPlatformRouter() {
  const router = express.Router();

  // Public Health & Platform Ownership Manifest
  router.get("/health", (_req: Request, res: Response) => {
    const dbStats = getDatabaseStats();
    res.json({
      ok: true,
      service: "ONELESS Ecosystem Core",
      version: ONELESS_PLATFORM_VERSION,
      database: dbStats.engine,
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/system/manifest", (_req: Request, res: Response) => {
    const dbStats = getDatabaseStats();
    res.json({
      platform: "ONELESS",
      version: ONELESS_PLATFORM_VERSION,
      ownedServices: [
        { id: "auth", name: "ONELESS Identity & Auth", detail: "scrypt password hashing + SHA-256 Bearer session engine" },
        { id: "db", name: "ONELESS Database Layer", detail: `Self-hosted ${dbStats.engine} relational persistence` },
        { id: "storage", name: "ONELESS Storage Vault", detail: "Path-confined local artifact storage with SHA-256 verification" },
        { id: "search", name: "ONELESS Search Engine", detail: "Server-side multi-entity workspace & vault search" },
        { id: "notifications", name: "ONELESS Notification Center", detail: "Real renewal & focus reminder feed backed by SQLite" },
        { id: "analytics", name: "ONELESS First-Party Analytics", detail: "Self-hosted product telemetry with zero third-party trackers" },
        { id: "audit", name: "ONELESS Security & Audit Log", detail: "Immutable server-side record of auth, role, and vault events" },
        { id: "typography", name: "ONELESS Design & Self-Hosted Fonts", detail: "Plus Jakarta Sans, DM Sans, and JetBrains Mono served directly by ONELESS" },
      ],
      externalInfrastructure: getExternalProvidersSummary(),
    });
  });

  // --- ONELESS Authentication ---
  router.get("/auth/status", (req: Request, res: Response) => {
    const { account } = resolveSessionAccount(req);
    const db = getOnelessDb();
    const totalAccounts = Number(
      (db.prepare("SELECT COUNT(*) AS cnt FROM oneless_accounts").get() as { cnt: number })?.cnt ?? 0
    );
    res.json({
      bootstrapAvailable: isAdminBootstrapAvailable(),
      envPasscodeRequiredForAdminClaim: Boolean(getAdminEnvPasscode()),
      totalAccounts,
      authenticated: Boolean(account),
      account,
    });
  });

  router.post("/auth/bootstrap", (req: Request, res: Response) => {
    if (!isAdminBootstrapAvailable()) {
      res.status(409).json({
        error: "An ONELESS administrator account already exists. Please sign in instead.",
      });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const displayName =
      typeof req.body?.displayName === "string" && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : "Workspace Owner";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const adminPasscode = typeof req.body?.adminPasscode === "string" ? req.body.adminPasscode : "";
    const initialWorkspace = req.body?.workspace;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters." });
      return;
    }
    if (!verifyEnvAdminPasscodeIfConfigured(adminPasscode)) {
      res.status(403).json({ error: "Invalid ONELESS administrator setup passcode." });
      return;
    }

    const db = getOnelessDb();
    const existing = db.prepare("SELECT id FROM oneless_accounts WHERE email = ?").get(email);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const id = makeAccountId();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO oneless_accounts (id, email, display_name, password_hash, role, avatar_color, created_at, last_login_at)
       VALUES (?, ?, ?, ?, 'admin', '#7C3AED', ?, ?)`
    ).run(id, email, displayName, passwordHash, now, now);

    if (initialWorkspace && typeof initialWorkspace === "object") {
      db.prepare(
        `INSERT INTO oneless_workspaces (account_id, data_json, updated_at)
         VALUES (?, ?, ?)`
      ).run(id, JSON.stringify(initialWorkspace), now);
    }

    createNotificationIfMissing({
      id: `welcome-${id}`,
      accountId: id,
      title: "Welcome to ONELESS Ecosystem",
      body: "Your independent ONELESS Admin account and SQLite workspace sync are active.",
      category: "system",
    });

    const session = createSessionForAccount(id, req);
    recordAuditLog({
      accountId: id,
      actorEmail: email,
      action: "ADMIN_BOOTSTRAP",
      resource: "oneless_accounts",
      ipHint: getClientIpHint(req),
    });

    const row = db
      .prepare("SELECT * FROM oneless_accounts WHERE id = ?")
      .get(id) as unknown as OnelessAccountRow;

    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: toPublicAccount(row),
    });
  });

  router.post("/auth/register", (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const displayName =
      typeof req.body?.displayName === "string" && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : "ONELESS Member";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const initialWorkspace = req.body?.workspace;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters." });
      return;
    }

    const db = getOnelessDb();
    const existing = db.prepare("SELECT id FROM oneless_accounts WHERE email = ?").get(email);
    if (existing) {
      res.status(409).json({ error: "An ONELESS account with this email already exists." });
      return;
    }

    const id = makeAccountId();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO oneless_accounts (id, email, display_name, password_hash, role, avatar_color, created_at, last_login_at)
       VALUES (?, ?, ?, ?, 'member', '#0F172A', ?, ?)`
    ).run(id, email, displayName, passwordHash, now, now);

    if (initialWorkspace && typeof initialWorkspace === "object") {
      db.prepare(
        `INSERT INTO oneless_workspaces (account_id, data_json, updated_at)
         VALUES (?, ?, ?)`
      ).run(id, JSON.stringify(initialWorkspace), now);
    }

    createNotificationIfMissing({
      id: `welcome-${id}`,
      accountId: id,
      title: "ONELESS Account Created",
      body: "Your personal commitments, routines, notes, and storage vault are now synced.",
      category: "system",
    });

    const session = createSessionForAccount(id, req);
    recordAuditLog({
      accountId: id,
      actorEmail: email,
      action: "ACCOUNT_REGISTER",
      resource: "oneless_accounts",
      ipHint: getClientIpHint(req),
    });

    const row = db
      .prepare("SELECT * FROM oneless_accounts WHERE id = ?")
      .get(id) as unknown as OnelessAccountRow;

    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: toPublicAccount(row),
    });
  });

  router.post("/auth/login", (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const db = getOnelessDb();
    const row = db
      .prepare("SELECT * FROM oneless_accounts WHERE email = ?")
      .get(email) as OnelessAccountRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      recordAuditLog({
        accountId: row?.id ?? null,
        actorEmail: email,
        action: "LOGIN_FAILED",
        resource: "oneless_sessions",
        ipHint: getClientIpHint(req),
      });
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const session = createSessionForAccount(row.id, req);
    recordAuditLog({
      accountId: row.id,
      actorEmail: row.email,
      action: "LOGIN_SUCCESS",
      resource: "oneless_sessions",
      ipHint: getClientIpHint(req),
    });

    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: toPublicAccount(row),
    });
  });

  router.post("/auth/logout", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    if (req.onelessTokenHash) {
      db.prepare("DELETE FROM oneless_sessions WHERE token_hash = ?").run(req.onelessTokenHash);
    }
    if (req.onelessAccount) {
      recordAuditLog({
        accountId: req.onelessAccount.id,
        actorEmail: req.onelessAccount.email,
        action: "LOGOUT",
        resource: "oneless_sessions",
        ipHint: getClientIpHint(req),
      });
    }
    res.json({ ok: true });
  });

  // --- ONELESS Profile ---
  router.get("/profile", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const sessionCount = Number(
      (
        db
          .prepare("SELECT COUNT(*) AS cnt FROM oneless_sessions WHERE account_id = ?")
          .get(req.onelessAccount!.id) as { cnt: number }
      )?.cnt ?? 0
    );
    res.json({ account: req.onelessAccount, activeSessions: sessionCount });
  });

  router.patch("/profile", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const accountId = req.onelessAccount!.id;
    const db = getOnelessDb();
    const displayName =
      typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : "";
    const avatarColor =
      typeof req.body?.avatarColor === "string" && /^#[0-9a-fA-F]{6}$/.test(req.body.avatarColor)
        ? req.body.avatarColor
        : undefined;
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const currentPassword =
      typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";

    if (displayName) {
      db.prepare("UPDATE oneless_accounts SET display_name = ? WHERE id = ?").run(
        displayName,
        accountId
      );
    }
    if (avatarColor) {
      db.prepare("UPDATE oneless_accounts SET avatar_color = ? WHERE id = ?").run(
        avatarColor,
        accountId
      );
    }
    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: "New password must be at least 8 characters." });
        return;
      }
      const currentRow = db
        .prepare("SELECT password_hash FROM oneless_accounts WHERE id = ?")
        .get(accountId) as { password_hash: string } | undefined;
      if (!currentRow || !verifyPassword(currentPassword, currentRow.password_hash)) {
        res.status(403).json({ error: "Current password is incorrect." });
        return;
      }
      db.prepare("UPDATE oneless_accounts SET password_hash = ? WHERE id = ?").run(
        hashPassword(newPassword),
        accountId
      );
      recordAuditLog({
        accountId,
        actorEmail: req.onelessAccount!.email,
        action: "PASSWORD_CHANGED",
        resource: "oneless_accounts",
        ipHint: getClientIpHint(req),
      });
    }

    const updated = db
      .prepare("SELECT * FROM oneless_accounts WHERE id = ?")
      .get(accountId) as unknown as OnelessAccountRow;
    res.json({ account: toPublicAccount(updated) });
  });

  // --- ONELESS Database Workspace Sync ---
  router.get("/workspace", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const row = db
      .prepare("SELECT data_json, updated_at FROM oneless_workspaces WHERE account_id = ?")
      .get(req.onelessAccount!.id) as { data_json: string; updated_at: string } | undefined;

    if (!row) {
      res.json({ exists: false, workspace: null, updatedAt: null });
      return;
    }

    try {
      res.json({
        exists: true,
        workspace: JSON.parse(row.data_json),
        updatedAt: row.updated_at,
      });
    } catch {
      res.status(500).json({ error: "Stored workspace data could not be parsed." });
    }
  });

  router.put("/workspace", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const workspace = req.body?.workspace;
    if (!workspace || typeof workspace !== "object" || !Array.isArray(workspace.tasks)) {
      res.status(400).json({ error: "Valid ONELESS workspace payload is required." });
      return;
    }

    const db = getOnelessDb();
    const now = new Date().toISOString();
    const serialized = JSON.stringify(workspace);
    db.prepare(
      `INSERT INTO oneless_workspaces (account_id, data_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(account_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
    ).run(req.onelessAccount!.id, serialized, now);

    res.json({ ok: true, updatedAt: now, bytes: Buffer.byteLength(serialized, "utf8") });
  });

  // --- ONELESS Storage Vault ---
  router.get("/storage", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const items = listVaultObjects(req.onelessAccount!.id).map((o) => ({
      id: o.id,
      filename: o.filename,
      mimeType: o.mime_type,
      sizeBytes: o.size_bytes,
      sha256: o.sha256,
      createdAt: o.created_at,
    }));
    res.json({ items });
  });

  router.post("/storage", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const filename = typeof req.body?.filename === "string" ? req.body.filename : "snapshot.json";
    const content = typeof req.body?.content === "string" ? req.body.content : "";

    try {
      const saved = saveVaultObject({
        accountId: req.onelessAccount!.id,
        filename,
        content,
      });
      recordAuditLog({
        accountId: req.onelessAccount!.id,
        actorEmail: req.onelessAccount!.email,
        action: "VAULT_UPLOAD",
        resource: saved.filename,
        ipHint: getClientIpHint(req),
      });
      res.status(201).json({
        item: {
          id: saved.id,
          filename: saved.filename,
          mimeType: saved.mime_type,
          sizeBytes: saved.size_bytes,
          sha256: saved.sha256,
          createdAt: saved.created_at,
        },
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Failed to save to Vault." });
    }
  });

  router.get("/storage/:id", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? "");
    const obj = readVaultObjectForAccount(id, req.onelessAccount!.id);
    if (!obj) {
      res.status(404).json({ error: "Vault file not found." });
      return;
    }
    res.setHeader("Content-Type", obj.meta.mime_type);
    res.setHeader("Content-Disposition", `attachment; filename="${obj.meta.filename}"`);
    res.send(obj.buffer);
  });

  router.delete("/storage/:id", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? "");
    const deleted = deleteVaultObjectForAccount(id, req.onelessAccount!.id);
    if (!deleted) {
      res.status(404).json({ error: "Vault file not found." });
      return;
    }
    recordAuditLog({
      accountId: req.onelessAccount!.id,
      actorEmail: req.onelessAccount!.email,
      action: "VAULT_DELETE",
      resource: id,
      ipHint: getClientIpHint(req),
    });
    res.json({ ok: true });
  });

  // --- ONELESS Unified Search ---
  router.get("/search", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const hits = searchAccountEcosystem(req.onelessAccount!.id, q);
    res.json({ query: q, hits });
  });

  // --- ONELESS Notifications ---
  router.get("/notifications", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const rows = db
      .prepare(
        `SELECT id, title, body, category, read_at, created_at
         FROM oneless_notifications
         WHERE account_id = ?
         ORDER BY created_at DESC
         LIMIT 30`
      )
      .all(req.onelessAccount!.id) as unknown as OnelessNotificationRow[];

    const unreadCount = rows.filter((r) => !r.read_at).length;
    res.json({
      unreadCount,
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        category: r.category,
        readAt: r.read_at,
        createdAt: r.created_at,
      })),
    });
  });

  router.post("/notifications/scan", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const accountId = req.onelessAccount!.id;
    const wsRow = db
      .prepare("SELECT data_json FROM oneless_workspaces WHERE account_id = ?")
      .get(accountId) as { data_json: string } | undefined;

    let created = 0;
    if (wsRow?.data_json) {
      try {
        const ws = JSON.parse(wsRow.data_json) as {
          subscriptions?: Array<{ id: string; name: string; amount: number; status: string; nextBillingDate: string }>;
          tasks?: Array<{ id: string; title: string; status: string }>;
          dailyFocusLimit?: number;
        };

        const today = new Date();
        const todayIso = today.toISOString().slice(0, 10);
        const cutoff = new Date(today);
        cutoff.setDate(today.getDate() + 7);
        const cutoffIso = cutoff.toISOString().slice(0, 10);

        for (const sub of ws.subscriptions ?? []) {
          if (
            sub.status !== "cancelled" &&
            sub.nextBillingDate >= todayIso &&
            sub.nextBillingDate <= cutoffIso
          ) {
            const added = createNotificationIfMissing({
              id: `sub-${sub.id}-${sub.nextBillingDate}`,
              accountId,
              title: `Upcoming renewal: ${sub.name}`,
              body: `$${Number(sub.amount).toFixed(2)} renews on ${sub.nextBillingDate}. Review before renewal if unneeded.`,
              category: "billing",
            });
            if (added) created += 1;
          }
        }

        const focusCount = (ws.tasks ?? []).filter((t) => t.status === "focus").length;
        const limit = ws.dailyFocusLimit ?? 3;
        if (focusCount > limit) {
          const added = createNotificationIfMissing({
            id: `focus-cap-${todayIso}`,
            accountId,
            title: "Daily focus cap exceeded",
            body: `You have ${focusCount} items in Today's Focus (cap: ${limit}). Consider deferring one to protect calm margin.`,
            category: "focus",
          });
          if (added) created += 1;
        }
      } catch {
        // Ignore invalid workspace JSON
      }
    }

    res.json({ ok: true, newlyCreated: created });
  });

  router.patch(
    "/notifications/:id/read",
    requireOnelessAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = getOnelessDb();
      db.prepare(
        "UPDATE oneless_notifications SET read_at = ? WHERE id = ? AND account_id = ?"
      ).run(new Date().toISOString(), String(req.params.id ?? ""), req.onelessAccount!.id);
      res.json({ ok: true });
    }
  );

  router.post(
    "/notifications/read-all",
    requireOnelessAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = getOnelessDb();
      db.prepare(
        "UPDATE oneless_notifications SET read_at = ? WHERE account_id = ? AND read_at IS NULL"
      ).run(new Date().toISOString(), req.onelessAccount!.id);
      res.json({ ok: true });
    }
  );

  // --- ONELESS First-Party Analytics ---
  router.post("/analytics/event", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const eventName =
      typeof req.body?.eventName === "string" ? req.body.eventName.trim().slice(0, 64) : "";
    const viewName =
      typeof req.body?.viewName === "string" ? req.body.viewName.trim().slice(0, 48) : "";
    if (!eventName) {
      res.status(400).json({ error: "eventName is required." });
      return;
    }
    const db = getOnelessDb();
    const id = `evt-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
    const metaJson =
      req.body?.meta && typeof req.body.meta === "object"
        ? JSON.stringify(req.body.meta).slice(0, 500)
        : "{}";

    db.prepare(
      `INSERT INTO oneless_analytics_events (id, account_id, event_name, view_name, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.onelessAccount!.id, eventName, viewName, metaJson, new Date().toISOString());

    res.status(201).json({ ok: true });
  });

  router.get("/analytics/summary", requireOnelessAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const accountId = req.onelessAccount!.id;
    const totalEvents = Number(
      (
        db
          .prepare("SELECT COUNT(*) AS cnt FROM oneless_analytics_events WHERE account_id = ?")
          .get(accountId) as { cnt: number }
      )?.cnt ?? 0
    );

    const byView = db
      .prepare(
        `SELECT view_name AS viewName, COUNT(*) AS count
         FROM oneless_analytics_events
         WHERE account_id = ? AND view_name != ''
         GROUP BY view_name
         ORDER BY count DESC
         LIMIT 10`
      )
      .all(accountId) as Array<{ viewName: string; count: number }>;

    const byEvent = db
      .prepare(
        `SELECT event_name AS eventName, COUNT(*) AS count
         FROM oneless_analytics_events
         WHERE account_id = ?
         GROUP BY event_name
         ORDER BY count DESC
         LIMIT 10`
      )
      .all(accountId) as Array<{ eventName: string; count: number }>;

    const recent = db
      .prepare(
        `SELECT id, event_name AS eventName, view_name AS viewName, created_at AS createdAt
         FROM oneless_analytics_events
         WHERE account_id = ?
         ORDER BY created_at DESC
         LIMIT 15`
      )
      .all(accountId);

    res.json({ totalEvents, byView, byEvent, recent });
  });

  // --- ONELESS Administration & Developer Tools (Admin Only) ---
  router.get("/admin/overview", requireOnelessAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const db = getOnelessDb();
    const dbStats = getDatabaseStats();
    const accounts = (
      db
        .prepare("SELECT * FROM oneless_accounts ORDER BY created_at ASC")
        .all() as unknown as OnelessAccountRow[]
    ).map(toPublicAccount);

    const auditLogs = db
      .prepare("SELECT * FROM oneless_audit_logs ORDER BY created_at DESC LIMIT 40")
      .all() as unknown as OnelessAuditRow[];

    res.json({
      version: ONELESS_PLATFORM_VERSION,
      runtime: {
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      },
      database: dbStats,
      accounts,
      auditLogs: auditLogs.map((l) => ({
        id: l.id,
        actorEmail: l.actor_email,
        action: l.action,
        resource: l.resource,
        ipHint: l.ip_hint,
        createdAt: l.created_at,
      })),
      externalInfrastructure: getExternalProvidersSummary(),
    });
  });

  router.patch(
    "/admin/accounts/:id/role",
    requireOnelessAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id ?? "");
      const nextRole = req.body?.role === "admin" ? "admin" : "member";
      const db = getOnelessDb();

      const target = db
        .prepare("SELECT * FROM oneless_accounts WHERE id = ?")
        .get(targetId) as OnelessAccountRow | undefined;
      if (!target) {
        res.status(404).json({ error: "Account not found." });
        return;
      }

      if (target.role === "admin" && nextRole === "member") {
        const adminCount = Number(
          (
            db
              .prepare("SELECT COUNT(*) AS cnt FROM oneless_accounts WHERE role = 'admin'")
              .get() as { cnt: number }
          )?.cnt ?? 0
        );
        if (adminCount <= 1) {
          res.status(400).json({ error: "At least one ONELESS administrator must remain." });
          return;
        }
      }

      db.prepare("UPDATE oneless_accounts SET role = ? WHERE id = ?").run(nextRole, targetId);
      recordAuditLog({
        accountId: req.onelessAccount!.id,
        actorEmail: req.onelessAccount!.email,
        action: `ROLE_SET_${nextRole.toUpperCase()}`,
        resource: target.email,
        ipHint: getClientIpHint(req),
      });

      const updated = db
        .prepare("SELECT * FROM oneless_accounts WHERE id = ?")
        .get(targetId) as unknown as OnelessAccountRow;
      res.json({ account: toPublicAccount(updated) });
    }
  );

  router.post(
    "/admin/api-test",
    requireOnelessAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const started = performance.now();
      const target = typeof req.body?.target === "string" ? req.body.target : "database";

      if (target === "database") {
        const stats = getDatabaseStats();
        res.json({
          ok: true,
          target: "ONELESS SQLite Database",
          latencyMs: Number((performance.now() - started).toFixed(2)),
          detail: `${stats.engine} · ${stats.tables.accounts} accounts · ${stats.tables.workspaces} synced workspaces`,
        });
        return;
      }

      if (target === "ai-gateway") {
        const providers = getExternalProvidersSummary();
        const clarity = providers[0];
        res.json({
          ok: clarity.configured,
          target: clarity.name,
          latencyMs: Number((performance.now() - started).toFixed(2)),
          detail: clarity.configured
            ? `Active server-side (${clarity.operator})`
            : "ONELESS Clarity Engine credentials not configured on server.",
        });
        return;
      }

      const objects = listVaultObjects(req.onelessAccount!.id);
      res.json({
        ok: true,
        target: "ONELESS Storage Vault",
        latencyMs: Number((performance.now() - started).toFixed(2)),
        detail: `${objects.length} stored vault files verified on disk`,
      });
    }
  );

  return router;
}
