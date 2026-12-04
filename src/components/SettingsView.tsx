import React, { useEffect, useRef, useState } from "react";
import { Check, Download, FileText, Globe, Monitor, Moon, RotateCcw, Sun, Trash2, Upload } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { getWeekDates, toIsoDate } from "../data/seed";
import { LANGUAGE_OPTIONS } from "../lib/i18n";
import type { StepUnit, ThemeMode, WeekStart, WorkspaceData } from "../types";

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
    <div className="max-w-3xl space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Workspace Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.settings.preferencesTitle}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.settings.preferencesSub}
        </p>

        {/* Interface & AI Language Selector */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.languageTitle}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {t.settings.languageHint}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = opt.code === language;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? "border-violet-600 bg-violet-50 font-semibold text-violet-900 dark:border-violet-500 dark:bg-violet-950/50 dark:text-violet-200"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.nativeName}</div>
                    <div className="font-mono text-[10px] text-slate-400">{opt.shortCode}</div>
                  </div>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.settings.workspaceLabel}
            </label>
            <input
              id="pref-name"
              type="text"
              value={data.userName}
              onChange={(e) => onSetUserName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pref-limit" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.settings.focusLimit}
            </label>
            <select
              id="pref-limit"
              value={data.dailyFocusLimit}
              onChange={(e) => onSetDailyFocusLimit(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "priority" : "priorities"} per day
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pref-timezone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.settings.timezone}
            </label>
            <input
              id="pref-timezone"
              type="text"
              value={data.timezone}
              onChange={(e) => onSetTimezone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t.settings.weekStarts}</span>
            <div className="mt-1.5 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["monday", "sunday"] as const).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => onSetWeekStart(day)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    data.weekStart === day
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pref-step-goal" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pref-household" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.settings.distanceUnit}
            </span>
            <div className="mt-1.5 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["km", "mi"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onSetStepUnit(unit)}
                  className={`rounded-md px-3.5 py-1.5 font-mono text-xs font-medium uppercase transition-colors ${
                    data.stepUnit === unit
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  {unit === "km" ? "Kilometers (km)" : "Miles (mi)"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 sm:pt-5">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.settings.focusChime}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Soft tone when timer or breathing ends
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.focusSoundEnabled}
              onClick={() => onSetFocusSoundEnabled(!data.focusSoundEnabled)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                data.focusSoundEnabled
                  ? "border-violet-600 bg-violet-50 text-violet-800 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {data.focusSoundEnabled ? "Sound On" : "Muted"}
            </button>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t.settings.appearance}</span>
          <div className="mt-2 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSetTheme("system")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                data.theme === "system"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>{t.settings.system}</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme("light")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                data.theme === "light"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{t.settings.light}</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme("dark")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                data.theme === "dark"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>{t.settings.dark}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.settings.remindersTitle}
              </span>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                data.notificationsEnabled
                  ? "border-violet-600 bg-violet-50 text-violet-800 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {data.notificationsEnabled ? "Reminders Enabled" : "Reminders Off"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="quiet-start"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Quiet Hours Start
              </label>
              <input
                id="quiet-start"
                type="time"
                value={data.quietHoursStart}
                onChange={(e) => onSetReminderSettings({ quietHoursStart: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="quiet-end"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Quiet Hours End
              </label>
              <input
                id="quiet-end"
                type="time"
                value={data.quietHoursEnd}
                onChange={(e) => onSetReminderSettings({ quietHoursEnd: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Data Ownership & Backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.settings.dataOwnershipTitle}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Your commitments, routines, and recurring bills stay stored locally in your browser. Export anytime.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdownReport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Export Weekly Report (.md)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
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
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Load Sample Data</span>
          </button>
        </div>
      </section>

      {/* Clean Slate / Delete All Data */}
      <section className="rounded-xl border border-red-200 bg-white p-6 dark:border-red-900/60 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.settings.cleanSlateTitle}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Remove all tasks, habits, time blocks, and subscriptions from this device to start completely fresh.
        </p>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/40"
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
              className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              Confirm Clear All
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
