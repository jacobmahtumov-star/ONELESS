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
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="ONELESS Notifications"
        title="ONELESS Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96 dark:border-slate-800 dark:bg-[#0B1120]">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <div className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                ONELESS Notifications
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {account ? "Synced with ONELESS SQLite feed" : "Sign in to sync reminder feed"}
              </div>
            </div>
            {account && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={scanning}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Scan workspace for upcoming renewals & focus load"
                >
                  <RefreshCw className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
                  <span>Scan</span>
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  Sign in or claim your ONELESS Admin account to activate persistent renewal scans,
                  focus-cap alerts, and system notifications.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAuth();
                  }}
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
                >
                  Open ONELESS Identity
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                All clear. Tap Scan to check upcoming bills and focus caps.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <li
                      key={item.id}
                      className={`px-4 py-3 transition-colors ${
                        isUnread ? "bg-violet-50/40 dark:bg-violet-950/20" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              {item.category}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            {item.body}
                          </p>
                        </div>
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(item.id)}
                            className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
