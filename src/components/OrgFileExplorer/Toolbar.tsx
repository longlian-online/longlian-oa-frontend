import type { ReactElement, RefObject } from "react";
import { ArrowDownUp, ArrowUp, LayoutGrid, List, Search, X } from "lucide-react";

import FilterSelectContent from "@/components/FilterSelectContent";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { OrgFileLeafView, OrgFileLocation } from "@/pages/dashboard/org-admin/fileLocation";
import type { OrgFileSortChoice, OrgFileSortId } from "@/pages/dashboard/org-admin/fileSort";

import { LEAF_LABEL, type ExplorerView } from "./ExplorerParts";

interface OrgFileToolbarProps {
  location: OrgFileLocation;
  parent: OrgFileLocation | null;
  typeTitle: string;
  projectTitle: string;
  leafTitle: string;
  searchActive: boolean;
  keyword: string;
  draft: string;
  composing: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  sortOptions: readonly OrgFileSortChoice[];
  activeSort: OrgFileSortChoice;
  multiSelectId: string;
  multiSelect: boolean;
  view: ExplorerView;
  onGo: (next: OrgFileLocation) => void;
  onDraftChange: (value: string) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (value: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  onSortChange: (sortId: OrgFileSortId) => void;
  onMultiSelectChange: (checked: boolean) => void;
  onViewChange: (view: ExplorerView) => void;
}

export function OrgFileToolbar({
  location,
  parent,
  typeTitle,
  projectTitle,
  leafTitle,
  searchActive,
  keyword,
  draft,
  composing,
  searchInputRef,
  sortOptions,
  activeSort,
  multiSelectId,
  multiSelect,
  view,
  onGo,
  onDraftChange,
  onCompositionStart,
  onCompositionEnd,
  onSearchSubmit,
  onClearSearch,
  onSortChange,
  onMultiSelectChange,
  onViewChange,
}: OrgFileToolbarProps): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/25 px-3 py-2.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="向上"
        disabled={!searchActive && !parent}
        onClick={() => {
          if (searchActive) {
            onClearSearch();
            return;
          }
          if (parent) onGo(parent);
        }}
      >
        <ArrowUp />
      </Button>
      <nav
        aria-label="当前位置"
        className="flex min-w-52 flex-1 items-center gap-1 rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-sm"
      >
        {searchActive ? (
          <span
            title={`搜索「${keyword}」`}
            className="min-w-0 truncate px-1.5 py-0.5 font-medium text-foreground"
          >
            搜索「{keyword}」
          </span>
        ) : (
          <>
            <button
              type="button"
              className="shrink-0 rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
              onClick={() => onGo({ view: "item" })}
            >
              本组织
            </button>
            {location.typeId && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <button
                  type="button"
                  title={typeTitle}
                  className="max-w-48 truncate rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
                  onClick={() => onGo({ view: "item", typeId: location.typeId })}
                >
                  {typeTitle}
                </button>
              </>
            )}
            {location.projectId && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <button
                  type="button"
                  title={projectTitle}
                  className="max-w-48 truncate rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
                  onClick={() =>
                    onGo({
                      view: location.view,
                      typeId: location.typeId,
                      projectId: location.projectId,
                    })
                  }
                >
                  {projectTitle}
                </button>
              </>
            )}
            {(location.itemId || location.taskId) && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <span
                  title={leafTitle}
                  className="max-w-48 truncate px-1.5 py-0.5 font-medium text-foreground"
                >
                  {leafTitle}
                </span>
              </>
            )}
          </>
        )}
      </nav>
      <div className="flex min-w-0 max-w-full shrink-0 items-center gap-1.5">
        <div className="flex h-8 w-40 min-w-32 max-w-full items-center gap-1.5 rounded-lg border border-border/80 bg-background/80 px-2.5 text-sm transition-colors focus-within:border-foreground/30 sm:w-44 lg:w-52">
          <Search aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="搜索企划名称"
            placeholder="查找企划"
            maxLength={100}
            value={draft}
            onChange={(event) => onDraftChange(event.currentTarget.value)}
            onCompositionStart={onCompositionStart}
            onCompositionEnd={(event) => onCompositionEnd(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (composing || event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                if (draft || keyword) {
                  event.preventDefault();
                  onClearSearch();
                }
              } else if (event.key === "Enter") {
                event.preventDefault();
                onSearchSubmit();
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {draft && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => {
                onClearSearch();
                searchInputRef.current?.focus();
              }}
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <Select
          value={activeSort.id}
          onValueChange={(value) => {
            const next = sortOptions.find((item) => item.id === value);
            if (!next || next.id === activeSort.id) return;
            onSortChange(next.id);
          }}
        >
          <SelectTrigger
            aria-label="排序"
            className="h-8 rounded-lg border-border/80 bg-background/80 text-sm shadow-none hover:bg-secondary/70"
          >
            <ArrowDownUp className="size-3.5 text-muted-foreground" />
            <SelectValue>{activeSort.label}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            {sortOptions.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
      </div>
      {!searchActive && location.projectId && (
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="shrink-0 text-sm text-muted-foreground">视图：</span>
          <Select
            value={location.view}
            onValueChange={(value) => {
              if (value !== "task" && value !== "item") return;
              if (value !== location.view) {
                onGo({ view: value, typeId: location.typeId, projectId: location.projectId });
              }
            }}
          >
            <SelectTrigger aria-label="视图" className="w-24 bg-card">
              <SelectValue>{LEAF_LABEL[location.view]}</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              {(Object.keys(LEAF_LABEL) as OrgFileLeafView[]).map((leaf) => (
                <SelectItem key={leaf} value={leaf}>
                  {LEAF_LABEL[leaf]}
                </SelectItem>
              ))}
            </FilterSelectContent>
          </Select>
        </div>
      )}
      <span className="inline-flex shrink-0 items-center gap-1.5 px-1 text-sm text-foreground">
        <span id={multiSelectId}>多选</span>
        <Switch
          size="sm"
          checked={multiSelect}
          onCheckedChange={onMultiSelectChange}
          aria-labelledby={multiSelectId}
        />
      </span>
      <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-background/70 p-0.5">
        <Button
          type="button"
          variant={view === "icons" ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label="大图标"
          aria-pressed={view === "icons"}
          onClick={() => onViewChange("icons")}
        >
          <LayoutGrid />
        </Button>
        <Button
          type="button"
          variant={view === "details" ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label="详细信息"
          aria-pressed={view === "details"}
          onClick={() => onViewChange("details")}
        >
          <List />
        </Button>
      </div>
    </div>
  );
}
