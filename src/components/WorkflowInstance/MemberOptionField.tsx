import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { listMemberOptions } from "@/api/member";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { DOC_FIELD_LABEL_CLASS, DOC_INPUT_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import type { MemberOption } from "@/types/member";

interface MemberOptionFieldProps {
  id: string;
  listId: string;
  value: string;
  onChange: (userId: string) => void;
  projectId?: string;
  label?: string;
  hideLabel?: boolean;
  excludeUserId?: string;
  excludeUserIds?: string[];
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  clearable?: boolean;
  clearLabel?: string;
}

const MAX_RENDERED_MEMBERS = 60;
const LIST_MAX_HEIGHT = 240;
const VIEWPORT_MARGIN = 8;
const LIST_GAP = 4;

function memberLabel(member: MemberOption): string {
  return member.nickname?.trim() || "未命名组员";
}

function placeMemberList(anchor: HTMLElement, list: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;

  const width = Math.min(
    Math.max(rect.width, 160),
    Math.max(160, viewportWidth - VIEWPORT_MARGIN * 2),
  );
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(rect.left, viewportWidth - width - VIEWPORT_MARGIN),
  );

  const measuredHeight = Math.min(list.offsetHeight || LIST_MAX_HEIGHT, LIST_MAX_HEIGHT);
  const spaceBelow = viewportHeight - rect.bottom - LIST_GAP - VIEWPORT_MARGIN;
  const spaceAbove = rect.top - LIST_GAP - VIEWPORT_MARGIN;
  const openUpward = spaceBelow < measuredHeight && spaceAbove > spaceBelow;

  const availableHeight = Math.max(
    96,
    Math.min(LIST_MAX_HEIGHT, openUpward ? spaceAbove : spaceBelow),
  );
  const effectiveHeight = Math.min(measuredHeight, availableHeight);
  const top = openUpward
    ? Math.max(VIEWPORT_MARGIN, rect.top - LIST_GAP - effectiveHeight)
    : Math.min(
        rect.bottom + LIST_GAP,
        Math.max(VIEWPORT_MARGIN, viewportHeight - VIEWPORT_MARGIN - effectiveHeight),
      );

  list.style.position = "fixed";
  list.style.top = `${top}px`;
  list.style.left = `${left}px`;
  list.style.width = `${width}px`;
  list.style.maxHeight = `${availableHeight}px`;
}

function FloatingMemberList({
  anchor,
  listId,
  children,
}: {
  anchor: HTMLInputElement | null;
  listId: string;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!anchor || !list) return;
    const place = () => placeMemberList(anchor, list);
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, children]);

  return createPortal(
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      aria-label="组员"
      className="fixed z-[80] max-h-60 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none"
    >
      {children}
    </div>,
    document.body,
  );
}

export default function MemberOptionField({
  id,
  listId,
  value,
  onChange,
  projectId,
  label = "组员",
  hideLabel = false,
  excludeUserId,
  excludeUserIds,
  placeholder = "搜索组员昵称",
  className,
  inputClassName,
  clearable = false,
  clearLabel = "清除组员筛选",
}: MemberOptionFieldProps) {
  const [memberQuery, setMemberQuery] = useState("");
  const [memberListOpen, setMemberListOpen] = useState(false);
  const memberInputRef = useRef<HTMLInputElement>(null);
  const membersQuery = useApiQuery({
    key: projectId ? ["memberOptions", projectId] : ["memberOptions"],
    queryFn: () => listMemberOptions(projectId),
    staleTime: 0,
  });

  const excludedSet = excludeUserIds?.length ? new Set(excludeUserIds) : null;
  const candidates = (membersQuery.data ?? []).filter(
    (candidate) =>
      (!excludeUserId || candidate.userId !== excludeUserId) &&
      (!excludedSet || !excludedSet.has(candidate.userId)),
  );
  const selectedMember = candidates.find((candidate) => candidate.userId === value) ?? null;
  const normalizedQuery = memberQuery.trim().toLocaleLowerCase();
  const visibleMembers = candidates.filter((candidate) =>
    memberLabel(candidate).toLocaleLowerCase().includes(normalizedQuery),
  );
  const renderedMembers = visibleMembers.slice(0, MAX_RENDERED_MEMBERS);
  const hasMoreMembers = visibleMembers.length > MAX_RENDERED_MEMBERS;
  const showClear = clearable && Boolean(value) && !memberListOpen;
  const selectedLabel = selectedMember ? memberLabel(selectedMember) : "";

  function selectMember(userId: string): void {
    onChange(userId);
    setMemberQuery("");
    setMemberListOpen(false);
  }

  return (
    <div
      className={cn(
        hideLabel
          ? "flex flex-col text-sm text-foreground"
          : "flex flex-col gap-2 text-sm text-foreground",
        className,
      )}
    >
      <label
        id={`${id}-label`}
        className={hideLabel ? "sr-only" : DOC_FIELD_LABEL_CLASS}
        onClick={() => memberInputRef.current?.focus()}
      >
        {label}
      </label>
      {membersQuery.isLoading ? (
        <p className="text-muted-foreground">正在加载组员...</p>
      ) : membersQuery.isError ? (
        <p role="alert" className="text-destructive">
          组员列表加载失败
        </p>
      ) : candidates.length === 0 ? (
        <p className="text-muted-foreground">当前组织没有可选组员</p>
      ) : (
        <div className="relative">
          <Input
            ref={memberInputRef}
            id={id}
            role="combobox"
            aria-labelledby={`${id}-label`}
            aria-expanded={memberListOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            placeholder={placeholder}
            title={!memberListOpen && selectedLabel ? selectedLabel : undefined}
            className={cn(inputClassName ?? DOC_INPUT_CLASS, showClear && "pr-7")}
            value={memberListOpen ? memberQuery : selectedLabel}
            onClick={() => {
              setMemberQuery("");
              setMemberListOpen(true);
            }}
            onChange={(event) => {
              setMemberQuery(event.target.value);
              setMemberListOpen(true);
            }}
            onBlur={() => setMemberListOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                setMemberQuery("");
                setMemberListOpen(true);
              }
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                memberListOpen &&
                visibleMembers.length > 0
              ) {
                event.preventDefault();
                selectMember(visibleMembers[0]!.userId);
              }
              if (event.key === "Escape") setMemberListOpen(false);
            }}
          />
          {showClear && (
            <button
              type="button"
              aria-label={clearLabel}
              className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectMember("")}
            >
              <X className="size-3.5" />
            </button>
          )}
          {memberListOpen && (
            <FloatingMemberList anchor={memberInputRef.current} listId={listId}>
              {visibleMembers.length === 0 ? (
                <p className="px-2 py-1.5 text-sm text-muted-foreground">没有匹配的组员</p>
              ) : (
                <>
                  {renderedMembers.map((member) => {
                    const optionLabel = memberLabel(member);
                    return (
                      <button
                        key={member.userId}
                        type="button"
                        role="option"
                        aria-selected={member.userId === value}
                        title={optionLabel}
                        className="flex w-full min-w-0 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent aria-selected:bg-accent"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectMember(member.userId)}
                      >
                        <span className="min-w-0 truncate">{optionLabel}</span>
                        {member.projectMember && (
                          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            本企划
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {hasMoreMembers && (
                    <p className="border-t border-border/70 px-2 py-1.5 text-center text-xs text-muted-foreground">
                      仅显示前 {MAX_RENDERED_MEMBERS} 位，请输入关键词筛选
                    </p>
                  )}
                </>
              )}
            </FloatingMemberList>
          )}
        </div>
      )}
    </div>
  );
}
