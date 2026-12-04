import type { WorkspaceData } from "../types";

export interface OnelessPublicAccount {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "member";
  avatarColor: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface OnelessAuthStatus {
  bootstrapAvailable: boolean;
  envPasscodeRequiredForAdminClaim: boolean;
  totalAccounts: number;
  authenticated: boolean;
  account: OnelessPublicAccount | null;
}

export interface OnelessManifest {
  platform: string;
  version: string;
  ownedServices: Array<{ id: string; name: string; detail: string }>;
  externalInfrastructure: Array<{
    id: string;
    name: string;
    ownership: string;
    operator: string;
    models: string[];
    configured: boolean;
    browserExposed: boolean;
    purpose: string;
  }>;
}

export interface OnelessVaultObject {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface OnelessSearchHit {
  id: string;
  kind: "task" | "note" | "habit" | "subscription" | "reflection" | "vault";
  title: string;
  subtitle: string;
  targetView: "tasks" | "notes" | "habits" | "subscriptions" | "review" | "platform";
  score: number;
}

export interface OnelessNotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  readAt: string | null;
  createdAt: string;
}

export interface OnelessAnalyticsSummary {
  totalEvents: number;
  byView: Array<{ viewName: string; count: number }>;
  byEvent: Array<{ eventName: string; count: number }>;
  recent: Array<{
    id: string;
    eventName: string;
    viewName: string;
    createdAt: string;
  }>;
}

export interface OnelessAdminOverview {
  version: string;
  runtime: {
    nodeVersion: string;
    uptimeSeconds: number;
    memoryMb: number;
  };
  database: {
    engine: string;
    path: string;
    sizeBytes: number;
    tables: {
      accounts: number;
      workspaces: number;
      storageObjects: number;
      notifications: number;
      analyticsEvents: number;
      auditLogs: number;
    };
  };
  accounts: OnelessPublicAccount[];
  auditLogs: Array<{
    id: string;
    actorEmail: string;
    action: string;
    resource: string;
    ipHint: string;
    createdAt: string;
  }>;
  externalInfrastructure: OnelessManifest["externalInfrastructure"];
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`/api/oneless${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof payload?.error === "string" ? payload.error : `ONELESS API error (${res.status})`;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function fetchOnelessManifest(): Promise<OnelessManifest> {
  return apiRequest<OnelessManifest>("/system/manifest");
}

export async function fetchOnelessAuthStatus(token: string | null): Promise<OnelessAuthStatus> {
  return apiRequest<OnelessAuthStatus>("/auth/status", { token });
}

export async function bootstrapOnelessAdmin(input: {
  email: string;
  displayName: string;
  password: string;
  adminPasscode?: string;
  workspace?: WorkspaceData;
}): Promise<{ token: string; expiresAt: string; account: OnelessPublicAccount }> {
  return apiRequest("/auth/bootstrap", { method: "POST", body: input });
}

export async function registerOnelessAccount(input: {
  email: string;
  displayName: string;
  password: string;
  workspace?: WorkspaceData;
}): Promise<{ token: string; expiresAt: string; account: OnelessPublicAccount }> {
  return apiRequest("/auth/register", { method: "POST", body: input });
}

export async function loginOnelessAccount(input: {
  email: string;
  password: string;
}): Promise<{ token: string; expiresAt: string; account: OnelessPublicAccount }> {
  return apiRequest("/auth/login", { method: "POST", body: input });
}

export async function logoutOnelessAccount(token: string): Promise<{ ok: boolean }> {
  return apiRequest("/auth/logout", { method: "POST", token });
}

export async function fetchOnelessProfile(
  token: string
): Promise<{ account: OnelessPublicAccount; activeSessions: number }> {
  return apiRequest("/profile", { token });
}

export async function updateOnelessProfile(
  token: string,
  patch: {
    displayName?: string;
    avatarColor?: string;
    currentPassword?: string;
    newPassword?: string;
  }
): Promise<{ account: OnelessPublicAccount }> {
  return apiRequest("/profile", { method: "PATCH", token, body: patch });
}

export async function fetchServerWorkspace(
  token: string
): Promise<{ exists: boolean; workspace: WorkspaceData | null; updatedAt: string | null }> {
  return apiRequest("/workspace", { token });
}

export async function pushServerWorkspace(
  token: string,
  workspace: WorkspaceData
): Promise<{ ok: boolean; updatedAt: string; bytes: number }> {
  return apiRequest("/workspace", { method: "PUT", token, body: { workspace } });
}

export async function listVaultFiles(
  token: string
): Promise<{ items: OnelessVaultObject[] }> {
  return apiRequest("/storage", { token });
}

export async function uploadVaultFile(
  token: string,
  input: { filename: string; content: string }
): Promise<{ item: OnelessVaultObject }> {
  return apiRequest("/storage", { method: "POST", token, body: input });
}

export async function downloadVaultFile(
  token: string,
  id: string,
  filename: string
): Promise<void> {
  const res = await fetch(`/api/oneless/storage/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("Unable to download Vault file.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function deleteVaultFile(token: string, id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/storage/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

export async function searchOnelessEcosystem(
  token: string,
  query: string
): Promise<{ query: string; hits: OnelessSearchHit[] }> {
  return apiRequest(`/search?q=${encodeURIComponent(query)}`, { token });
}

export async function fetchOnelessNotifications(
  token: string
): Promise<{ unreadCount: number; items: OnelessNotificationItem[] }> {
  return apiRequest("/notifications", { token });
}

export async function scanOnelessNotifications(
  token: string
): Promise<{ ok: boolean; newlyCreated: number }> {
  return apiRequest("/notifications/scan", { method: "POST", token });
}

export async function markNotificationRead(token: string, id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
    token,
  });
}

export async function markAllNotificationsRead(token: string): Promise<{ ok: boolean }> {
  return apiRequest("/notifications/read-all", { method: "POST", token });
}

export async function sendAnalyticsEvent(
  token: string,
  input: { eventName: string; viewName?: string; meta?: Record<string, unknown> }
): Promise<void> {
  await apiRequest("/analytics/event", { method: "POST", token, body: input }).catch(() => {});
}

export async function fetchAnalyticsSummary(token: string): Promise<OnelessAnalyticsSummary> {
  return apiRequest("/analytics/summary", { token });
}

export async function fetchAdminOverview(token: string): Promise<OnelessAdminOverview> {
  return apiRequest("/admin/overview", { token });
}

export async function updateAccountRole(
  token: string,
  accountId: string,
  role: "admin" | "member"
): Promise<{ account: OnelessPublicAccount }> {
  return apiRequest(`/admin/accounts/${encodeURIComponent(accountId)}/role`, {
    method: "PATCH",
    token,
    body: { role },
  });
}

export async function runAdminApiTest(
  token: string,
  target: "database" | "storage" | "ai-gateway"
): Promise<{ ok: boolean; target: string; latencyMs: number; detail: string }> {
  return apiRequest("/admin/api-test", { method: "POST", token, body: { target } });
}
