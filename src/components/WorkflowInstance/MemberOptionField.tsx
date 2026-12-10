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
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  clearable?: boolean;
  clearLabel?: string;
}

function memberLabel(member: MemberOption): string {
  return member.nickname || "未命名组员";
}

function placeMemberList(anchor: HTMLElement, list: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  list.style.position = "fixed";
  list.style.top = `${rect.bottom + 4}px`;
  list.style.left = `${rect.left}px`;
  list.style.width = `${Math.max(rect.width, 160)}px`;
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

  const candidates = (membersQuery.data ?? []).filter(
    (candidate) => !excludeUserId || candidate.userId !== excludeUserId,
  );
  const selectedMember = candidates.find((candidate) => candidate.userId === value) ?? null;
  const normalizedQuery = memberQuery.trim().toLocaleLowerCase();
  const visibleMembers = candidates.filter((candidate) =>
    memberLabel(candidate).toLocaleLowerCase().includes(normalizedQuery),
  );
  const showClear = clearable && Boolean(value) && !memberListOpen;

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
            className={cn(inputClassName ?? DOC_INPUT_CLASS, showClear && "pr-7")}
            value={memberListOpen ? memberQuery : selectedMember ? memberLabel(selectedMember) : ""}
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
                visibleMembers.map((member) => (
                  <button
                    key={member.userId}
                    type="button"
                    role="option"
                    aria-selected={member.userId === value}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent aria-selected:bg-accent"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectMember(member.userId)}
                  >
                    <span className="truncate">{memberLabel(member)}</span>
                    {member.projectMember && (
                      <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        本企划
                      </span>
                    )}
                  </button>
                ))
              )}
            </FloatingMemberList>
          )}
        </div>
      )}
    </div>
  );
}
