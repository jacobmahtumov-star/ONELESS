import React, { useEffect, useState } from "react";
import { KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import type { WorkspaceData } from "../types";
import { ModalShell, SegmentedSwitch } from "./ui/OnelessPrimitives";

interface OnelessAuthModalProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  onHydrateWorkspace: (remote: WorkspaceData) => void;
  onSuccessNotice: (message: string) => void;
}

type AuthTab = "bootstrap" | "login" | "register";

export function OnelessAuthModal({
  open,
  onClose,
  workspace,
  onHydrateWorkspace,
  onSuccessNotice,
}: OnelessAuthModalProps) {
  const {
    bootstrapAvailable,
    envPasscodeRequiredForAdminClaim,
    claimFirstAdmin,
    registerMember,
    signIn,
  } = useOnelessAuth();

  const [tab, setTab] = useState<AuthTab>(bootstrapAvailable ? "bootstrap" : "login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState(
    workspace.userName && workspace.userName !== "Personal" ? workspace.userName : ""
  );
  const [password, setPassword] = useState("");
  const [adminPasscode, setAdminPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setPassword("");
      setTab(bootstrapAvailable ? "bootstrap" : "login");
    }
  }, [open, bootstrapAvailable]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (tab === "bootstrap") {
        const acc = await claimFirstAdmin({
          email,
          displayName: displayName.trim() || "Workspace Owner",
          password,
          adminPasscode: adminPasscode.trim() || undefined,
          workspace,
        });
        onSuccessNotice(`ONELESS Admin account activated for ${acc.email}`);
        onClose();
      } else if (tab === "register") {
        const acc = await registerMember({
          email,
          displayName: displayName.trim() || "ONELESS Member",
          password,
          workspace,
        });
        onSuccessNotice(`Created ONELESS account for ${acc.email} and synced workspace.`);
        onClose();
      } else {
        const res = await signIn({
          email,
          password,
          onHydrateWorkspace,
          currentWorkspace: workspace,
        });
        onSuccessNotice(
          res.hydratedFromServer
            ? `Signed in as ${res.account.displayName} (loaded synced SQLite workspace).`
            : `Signed in as ${res.account.displayName} and synced current workspace.`
        );
        onClose();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const tabOptions: Array<{ id: AuthTab; label: string }> = [
    ...(bootstrapAvailable ? [{ id: "bootstrap" as const, label: "Claim Admin" }] : []),
    { id: "login" as const, label: "Sign In" },
    { id: "register" as const, label: "New Member" },
  ];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="ONELESS Identity"
      subtitle="First-party accounts, SQLite workspace sync & Vault"
      icon={<ShieldCheck className="h-4 w-4" />}
      maxWidth="max-w-md"
      ariaLabel="ONELESS Identity Authentication"
    >
      <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-6 py-3">
        <SegmentedSwitch
          value={tab}
          onChange={(next) => {
            setTab(next);
            setError(null);
          }}
          className="w-full"
          options={tabOptions}
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-6">
        {tab === "bootstrap" && (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-ink)]">
            First-run setup: create the primary ONELESS Administrator account. Current commitments,
            notes, habits, steps, and bills on this device will sync into SQLite automatically.
          </div>
        )}

        {(tab === "bootstrap" || tab === "register") && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Alex Morgan"
              className="oneless-input h-10 w-full px-3 text-sm"
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            ONELESS Email
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            className="oneless-input h-10 w-full px-3 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Password{" "}
            {tab !== "login" && <span className="text-[var(--text-muted)]">(min 8 chars)</span>}
          </label>
          <input
            type="password"
            required
            minLength={tab === "login" ? 1 : 8}
            autoComplete={tab === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="oneless-input h-10 w-full px-3 text-sm"
          />
        </div>

        {tab === "bootstrap" && envPasscodeRequiredForAdminClaim && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Server Setup Passcode
            </label>
            <input
              type="password"
              required
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
              placeholder="Matches ONELESS_ADMIN_PASSCODE"
              className="oneless-input h-10 w-full px-3 text-sm"
            />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {tab === "bootstrap" ? (
            <>
              <ShieldCheck className="h-4 w-4" />
              <span>{submitting ? "Provisioning Admin..." : "Activate ONELESS Admin"}</span>
            </>
          ) : tab === "register" ? (
            <>
              <UserPlus className="h-4 w-4" />
              <span>{submitting ? "Creating Account..." : "Create ONELESS Account"}</span>
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? "Signing In..." : "Sign In to ONELESS"}</span>
            </>
          )}
        </button>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          Session tokens stay strictly in memory with scrypt password hashing &amp; server-side
          SQLite storage.
        </p>
      </form>
    </ModalShell>
  );
}
