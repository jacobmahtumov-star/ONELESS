import React, { useMemo, useState } from "react";
import { ArrowRight, FilePlus2, GitFork, Sparkles } from "lucide-react";
import type { DiagramAnalysisResult, DiagramNodeSpec } from "../types";
import { SectionHeader, SectionSurface } from "./ui/OnelessPrimitives";

interface DiagramCanvasProps {
  diagram: DiagramAnalysisResult;
  onSaveAsNote?: (title: string, content: string) => void;
  onExploreNode?: (nodeLabel: string) => void;
}

const GROUP_ORDER: DiagramNodeSpec["group"][] = ["core", "cause", "option", "action", "risk"];

const GROUP_STYLES: Record<
  DiagramNodeSpec["group"],
  { label: string; fill: string; stroke: string; dot: string }
> = {
  core: {
    label: "Core Topic",
    fill: "fill-violet-50 dark:fill-violet-950/60",
    stroke: "stroke-violet-400 dark:stroke-violet-600",
    dot: "bg-violet-500",
  },
  cause: {
    label: "Root Factor",
    fill: "fill-amber-50 dark:fill-amber-950/50",
    stroke: "stroke-amber-400 dark:stroke-amber-700",
    dot: "bg-amber-500",
  },
  option: {
    label: "Path / Possibility",
    fill: "fill-sky-50 dark:fill-sky-950/50",
    stroke: "stroke-sky-400 dark:stroke-sky-700",
    dot: "bg-sky-500",
  },
  action: {
    label: "Next Action",
    fill: "fill-emerald-50 dark:fill-emerald-950/50",
    stroke: "stroke-emerald-400 dark:stroke-emerald-700",
    dot: "bg-emerald-500",
  },
  risk: {
    label: "Risk / Trade-off",
    fill: "fill-rose-50 dark:fill-rose-950/50",
    stroke: "stroke-rose-400 dark:stroke-rose-700",
    dot: "bg-rose-500",
  },
};

function wrapLabel(text: string, maxChars = 18): [string, string] {
  const words = text.trim().split(/\s+/);
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if ((line1 + " " + w).trim().length <= maxChars) {
      line1 = (line1 + " " + w).trim();
    } else if ((line2 + " " + w).trim().length <= maxChars) {
      line2 = (line2 + " " + w).trim();
    } else {
      line2 = line2 ? `${line2.slice(0, maxChars - 1)}…` : `${w.slice(0, maxChars - 1)}…`;
      break;
    }
  }
  return [line1, line2];
}

