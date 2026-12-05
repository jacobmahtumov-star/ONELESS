import React from "react";
import { Keyboard } from "lucide-react";
import { ModalShell } from "./ui/OnelessPrimitives";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string[]; label: string; detail: string }> = [
  { keys: ["⌘ / Ctrl", "K"], label: "Quick Capture", detail: "Add a commitment from any screen" },
  {
    keys: ["⌘ / Ctrl", "P"],
    label: "Command Palette",
    detail: "Jump to any view, task, note, or bill",
  },
  { keys: ["⌘ / Ctrl", "J"], label: "Ask Clarity AI", detail: "Toggle the streaming AI drawer" },
  { keys: ["?"], label: "Keyboard Shortcuts", detail: "Open or close this reference" },
  { keys: ["Esc"], label: "Close Overlay", detail: "Dismiss any modal, palette, or drawer" },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Keyboard Shortcuts"
      icon={<Keyboard className="h-4 w-4" />}
      maxWidth="max-w-md"
      ariaLabel="Keyboard shortcuts"
    >
      <ul className="divide-y divide-[var(--border-hairline)]">
        {SHORTCUTS.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-4 px-6 py-3.5">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--text-primary)]">{item.label}</div>
              <div className="text-xs text-[var(--text-secondary)]">{item.detail}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {item.keys.map((k) => (
                <kbd
                  key={k}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text-primary)]"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-6 py-3.5 text-right">
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}
