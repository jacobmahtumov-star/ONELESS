import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  Database,
  Download,
  Eye,
  FileText,
  Globe,
  Monitor,
  Moon,
  RotateCcw,
  Sliders,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { createDefaultVoicePreferences, getWeekDates, toIsoDate } from "../data/seed";
import { LANGUAGE_OPTIONS } from "../lib/i18n";
import type {
  AiVoiceName,
  StepUnit,
  TextScale,
  ThemeMode,
  VoicePreferences,
  WeekStart,
  WorkspaceData,
} from "../types";
import { PWAInstallButton } from "./PWAInstallButton";
import { SectionHeader, SectionSurface, SegmentedSwitch } from "./ui/OnelessPrimitives";

interface SettingsViewProps {
  data: WorkspaceData;
  onSetUserName: (name: string) => void;
  onSetDailyFocusLimit: (limit: number) => void;
  onSetDailyStepGoal: (goal: number) => void;
  onSetHouseholdMembers: (members: string[]) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetWeekStart: (weekStart: WeekStart) => void;
  onSetTimezone: (timezone: string) => void;
  onSetFocusSoundEnabled: (enabled: boolean) => void;
  onSetStepUnit: (unit: StepUnit) => void;
  onSetReminderSettings: (patch: {
    notificationsEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  }) => void;
  onUpdateVoicePreferences?: (patch: Partial<VoicePreferences>) => void;
  onToggleProactiveIntelligence?: (enabled: boolean) => void;
  onSetTextScale?: (scale: TextScale) => void;
  onSetHighContrast?: (enabled: boolean) => void;
  onSetSimplifiedMode?: (enabled: boolean) => void;
  onRestoreSampleData: () => void;
  onClearAllData: () => void;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
}

