import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

interface KeywordSearchProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  onClear?: () => void;
}

export default function KeywordSearch({
  value,
  placeholder,
  onChange,
  onSearch,
  onClear,
}: KeywordSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [clearPending, setClearPending] = useState(false);
  const hasValue = value.length > 0;

  useEffect(() => {
    if (!clearPending) return;
    setClearPending(false);
    if (value === "") {
      onSearch();
    }
  }, [clearPending, value, onSearch]);

  function handleClear(): void {
    if (onClear) {
      onClear();
    } else {
      setClearPending(true);
      onChange("");
    }
    inputRef.current?.focus();
  }

  return (
    <div className="flex h-9 w-72 max-w-full items-center gap-1 rounded-full border border-border bg-card pl-3 pr-1 transition-colors hover:border-foreground/20 focus-within:border-foreground/30 dark:bg-card/80">
      <Search aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm text-foreground outline-none"
        onChange={(event) => {
          if (clearPending) setClearPending(false);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") onSearch();
        }}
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
      <button
        type="button"
        onClick={onSearch}
        className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        搜索
      </button>
    </div>
  );
}
