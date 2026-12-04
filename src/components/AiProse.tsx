import React from "react";
import { motion } from "motion/react";

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/75 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-900 dark:bg-slate-800 dark:text-violet-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export function AiThinkingIndicator({ label = "Thinking..." }: { label?: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-violet-500"
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.1, 0.85] }}
            transition={{
              duration: 1.1,
              repeat: Infinity,
              delay: i * 0.18,
              ease: "easeInOut",
            }}
          />
        ))}
      </span>
      <span>{label}</span>
    </div>
  );
}

interface AiProseProps {
  text: string;
  isStreaming?: boolean;
  isThinking?: boolean;
}

export function AiProse({ text, isStreaming = false, isThinking = false }: AiProseProps) {
  if (!text && isThinking) {
    return <AiThinkingIndicator />;
  }

  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; content: string; num?: string }> = [];
  let listOrdered = false;

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      blocks.push(
        <ol key={`ol-${keyPrefix}`} className="my-2 list-decimal space-y-1.5 pl-5">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineFormatting(item.content)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${keyPrefix}`} className="my-2 list-disc space-y-1.5 pl-5">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineFormatting(item.content)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    if (!line) {
      flushList(idx);
      return;
    }

    if (line === "---" || line === "***") {
      flushList(idx);
      blocks.push(<hr key={`hr-${idx}`} className="my-3 border-slate-200 dark:border-slate-800" />);
      return;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      blocks.push(
        <div
          key={`h-${idx}`}
          className={
            level === 1
              ? "mt-3 mb-1.5 font-display text-base font-semibold text-slate-950 first:mt-0 dark:text-white"
              : "mt-2.5 mb-1 text-sm font-semibold text-slate-900 first:mt-0 dark:text-slate-100"
          }
        >
          {renderInlineFormatting(content)}
        </div>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) {
        flushList(idx);
      }
      listOrdered = false;
      listItems.push({ ordered: false, content: bulletMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) {
        flushList(idx);
      }
      listOrdered = true;
      listItems.push({ ordered: true, num: orderedMatch[1], content: orderedMatch[2] });
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="my-1.5 leading-relaxed first:mt-0 last:mb-0">
        {renderInlineFormatting(line)}
      </p>
    );
  });

  flushList(lines.length);

  return (
    <div className="text-sm text-slate-800 dark:text-slate-200">
      {blocks}
      {isStreaming && (
        <span
          className="ml-1 inline-block h-3.5 w-1.5 translate-y-[2px] rounded-[1px] bg-violet-600 align-baseline dark:bg-violet-400"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