export function DiagramCanvas({ diagram, onSaveAsNote, onExploreNode }: DiagramCanvasProps) {
  const [selectedId, setSelectedId] = useState<string | null>(diagram.nodes[0]?.id ?? null);
  const [savedNotice, setSavedNotice] = useState(false);

  const layout = useMemo(() => {
    const activeGroups = GROUP_ORDER.filter((g) => diagram.nodes.some((n) => n.group === g));
    const cols = Math.max(1, activeGroups.length);
    const width = Math.max(760, cols * 210);
    const maxPerCol = Math.max(
      1,
      ...activeGroups.map((g) => diagram.nodes.filter((n) => n.group === g).length)
    );
    const height = Math.max(320, maxPerCol * 96 + 80);

    const positions = new Map<string, { x: number; y: number; node: DiagramNodeSpec }>();
    const nodeW = 164;
    const nodeH = 58;

    activeGroups.forEach((group, colIdx) => {
      const colNodes = diagram.nodes.filter((n) => n.group === group);
      const colX = ((colIdx + 0.5) / cols) * width;
      colNodes.forEach((node, rowIdx) => {
        const colY = ((rowIdx + 0.5) / colNodes.length) * (height - 44) + 28;
        positions.set(node.id, { x: colX, y: colY, node });
      });
    });

    return { width, height, nodeW, nodeH, positions, activeGroups };
  }, [diagram]);

  const selectedNode = diagram.nodes.find((n) => n.id === selectedId) ?? diagram.nodes[0];

  const handleSaveNote = () => {
    if (!onSaveAsNote) return;
    const lines: string[] = [
      diagram.summary,
      "",
      "## Nodes",
      ...diagram.nodes.map((n) => `- **${n.label}** (${GROUP_STYLES[n.group].label}): ${n.detail ?? ""}`),
    ];
    if (diagram.edges.length > 0) {
      lines.push("", "## Connections");
      diagram.edges.forEach((e) => {
        const fromLabel = diagram.nodes.find((n) => n.id === e.from)?.label ?? e.from;
        const toLabel = diagram.nodes.find((n) => n.id === e.to)?.label ?? e.to;
        lines.push(`- ${fromLabel} → ${toLabel}${e.relation ? ` (${e.relation})` : ""}`);
      });
    }
    if (diagram.takeaways.length > 0) {
      lines.push("", "## Key Takeaways", ...diagram.takeaways.map((t) => `- ${t}`));
    }
    onSaveAsNote(diagram.title, lines.join("\n"));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <SectionSurface>
      <SectionHeader
        title={diagram.title}
        subtitle={diagram.summary}
        icon={<GitFork className="h-4 w-4" />}
        action={
          onSaveAsNote && (
            <button
              type="button"
              onClick={handleSaveNote}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)]"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span>{savedNotice ? "Saved to Notes" : "Save Map as Note"}</span>
            </button>
          )
        }
      />

      <div className="space-y-4 p-5">
        {/* Clean Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--text-secondary)]">
          {layout.activeGroups.map((g) => (
            <span key={g} className="inline-flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${GROUP_STYLES[g].dot}`} aria-hidden="true" />
              <span className="font-medium">{GROUP_STYLES[g].label}</span>
            </span>
          ))}
        </div>

        {/* Interactive SVG Canvas */}
        <div className="overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-3">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="h-auto min-w-[680px] w-full select-none"
            role="img"
            aria-label={diagram.title}
          >
            <defs>
              <marker
                id="oneless-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" className="fill-slate-400 dark:fill-slate-500" />
              </marker>
              <marker
                id="oneless-arrow-active"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" className="fill-violet-600 dark:fill-violet-400" />
              </marker>
            </defs>

            {diagram.edges.map((edge, idx) => {
              const fromPos = layout.positions.get(edge.from);
              const toPos = layout.positions.get(edge.to);
              if (!fromPos || !toPos) return null;

              const isConnected =
                selectedNode && (edge.from === selectedNode.id || edge.to === selectedNode.id);
              const dx = toPos.x - fromPos.x;
              const startX = fromPos.x + (dx >= 0 ? layout.nodeW / 2 : -layout.nodeW / 2);
              const endX = toPos.x + (dx >= 0 ? -layout.nodeW / 2 : layout.nodeW / 2);
              const midX = (startX + endX) / 2;
              const d = `M ${startX} ${fromPos.y} C ${midX} ${fromPos.y}, ${midX} ${toPos.y}, ${endX} ${toPos.y}`;

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    strokeWidth={isConnected ? 2.2 : 1.4}
                    markerEnd={isConnected ? "url(#oneless-arrow-active)" : "url(#oneless-arrow)"}
                    className={
                      isConnected
                        ? "stroke-violet-500 dark:stroke-violet-400"
                        : "stroke-slate-300 dark:stroke-slate-700"
                    }
                  />
                  {edge.relation && isConnected && (
                    <text
                      x={midX}
                      y={(fromPos.y + toPos.y) / 2 - 6}
                      textAnchor="middle"
                      className="fill-violet-700 text-[10px] font-medium dark:fill-violet-300"
                    >
                      {edge.relation.slice(0, 22)}
                    </text>
                  )}
                </g>
              );
            })}

            {Array.from(layout.positions.values()).map(({ x, y, node }) => {
              const style = GROUP_STYLES[node.group] ?? GROUP_STYLES.option;
              const isSelected = selectedNode?.id === node.id;
              const [line1, line2] = wrapLabel(node.label);

              return (
                <g
                  key={node.id}
                  transform={`translate(${x - layout.nodeW / 2}, ${y - layout.nodeH / 2})`}
                  onClick={() => setSelectedId(node.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                >
                  <rect
                    width={layout.nodeW}
                    height={layout.nodeH}
                    rx={12}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    className={`${style.fill} ${
                      isSelected ? "stroke-violet-600 dark:stroke-violet-400" : style.stroke
                    }`}
                  />
                  <text
                    x={layout.nodeW / 2}
                    y={line2 ? 24 : 33}
                    textAnchor="middle"
                    className="fill-slate-900 text-[12px] font-semibold dark:fill-slate-100"
                  >
                    {line1}
                  </text>
                  {line2 && (
                    <text
                      x={layout.nodeW / 2}
                      y={40}
                      textAnchor="middle"
                      className="fill-slate-700 text-[11px] font-medium dark:fill-slate-300"
                    >
                      {line2}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Hairline Split Inspector + Key Takeaways */}
        <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--bg-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0">
          {selectedNode && (
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <span
                    className={`h-2 w-2 rounded-full ${GROUP_STYLES[selectedNode.group].dot}`}
                    aria-hidden="true"
                  />
                  <span>{GROUP_STYLES[selectedNode.group].label}</span>
                </span>
                {onExploreNode && (
                  <button
                    type="button"
                    onClick={() => onExploreNode(selectedNode.label)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Explore with Clarity</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
              <h4 className="mt-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                {selectedNode.label}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {selectedNode.detail ||
                  "Click any connected node in the diagram to inspect its relationships."}
              </p>
            </div>
          )}

          {diagram.takeaways.length > 0 && (
            <div className="p-4">
              <div className="font-display text-xs font-semibold text-[var(--text-primary)]">
                Key Insights &amp; Next Steps
              </div>
              <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                {diagram.takeaways.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </SectionSurface>
  );
}
