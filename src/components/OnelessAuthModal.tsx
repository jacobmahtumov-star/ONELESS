import React, { useEffect, useState } from "react";
import { KeyRound, ShieldCheck, UserPlus, X } from "lucide-react";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import type { WorkspaceData } from "../types";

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

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ONELESS Identity Authentication"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0B1120]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-violet-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                ONELESS Identity
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                First-party accounts, SQLite workspace sync & Vault
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close authentication modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/80 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex gap-1.5">
            {bootstrapAvailable && (
              <button
                type="button"
                onClick={() => {
                  setTab("bootstrap");
                  setError(null);
                }}
                className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tab === "bootstrap"
                    ? "bg-slate-900 text-white dark:bg-violet-600"
                    : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                Claim Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError(null);
              }}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                tab === "login"
                  ? "bg-slate-900 text-white dark:bg-violet-600"
                  : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError(null);
              }}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                tab === "register"
                  ? "bg-slate-900 text-white dark:bg-violet-600"
                  : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              New Member
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {tab === "bootstrap" && (
            <div className="rounded-lg border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 text-xs text-violet-900 dark:border-violet-800/70 dark:bg-violet-950/30 dark:text-violet-200">
              First-run setup: create the primary ONELESS Administrator account. Current commitments,
              notes, habits, steps, and bills on this device will sync into SQLite automatically.
            </div>
          )}

          {(tab === "bootstrap" || tab === "register") && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Alex Morgan"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              ONELESS Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Password {tab !== "login" && <span className="text-slate-400">(min 8 chars)</span>}
            </label>
            <input
              type="password"
              required
              minLength={tab === "login" ? 1 : 8}
              autoComplete={tab === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {tab === "bootstrap" && envPasscodeRequiredForAdminClaim && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Server Setup Passcode
              </label>
              <input
                type="password"
                required
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Matches ONELESS_ADMIN_PASSCODE"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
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

          <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
            Session tokens stay strictly in memory with scrypt password hashing & server-side SQLite storage.
          </p>
        </form>
      </div>
    </div>
  );
}
