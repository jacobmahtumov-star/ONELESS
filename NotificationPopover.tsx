import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, RefreshCw } from "lucide-react";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import {
  fetchOnelessNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  scanOnelessNotifications,
  type OnelessNotificationItem,
} from "../lib/onelessPlatformClient";

interface NotificationPopoverProps {
  onOpenAuth: () => void;
}

export function NotificationPopover({ onOpenAuth }: NotificationPopoverProps) {
  const { token, account } = useOnelessAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<OnelessNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!token) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetchOnelessNotifications(token);
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient errors
    }
  }, [token]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, [open]);

  const handleScan = async () => {
    if (!token) return;
    setScanning(true);
    try {
      await scanOnelessNotifications(token);
      await loadNotifications();
    } finally {
      setScanning(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    if (!token) return;
    await markNotificationRead(token, id).catch(() => {});
    await loadNotifications();
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    await markAllNotificationsRead(token).catch(() => {});
    await loadNotifications();
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open && token) void loadNotifications();
        }}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        aria-label="ONELESS Notifications"
        title="ONELESS Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl sm:w-96">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3.5">
            <div>
              <div className="font-display text-xs font-semibold text-[var(--text-primary)]">
                ONELESS Notifications
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {account ? "Synced with ONELESS SQLite feed" : "Sign in to sync reminder feed"}
              </div>
            </div>
            {account && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={scanning}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  title="Scan workspace for upcoming renewals & focus load"
                >
                  <RefreshCw className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
                  <span>Scan</span>
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Check className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {!account ? (
              <div className="p-5 text-center">
                <p className="mb-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Sign in or claim your ONELESS Admin account to activate persistent renewal scans,
                  focus-cap alerts, and system notifications.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAuth();
                  }}
                  className="rounded-xl bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-surface)] hover:opacity-90 dark:bg-[var(--accent)] dark:text-white"
                >
                  Open ONELESS Identity
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                All clear. Tap Scan to check upcoming bills and focus caps.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <li
                      key={item.id}
                      className={`px-4 py-3.5 transition-colors ${
                        isUnread ? "bg-[var(--accent-soft)]/50" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.title}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                              · {item.category}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.body}
                          </p>
                        </div>
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(item.id)}
                            className="shrink-0 rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                          >
                            Read
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
