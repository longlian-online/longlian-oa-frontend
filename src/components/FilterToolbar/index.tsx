import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Search, X } from "lucide-react";

import { cn } from "@/lib/utils";

interface FilterToolbarProps {
  searchValue?: string;
  searchPlaceholder?: string;
  searchButtonLabel?: string;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: () => void;
  onSearchClear?: () => void;
}

export default function FilterToolbar({
  searchValue,
  searchPlaceholder = "搜索...",
  searchButtonLabel = "搜索",
  children,
  actions,
  className,
  onSearchChange,
  onSearchSubmit,
  onSearchClear,
}: FilterToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [clearPending, setClearPending] = useState(false);
  const currentSearchValue = searchValue ?? "";
  const hasValue = currentSearchValue.length > 0;
  const hasSubmit = Boolean(onSearchSubmit);

  useEffect(() => {
    if (!clearPending) return;
    setClearPending(false);
    if (currentSearchValue === "") {
      onSearchSubmit?.();
    }
  }, [clearPending, currentSearchValue, onSearchSubmit]);

  function handleClear(): void {
    if (onSearchClear) {
      onSearchClear();
    } else {
      if (onSearchSubmit) setClearPending(true);
      onSearchChange?.("");
    }
    inputRef.current?.focus();
  }

  const hasChildren = Boolean(children);
  const searchControl = onSearchChange ? (
    <div className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-border/80 bg-background/80 pl-3 pr-1 transition-colors hover:border-foreground/20 focus-within:border-foreground/30 focus-within:bg-background @min-[38rem]:w-64 @min-[38rem]:flex-none @min-[56rem]:w-72 dark:bg-background/60">
      <Search aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        placeholder={searchPlaceholder}
        value={currentSearchValue}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          if (clearPending) setClearPending(false);
          onSearchChange(event.target.value);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === "Enter") onSearchSubmit?.();
        }}
        className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm text-foreground outline-none"
      />
      {hasValue && (
        <button
          type="button"
          aria-label="清空搜索"
          onClick={handleClear}
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
      {hasSubmit && (
        <button
          type="button"
          onClick={onSearchSubmit}
          className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {searchButtonLabel}
        </button>
      )}
    </div>
  ) : null;

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-2xl border border-border bg-card/80 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] @min-[38rem]:flex-row @min-[38rem]:items-center @min-[38rem]:justify-between dark:shadow-none",
        className,
      )}
    >
      {hasChildren ? (
        <>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">{children}</div>
          {(searchControl || actions) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 @min-[38rem]:flex-nowrap">
              {searchControl}
              {searchControl && actions && (
                <div
                  className="hidden h-4 w-px shrink-0 bg-border/80 @min-[38rem]:block"
                  aria-hidden="true"
                />
              )}
              {actions}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 @min-[38rem]:flex-row @min-[38rem]:items-center">
            {searchControl}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </>
      )}
    </div>
  );
}
