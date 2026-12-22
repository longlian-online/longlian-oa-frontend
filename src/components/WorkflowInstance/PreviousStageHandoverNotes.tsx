import { useState } from "react";
import { Check, ChevronDown, Copy, Pin } from "lucide-react";

import { $tip } from "@/components/tip";
import { cn } from "@/lib/utils";
import type { TaskHandoverNoteVO } from "@/types/workflowInstance";

interface PreviousStageHandoverNotesProps {
  notes: TaskHandoverNoteVO[];
}

function isLongNote(text: string): boolean {
  return text.length > 120 || text.split("\n").length > 3;
}

export default function PreviousStageHandoverNotes({ notes }: PreviousStageHandoverNotesProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (notes.length === 0) return null;

  function handleCopy(note: TaskHandoverNoteVO): void {
    void navigator.clipboard?.writeText(note.handoverNote).then(
      () => {
        setCopiedId(note.taskInstanceId);
        $tip("已复制交接备注", "success");
        window.setTimeout(() => {
          setCopiedId((current) => (current === note.taskInstanceId ? null : current));
        }, 1500);
      },
      () => {
        $tip("复制失败，请手动选中复制", "error");
      },
    );
  }

  return (
    <section
      aria-label="上一阶段交接备注"
      className="overflow-hidden rounded-xl border border-status-warning/15 bg-status-warning-soft/75"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <Pin className="size-3.5 shrink-0 text-status-warning" aria-hidden="true" />
          <span className="text-xs font-medium text-foreground/85">上一阶段交接备注</span>
          {notes.length > 1 && (
            <span className="rounded-full bg-status-warning/15 px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums text-status-warning">
              {notes.length} 条
            </span>
          )}
        </div>
        <button
          type="button"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "展开上一阶段交接备注" : "收起上一阶段交接备注"}
          title={collapsed ? "展开" : "收起"}
          onClick={() => setCollapsed((current) => !current)}
        >
          <ChevronDown
            className={cn(
              "size-3.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop",
              !collapsed && "rotate-180",
            )}
            aria-hidden="true"
          />
          <span className="sr-only">{collapsed ? "展开" : "收起"}</span>
        </button>
      </div>
      {!collapsed && (
        <ul className="space-y-2 px-2.5 pb-2.5">
          {notes.map((note) => {
            const long = isLongNote(note.handoverNote);
            const expanded = Boolean(expandedIds[note.taskInstanceId]);
            const copied = copiedId === note.taskInstanceId;
            const submitterMeta = `${note.submitter?.nickname?.trim() || "未知"}${
              note.submittedAt ? ` · ${note.submittedAt}` : ""
            }`;
            return (
              <li
                key={note.taskInstanceId}
                className="rounded-lg bg-card/85 py-2.5 pr-2.5 pl-3 shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:border dark:border-foreground/5 dark:bg-card/75 dark:shadow-none"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <p
                    className={cn(
                      "min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-foreground",
                      long && !expanded && "line-clamp-3",
                    )}
                  >
                    {note.handoverNote}
                  </p>
                  <button
                    type="button"
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={copied ? "已复制交接备注" : "复制交接备注"}
                    title={copied ? "已复制" : "复制"}
                    onClick={() => handleCopy(note)}
                  >
                    {copied ? (
                      <Check className="size-3.5 text-status-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    <span className="sr-only">{copied ? "已复制" : "复制"}</span>
                  </button>
                </div>
                {long && (
                  <button
                    type="button"
                    className="mt-1 cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                    onClick={() =>
                      setExpandedIds((current) => ({
                        ...current,
                        [note.taskInstanceId]: !current[note.taskInstanceId],
                      }))
                    }
                  >
                    {expanded ? "收起内容" : "展开全部"}
                  </button>
                )}
                <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                  <span
                    title={note.taskName}
                    className="max-w-[45%] shrink-0 truncate font-medium text-foreground/75"
                  >
                    {note.taskName}
                  </span>
                  <span aria-hidden="true" className="shrink-0 opacity-60">
                    ·
                  </span>
                  <span title={submitterMeta} className="min-w-0 flex-1 truncate">
                    {submitterMeta}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
