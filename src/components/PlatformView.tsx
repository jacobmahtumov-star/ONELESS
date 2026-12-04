import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Database,
  Download,
  FilePlus2,
  FolderLock,
  HardDrive,
  LogOut,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import {
  deleteVaultFile,
  downloadVaultFile,
  fetchAdminOverview,
  fetchAnalyticsSummary,
  fetchOnelessManifest,
  fetchOnelessProfile,
  listVaultFiles,
  pushServerWorkspace,
  runAdminApiTest,
  searchOnelessEcosystem,
  updateAccountRole,
  updateOnelessProfile,
  uploadVaultFile,
  type OnelessAdminOverview,
  type OnelessAnalyticsSummary,
  type OnelessManifest,
  type OnelessSearchHit,
  type OnelessVaultObject,
} from "../lib/onelessPlatformClient";
import type { ActiveView, WorkspaceData } from "../types";

interface PlatformViewProps {
  workspace: WorkspaceData;
  onOpenAuth: () => void;
  onNavigate: (view: ActiveView) => void;
  onShowNotice: (message: string) => void;
}

type PlatformTab = "account" | "vault" | "search-analytics" | "admin";

const AVATAR_PALETTE = ["#7C3AED", "#0F172A", "#059669", "#2563EB", "#D97706", "#DC2626"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PlatformView({
  workspace,
  onOpenAuth,
  onNavigate,
  onShowNotice,
}: PlatformViewProps) {
  const {
    token,
    account,
    syncState,
    lastSyncedAt,
    signOut,
    setAccountState,
    setSyncState,
    setLastSyncedAt,
    trackEvent,
  } = useOnelessAuth();

  const [tab, setTab] = useState<PlatformTab>("account");
  const [manifest, setManifest] = useState<OnelessManifest | null>(null);

  // Account & Profile state
  const [activeSessions, setActiveSessions] = useState<number>(1);
  const [displayName, setDisplayName] = useState(account?.displayName ?? "");
  const [avatarColor, setAvatarColor] = useState(account?.avatarColor ?? "#7C3AED");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Storage Vault state
  const [vaultItems, setVaultItems] = useState<OnelessVaultObject[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [noteFilename, setNoteFilename] = useState("clarity-archive.md");
  const [noteContent, setNoteContent] = useState("");
  const [uploadingVault, setUploadingVault] = useState(false);

  // Search & Analytics state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<OnelessSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [analytics, setAnalytics] = useState<OnelessAnalyticsSummary | null>(null);

  // Admin Console state
  const [adminOverview, setAdminOverview] = useState<OnelessAdminOverview | null>(null);
  const [apiTestResult, setApiTestResult] = useState<{
    ok: boolean;
    target: string;
    latencyMs: number;
    detail: string;
  } | null>(null);
  const [runningApiTest, setRunningApiTest] = useState(false);

  useEffect(() => {
    void fetchOnelessManifest()
      .then(setManifest)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (account) {
      setDisplayName(account.displayName);
      setAvatarColor(account.avatarColor);
    }
  }, [account]);

  const loadAccountData = useCallback(async () => {
    if (!token) return;
    try {
      const p = await fetchOnelessProfile(token);
      setActiveSessions(p.activeSessions);
    } catch {
      // Ignore
    }
  }, [token]);

  const loadVault = useCallback(async () => {
    if (!token) return;
    setVaultLoading(true);
    try {
      const res = await listVaultFiles(token);
      setVaultItems(res.items);
    } finally {
      setVaultLoading(false);
    }
  }, [token]);

  const loadAnalytics = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchAnalyticsSummary(token);
      setAnalytics(res);
    } catch {
      // Ignore
    }
  }, [token]);

  const loadAdmin = useCallback(async () => {
    if (!token || account?.role !== "admin") return;
    try {
      const res = await fetchAdminOverview(token);
      setAdminOverview(res);
    } catch {
      // Ignore
    }
  }, [token, account?.role]);

  useEffect(() => {
    if (!token) return;
    if (tab === "account") void loadAccountData();
    if (tab === "vault") void loadVault();
    if (tab === "search-analytics") void loadAnalytics();
    if (tab === "admin") void loadAdmin();
  }, [token, tab, loadAccountData, loadVault, loadAnalytics, loadAdmin]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingProfile(true);
    try {
      const res = await updateOnelessProfile(token, {
        displayName: displayName.trim(),
        avatarColor,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      setAccountState(res.account);
      setCurrentPassword("");
      setNewPassword("");
      onShowNotice("ONELESS profile updated.");
    } catch (err: unknown) {
      onShowNotice(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleManualSync = async () => {
    if (!token) return;
    setSyncState("syncing");
    try {
      const res = await pushServerWorkspace(token, workspace);
      setLastSyncedAt(res.updatedAt);
      setSyncState("synced");
      onShowNotice(`Synced ${formatBytes(res.bytes)} to ONELESS SQLite.`);
    } catch {
      setSyncState("error");
      onShowNotice("Workspace sync failed.");
    }
  };

  const handleSnapshotToVault = async () => {
    if (!token) return;
    setUploadingVault(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      await uploadVaultFile(token, {
        filename: `oneless-snapshot-${dateStr}.json`,
        content: JSON.stringify(workspace, null, 2),
      });
      trackEvent("vault_snapshot_saved", "platform");
      await loadVault();
      onShowNotice("Saved workspace JSON snapshot to ONELESS Storage Vault.");
    } catch (err: unknown) {
      onShowNotice(err instanceof Error ? err.message : "Failed to save snapshot.");
    } finally {
      setUploadingVault(false);
    }
  };

  const handleUploadCustomNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !noteContent.trim()) return;
    setUploadingVault(true);
    try {
      await uploadVaultFile(token, {
        filename: noteFilename.trim() || "archive.md",
        content: noteContent,
      });
      setNoteContent("");
      trackEvent("vault_file_uploaded", "platform");
      await loadVault();
      onShowNotice("Stored file in ONELESS Storage Vault.");
    } catch (err: unknown) {
      onShowNotice(err instanceof Error ? err.message : "Upload rejected.");
    } finally {
      setUploadingVault(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    try {
      const res = await searchOnelessEcosystem(token, searchQuery);
      setSearchHits(res.hits);
      trackEvent("ecosystem_search", "platform", { results: res.hits.length });
    } finally {
      setSearching(false);
    }
  };

  const handleToggleRole = async (targetId: string, currentRole: "admin" | "member") => {
    if (!token) return;
    try {
      const nextRole = currentRole === "admin" ? "member" : "admin";
      await updateAccountRole(token, targetId, nextRole);
      await loadAdmin();
      onShowNotice(`Updated account role to ${nextRole}.`);
    } catch (err: unknown) {
      onShowNotice(err instanceof Error ? err.message : "Role change failed.");
    }
  };

  const handleRunApiTest = async (target: "database" | "storage" | "ai-gateway") => {
    if (!token) return;
    setRunningApiTest(true);
    try {
      const res = await runAdminApiTest(token, target);
      setApiTestResult(res);
    } catch (err: unknown) {
      onShowNotice(err instanceof Error ? err.message : "API test failed.");
    } finally {
      setRunningApiTest(false);
    }
  };

  const tabs: Array<{ id: PlatformTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "account", label: "Identity & Sync", icon: UserCheck },
    { id: "vault", label: "Storage Vault", icon: FolderLock },
    { id: "search-analytics", label: "Search & Analytics", icon: BarChart3 },
    { id: "admin", label: "System & Admin", icon: Server },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0B1120]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-violet-600">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                ONELESS Cloud & Infrastructure
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Self-hosted SQLite database, scrypt authentication, path-confined Storage Vault, server
              search, and first-party telemetry.
            </p>
          </div>

          {account ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white"
                  style={{ backgroundColor: account.avatarColor }}
                >
                  {account.displayName.slice(0, 1).toUpperCase()}
                </span>
                <div className="text-xs">
                  <div className="font-medium text-slate-800 dark:text-slate-100">
                    {account.displayName}
                  </div>
                  <div className="font-mono text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    {account.role} · {syncState}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleManualSync}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncState === "syncing" ? "animate-spin" : ""}`} />
                <span>Sync Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void signOut();
                  onShowNotice("Signed out of ONELESS Cloud. Local device mode remains active.");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Sign In or Claim ONELESS Admin</span>
            </button>
          )}
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white dark:bg-violet-600"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Unauthenticated Gate for Account / Vault / Search tabs (System Registry stays visible below) */}
      {!account && tab !== "admin" && (
        <section className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0B1120]">
          <Database className="mx-auto h-8 w-8 text-violet-600 dark:text-violet-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Connect to Your Self-Hosted ONELESS Node
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Your commitments, notes, and steps currently run locally in your browser. Authenticate
            with ONELESS Identity to sync to SQLite, store files in the Storage Vault, and view
            first-party analytics.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Authenticate with ONELESS Identity</span>
          </button>
        </section>
      )}

      {/* TAB 1: ACCOUNT & PROFILE */}
      {account && tab === "account" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              ONELESS Profile & Security
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Manage your ONELESS identity, avatar accent, and scrypt-protected password.
            </p>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Account Email
                </label>
                <input
                  type="text"
                  disabled
                  value={account.email}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Avatar Color
                </label>
                <div className="flex gap-2">
                  {AVATAR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAvatarColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        avatarColor === hex
                          ? "scale-110 border-slate-900 dark:border-white"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rotate Password (Optional)
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
              >
                {savingProfile ? "Saving..." : "Save Profile Changes"}
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              SQLite Sync Telemetry
            </h3>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Account ID</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200">{account.id}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Role</dt>
                <dd className="font-mono uppercase text-violet-600 dark:text-violet-400">
                  {account.role}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Active Sessions</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {activeSessions}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Sync Status</dt>
                <dd className="font-mono text-emerald-600 dark:text-emerald-400">{syncState}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Last SQLite Commit</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200">
                  {lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString() : "Pending"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* TAB 2: STORAGE VAULT */}
      {account && tab === "vault" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-[#0B1120]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              ONELESS Storage Vault
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Archive workspace snapshots or Markdown/CSV documents with SHA-256 checksums on
              ONELESS disk storage.
            </p>

            <button
              type="button"
              onClick={handleSnapshotToVault}
              disabled={uploadingVault}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              <HardDrive className="h-4 w-4" />
              <span>Archive Full Workspace Snapshot (.json)</span>
            </button>

            <form
              onSubmit={handleUploadCustomNote}
              className="mt-5 space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800"
            >
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Store Custom Vault Document (.md, .txt, .json, .csv)
              </div>
              <input
                type="text"
                value={noteFilename}
                onChange={(e) => setNoteFilename(e.target.value)}
                placeholder="filename.md"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <textarea
                rows={4}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write or paste document contents..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={uploadingVault || !noteContent.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Save to Vault</span>
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-3 dark:border-slate-800 dark:bg-[#0B1120]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stored Vault Objects ({vaultItems.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadVault()}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Refresh
              </button>
            </div>

            {vaultLoading ? (
              <p className="mt-6 text-xs text-slate-500">Loading Vault contents...</p>
            ) : vaultItems.length === 0 ? (
              <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
                No files stored yet. Save a workspace snapshot to create your first verified archive.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {vaultItems.map((obj) => (
                  <li key={obj.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {obj.filename}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBytes(obj.sizeBytes)} · SHA-256: {obj.sha256.slice(0, 14)}…
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => token && void downloadVaultFile(token, obj.id, obj.filename)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        title="Download file"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await deleteVaultFile(token, obj.id);
                          await loadVault();
                          onShowNotice(`Deleted ${obj.filename} from Vault.`);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/30"
                        title="Delete file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SEARCH & ANALYTICS */}
      {account && tab === "search-analytics" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              ONELESS Server-Side Search
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Query your SQLite workspace and Storage Vault across tasks, notes, routines, bills, and
              reflections.
            </p>

            <form onSubmit={handleSearch} className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search commitments, notes, bills, vault..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
              >
                {searching ? "..." : "Search"}
              </button>
            </form>

            <div className="mt-4 space-y-2">
              {searchHits.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Enter a keyword above to run an indexed server search.
                </p>
              ) : (
                searchHits.map((hit) => (
                  <button
                    key={`${hit.kind}-${hit.id}`}
                    type="button"
                    onClick={() => onNavigate(hit.targetView)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {hit.title}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {hit.subtitle}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {hit.kind}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  First-Party ONELESS Analytics
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  100% self-hosted event ledger in SQLite. Zero third-party trackers.
                </p>
              </div>
              <Activity className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            </div>

            {analytics ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recorded First-Party Events
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.totalEvents}
                  </div>
                </div>

                {analytics.byView.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Top Views
                    </div>
                    {analytics.byView.map((v) => {
                      const pct = Math.min(
                        100,
                        Math.round((v.count / Math.max(1, analytics.totalEvents)) * 100)
                      );
                      return (
                        <div key={v.viewName} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="capitalize text-slate-600 dark:text-slate-300">
                              {v.viewName}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500">
                              {v.count}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-violet-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-6 text-xs text-slate-500">Loading first-party analytics...</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: SYSTEM OWNERSHIP MANIFEST & ADMIN CONSOLE */}
      {tab === "admin" && (
        <div className="space-y-6">
          {/* Ownership Transparency Registry (Always visible) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              ONELESS Infrastructure Ownership Registry
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Transparent breakdown of systems operated directly by ONELESS vs external AI models
              wrapped behind server-side ONELESS interfaces.
            </p>

            {manifest && (
              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Owned & Operated by ONELESS ({manifest.ownedServices.length} Core Modules)
                  </div>
                  <ul className="space-y-2">
                    {manifest.ownedServices.map((svc) => (
                      <li
                        key={svc.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {svc.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {svc.detail}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-400">
                    ONELESS Clarity Intelligence Engine
                  </div>
                  <ul className="space-y-2">
                    {manifest.externalInfrastructure.map((ext) => (
                      <li
                        key={ext.id}
                        className="rounded-lg border border-violet-200 bg-violet-50/40 p-3.5 dark:border-violet-900/60 dark:bg-violet-950/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {ext.name}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                            {ext.configured ? "Engine Active (Server)" : "Unconfigured"}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                          {ext.operator}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {ext.models.map((m) => (
                            <span
                              key={m}
                              className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {ext.purpose} Strictly isolated on the ONELESS server.
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>

          {/* Admin Console (Requires Admin Account) */}
          {account?.role === "admin" && adminOverview ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    ONELESS Accounts & Role Control
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500">
                    SQLite · {formatBytes(adminOverview.database.sizeBytes)}
                  </span>
                </div>

                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {adminOverview.accounts.map((acc) => (
                    <li key={acc.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {acc.displayName}{" "}
                          <span className="font-mono font-normal text-slate-500">({acc.email})</span>
                        </div>
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          Role: {acc.role}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleRole(acc.id, acc.role)}
                        className="shrink-0 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Make {acc.role === "admin" ? "Member" : "Admin"}
                      </button>
                    </li>
                  ))}
                </ul>

                {/* Developer API Tester */}
                <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Terminal className="h-3.5 w-3.5 text-violet-600" />
                    <span>ONELESS Developer Diagnostics</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(["database", "storage", "ai-gateway"] as const).map((target) => (
                      <button
                        key={target}
                        type="button"
                        disabled={runningApiTest}
                        onClick={() => void handleRunApiTest(target)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Ping {target}
                      </button>
                    ))}
                  </div>
                  {apiTestResult && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                      [{apiTestResult.ok ? "PASS" : "WARN"}] {apiTestResult.target} ·{" "}
                      {apiTestResult.latencyMs}ms — {apiTestResult.detail}
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1120]">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Immutable Security & Audit Log
                </h3>
                <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto">
                  {adminOverview.auditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-violet-700 dark:text-violet-400">
                          {log.action}
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-slate-600 dark:text-slate-400">
                        {log.actorEmail} → {log.resource}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
              {account
                ? "Administrator console requires an ONELESS Admin role."
                : "Sign in with an ONELESS Admin account to inspect SQLite database metrics, role controls, developer diagnostics, and security audit logs."}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
