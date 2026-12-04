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
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        aria-label={t.header.languageLabel}
        aria-expanded={open}
        title={t.header.languageLabel}
      >
        <Globe className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
        <span className="font-mono text-[11px] font-semibold">{shortCode}</span>
        {!compact && <ChevronDown className="h-3 w-3 text-slate-400" />}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.header.languageLabel}
          className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-800 dark:bg-[#0B1120]"
        >
          <div className="border-b border-slate-100 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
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
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                  active
                    ? "bg-violet-50 font-semibold text-violet-800 dark:bg-violet-950/50 dark:text-violet-300"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.nativeName}</div>
                  {opt.nativeName !== opt.label && (
                    <div className="text-[10px] text-slate-400">{opt.label}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400">{opt.shortCode}</span>
                  {active && <Check className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
