import { useMemo, useState, type ReactElement } from "react";
import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { parseCsvTable } from "./csvParser";
import {
  ENCODING_LABELS,
  TEXT_ENCODING_OPTIONS,
  decodeTextBytes,
  isLikelyBinaryBytes,
  type TextEncodingChoice,
} from "./textEncoding";

interface CsvPreviewRendererProps {
  bytes: Uint8Array;
  onEncodingChange?: () => void;
}

const INITIAL_ROW_LIMIT = 500;
const ROW_LOAD_STEP = 500;

export default function CsvPreviewRenderer({
  bytes,
  onEncodingChange,
}: CsvPreviewRendererProps): ReactElement {
  const [encoding, setEncoding] = useState<TextEncodingChoice>("auto");
  const [query, setQuery] = useState("");
  const [visibleRows, setVisibleRows] = useState(INITIAL_ROW_LIMIT);

  const likelyBinary = useMemo(() => isLikelyBinaryBytes(bytes), [bytes]);

  const { text, resolvedEncoding } = useMemo(
    () => decodeTextBytes(bytes, encoding),
    [bytes, encoding],
  );

  const parsed = useMemo(() => parseCsvTable(text), [text]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = useMemo(() => {
    if (!normalizedQuery) return parsed.rows;
    return parsed.rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(normalizedQuery)),
    );
  }, [normalizedQuery, parsed.rows]);

  if (likelyBinary) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
        该表格文件内容异常，无法解析为文本表格，请下载后查看。
      </div>
    );
  }

  const shownRows = filteredRows.slice(0, visibleRows);
  const hasMore = shownRows.length < filteredRows.length;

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
                setVisibleRows(INITIAL_ROW_LIMIT);
              }}
              placeholder="筛选表格行"
              aria-label="筛选表格行"
              className="h-7 rounded-full pr-7 pl-8 text-xs"
            />
            {query && (
              <button
                type="button"
                aria-label="清除筛选"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {normalizedQuery
              ? `匹配 ${filteredRows.length} / ${parsed.rows.length} 行 · ${parsed.columnCount} 列`
              : `${parsed.rows.length} 行 · ${parsed.columnCount} 列`}
          </span>
        </div>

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
            aria-label="表格编码"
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
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {parsed.columnCount === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-sm text-muted-foreground">
            表格内容为空。
          </div>
        ) : (
          <>
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                <tr className="border-b border-border">
                  <th className="w-12 border-r border-border/60 px-2.5 py-2 text-right font-medium tabular-nums text-muted-foreground">
                    #
                  </th>
                  {parsed.headers.map((header, colIdx) => (
                    <th
                      key={colIdx}
                      className="max-w-80 min-w-28 border-r border-border/60 px-3 py-2 font-medium text-foreground last:border-r-0"
                    >
                      <span className="block truncate" title={header}>
                        {header || `列 ${colIdx + 1}`}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {shownRows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-muted/40">
                    <td className="border-r border-border/60 bg-muted/20 px-2.5 py-1.5 text-right tabular-nums text-muted-foreground select-none">
                      {rowIdx + 1}
                    </td>
                    {row.map((cell, colIdx) => (
                      <td
                        key={colIdx}
                        className="max-w-96 border-r border-border/50 px-3 py-1.5 align-top whitespace-pre-wrap break-words text-foreground last:border-r-0"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {shownRows.length === 0 && (
              <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                没有匹配「{query.trim()}」的数据行。
              </div>
            )}
            {hasMore && (
              <div className="flex items-center justify-center border-t border-border/60 py-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="tabular-nums"
                  onClick={() => setVisibleRows((prev) => prev + ROW_LOAD_STEP)}
                >
                  继续加载（已显示 {shownRows.length} / {filteredRows.length} 行）
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
