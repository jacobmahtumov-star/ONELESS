import React from "react";
import { Download } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export function PWAInstallButton({ label = "Install App" }: { label?: string }) {
  const { canInstall, promptInstall } = usePWAInstall();
  if (!canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent-ink)] whitespace-nowrap transition-colors hover:opacity-90 sm:inline-flex"
      title="Install ONELESS as a standalone app"
    >
      <Download className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
