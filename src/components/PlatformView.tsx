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
  Smartphone,
  Terminal,
  Trash2,
  UserCheck,
} from "lucide-react";
import { PWAInstallButton } from "./PWAInstallButton";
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
import {
  EmptyState,
  MetaLine,
  SectionHeader,
  SectionSurface,
  SegmentedSwitch,
} from "./ui/OnelessPrimitives";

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

  const [activeSessions, setActiveSessions] = useState<number>(1);
  const [displayName, setDisplayName] = useState(account?.displayName ?? "");
  const [avatarColor, setAvatarColor] = useState(account?.avatarColor ?? "#7C3AED");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [vaultItems, setVaultItems] = useState<OnelessVaultObject[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [noteFilename, setNoteFilename] = useState("clarity-archive.md");
  const [noteContent, setNoteContent] = useState("");
  const [uploadingVault, setUploadingVault] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<OnelessSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [analytics, setAnalytics] = useState<OnelessAnalyticsSummary | null>(null);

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

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <SectionSurface className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                ONELESS Cloud &amp; Infrastructure
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Self-hosted SQLite database, scrypt authentication, path-confined Storage Vault, server
              search, and first-party telemetry.
            </p>
          </div>

          {account ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2.5 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: account.avatarColor }}
                >
                  {account.displayName.slice(0, 1).toUpperCase()}
                </span>
                <div className="text-xs">
                  <div className="font-medium text-[var(--text-primary)]">
                    {account.displayName}
                  </div>
                  <div className="font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                    {account.role} · {syncState}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleManualSync}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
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
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Sign In or Claim ONELESS Admin</span>
            </button>
          )}
        </div>

        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <SegmentedSwitch
            value={tab}
            onChange={setTab}
            options={[
              { id: "account", label: "Identity & Sync", icon: <UserCheck className="h-3.5 w-3.5" /> },
              { id: "vault", label: "Storage Vault", icon: <FolderLock className="h-3.5 w-3.5" /> },
              {
                id: "search-analytics",
                label: "Search & Analytics",
                icon: <BarChart3 className="h-3.5 w-3.5" />,
              },
              { id: "admin", label: "System & Admin", icon: <Server className="h-3.5 w-3.5" /> },
            ]}
          />
        </div>
      </SectionSurface>

      {/* Installable PWA & Android Studio APK Export */}
      <SectionSurface>
        <SectionHeader
          title="Android Studio APK Export & Offline PWA"
          subtitle={
            <>
              ONELESS includes an installable Web App Manifest, offline service worker, and
              Capacitor Android configuration (
              <code className="font-mono">app.oneless.ecosystem</code>). Building a signed or debug{" "}
              <code className="font-mono">.apk</code> file requires Android Studio + Android SDK on
              your computer.
            </>
          }
          icon={<Smartphone className="h-4 w-4" />}
          action={<PWAInstallButton />}
        />

        <div className="grid divide-y divide-[var(--border-hairline)] font-mono text-xs text-[var(--text-primary)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              1. Add Android project
            </div>
            <div className="mt-1 select-all font-semibold">npm run android:init</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              2. Build &amp; sync web assets
            </div>
            <div className="mt-1 select-all font-semibold">npm run android:sync</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              3. Open in Android Studio
            </div>
            <div className="mt-1 select-all font-semibold">npm run android:open</div>
          </div>
        </div>
      </SectionSurface>

      {/* Unauthenticated Gate */}
      {!account && tab !== "admin" && (
        <SectionSurface>
          <EmptyState
            title="Connect to Your Self-Hosted ONELESS Node"
            description="Your commitments, notes, and steps currently run locally in your browser. Authenticate with ONELESS Identity to sync to SQLite, store files in the Storage Vault, and view first-party analytics."
            icon={<Database className="h-5 w-5" />}
            action={
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Authenticate with ONELESS Identity</span>
              </button>
            }
          />
        </SectionSurface>
      )}

      {/* TAB 1: ACCOUNT & PROFILE */}
      {account && tab === "account" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SectionSurface>
            <SectionHeader
              title="ONELESS Profile & Security"
              subtitle="Manage your ONELESS identity, avatar accent, and scrypt-protected password."
              icon={<UserCheck className="h-4 w-4" />}
            />

            <form onSubmit={handleSaveProfile} className="space-y-4 p-5 sm:p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Account Email
                </label>
                <input
                  type="text"
                  disabled
                  value={account.email}
                  className="oneless-input h-10 w-full px-3 font-mono text-xs text-[var(--text-muted)] opacity-80"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="oneless-input h-10 w-full px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Avatar Color
                </label>
                <div className="flex gap-2">
                  {AVATAR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAvatarColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-8 w-8 rounded-full border-2 transition-transform ${
                        avatarColor === hex
                          ? "scale-110 border-[var(--text-primary)]"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Rotate Password (Optional)
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="oneless-input h-10 px-3 text-xs"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="oneless-input h-10 px-3 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="h-10 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Profile Changes"}
              </button>
            </form>
          </SectionSurface>

          <SectionSurface>
            <SectionHeader title="SQLite Sync Telemetry" icon={<Database className="h-4 w-4" />} />
            <dl className="divide-y divide-[var(--border-hairline)] px-5 py-2 text-xs sm:px-6">
              <div className="flex justify-between py-3.5">
                <dt className="text-[var(--text-secondary)]">Account ID</dt>
                <dd className="font-mono text-[var(--text-primary)]">{account.id}</dd>
              </div>
              <div className="flex justify-between py-3.5">
                <dt className="text-[var(--text-secondary)]">Role</dt>
                <dd className="font-mono uppercase text-[var(--accent-ink)]">{account.role}</dd>
              </div>
              <div className="flex justify-between py-3.5">
                <dt className="text-[var(--text-secondary)]">Active Sessions</dt>
                <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                  {activeSessions}
                </dd>
              </div>
              <div className="flex justify-between py-3.5">
                <dt className="text-[var(--text-secondary)]">Sync Status</dt>
                <dd className="font-mono text-emerald-600 dark:text-emerald-400">{syncState}</dd>
              </div>
              <div className="flex justify-between py-3.5">
                <dt className="text-[var(--text-secondary)]">Last SQLite Commit</dt>
                <dd className="font-mono text-[var(--text-primary)]">
                  {lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString() : "Pending"}
                </dd>
              </div>
            </dl>
          </SectionSurface>
        </div>
      )}

      {/* TAB 2: STORAGE VAULT */}
      {account && tab === "vault" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <SectionSurface className="lg:col-span-2">
            <SectionHeader
              title="ONELESS Storage Vault"
              subtitle="Archive workspace snapshots or Markdown/CSV documents with SHA-256 checksums on ONELESS disk storage."
              icon={<FolderLock className="h-4 w-4" />}
            />

            <div className="space-y-5 p-5 sm:p-6">
              <button
                type="button"
                onClick={handleSnapshotToVault}
                disabled={uploadingVault}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <HardDrive className="h-4 w-4" />
                <span>Archive Full Workspace Snapshot (.json)</span>
              </button>

              <form
                onSubmit={handleUploadCustomNote}
                className="space-y-3 border-t border-[var(--border-hairline)] pt-5"
              >
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Store Custom Vault Document (.md, .txt, .json, .csv)
                </div>
                <input
                  type="text"
                  value={noteFilename}
                  onChange={(e) => setNoteFilename(e.target.value)}
                  placeholder="filename.md"
                  className="oneless-input h-10 w-full px-3 font-mono text-xs"
                />
                <textarea
                  rows={4}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write or paste document contents..."
                  className="oneless-input w-full p-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={uploadingVault || !noteContent.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] disabled:opacity-50"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>Save to Vault</span>
                </button>
              </form>
            </div>
          </SectionSurface>

          <SectionSurface className="lg:col-span-3">
            <SectionHeader
              title={`Stored Vault Objects (${vaultItems.length})`}
              icon={<HardDrive className="h-4 w-4" />}
              action={
                <button
                  type="button"
                  onClick={() => void loadVault()}
                  className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
                >
                  Refresh
                </button>
              }
            />

            {vaultLoading ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                Loading Vault contents...
              </div>
            ) : vaultItems.length === 0 ? (
              <EmptyState
                title="No files stored yet"
                description="Save a workspace snapshot to create your first verified archive."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {vaultItems.map((obj) => (
                  <li key={obj.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {obj.filename}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                        {formatBytes(obj.sizeBytes)} · SHA-256: {obj.sha256.slice(0, 14)}…
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => token && void downloadVaultFile(token, obj.id, obj.filename)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionSurface>
        </div>
      )}

      {/* TAB 3: SEARCH & ANALYTICS */}
      {account && tab === "search-analytics" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SectionSurface>
            <SectionHeader
              title="ONELESS Server-Side Search"
              subtitle="Query your SQLite workspace and Storage Vault across tasks, notes, routines, bills, and reflections."
              icon={<Search className="h-4 w-4" />}
            />

            <div className="p-5 sm:p-6">
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search commitments, notes, bills, vault..."
                    className="oneless-input h-10 w-full pr-3 pl-9 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="h-10 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  {searching ? "..." : "Search"}
                </button>
              </form>

              <div className="mt-4">
                {searchHits.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--text-muted)]">
                    Enter a keyword above to run an indexed server search.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                    {searchHits.map((hit) => (
                      <li key={`${hit.kind}-${hit.id}`}>
                        <button
                          type="button"
                          onClick={() => onNavigate(hit.targetView)}
                          className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {hit.title}
                            </div>
                            <MetaLine items={[hit.kind, hit.subtitle]} className="mt-0.5" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </SectionSurface>

          <SectionSurface>
            <SectionHeader
              title="First-Party ONELESS Analytics"
              subtitle="100% self-hosted event ledger in SQLite. Zero third-party trackers."
              icon={<Activity className="h-4 w-4" />}
            />

            <div className="p-5 sm:p-6">
              {analytics ? (
                <div className="space-y-5">
                  <div className="rounded-xl bg-[var(--bg-subtle)] p-4">
                    <div className="text-xs text-[var(--text-secondary)]">
                      Recorded First-Party Events
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {analytics.totalEvents}
                    </div>
                  </div>

                  {analytics.byView.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-[var(--text-secondary)]">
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
                              <span className="capitalize text-[var(--text-primary)]">
                                {v.viewName}
                              </span>
                              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                                {v.count}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                              <div
                                className="h-full rounded-full bg-[var(--accent)]"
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
                <p className="py-4 text-xs text-[var(--text-secondary)]">
                  Loading first-party analytics...
                </p>
              )}
            </div>
          </SectionSurface>
        </div>
      )}

      {/* TAB 4: SYSTEM OWNERSHIP MANIFEST & ADMIN CONSOLE */}
      {tab === "admin" && (
        <div className="space-y-6">
          <SectionSurface>
            <SectionHeader
              title="ONELESS Infrastructure Ownership Registry"
              subtitle="Transparent breakdown of systems operated directly by ONELESS vs external AI models wrapped behind server-side ONELESS interfaces."
              icon={<Server className="h-4 w-4" />}
            />

            {manifest && (
              <div className="grid divide-y divide-[var(--border-hairline)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <div className="p-5 sm:p-6">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Owned &amp; Operated by ONELESS ({manifest.ownedServices.length} Core Modules)
                  </div>
                  <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                    {manifest.ownedServices.map((svc) => (
                      <li key={svc.id} className="py-3">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {svc.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {svc.detail}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-5 sm:p-6">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
                    ONELESS Clarity Intelligence Engine
                  </div>
                  <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                    {manifest.externalInfrastructure.map((ext) => (
                      <li key={ext.id} className="py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {ext.name}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--accent-ink)]">
                            {ext.configured ? "Engine Active (Server)" : "Unconfigured"}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[var(--text-secondary)]">
                          {ext.operator}
                        </div>
                        <MetaLine
                          items={ext.models.map((m) => (
                            <span key={m} className="font-mono text-[11px]">
                              {m}
                            </span>
                          ))}
                          className="mt-1.5"
                        />
                        <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                          {ext.purpose} Strictly isolated on the ONELESS server.
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </SectionSurface>

          {account?.role === "admin" && adminOverview ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <SectionSurface>
                <SectionHeader
                  title="ONELESS Accounts & Role Control"
                  icon={<UserCheck className="h-4 w-4" />}
                  action={
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      SQLite · {formatBytes(adminOverview.database.sizeBytes)}
                    </span>
                  }
                />

                <div className="p-5 sm:p-6">
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {adminOverview.accounts.map((acc) => (
                      <li key={acc.id} className="flex items-center justify-between gap-2 py-3">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {acc.displayName}{" "}
                            <span className="font-mono font-normal text-[var(--text-secondary)]">
                              ({acc.email})
                            </span>
                          </div>
                          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                            Role: {acc.role}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(acc.id, acc.role)}
                          className="h-8 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          Make {acc.role === "admin" ? "Member" : "Admin"}
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Terminal className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                      <span>ONELESS Developer Diagnostics</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {(["database", "storage", "ai-gateway"] as const).map((target) => (
                        <button
                          key={target}
                          type="button"
                          disabled={runningApiTest}
                          onClick={() => void handleRunApiTest(target)}
                          className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 font-mono text-[11px] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                        >
                          Ping {target}
                        </button>
                      ))}
                    </div>
                    {apiTestResult && (
                      <div className="mt-3 rounded-xl bg-[var(--bg-subtle)] p-3 font-mono text-[11px] text-[var(--text-primary)]">
                        [{apiTestResult.ok ? "PASS" : "WARN"}] {apiTestResult.target} ·{" "}
                        {apiTestResult.latencyMs}ms — {apiTestResult.detail}
                      </div>
                    )}
                  </div>
                </div>
              </SectionSurface>

              <SectionSurface>
                <SectionHeader
                  title="Immutable Security & Audit Log"
                  icon={<ShieldCheck className="h-4 w-4" />}
                />
                <ul className="max-h-96 divide-y divide-[var(--border-hairline)] overflow-y-auto px-5 py-2 font-mono text-[11px] sm:px-6">
                  {adminOverview.auditLogs.map((log) => (
                    <li key={log.id} className="py-3">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[var(--accent-ink)]">{log.action}</span>
                        <span className="tabular-nums text-[var(--text-muted)]">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[var(--text-secondary)]">
                        {log.actorEmail} → {log.resource}
                      </div>
                    </li>
                  ))}
                </ul>
              </SectionSurface>
            </div>
          ) : (
            <SectionSurface className="p-6 text-xs text-[var(--text-secondary)]">
              {account
                ? "Administrator console requires an ONELESS Admin role."
                : "Sign in with an ONELESS Admin account to inspect SQLite database metrics, role controls, developer diagnostics, and security audit logs."}
            </SectionSurface>
          )}
        </div>
      )}
    </div>
  );
}
