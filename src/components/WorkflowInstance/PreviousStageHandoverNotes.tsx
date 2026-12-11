import { useState } from "react";
import { Check, ChevronDown, Copy, Pin } from "lucide-react";

import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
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
      className="overflow-hidden rounded-xl border border-status-warning/30 bg-status-warning-soft/50"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-status-warning/15 text-status-warning">
            <Pin className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-medium text-foreground">上一阶段交接备注</span>
          <span className="rounded-full bg-status-warning/15 px-1.5 py-0.5 text-xs font-medium tabular-nums text-status-warning">
            {notes.length} 条
          </span>
        </div>
        <button
          type="button"
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((current) => !current)}
        >
          <span>{collapsed ? "展开" : "收起"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform duration-150 motion-reduce:transition-none",
              !collapsed && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      </div>
      {!collapsed && (
        <ul className="space-y-2 px-3.5 pb-3.5">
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
                className="space-y-1.5 rounded-lg bg-card p-3 ring-1 ring-foreground/10"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      title={note.taskName}
                      className="min-w-0 max-w-[55%] truncate rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-foreground"
                    >
                      {note.taskName}
                    </span>
                    <span
                      title={submitterMeta}
                      className="min-w-0 flex-1 truncate text-xs tabular-nums text-muted-foreground"
                    >
                      {submitterMeta}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => handleCopy(note)}
                  >
                    {copied ? (
                      <Check className="size-3 text-status-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3" aria-hidden="true" />
                    )}
                    <StableButtonLabel
                      active={copied ? "已复制" : "复制"}
                      labels={["复制", "已复制"]}
                      className={copied ? "text-status-success" : undefined}
                    />
                  </button>
                </div>
                <p
                  className={cn(
                    "whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-foreground",
                    long && !expanded && "line-clamp-3",
                  )}
                >
                  {note.handoverNote}
                </p>
                {long && (
                  <button
                    type="button"
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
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
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
