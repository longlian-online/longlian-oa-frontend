import { useMemo, useState, type ReactElement } from "react";
import { Check, Copy, Search, WrapText, X } from "lucide-react";

import StableButtonLabel from "@/components/StableButtonLabel";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import {
  ENCODING_LABELS,
  TEXT_ENCODING_OPTIONS,
  decodeTextBytes,
  isLikelyBinaryBytes,
  type TextEncodingChoice,
} from "./textEncoding";

interface TextPreviewRendererProps {
  bytes: Uint8Array;
  onEncodingChange?: () => void;
}

const INITIAL_LINE_LIMIT = 2000;
const LINE_LOAD_STEP = 2000;

export default function TextPreviewRenderer({
  bytes,
  onEncodingChange,
}: TextPreviewRendererProps): ReactElement {
  const [encoding, setEncoding] = useState<TextEncodingChoice>("auto");
  const [wrapLines, setWrapLines] = useState(true);
  const [query, setQuery] = useState("");
  const [visibleLines, setVisibleLines] = useState(INITIAL_LINE_LIMIT);
  const [copied, setCopied] = useState(false);

  const likelyBinary = useMemo(() => isLikelyBinaryBytes(bytes), [bytes]);

  const { text, resolvedEncoding } = useMemo(
    () => decodeTextBytes(bytes, encoding),
    [bytes, encoding],
  );

  const allLines = useMemo(() => (text.length === 0 ? [] : text.split("\n")), [text]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingLineIndices = useMemo(() => {
    if (!normalizedQuery) return null;
    const matches: number[] = [];
    for (let i = 0; i < allLines.length; i += 1) {
      if ((allLines[i] ?? "").toLowerCase().includes(normalizedQuery)) {
        matches.push(i);
      }
    }
    return matches;
  }, [allLines, normalizedQuery]);

  async function handleCopy(): Promise<void> {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 忽略剪贴板权限拒绝。
    }
  }

  if (likelyBinary) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
        该文件内容像是二进制数据，无法按纯文本预览，请下载后查看。
      </div>
    );
  }

  const displayedIndices = matchingLineIndices
    ? matchingLineIndices.slice(0, visibleLines)
    : Array.from({ length: Math.min(allLines.length, visibleLines) }, (_, i) => i);

  const totalTargetCount = matchingLineIndices ? matchingLineIndices.length : allLines.length;
  const hasMore = displayedIndices.length < totalTargetCount;

  return (
    <div className="flex size-full min-h-0 flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/25 px-3 py-2">
        <div className="flex min-w-44 flex-1 items-center gap-2">
          <div className="relative max-w-56 min-w-28 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleLines(INITIAL_LINE_LIMIT);
              }}
              placeholder="筛选包含关键词的行"
              aria-label="筛选包含关键词的行"
              className="h-7 rounded-full pr-7 pl-8 text-xs"
            />
            {query && (
              <button
                type="button"
                aria-label="清除搜索"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {matchingLineIndices
              ? `匹配 ${matchingLineIndices.length} / ${allLines.length} 行`
              : `共 ${allLines.length} 行`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Select
            value={encoding}
            onValueChange={(val) => {
              if (val && val !== encoding) {
                setEncoding(val as TextEncodingChoice);
                onEncodingChange?.();
              }
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="文本编码"
              className="h-7 min-w-34 rounded-full px-2.5 text-xs"
            >
              <SelectValue>
                {encoding === "auto"
                  ? `自动 (${ENCODING_LABELS[resolvedEncoding]})`
                  : ENCODING_LABELS[encoding]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {TEXT_ENCODING_OPTIONS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={wrapLines ? "secondary" : "ghost"}
            size="xs"
            aria-pressed={wrapLines}
            onClick={() => setWrapLines((prev) => !prev)}
          >
            <WrapText className="size-3.5" />
            换行
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={text.length === 0}
            onClick={() => void handleCopy()}
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            <StableButtonLabel active={copied ? "已复制" : "复制"} labels={["复制", "已复制"]} />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {allLines.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-sm text-muted-foreground">
            文件内容为空。
          </div>
        ) : displayedIndices.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-sm text-muted-foreground">
            没有匹配「{query.trim()}」的内容。
          </div>
        ) : (
          <div className="py-2 font-mono text-[13px] leading-6">
            {displayedIndices.map((lineIdx) => (
              <div key={lineIdx} className="flex min-w-full px-3 hover:bg-muted/45">
                <span
                  aria-hidden="true"
                  className="w-12 shrink-0 pr-3 text-right text-xs leading-6 tabular-nums text-muted-foreground/70 select-none"
                >
                  {lineIdx + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 text-foreground",
                    wrapLines ? "whitespace-pre-wrap break-words" : "whitespace-pre",
                  )}
                >
                  {allLines[lineIdx] || "\u00A0"}
                </span>
              </div>
            ))}
            {hasMore && (
              <div className="flex items-center justify-center border-t border-border/60 py-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="tabular-nums"
                  onClick={() => setVisibleLines((prev) => prev + LINE_LOAD_STEP)}
                >
                  继续加载（已显示 {displayedIndices.length} / {totalTargetCount} 行）
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
