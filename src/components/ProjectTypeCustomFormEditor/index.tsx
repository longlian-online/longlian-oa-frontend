import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DOC_DASHED_INPUT_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";

export interface ProjectTypeCustomFormItem {
  id: string;
  presetFieldId?: string;
  name: string;
  required: boolean;
}

export interface ProjectTypeCustomFormPreset {
  id: string;
  name: string;
}

interface ProjectTypeCustomFormEditorProps {
  value: ProjectTypeCustomFormItem[];
  presets: ProjectTypeCustomFormPreset[];
  presetsStatus?: "loading" | "error" | "ready";
  disabled?: boolean;
  onChange: (value: ProjectTypeCustomFormItem[]) => void;
}

export default function ProjectTypeCustomFormEditor({
  value,
  presets,
  presetsStatus = "ready",
  disabled = false,
  onChange,
}: ProjectTypeCustomFormEditorProps) {
  const usedPresetIds = new Set(
    value.flatMap((item) => (item.presetFieldId ? [item.presetFieldId] : [])),
  );

  function move(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next);
  }

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">自定义表单</h3>
          <p className="text-xs font-normal text-muted-foreground">
            创建该类型企划时会带上这些字段。可以从预置表单字段选择，也可以自己填写；必填字段在保存企划时不能为空。
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={disabled}
          onClick={() =>
            onChange([...value, { id: crypto.randomUUID(), name: "", required: false }])
          }
        >
          <Plus data-icon="inline-start" />
          添加字段
        </Button>
      </div>
      {value.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-4 py-4 text-sm text-muted-foreground">
          还没有默认字段。
        </div>
      ) : (
        <ol
          className="@container flex max-h-60 min-w-0 flex-col gap-0.5 overflow-y-auto"
          aria-label="默认自定义表单"
        >
          {value.map((item, index) => (
            <FieldRow
              key={item.id}
              item={item}
              index={index}
              presets={presets}
              presetsStatus={presetsStatus}
              usedPresetIds={usedPresetIds}
              isFirst={index === 0}
              isLast={index === value.length - 1}
              disabled={disabled}
              onChange={(next) =>
                onChange(value.map((field) => (field.id === item.id ? next : field)))
              }
              onMove={(direction) => move(index, direction)}
              onRemove={() => onChange(value.filter((field) => field.id !== item.id))}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

const MAX_VISIBLE_PRESETS = 60;

function placePresetList(anchor: HTMLElement, list: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  const gap = 4;
  const margin = 8;
  const maxListHeight = 240;
  const measuredHeight = Math.min(list.scrollHeight || maxListHeight, maxListHeight);
  const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
  const spaceAbove = rect.top - gap - margin;
  const openAbove = spaceBelow < measuredHeight && spaceAbove > spaceBelow;
  const availableHeight = Math.max(
    96,
    Math.min(maxListHeight, openAbove ? spaceAbove : spaceBelow),
  );
  const clampedLeft = Math.max(
    margin,
    Math.min(rect.left, window.innerWidth - rect.width - margin),
  );
  list.style.position = "fixed";
  list.style.left = `${clampedLeft}px`;
  list.style.width = `${rect.width}px`;
  list.style.maxHeight = `${availableHeight}px`;
  if (openAbove) {
    list.style.top = "";
    list.style.bottom = `${window.innerHeight - rect.top + gap}px`;
  } else {
    list.style.bottom = "";
    list.style.top = `${rect.bottom + gap}px`;
  }
}

function FloatingPresetList({
  anchor,
  listId,
  children,
}: {
  anchor: HTMLElement | null;
  listId: string;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!anchor || !list) return;
    const place = () => placePresetList(anchor, list);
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
      aria-label="组织预置表单字段"
      className="fixed z-[80] max-h-60 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none"
    >
      {children}
    </div>,
    document.body,
  );
}

function FieldRow({
  item,
  index,
  presets,
  presetsStatus,
  usedPresetIds,
  isFirst,
  isLast,
  disabled,
  onChange,
  onMove,
  onRemove,
}: {
  item: ProjectTypeCustomFormItem;
  index: number;
  presets: ProjectTypeCustomFormPreset[];
  presetsStatus: "loading" | "error" | "ready";
  usedPresetIds: Set<string>;
  isFirst: boolean;
  isLast: boolean;
  disabled: boolean;
  onChange: (item: ProjectTypeCustomFormItem) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  const presetFieldRef = useRef<HTMLDivElement>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const label = item.name.trim() || `字段 ${index + 1}`;
  const presetKeyword = item.name.trim().toLocaleLowerCase();
  const visiblePresets = presets
    .filter(
      (preset) =>
        (preset.id === item.presetFieldId || !usedPresetIds.has(preset.id)) &&
        fuzzyMatch(preset.name, presetKeyword),
    )
    .slice(0, MAX_VISIBLE_PRESETS);
  const emptyPresetMessage =
    presetsStatus === "loading"
      ? "正在加载预置表单字段"
      : presetsStatus === "error"
        ? "暂时无法加载预置表单字段"
        : presets.length === 0
          ? "暂无预置表单字段"
          : "没有可选的字段";

  useEffect(() => {
    if (!presetMenuOpen) return;
    function handlePointerDown(event: PointerEvent): void {
      const target = event.target as Node;
      const inAnchor = presetFieldRef.current?.contains(target);
      const inMenu = document.getElementById(`${inputId}-presets`)?.contains(target);
      if (!inAnchor && !inMenu) setPresetMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [presetMenuOpen, inputId]);

  function handlePickPreset(presetId: string): void {
    const preset = presets.find((entry) => entry.id === presetId);
    if (!preset || disabled) return;
    onChange({ ...item, name: preset.name, presetFieldId: preset.id });
    setPresetMenuOpen(false);
  }

  return (
    <li className="group grid min-w-0 grid-cols-1 gap-2 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-muted/40 focus-within:bg-muted/50 @min-[28rem]:grid-cols-[minmax(0,1fr)_auto] @min-[28rem]:items-center">
      <div ref={presetFieldRef} className="relative min-w-0">
        <Input
          value={item.name}
          disabled={disabled}
          maxLength={50}
          aria-label={`字段 ${index + 1} 名称`}
          placeholder="字段名，例如作者"
          aria-autocomplete="list"
          aria-expanded={presetMenuOpen}
          aria-controls={`${inputId}-presets`}
          className={cn(DOC_DASHED_INPUT_CLASS, "w-full pr-8")}
          onChange={(event) =>
            onChange({ ...item, name: event.target.value, presetFieldId: undefined })
          }
          onKeyDown={(event) => {
            if (event.key === "Escape") setPresetMenuOpen(false);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`选择字段 ${index + 1} 的预置表单字段`}
          aria-expanded={presetMenuOpen}
          aria-controls={`${inputId}-presets`}
          title={presetsStatus === "loading" ? "正在加载预置表单字段" : "选择预置表单字段"}
          disabled={disabled}
          className="absolute top-1/2 right-0 size-6 -translate-y-1/2 rounded-md text-muted-foreground/70 hover:bg-muted hover:text-foreground"
          onClick={() => setPresetMenuOpen((open) => !open)}
        >
          <ChevronDown
            className={cn("size-3.5 transition-transform", presetMenuOpen && "rotate-180")}
          />
        </Button>
        {presetMenuOpen ? (
          <FloatingPresetList anchor={presetFieldRef.current} listId={`${inputId}-presets`}>
            {visiblePresets.length === 0 ? (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">{emptyPresetMessage}</div>
            ) : (
              visiblePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="option"
                  title={preset.name}
                  className="block w-full min-w-0 truncate rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent motion-reduce:transition-none"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handlePickPreset(preset.id)}
                >
                  {preset.name}
                </button>
              ))
            )}
          </FloatingPresetList>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-1 sm:justify-end">
        <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
          必填
          <Switch
            size="sm"
            checked={item.required}
            disabled={disabled}
            aria-label={`${label}是否必填`}
            onCheckedChange={(required) => onChange({ ...item, required })}
          />
        </label>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={`上移字段 ${label}`}
            disabled={disabled || isFirst}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={`下移字段 ${label}`}
            disabled={disabled || isLast}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            aria-label={`移除字段 ${label}`}
            disabled={disabled}
            onClick={onRemove}
          >
            <X />
          </Button>
        </div>
      </div>
    </li>
  );
}

function fuzzyMatch(name: string, keyword: string): boolean {
  if (!keyword) return true;
  const source = name.toLocaleLowerCase();
  let index = 0;
  for (const char of keyword) {
    index = source.indexOf(char, index);
    if (index < 0) return false;
    index += 1;
  }
  return true;
}
