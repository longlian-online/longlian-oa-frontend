import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { missingRequiredFieldNames } from "@/lib/projectMetadata";
import { cn } from "@/lib/utils";

import type { EditableProjectCustomField } from "@/lib/projectMetadata";

export type { EditableProjectCustomField };

export interface PresetCustomFieldOption {
  id: string;
  name: string;
}

interface ProjectCustomFieldsEditorProps {
  fields: EditableProjectCustomField[];
  onChange: (fields: EditableProjectCustomField[]) => void;
  presets?: PresetCustomFieldOption[];
  presetsStatus?: "loading" | "error" | "ready";
  showErrors?: boolean;
  disabled?: boolean;
}

export default function ProjectCustomFieldsEditor({
  fields,
  onChange,
  presets = [],
  presetsStatus = "ready",
  showErrors = false,
  disabled = false,
}: ProjectCustomFieldsEditorProps) {
  const missing = new Set(missingRequiredFieldNames(fields));

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {fields.length > 0 ? (
        <ol className="flex min-w-0 flex-col gap-0.5" aria-label="自定义字段">
          {fields.map((field, index) => (
            <FieldRow
              key={field.id}
              field={field}
              index={index}
              presets={presets}
              presetsStatus={presetsStatus}
              invalid={showErrors && missing.has(field.name.trim())}
              disabled={disabled}
              onChange={(next) =>
                onChange(fields.map((item) => (item.id === field.id ? next : item)))
              }
              onRemove={() => onChange(fields.filter((item) => item.id !== field.id))}
            />
          ))}
        </ol>
      ) : null}
      <div className="pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-xl px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          disabled={disabled}
          onClick={() => onChange([...fields, { id: crypto.randomUUID(), name: "", value: "" }])}
        >
          <Plus data-icon="inline-start" className="size-3.5" />
          添加属性
        </Button>
      </div>
    </div>
  );
}

function FieldRow({
  field,
  index,
  presets,
  presetsStatus,
  invalid,
  disabled,
  onChange,
  onRemove,
}: {
  field: EditableProjectCustomField;
  index: number;
  presets: PresetCustomFieldOption[];
  presetsStatus: "loading" | "error" | "ready";
  invalid: boolean;
  disabled: boolean;
  onChange: (field: EditableProjectCustomField) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  const presetFieldRef = useRef<HTMLDivElement>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const locked = Boolean(field.required);
  const presetKeyword = field.name.trim().toLocaleLowerCase();
  const visiblePresets = presets.filter((preset) => fuzzyMatch(preset.name, presetKeyword));
  const emptyPresetMessage =
    presetsStatus === "loading"
      ? "正在加载预置表单字段"
      : presetsStatus === "error"
        ? "暂时无法加载预置表单字段"
        : presets.length === 0
          ? "暂无预置表单字段"
          : "没有匹配的字段";

  useEffect(() => {
    if (!presetMenuOpen) return;
    function handlePointerDown(event: PointerEvent): void {
      if (!presetFieldRef.current?.contains(event.target as Node)) setPresetMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [presetMenuOpen]);

  function handlePickPreset(presetId: string): void {
    const preset = presets.find((item) => item.id === presetId);
    if (!preset || disabled || locked) return;
    onChange({ ...field, name: preset.name });
    setPresetMenuOpen(false);
  }

  return (
    <li
      className={cn(
        "group flex min-w-0 flex-col rounded-xl px-2.5 py-1.5 transition-colors @min-[28rem]:flex-row @min-[28rem]:items-center @min-[28rem]:gap-3",
        invalid
          ? "bg-destructive/8 focus-within:bg-destructive/10"
          : "hover:bg-muted/40 focus-within:bg-muted/50",
      )}
    >
      <div
        ref={presetFieldRef}
        className="relative flex min-w-0 shrink-0 items-center @min-[28rem]:w-32"
      >
        <span
          aria-hidden="true"
          className={cn(
            "mr-2 ml-1 size-1.5 shrink-0 rounded-full",
            locked
              ? invalid
                ? "bg-destructive"
                : "bg-muted-foreground/45"
              : "border border-muted-foreground/45",
          )}
        />
        {locked ? (
          <label
            htmlFor={`${inputId}-value`}
            className={cn(
              "flex min-w-0 flex-1 items-center text-sm transition-colors",
              invalid
                ? "text-destructive"
                : "text-muted-foreground group-focus-within:text-foreground",
            )}
          >
            <span className="truncate">{field.name}</span>
            <span className="ml-0.5 shrink-0 text-destructive">*</span>
          </label>
        ) : (
          <>
            <Input
              value={field.name}
              disabled={disabled}
              placeholder="属性名"
              aria-label={`字段 ${index + 1} 名称`}
              aria-autocomplete="list"
              aria-expanded={presetMenuOpen}
              aria-controls={`${inputId}-presets`}
              className="h-9 min-w-0 flex-1 rounded-none border-0 border-b border-dashed border-border/70 bg-transparent pr-7 pl-1.5 text-sm font-medium text-muted-foreground shadow-none transition-colors placeholder:font-normal placeholder:text-muted-foreground/60 group-hover:border-foreground/25 focus-visible:border-solid focus-visible:border-foreground/45 focus-visible:bg-transparent focus-visible:text-foreground focus-visible:ring-0 group-focus-within:text-foreground dark:bg-transparent dark:focus-visible:bg-transparent"
              onFocus={() => {
                if (!disabled && presets.length > 0) setPresetMenuOpen(true);
              }}
              onChange={(event) => onChange({ ...field, name: event.target.value })}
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
          </>
        )}
        {presetMenuOpen && !locked ? (
          <div
            id={`${inputId}-presets`}
            role="listbox"
            aria-label="组织预置表单字段"
            className="absolute top-full left-0 z-50 mt-1.5 max-h-60 w-52 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none"
          >
            {visiblePresets.length === 0 ? (
              <div className="px-2.5 py-1.5 text-sm text-muted-foreground">
                {emptyPresetMessage}
              </div>
            ) : (
              visiblePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="option"
                  className="flex w-full rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handlePickPreset(preset.id)}
                >
                  {preset.name}
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Input
          id={`${inputId}-value`}
          value={field.value}
          disabled={disabled}
          aria-label={`字段 ${index + 1} 值`}
          aria-invalid={invalid}
          aria-required={locked}
          placeholder={locked ? "必填" : undefined}
          className={cn(
            "h-9 min-w-0 flex-1 rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm shadow-none transition-colors group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:focus-visible:bg-transparent",
            invalid && "border-destructive placeholder:text-destructive/70",
          )}
          onChange={(event) => onChange({ ...field, value: event.target.value })}
        />
        {locked ? (
          invalid ? (
            <span className="shrink-0 px-1.5 text-xs font-medium text-destructive">必填</span>
          ) : null
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-7 shrink-0 rounded-full text-muted-foreground/60 opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            disabled={disabled}
            aria-label={`删除字段 ${index + 1}`}
            onClick={onRemove}
          >
            <X className="size-3.5" />
          </Button>
        )}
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