export function SettingsView({
  data,
  onSetUserName,
  onSetDailyFocusLimit,
  onSetDailyStepGoal,
  onSetHouseholdMembers,
  onSetTheme,
  onSetWeekStart,
  onSetTimezone,
  onSetFocusSoundEnabled,
  onSetStepUnit,
  onSetReminderSettings,
  onUpdateVoicePreferences,
  onToggleProactiveIntelligence,
  onSetTextScale,
  onSetHighContrast,
  onSetSimplifiedMode,
  onRestoreSampleData,
  onClearAllData,
  onImportJson,
}: SettingsViewProps) {
  const { language, setLanguage, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [membersDraft, setMembersDraft] = useState(data.householdMembers.join(", "));
  const membersInputFocused = useRef(false);

  useEffect(() => {
    if (!membersInputFocused.current) {
      setMembersDraft(data.householdMembers.join(", "));
    }
  }, [data.householdMembers]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oneless-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: "success", text: "Exported your ONELESS workspace backup." });
  };

  const handleExportMarkdownReport = () => {
    const todayIso = toIsoDate(new Date());
    const week = getWeekDates(new Date(), data.weekStart);
    const weekTotalSteps = week.reduce((sum, d) => sum + (data.stepLogs[d.iso] ?? 0), 0);
    const focusList = data.tasks
      .filter((t) => t.status === "focus")
      .map((t, i) => `${i + 1}. ${t.title} (${t.domain}, ${t.estimateMinutes}m)`)
      .join("\n");
    const completedList = data.tasks
      .filter((t) => t.status === "completed")
      .slice(0, 12)
      .map((t) => `- [x] ${t.title} (${t.domain})`)
      .join("\n");
    const droppedList = data.tasks
      .filter((t) => t.status === "dropped")
      .slice(0, 10)
      .map((t) => `- ~~${t.title}~~`)
      .join("\n");
    const activeBills = data.subscriptions
      .filter((s) => s.status !== "cancelled")
      .map(
        (s) =>
          `- ${s.name}: $${(s.cadence === "yearly" ? s.amount / 12 : s.amount).toFixed(2)}/mo (${s.status})`
      )
      .join("\n");

    const md = [
      `# ONELESS Weekly Summary — ${data.userName} (${todayIso})`,
      data.dailyIntention ? `> **Intention:** ${data.dailyIntention}` : "",
      `## Today's Essential Focus\n${focusList || "_None assigned_"}`,
      `## Movement This Week\n- Total steps: **${weekTotalSteps.toLocaleString()}** (Daily goal: ${data.dailyStepGoal.toLocaleString()})`,
      `## Completed Commitments\n${completedList || "_None yet_"}`,
      `## Intentionally Dropped\n${droppedList || "_None yet_"}`,
      `## Active Recurring Bills\n${activeBills || "_None tracked_"}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oneless-summary-${todayIso}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: "success", text: "Exported your weekly Markdown summary." });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      const res = onImportJson(content);
      if (res.ok) {
        setFeedback({ type: "success", text: "Workspace backup imported." });
      } else {
        setFeedback({ type: "error", text: res.error || "Import failed." });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="max-w-4xl space-y-6">
      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Workspace Preferences */}
      <SectionSurface>
        <SectionHeader
          title={t.settings.preferencesTitle}
          subtitle={t.settings.preferencesSub}
          icon={<Sliders className="h-4 w-4" />}
        />

        <div className="divide-y divide-[var(--border-hairline)]">
          {/* Interface & AI Language Selector */}
          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[var(--accent-ink)]" />
              <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                {t.settings.languageTitle}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.settings.languageHint}</p>
            <div className="mt-3 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-xl bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-3">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? "bg-[var(--bg-surface)] font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.nativeName}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {opt.shortCode}
                      </div>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Identity & Rhythm Controls */}
          <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <div>
              <label
                htmlFor="pref-name"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t.settings.workspaceLabel}
              </label>
              <input
                id="pref-name"
                type="text"
                value={data.userName}
                onChange={(e) => onSetUserName(e.target.value)}
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="pref-limit"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t.settings.focusLimit}
              </label>
              <select
                id="pref-limit"
                value={data.dailyFocusLimit}
                onChange={(e) => onSetDailyFocusLimit(Number(e.target.value))}
                className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "priority" : "priorities"} per day
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pref-timezone"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t.settings.timezone}
              </label>
              <input
                id="pref-timezone"
                type="text"
                value={data.timezone}
                onChange={(e) => onSetTimezone(e.target.value)}
                className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t.settings.weekStarts}
              </span>
              <SegmentedSwitch
                value={data.weekStart}
                onChange={onSetWeekStart}
                options={[
                  { id: "monday", label: "Monday" },
                  { id: "sunday", label: "Sunday" },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="pref-step-goal"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t.settings.stepGoal}
              </label>
              <input
                id="pref-step-goal"
                type="number"
                min={1000}
                max={50000}
                step={500}
                value={data.dailyStepGoal}
                onChange={(e) => onSetDailyStepGoal(Number(e.target.value) || 8000)}
                className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="pref-household"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t.settings.householdOwners}
              </label>
              <input
                id="pref-household"
                type="text"
                value={membersDraft}
                onFocus={() => {
                  membersInputFocused.current = true;
                }}
                onBlur={() => {
                  membersInputFocused.current = false;
                  setMembersDraft(data.householdMembers.join(", "));
                }}
                onChange={(e) => {
                  setMembersDraft(e.target.value);
                  onSetHouseholdMembers(e.target.value.split(","));
                }}
                placeholder="Me, Partner, Household"
                className="oneless-input mt-1.5 h-10 w-full px-3 text-sm"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t.settings.distanceUnit}
              </span>
              <SegmentedSwitch
                value={data.stepUnit}
                onChange={onSetStepUnit}
                options={[
                  { id: "km", label: "Kilometers (km)" },
                  { id: "mi", label: "Miles (mi)" },
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <div>
                <span className="block text-xs font-medium text-[var(--text-primary)]">
                  {t.settings.focusChime}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Soft tone when timer or breathing ends
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.focusSoundEnabled}
                onClick={() => onSetFocusSoundEnabled(!data.focusSoundEnabled)}
                className={`h-9 rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  data.focusSoundEnabled
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {data.focusSoundEnabled ? "Sound On" : "Muted"}
              </button>
            </div>
          </div>

          {/* Appearance */}
          <div className="p-5 sm:p-6">
            <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              {t.settings.appearance}
            </span>
            <SegmentedSwitch
              value={data.theme}
              onChange={onSetTheme}
              options={[
                { id: "system", label: t.settings.system, icon: <Monitor className="h-3.5 w-3.5" /> },
                { id: "light", label: t.settings.light, icon: <Sun className="h-3.5 w-3.5" /> },
                { id: "dark", label: t.settings.dark, icon: <Moon className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>

          {/* Accessibility & Calm View */}
          {(onSetTextScale || onSetHighContrast || onSetSimplifiedMode) && (
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[var(--accent-ink)]" />
                <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                  Accessibility &amp; Calm View
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Adjust text scale, contrast legibility, or hide advanced panels for an everyday
                distraction-free layout.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {onSetTextScale && (
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                      Text Scale
                    </span>
                    <SegmentedSwitch
                      value={data.textScale ?? "normal"}
                      onChange={onSetTextScale}
                      options={[
                        { id: "normal", label: "Normal" },
                        { id: "large", label: "Large" },
                        { id: "xl", label: "XL" },
                      ]}
                    />
                  </div>
                )}

                {onSetHighContrast && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-subtle)] px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        High Contrast
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Sharper borders &amp; focus rings
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(data.highContrast)}
                      onClick={() => onSetHighContrast(!data.highContrast)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                        data.highContrast
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {data.highContrast ? "On" : "Off"}
                    </button>
                  </div>
                )}

                {onSetSimplifiedMode && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-subtle)] px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        Simplified View
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Focus on essential daily screens
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(data.simplifiedMode)}
                      onClick={() => onSetSimplifiedMode(!data.simplifiedMode)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                        data.simplifiedMode
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {data.simplifiedMode ? "On" : "Off"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Reminders & Quiet Hours */}
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[var(--accent-ink)]" />
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    {t.settings.remindersTitle}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Suppress reminder prompts during your protected rest window.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.notificationsEnabled}
                onClick={() =>
                  onSetReminderSettings({ notificationsEnabled: !data.notificationsEnabled })
                }
                className={`h-9 rounded-xl border px-3 text-xs font-medium transition-colors ${
                  data.notificationsEnabled
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {data.notificationsEnabled ? "Reminders Enabled" : "Reminders Off"}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quiet-start"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Quiet Hours Start
                </label>
                <input
                  id="quiet-start"
                  type="time"
                  value={data.quietHoursStart}
                  onChange={(e) => onSetReminderSettings({ quietHoursStart: e.target.value })}
                  className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="quiet-end"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Quiet Hours End
                </label>
                <input
                  id="quiet-end"
                  type="time"
                  value={data.quietHoursEnd}
                  onChange={(e) => onSetReminderSettings({ quietHoursEnd: e.target.value })}
                  className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-sm tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      </SectionSurface>

      {/* Voice Assistant & Proactive Intelligence */}
      {onUpdateVoicePreferences && (
        <SectionSurface>
          <SectionHeader
            title="Voice & Proactive Intelligence"
            subtitle="Configure two-way voice responses, spoken speed, and automated workspace checks."
            icon={<Volume2 className="h-4 w-4" />}
          />

          {(() => {
            const vp = data.voicePreferences ?? createDefaultVoicePreferences();
            return (
              <div className="divide-y divide-[var(--border-hairline)]">
                <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      Clarity Voice
                    </label>
                    <select
                      value={vp.voiceName}
                      onChange={(e) =>
                        onUpdateVoicePreferences({ voiceName: e.target.value as AiVoiceName })
                      }
                      className="oneless-input mt-1.5 h-10 w-full px-3 text-xs"
                    >
                      {(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"] as AiVoiceName[]).map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      Playback Speed
                    </label>
                    <select
                      value={vp.speechRate}
                      onChange={(e) =>
                        onUpdateVoicePreferences({ speechRate: Number(e.target.value) })
                      }
                      className="oneless-input mt-1.5 h-10 w-full px-3 font-mono text-xs tabular-nums"
                    >
                      {[0.9, 1.0, 1.15, 1.3].map((r) => (
                        <option key={r} value={r}>
                          {r}x
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-subtle)] px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        Auto-Speak Replies
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Speak Clarity responses aloud automatically
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateVoicePreferences({ autoSpeak: !vp.autoSpeak })}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium ${
                        vp.autoSpeak
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {vp.autoSpeak ? "On" : "Off"}
                    </button>
                  </div>

                  {onToggleProactiveIntelligence && (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-subtle)] px-4 py-3">
                      <div>
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          Proactive Checks
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Show everyday automations on Today view
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleProactiveIntelligence(data.proactiveIntelligenceEnabled === false)
                        }
                        className={`h-8 rounded-lg border px-2.5 text-xs font-medium ${
                          data.proactiveIntelligenceEnabled !== false
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {data.proactiveIntelligenceEnabled !== false ? "On" : "Off"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <Smartphone className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>
                      Install ONELESS as a desktop/mobile app or export to Android Studio via{" "}
                      <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[var(--text-primary)]">
                        npm run android:open
                      </code>
                      .
                    </span>
                  </div>
                  <PWAInstallButton />
                </div>
              </div>
            );
          })()}
        </SectionSurface>
      )}

      {/* Data Ownership & Backup */}
      <SectionSurface>
        <SectionHeader
          title={t.settings.dataOwnershipTitle}
          subtitle="Your commitments, routines, and recurring bills stay stored locally in your browser. Export anytime."
          icon={<Database className="h-4 w-4" />}
        />

        <div className="flex flex-wrap items-center gap-3 p-5 sm:p-6">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdownReport}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Export Weekly Report (.md)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              onRestoreSampleData();
              setFeedback({ type: "success", text: "Sample ONELESS workspace restored." });
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Load Sample Data</span>
          </button>
        </div>
      </SectionSurface>

      {/* Clean Slate / Delete All Data */}
      <SectionSurface className="border-red-200/80 dark:border-red-900/50">
        <div className="p-5 sm:p-6">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            {t.settings.cleanSlateTitle}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Remove all tasks, habits, time blocks, and subscriptions from this device to start
            completely fresh.
          </p>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 px-4 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Workspace Data</span>
            </button>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-red-700 dark:text-red-400">
                Are you sure? This clears all local items immediately.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmReset(false);
                  setFeedback({ type: "success", text: "All workspace data cleared." });
                }}
                className="h-9 rounded-xl bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-9 rounded-xl px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </SectionSurface>
    </div>
  );
}
