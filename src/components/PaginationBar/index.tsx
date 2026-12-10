import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  /** 显式传入总页数；不传时按 ceil(total/pageSize) 估算（适用于每页条数恒定的列表）。 */
  totalPages?: number;
  /** 整页列表底栏模式：贴底展示并保留单页总数收尾；默认 inline 仅在多页时渲染页码。 */
  variant?: "inline" | "page";
  /** 汇总单位文案，默认 "条"。 */
  unit?: string;
  /** 窄容器紧凑模式（仅显示 上一页 当前/总页 下一页）。 */
  compact?: boolean;
  disabled?: boolean;
  className?: string;
  onPageChange: (page: number) => void;
  onPagePrefetch?: (page: number) => void;
}

type PaginationItem = number | "gap";

function getPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
  if (totalPages <= 6) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const items: PaginationItem[] = [1];
  const start = Math.max(2, Math.min(currentPage - 1, totalPages - 2));
  const end = Math.min(totalPages - 1, Math.max(3, currentPage + 1));

  if (start === 3) {
    items.push(2);
  } else if (start > 3) {
    items.push("gap");
  }

  for (let page = start; page <= end; page += 1) {
    items.push(page);
  }

  if (end === totalPages - 2) {
    items.push(totalPages - 1);
  } else if (end < totalPages - 2) {
    items.push("gap");
  }

  items.push(totalPages);
  return items;
}

export default function PaginationBar({
  page,
  pageSize,
  total,
  totalPages: totalPagesProp,
  variant = "inline",
  unit = "条",
  compact = false,
  disabled = false,
  className,
  onPageChange,
  onPagePrefetch,
}: PaginationBarProps) {
  const totalPages = totalPagesProp ?? Math.max(1, Math.ceil(total / pageSize));
  const normalizedPage = Math.min(Math.max(page, 1), totalPages);
  const isPageFooter = variant === "page";

  if (isPageFooter) {
    if (total <= 0) {
      return null;
    }
  } else if (totalPages <= 1) {
    return null;
  }

  function prefetch(targetPage: number): void {
    if (disabled || targetPage === normalizedPage || targetPage < 1 || targetPage > totalPages) {
      return;
    }
    onPagePrefetch?.(targetPage);
  }

  const nav =
    totalPages > 1 ? (
      <nav
        aria-label="分页"
        className="flex h-9 max-w-full flex-wrap items-center gap-1.5 tabular-nums"
      >
        <Button
          type="button"
          variant="ghost"
          disabled={normalizedPage <= 1 || disabled}
          onClick={() => onPageChange(normalizedPage - 1)}
          onMouseEnter={() => prefetch(normalizedPage - 1)}
          onFocus={() => prefetch(normalizedPage - 1)}
          className="h-9 gap-1.5 rounded-full px-2 text-sm font-normal text-muted-foreground hover:text-foreground disabled:opacity-40 sm:px-3"
        >
          <ChevronLeft data-icon="inline-start" />
          上一页
        </Button>

        {(!isPageFooter || compact) && (
          <span
            className={cn(
              "px-2 text-xs tabular-nums text-muted-foreground",
              compact ? "inline-flex" : "@min-[26rem]:hidden",
            )}
          >
            {formatNumber(normalizedPage)} / {formatNumber(totalPages)}
          </span>
        )}

        {!compact && (
          <div className="hidden h-9 items-center gap-1 @min-[26rem]:flex">
            {getPaginationItems(normalizedPage, totalPages).map((item, index) =>
              item === "gap" ? (
                <span
                  key={`gap-${index}`}
                  className="flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm text-muted-foreground"
                >
                  ...
                </span>
              ) : (
                <Button
                  key={item}
                  type="button"
                  variant="ghost"
                  aria-current={item === normalizedPage ? "page" : undefined}
                  disabled={disabled}
                  onClick={() => onPageChange(item)}
                  onMouseEnter={() => prefetch(item)}
                  onFocus={() => prefetch(item)}
                  className={
                    item === normalizedPage
                      ? "h-9 min-w-9 rounded-full bg-primary px-3 text-sm font-medium tabular-nums text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                      : "h-9 min-w-9 rounded-full px-3 text-sm font-normal tabular-nums text-muted-foreground hover:bg-accent-soft hover:text-accent-soft-foreground"
                  }
                >
                  {formatNumber(item)}
                </Button>
              ),
            )}
          </div>
        )}

        <Button
          type="button"
          variant="ghost"
          disabled={normalizedPage >= totalPages || disabled}
          onClick={() => onPageChange(normalizedPage + 1)}
          onMouseEnter={() => prefetch(normalizedPage + 1)}
          onFocus={() => prefetch(normalizedPage + 1)}
          className="h-9 gap-1.5 rounded-full px-2 text-sm font-normal text-muted-foreground hover:text-foreground disabled:opacity-40 sm:px-3"
        >
          下一页
          <ChevronRight data-icon="inline-end" />
        </Button>
      </nav>
    ) : null;

  if (isPageFooter) {
    return (
      <div
        className={cn(
          "@container mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4",
          className,
        )}
      >
        <div className="flex items-center gap-2.5 text-[13px] tabular-nums text-muted-foreground">
          <span>
            共 <span className="font-medium text-foreground">{formatNumber(total)}</span> {unit}
          </span>
          <span aria-hidden="true" className="h-3 w-px bg-border" />
          {totalPages <= 1 ? (
            <span className="rounded-full bg-secondary/70 px-2.5 py-0.5 text-xs text-muted-foreground ring-1 ring-border/70">
              已显示全部
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary/70 px-2.5 py-0.5 text-xs text-muted-foreground ring-1 ring-border/70">
              <span>第</span>
              <span className="font-medium text-foreground">{formatNumber(normalizedPage)}</span>
              <span>/</span>
              <span>{formatNumber(totalPages)} 页</span>
            </span>
          )}
        </div>
        {nav}
      </div>
    );
  }

  return <div className={cn("@container flex justify-center pt-2", className)}>{nav}</div>;
}
