import React, { useState } from "react";
import { Check, Globe, Sparkles } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { LANGUAGE_OPTIONS } from "../lib/i18n";
import type { AppLanguage } from "../types";
import { ModalShell } from "./ui/OnelessPrimitives";

interface WelcomeModalProps {
  open: boolean;
  userName: string;
  dailyFocusLimit: number;
  onSavePreferences: (patch: {
    userName: string;
    dailyFocusLimit: number;
    language: AppLanguage;
  }) => void;
  onComplete: () => void;
}

export function WelcomeModal({
  open,
  userName,
  dailyFocusLimit,
  onSavePreferences,
  onComplete,
}: WelcomeModalProps) {
  const { language, setLanguage, t } = useI18n();
  const [nameDraft, setNameDraft] = useState(userName);
  const [limitDraft, setLimitDraft] = useState(dailyFocusLimit);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePreferences({
      userName: nameDraft.trim() || "Personal Workspace",
      dailyFocusLimit: limitDraft,
      language,
    });
    onComplete();
  };

  return (
    <ModalShell
      open={open}
      onClose={onComplete}
      title={t.welcomeTitle}
      subtitle={t.welcomeSubtitle}
      icon={<Sparkles className="h-4 w-4" />}
      maxWidth="max-w-xl"
      ariaLabel={t.welcomeTitle}
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Globe className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
            <span>{t.settings.languageTitle}</span>
          </div>
          <div className="mt-2.5 grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-xl bg-[var(--bg-subtle)] p-2 sm:grid-cols-4">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = opt.code === language;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--accent)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  }`}
                >
                  <span className="truncate">{opt.nativeName}</span>
                  {active && <Check className="h-3 w-3 shrink-0 text-[var(--accent-ink)]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="welcome-name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t.settings.workspaceLabel}
            </label>
            <input
              id="welcome-name"
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="welcome-limit"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t.settings.focusLimit}
            </label>
            <select
              id="welcome-limit"
              value={limitDraft}
              onChange={(e) => setLimitDraft(Number(e.target.value))}
              className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "priority" : "priorities"} per day
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            Skip for now
          </button>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.getStarted}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
