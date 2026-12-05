import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Eye, FolderLock, Pencil, Pin, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { useOnelessAuth } from "../context/OnelessAuthContext";
import { normalizeDomain, runTriageAi } from "../lib/aiClient";
import { uploadVaultFile } from "../lib/onelessPlatformClient";
import type { ItemScope, LifeDomain, NoteItem, TaskStatus, TriageResult, WorkspaceData } from "../types";
import { AiProse } from "./AiProse";
import { EmptyState, MetaLine, SectionSurface, SegmentedSwitch } from "./ui/OnelessPrimitives";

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
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {t.notes.heading}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.notes.subheading}</p>
        </div>

        <button
          type="button"
          onClick={handleCreateNote}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.notes.newNote}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Note List */}
        <SectionSurface className="flex flex-col overflow-hidden lg:col-span-4">
          <div className="space-y-2.5 border-b border-[var(--border-hairline)] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.notes.searchPlaceholder}
                className="oneless-input h-10 w-full pr-3 pl-9 text-xs"
              />
            </div>
            <SegmentedSwitch
              value={scopeFilter}
              onChange={setScopeFilter}
              className="w-full"
              options={[
                { id: "all", label: "All" },
                { id: "personal", label: "Personal" },
                { id: "household", label: "Household" },
              ]}
            />
          </div>

          {sortedNotes.length === 0 ? (
            <EmptyState
              title="No notes found"
              description="Create a note or adjust your search filter."
            />
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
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
                          ? "bg-[var(--accent-soft)]/60"
                          : "hover:bg-[var(--bg-subtle)]/55"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {note.title || "Untitled Note"}
                        </span>
                        {note.pinned && (
                          <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />
                        )}
                      </div>
                      <MetaLine
                        className="mt-1"
                        items={[
                          note.domain,
                          note.scope === "household" && "Household",
                          <span key="upd" className="font-mono tabular-nums">
                            {note.updatedAt}
                          </span>,
                        ]}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionSurface>

        {/* Note Editor + Preview + AI Distill Panel */}
        <SectionSurface className="flex min-h-[480px] flex-col overflow-hidden lg:col-span-8">
          {!activeNote ? (
            <EmptyState
              className="flex-1"
              title="Select or create a note"
              description="Changes save automatically as you type."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeNote.domain}
                    onChange={(e) =>
                      onUpdateNote(activeNote.id, { domain: e.target.value as LifeDomain })
                    }
                    aria-label="Note life area"
                    className="oneless-input h-9 px-2.5 text-xs"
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
                    className="oneless-input h-9 px-2.5 text-xs"
                  >
                    <option value="personal">Personal</option>
                    <option value="household">Household</option>
                  </select>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {wordCount}w · {activeNote.updatedAt}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <SegmentedSwitch
                    value={editorMode}
                    onChange={setEditorMode}
                    options={[
                      { id: "edit", label: t.notes.edit, icon: <Pencil className="h-3 w-3" /> },
                      { id: "preview", label: t.notes.preview, icon: <Eye className="h-3 w-3" /> },
                    ]}
                  />

                  <button
                    type="button"
                    onClick={() => void handleDistillNote()}
                    disabled={distillLoading || (!activeNote.title.trim() && !activeNote.content.trim())}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent-ink)] whitespace-nowrap transition-colors hover:brightness-95 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{distillLoading ? t.notes.distilling : t.notes.distill}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateNote(activeNote.id, { pinned: !activeNote.pinned })}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                      activeNote.pinned
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                        : "border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>{activeNote.pinned ? t.notes.pinned : t.notes.pin}</span>
                  </button>
                  {token && (
                    <button
                      type="button"
                      onClick={() => void handleSaveToVault()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    title="Download as Markdown (.md)"
                    aria-label="Download note as Markdown"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(activeNote.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                    aria-label={`Delete ${activeNote.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value })}
                  placeholder="Note title..."
                  className="border-0 bg-transparent font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                {editorMode === "edit" && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-[var(--border-hairline)] pb-3">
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
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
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
                    className="mt-4 flex-1 resize-none border-0 bg-transparent text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                ) : (
                  <div className="mt-4 flex-1 text-sm leading-relaxed text-[var(--text-primary)]">
                    {activeNote.content.trim() ? (
                      <AiProse text={activeNote.content} />
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">Nothing to preview yet.</p>
                    )}
                  </div>
                )}
              </div>

              {(distillError || distillResult) && (
                <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                      Extracted Actions from Note
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDistillResult(null);
                        setDistillError(null);
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Close extracted tasks"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {distillError && (
                    <p className="mt-2 text-xs text-rose-700 dark:text-rose-400">{distillError}</p>
                  )}

                  {distillResult && (
                    <div className="mt-3 space-y-3">
                      <p className="text-xs text-[var(--text-secondary)]">{distillResult.summary}</p>
                      <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                        {distillResult.suggestedFocus.map((item, idx) => {
                          const key = `${idx}-${item.title}`;
                          const added = Boolean(addedTitles[key]);
                          const estMins = Math.max(5, Number(item.estimateMinutes) || 25);
                          return (
                            <li key={key} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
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
                                    className="h-8 rounded-lg bg-[var(--accent)] px-3 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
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
                                    className="h-8 rounded-lg border border-[var(--border-hairline)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
        </SectionSurface>
      </div>
    </div>
  );
}
