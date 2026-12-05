import { getOnelessDb } from "./onelessDb";
import { listVaultObjects } from "./onelessStorage";

export interface OnelessSearchHit {
  id: string;
  kind: "task" | "note" | "habit" | "subscription" | "reflection" | "vault";
  title: string;
  subtitle: string;
  targetView: "tasks" | "notes" | "habits" | "subscriptions" | "review" | "platform";
  score: number;
}

interface StoredWorkspaceShape {
  tasks?: Array<{ id: string; title: string; notes?: string; domain?: string; status?: string }>;
  notes?: Array<{ id: string; title: string; content?: string; domain?: string; scope?: string }>;
  habits?: Array<{ id: string; name: string; domain?: string; active?: boolean }>;
  subscriptions?: Array<{ id: string; name: string; domain?: string; status?: string; amount?: number; cadence?: string }>;
  reflections?: Array<{ id: string; date: string; mood?: string; win?: string; letGo?: string }>;
}

function scoreMatch(queryLower: string, primary: string, secondary = ""): number {
  const p = primary.toLowerCase();
  const s = secondary.toLowerCase();
  if (p === queryLower) return 100;
  if (p.startsWith(queryLower)) return 85;
  if (p.includes(queryLower)) return 70;
  if (s.includes(queryLower)) return 45;
  return 0;
}

export function searchAccountEcosystem(accountId: string, rawQuery: string): OnelessSearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const db = getOnelessDb();
  const wsRow = db
    .prepare("SELECT data_json FROM oneless_workspaces WHERE account_id = ?")
    .get(accountId) as { data_json: string } | undefined;

  const hits: OnelessSearchHit[] = [];

  if (wsRow?.data_json) {
    try {
      const ws = JSON.parse(wsRow.data_json) as StoredWorkspaceShape;

      for (const t of ws.tasks ?? []) {
        const sc = scoreMatch(q, t.title || "", t.notes || "");
        if (sc > 0) {
          hits.push({
            id: t.id,
            kind: "task",
            title: t.title,
            subtitle: `Commitment · ${t.domain ?? "Personal"} · ${t.status ?? "inbox"}`,
            targetView: "tasks",
            score: sc,
          });
        }
      }

      for (const n of ws.notes ?? []) {
        const sc = scoreMatch(q, n.title || "", n.content || "");
        if (sc > 0) {
          hits.push({
            id: n.id,
            kind: "note",
            title: n.title || "Untitled Note",
            subtitle: `Note · ${n.domain ?? "Personal"}${n.scope === "household" ? " · Household" : ""}`,
            targetView: "notes",
            score: sc,
          });
        }
      }

      for (const h of ws.habits ?? []) {
        const sc = scoreMatch(q, h.name || "", h.domain || "");
        if (sc > 0) {
          hits.push({
            id: h.id,
            kind: "habit",
            title: h.name,
            subtitle: `Routine · ${h.domain ?? "Health"}`,
            targetView: "habits",
            score: sc,
          });
        }
      }

      for (const s of ws.subscriptions ?? []) {
        const sc = scoreMatch(q, s.name || "", s.domain || "");
        if (sc > 0) {
          hits.push({
            id: s.id,
            kind: "subscription",
            title: s.name,
            subtitle: `Bill · $${Number(s.amount ?? 0).toFixed(2)}/${s.cadence === "yearly" ? "yr" : "mo"} · ${s.status ?? "active"}`,
            targetView: "subscriptions",
            score: sc,
          });
        }
      }

      for (const r of ws.reflections ?? []) {
        const sc = scoreMatch(q, r.win || "", `${r.letGo ?? ""} ${r.date ?? ""}`);
        if (sc > 0) {
          hits.push({
            id: r.id,
            kind: "reflection",
            title: r.win || r.date,
            subtitle: `Reflection · ${r.date} · ${r.mood ?? ""}`,
            targetView: "review",
            score: sc,
          });
        }
      }
    } catch {
      // Ignore malformed workspace payload
    }
  }

  for (const obj of listVaultObjects(accountId)) {
    const sc = scoreMatch(q, obj.filename, obj.mime_type);
    if (sc > 0) {
      hits.push({
        id: obj.id,
        kind: "vault",
        title: obj.filename,
        subtitle: `ONELESS Vault · ${(obj.size_bytes / 1024).toFixed(1)} KB`,
        targetView: "platform",
        score: sc,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 25);
}
