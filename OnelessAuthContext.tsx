import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  bootstrapOnelessAdmin,
  fetchOnelessAuthStatus,
  fetchServerWorkspace,
  loginOnelessAccount,
  logoutOnelessAccount,
  pushServerWorkspace,
  registerOnelessAccount,
  sendAnalyticsEvent,
  type OnelessPublicAccount,
} from "../lib/onelessPlatformClient";
import type { WorkspaceData } from "../types";

export type SyncState = "local-only" | "syncing" | "synced" | "error";

interface OnelessAuthContextValue {
  ready: boolean;
  token: string | null;
  account: OnelessPublicAccount | null;
  bootstrapAvailable: boolean;
  envPasscodeRequiredForAdminClaim: boolean;
  totalAccounts: number;
  syncState: SyncState;
  lastSyncedAt: string | null;
  refreshStatus: () => Promise<void>;
  claimFirstAdmin: (input: {
    email: string;
    displayName: string;
    password: string;
    adminPasscode?: string;
    workspace: WorkspaceData;
  }) => Promise<OnelessPublicAccount>;
  registerMember: (input: {
    email: string;
    displayName: string;
    password: string;
    workspace: WorkspaceData;
  }) => Promise<OnelessPublicAccount>;
  signIn: (input: {
    email: string;
    password: string;
    onHydrateWorkspace?: (remote: WorkspaceData) => void;
    currentWorkspace?: WorkspaceData;
  }) => Promise<{ account: OnelessPublicAccount; hydratedFromServer: boolean }>;
  signOut: () => Promise<void>;
  setAccountState: (account: OnelessPublicAccount) => void;
  setSyncState: React.Dispatch<React.SetStateAction<SyncState>>;
  setLastSyncedAt: React.Dispatch<React.SetStateAction<string | null>>;
  trackEvent: (eventName: string, viewName?: string, meta?: Record<string, unknown>) => void;
}

const OnelessAuthContext = createContext<OnelessAuthContextValue | null>(null);

export function OnelessAuthProvider({ children }: { children: React.ReactNode }) {
  // Security rule: keep authentication Bearer tokens strictly in JS memory (never localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState<OnelessPublicAccount | null>(null);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(true);
  const [envPasscodeRequiredForAdminClaim, setEnvPasscodeRequiredForAdminClaim] = useState(false);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [ready, setReady] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("local-only");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await fetchOnelessAuthStatus(token);
      setBootstrapAvailable(status.bootstrapAvailable);
      setEnvPasscodeRequiredForAdminClaim(status.envPasscodeRequiredForAdminClaim);
      setTotalAccounts(status.totalAccounts);
      if (status.authenticated && status.account) {
        setAccount(status.account);
      } else if (!token) {
        setAccount(null);
      }
    } catch {
      // Server offline or restarting; keep local workspace interactive
    } finally {
      setReady(true);
    }
  }, [token]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const claimFirstAdmin = useCallback(
    async (input: {
      email: string;
      displayName: string;
      password: string;
      adminPasscode?: string;
      workspace: WorkspaceData;
    }) => {
      const res = await bootstrapOnelessAdmin(input);
      setToken(res.token);
      setAccount(res.account);
      setBootstrapAvailable(false);
      setTotalAccounts((n) => Math.max(1, n + 1));
      setSyncState("synced");
      setLastSyncedAt(new Date().toISOString());
      return res.account;
    },
    []
  );

  const registerMember = useCallback(
    async (input: {
      email: string;
      displayName: string;
      password: string;
      workspace: WorkspaceData;
    }) => {
      const res = await registerOnelessAccount(input);
      setToken(res.token);
      setAccount(res.account);
      setTotalAccounts((n) => n + 1);
      setSyncState("synced");
      setLastSyncedAt(new Date().toISOString());
      return res.account;
    },
    []
  );

  const signIn = useCallback(
    async (input: {
      email: string;
      password: string;
      onHydrateWorkspace?: (remote: WorkspaceData) => void;
      currentWorkspace?: WorkspaceData;
    }) => {
      const res = await loginOnelessAccount({ email: input.email, password: input.password });
      setToken(res.token);
      setAccount(res.account);

      let hydratedFromServer = false;
      try {
        const remote = await fetchServerWorkspace(res.token);
        if (remote.exists && remote.workspace && input.onHydrateWorkspace) {
          input.onHydrateWorkspace(remote.workspace);
          hydratedFromServer = true;
          setLastSyncedAt(remote.updatedAt ?? new Date().toISOString());
          setSyncState("synced");
        } else if (input.currentWorkspace) {
          const pushed = await pushServerWorkspace(res.token, input.currentWorkspace);
          setLastSyncedAt(pushed.updatedAt);
          setSyncState("synced");
        }
      } catch {
        setSyncState("error");
      }

      return { account: res.account, hydratedFromServer };
    },
    []
  );

  const signOut = useCallback(async () => {
    const activeToken = token;
    setToken(null);
    setAccount(null);
    setSyncState("local-only");
    setLastSyncedAt(null);
    if (activeToken) {
      await logoutOnelessAccount(activeToken).catch(() => {});
    }
  }, [token]);

  const trackEvent = useCallback(
    (eventName: string, viewName?: string, meta?: Record<string, unknown>) => {
      if (!token) return;
      void sendAnalyticsEvent(token, { eventName, viewName, meta });
    },
    [token]
  );

  return (
    <OnelessAuthContext.Provider
      value={{
        ready,
        token,
        account,
        bootstrapAvailable,
        envPasscodeRequiredForAdminClaim,
        totalAccounts,
        syncState,
        lastSyncedAt,
        refreshStatus,
        claimFirstAdmin,
        registerMember,
        signIn,
        signOut,
        setAccountState: setAccount,
        setSyncState,
        setLastSyncedAt,
        trackEvent,
      }}
    >
      {children}
    </OnelessAuthContext.Provider>
  );
}

export function useOnelessAuth() {
  const ctx = useContext(OnelessAuthContext);
  if (!ctx) {
    throw new Error("useOnelessAuth must be used inside OnelessAuthProvider");
  }
  return ctx;
}
