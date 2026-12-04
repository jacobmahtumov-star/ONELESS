import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Eye, FolderLock, Pencil, Pin, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import { normalizeDomain, runTriageAi } from "../lib/aiClient";
import { uploadVaultFile } from "../lib/onelessPlatformClient";
import type { ItemScope, LifeDomain, NoteItem, TaskStatus, TriageResult, WorkspaceData } from "../types";
import { AiProse } from "./AiProse";

interface NotesViewProps {
  data: WorkspaceData;
  notes: NoteItem[];
  onAddNote: (input: { title: string; content: string; domain: LifeDomain; scope?: ItemScope }) => string;
  onUpdateNote: (id: string, patch: Partial<Omit<NoteItem, "id">>) => void;
  onDeleteNote: (id: string) => void;
  onAddTask: (input: {
    title: string;
    domain: LifeDomain;
    status: TaskStatus;
    estimateMinutes: number;
    notes?: string;
  }) => void;
}

const DOMAINS: LifeDomain[] = ["Personal", "Work", "Health", "Home", "Finance"];

export function NotesView({
  data,
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onAddTask,
}: NotesViewProps) {
  const { t } = useI18n();
  const { token } = useOnelessAuth();
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | ItemScope>("all");
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [editorMode, setEditorMode] = useState<"edit" | "preview">("edit");
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [vaultSavedNotice, setVaultSavedNotice] = useState(false);

  const [distillLoading, setDistillLoading] = useState(false);
  const [distillError, setDistillError] = useState<string | null>(null);
  const [distillResult, setDistillResult] = useState<TriageResult | null>(null);
  const [addedTitles, setAddedTitles] = useState<Record<string, boolean>>({});

  const sortedNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (scopeFilter !== "all" && (n.scope ?? "personal") !== scopeFilter) return false;
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, search, scopeFilter]);

  useEffect(() => {
    if (selectedId && !notes.some((n) => n.id === selectedId)) {
      setSelectedId(sortedNotes[0]?.id ?? null);
    } else if (!selectedId && sortedNotes.length > 0) {
      setSelectedId(sortedNotes[0].id);
    }
  }, [notes, selectedId, sortedNotes]);

  const activeNote = notes.find((n) => n.id === selectedId) ?? null;

  const wordCount = useMemo(() => {
    if (!activeNote?.content.trim()) return 0;
    return activeNote.content.trim().split(/\s+/).length;
  }, [activeNote?.content]);

  const handleCreateNote = () => {
    const id = onAddNote({
      title: "New Note",
      content: "",
      domain: "Personal",
      scope: scopeFilter === "household" ? "household" : "personal",
    });
    setSelectedId(id);
    setEditorMode("edit");
    setDistillResult(null);
    setDistillError(null);
  };

  const handleDownloadMarkdown = () => {
    if (!activeNote) return;
    const slug = (activeNote.title || "note")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const md = `# ${activeNote.title || "Untitled Note"}\n\n*Area: ${activeNote.domain} · Scope: ${
      activeNote.scope ?? "personal"
    } · Updated: ${activeNote.updatedAt}*\n\n${activeNote.content}\n`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug || "oneless-note"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDistillNote = async () => {
    if (!activeNote || (!activeNote.title.trim() && !activeNote.content.trim())) return;
    setDistillLoading(true);
    setDistillError(null);
    setAddedTitles({});
    try {
      const result = await runTriageAi(
        `Extract concrete actions from this note titled "${activeNote.title}":\n${activeNote.content}`,
        data
      );
      setDistillResult(result);
    } catch (err: unknown) {
      setDistillError(err instanceof Error ? err.message : "Could not extract tasks from note.");
    } finally {
      setDistillLoading(false);
    }
  };

  const insertSnippet = (snippet: string) => {
    if (!activeNote) return;
    const el = editorRef.current;
    if (!el) {
      onUpdateNote(activeNote.id, { content: `${activeNote.content}${activeNote.content ? "\n" : ""}${snippet}` });
      return;
    }
    const start = el.selectionStart ?? activeNote.content.length;
    const end = el.selectionEnd ?? activeNote.content.length;
    const next = `${activeNote.content.slice(0, start)}${snippet}${activeNote.content.slice(end)}`;
    onUpdateNote(activeNote.id, { content: next });
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  };

  const handleSaveToVault = async () => {
    if (!token || !activeNote) return;
    const slug = (activeNote.title || "note")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const md = `# ${activeNote.title || "Untitled Note"}\n\n*Area: ${activeNote.domain} · Updated: ${activeNote.updatedAt}*\n\n${activeNote.content || "Empty note"}\n`;
    await uploadVaultFile(token, { filename: `${slug || "note"}.md`, content: md });
    setVaultSavedNotice(true);
    window.setTimeout(() => setVaultSavedNotice(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.notes.heading}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.notes.subheading}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateNote}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.notes.newNote}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Note List */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div className="space-y-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.notes.searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
              {(["all", "personal", "household"] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setScopeFilter(sc)}
                  className={`flex-1 rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                    scopeFilter === sc
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>

          {sortedNotes.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No notes found</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Create a note or adjust your search filter.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {sortedNotes.map((note) => {
                const isSelected = note.id === activeNote?.id;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(note.id);
                        setDistillResult(null);
                        setDistillError(null);
                      }}
                      className={`w-full px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? "bg-slate-100/90 dark:bg-slate-800/80"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {note.title || "Untitled Note"}
                        </span>
                        {note.pinned && (
                          <Pin className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{note.domain}</span>
                        {note.scope === "household" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Household</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{note.updatedAt}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Note Editor + Preview + AI Distill Panel */}
        <div className="flex min-h-[460px] flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Select or create a note
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Changes save automatically as you type.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeNote.domain}
                    onChange={(e) =>
                      onUpdateNote(activeNote.id, { domain: e.target.value as LifeDomain })
                    }
                    aria-label="Note life area"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={activeNote.scope ?? "personal"}
                    onChange={(e) =>
                      onUpdateNote(activeNote.id, { scope: e.target.value as ItemScope })
                    }
                    aria-label="Note scope"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="personal">Personal</option>
                    <option value="household">Household</option>
                  </select>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {wordCount}w · {activeNote.updatedAt}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setEditorMode("edit")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        editorMode === "edit"
                          ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{t.notes.edit}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode("preview")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        editorMode === "preview"
                          ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      <span>{t.notes.preview}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDistillNote()}
                    disabled={distillLoading || (!activeNote.title.trim() && !activeNote.content.trim())}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                    <span>{distillLoading ? t.notes.distilling : t.notes.distill}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateNote(activeNote.id, { pinned: !activeNote.pinned })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      activeNote.pinned
                        ? "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>{activeNote.pinned ? t.notes.pinned : t.notes.pin}</span>
                  </button>
                  {token && (
                    <button
                      type="button"
                      onClick={() => void handleSaveToVault()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Archive note to ONELESS Storage Vault"
                    >
                      {vaultSavedNotice ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-600 dark:text-emerald-400">Vaulted</span>
                        </>
                      ) : (
                        <>
                          <FolderLock className="h-3.5 w-3.5" />
                          <span>Vault</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    title="Download as Markdown (.md)"
                    aria-label="Download note as Markdown"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(activeNote.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    aria-label={`Delete ${activeNote.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value })}
                  placeholder="Note title..."
                  className="border-0 bg-transparent font-display text-lg font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                />
                {editorMode === "edit" && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                    {[
                      { label: "H2", snippet: "## " },
                      { label: "Bold", snippet: "**important**" },
                      { label: "Bullet", snippet: "- " },
                      { label: "Checklist", snippet: "- [ ] " },
                      { label: "Quote", snippet: "> " },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => insertSnippet(btn.snippet)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                )}
                {editorMode === "edit" ? (
                  <textarea
                    ref={editorRef}
                    value={activeNote.content}
                    onChange={(e) => onUpdateNote(activeNote.id, { content: e.target.value })}
                    placeholder="Write freely in plain text or Markdown..."
                    className="mt-3 flex-1 resize-none border-0 bg-transparent text-sm leading-relaxed text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-300"
                  />
                ) : (
                  <div className="mt-4 flex-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeNote.content.trim() ? (
                      <AiProse text={activeNote.content} />
                    ) : (
                      <p className="text-xs text-slate-400">Nothing to preview yet.</p>
                    )}
                  </div>
                )}
              </div>

              {(distillError || distillResult) && (
                <div className="border-t border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Extracted Actions from Note
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDistillResult(null);
                        setDistillError(null);
                      }}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      aria-label="Close extracted tasks"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {distillError && (
                    <p className="mt-2 text-xs text-red-700 dark:text-red-400">{distillError}</p>
                  )}

                  {distillResult && (
                    <div className="mt-3 space-y-3">
                      <p className="text-xs text-slate-600 dark:text-slate-300">{distillResult.summary}</p>
                      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {distillResult.suggestedFocus.map((item, idx) => {
                          const key = `${idx}-${item.title}`;
                          const added = Boolean(addedTitles[key]);
                          const estMins = Math.max(5, Number(item.estimateMinutes) || 25);
                          return (
                            <li key={key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {normalizeDomain(item.domain)} · {estMins} min
                                </p>
                              </div>
                              {added ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Added</span>
                                </span>
                              ) : (
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAddTask({
                                        title: item.title,
                                        domain: normalizeDomain(item.domain),
                                        status: "focus",
                                        estimateMinutes: estMins,
                                        notes: item.reason,
                                      });
                                      setAddedTitles((prev) => ({ ...prev, [key]: true }));
                                    }}
                                    className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
                                  >
                                    Add to Today
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAddTask({
                                        title: item.title,
                                        domain: normalizeDomain(item.domain),
                                        status: "inbox",
                                        estimateMinutes: estMins,
                                        notes: item.reason,
                                      });
                                      setAddedTitles((prev) => ({ ...prev, [key]: true }));
                                    }}
                                    className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    Inbox
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
