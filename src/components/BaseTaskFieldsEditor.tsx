import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Switch } from "@/components/ui/switch";
import {
  DOC_DASHED_INPUT_CLASS,
  DOC_INPUT_CLASS,
  DOC_SELECT_TRIGGER_CLASS,
  DOC_SUB_PANEL_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import type { TaskFormField } from "@/types/task";

export const FIELD_TYPE_LABELS: Record<TaskFormField["type"], string> = {
  text: "单行文本",
  textarea: "多行文本",
  file: "文件上传",
  number: "数字",
  select: "下拉选择",
};

interface BaseTaskFieldsEditorProps {
  fields: TaskFormField[];
  onAdd: () => void;
  onChange: (fieldKey: string, patch: Partial<TaskFormField>) => void;
  onRemove: (fieldKey: string) => void;
}

export default function BaseTaskFieldsEditor({
  fields,
  onAdd,
  onChange,
  onRemove,
}: BaseTaskFieldsEditorProps) {
  const [editingOptions, setEditingOptions] = useState<{ key: string; raw: string } | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-foreground">提交字段（可选）</span>
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={onAdd}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          新增字段
        </Button>
      </div>
      {fields.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-4 py-4 text-sm text-muted-foreground">
          没有额外提交内容，成员可直接完成任务。
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {fields.map((field, index) => (
            <div
              key={field.key}
              className={cn(
                "@container group transition-colors motion-reduce:transition-none",
                DOC_SUB_PANEL_CLASS,
                "p-2.5 hover:bg-muted/40 focus-within:bg-muted/50",
              )}
            >
              <div className="grid grid-cols-1 gap-2.5 @min-[30rem]:grid-cols-[minmax(0,1fr)_9.5rem_auto_auto] @min-[30rem]:items-center">
                <Input
                  value={field.label}
                  maxLength={100}
                  aria-label={`字段 ${index + 1} 名称`}
                  placeholder={`字段 ${index + 1}，例如译文链接`}
                  className={DOC_DASHED_INPUT_CLASS}
                  onChange={(event) => onChange(field.key, { label: event.target.value })}
                />
                <Select
                  value={field.type}
                  onValueChange={(value: string | null) => {
                    if (
                      value === "text" ||
                      value === "textarea" ||
                      value === "file" ||
                      value === "number" ||
                      value === "select"
                    )
                      onChange(field.key, { type: value });
                  }}
                >
                  <SelectTrigger
                    aria-label={`字段 ${index + 1} 类型`}
                    className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                  >
                    <SelectValue>{FIELD_TYPE_LABELS[field.type]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FIELD_TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="flex h-8 cursor-pointer items-center gap-1.5 px-1 text-xs whitespace-nowrap text-muted-foreground select-none">
                  必填
                  <Switch
                    size="sm"
                    checked={field.required}
                    aria-label={`字段 ${index + 1} 是否必填`}
                    onCheckedChange={(required) => onChange(field.key, { required })}
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`删除字段 ${index + 1}`}
                  title="删除字段"
                  className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onRemove(field.key)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              {field.type === "select" && (
                <Input
                  value={
                    editingOptions?.key === field.key
                      ? editingOptions.raw
                      : field.options.join("、")
                  }
                  maxLength={500}
                  aria-label={`字段 ${index + 1} 选项`}
                  placeholder="填写选项，以顿号分隔，例如：通过、需修改"
                  className={cn(DOC_INPUT_CLASS, "mt-2 w-full")}
                  onFocus={() =>
                    setEditingOptions({ key: field.key, raw: field.options.join("、") })
                  }
                  onChange={(event) => {
                    const raw = event.target.value;
                    setEditingOptions({ key: field.key, raw });
                    onChange(field.key, {
                      options: raw.split(/[、,，]/),
                    });
                  }}
                  onBlur={() => {
                    const source =
                      editingOptions?.key === field.key
                        ? editingOptions.raw
                        : field.options.join("、");
                    const normalized = source
                      .split(/[、,，]/)
                      .map((option) => option.trim())
                      .filter(Boolean);
                    setEditingOptions(null);
                    onChange(field.key, { options: normalized });
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
