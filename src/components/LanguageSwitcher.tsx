import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { LANGUAGE_OPTIONS } from "../lib/i18n";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, shortCode, t, setLanguage } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:bg-[var(--bg-subtle)]"
        aria-label={t.header.languageLabel}
        aria-expanded={open}
        title={t.header.languageLabel}
      >
        <Globe className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
        <span className="font-mono text-[11px] font-semibold">{shortCode}</span>
        {!compact && <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.header.languageLabel}
          className="absolute right-0 z-50 mt-2 max-h-80 w-56 overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 shadow-2xl"
        >
          <div className="border-b border-[var(--border-hairline)] px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {t.header.languageLabel}
          </div>
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLanguage(opt.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.nativeName}</div>
                  {opt.nativeName !== opt.label && (
                    <div className="text-[10px] text-[var(--text-muted)]">{opt.label}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">{opt.shortCode}</span>
                  {active && <Check className="h-3.5 w-3.5 text-[var(--accent-ink)]" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
