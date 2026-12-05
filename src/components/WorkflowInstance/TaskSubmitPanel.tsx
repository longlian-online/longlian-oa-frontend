import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import { getTaskDraft } from "@/api/workflowInstance";
import { Loader2 } from "lucide-react";

import FileUpload from "@/components/FileUpload";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import type { UploadedFileInfo } from "@/types/file";
import type { TaskFormField, TaskSubmitValue } from "@/types/task";
import type { TaskSubmitDTO } from "@/types/workflowInstance";

interface TaskSubmitPanelProps {
  open: boolean;
  taskInstanceId: string;
  taskName: string;
  submitFields: TaskFormField[];
  onOpenChange: (open: boolean) => void;
  onSubmit: (submission: TaskSubmitDTO) => Promise<boolean>;
  submitting: boolean;
  title?: string;
  confirmLabel?: string;
  skipRequired?: boolean;
  restoreDraft?: boolean;
  onSecondary?: (submission: TaskSubmitDTO) => Promise<boolean>;
  secondaryLabel?: string;
  extra?: ReactNode;
  extraValid?: boolean;
}

function uploadsFromDraft(
  values: Record<string, TaskSubmitValue>,
): Record<string, UploadedFileInfo | null> {
  const uploads: Record<string, UploadedFileInfo | null> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value && typeof value === "object" && value.fileId) {
      uploads[key] = {
        fileId: value.fileId,
        fileName: "已暂存附件",
        fileSize: 0,
        fileMime: "application/octet-stream",
      };
    }
  }
  return uploads;
}

export function validateRequiredFields(
  fields: TaskFormField[],
  values: Record<string, TaskSubmitValue>,
): string[] {
  return fields.flatMap((field) => {
    if (!field.required) return [];
    const value = values[field.key];
    const isEmpty =
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "") ||
      (typeof value === "object" && value.fileId.trim() === "");
    return isEmpty ? [`请填写${field.label}`] : [];
  });
}

export default function TaskSubmitPanel({
  open,
  taskInstanceId,
  taskName,
  submitFields,
  onOpenChange,
  onSubmit,
  submitting,
  title,
  confirmLabel = "提交",
  skipRequired = false,
  restoreDraft = false,
  onSecondary,
  secondaryLabel,
  extra,
  extraValid = true,
}: TaskSubmitPanelProps) {
  const [values, setValues] = useState<Record<string, TaskSubmitValue>>({});
  const [uploads, setUploads] = useState<Record<string, UploadedFileInfo | null>>({});
  const [restoring, setRestoring] = useState(restoreDraft);
  const submittingLock = useRef(false);

  useEffect(() => {
    if (!restoreDraft) return;
    let alive = true;
    void getTaskDraft(taskInstanceId)
      .then((draft) => {
        if (!alive) return;
        const restored = draft?.values ?? {};
        setValues(restored);
        setUploads(uploadsFromDraft(restored));
      })
      .finally(() => {
        if (alive) setRestoring(false);
      });
    return () => {
      alive = false;
    };
  }, [restoreDraft, taskInstanceId]);

  async function handleSubmit(): Promise<void> {
    if (submittingLock.current) return;
    if (!skipRequired) {
      const validationErrors = validateRequiredFields(submitFields, values);
      if (validationErrors.length > 0) {
        $tip(validationErrors[0], "error");
        return;
      }
    }

    submittingLock.current = true;
    try {
      const succeeded = await onSubmit({ values });
      if (succeeded) onOpenChange(false);
    } finally {
      submittingLock.current = false;
    }
  }

  async function handleSecondary(): Promise<void> {
    if (!onSecondary || submittingLock.current) return;
    const validationErrors = validateRequiredFields(submitFields, values);
    if (validationErrors.length > 0) {
      $tip(validationErrors[0], "error");
      return;
    }
    submittingLock.current = true;
    try {
      const succeeded = await onSecondary({ values });
      if (succeeded) onOpenChange(false);
    } finally {
      submittingLock.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (submitting || details.reason !== "close-press") {
          details.cancel();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words">{title ?? `提交任务：${taskName}`}</DialogTitle>
        </DialogHeader>

        {/* fieldset 默认 min-inline-size: min-content，超长文件名会把弹窗撑出边界 */}
        <fieldset
          disabled={submitting || restoring}
          className="min-w-0 max-h-[60vh] space-y-4 overflow-y-auto pr-0.5"
        >
          {restoring && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              正在读取暂存
            </p>
          )}
          {extra}
          {submitFields.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              该任务没有额外提交字段，确认后会直接提交。
            </p>
          ) : (
            submitFields.map((field) => {
              const value = values[field.key];
              const textValue = typeof value === "string" ? value : "";
              return (
                <div
                  key={field.key}
                  className="flex min-w-0 flex-col gap-1.5 text-sm text-foreground"
                >
                  <label htmlFor={`task-field-${field.key}`} className="font-medium">
                    {field.label}
                    {field.required && <span className="ml-1 text-destructive">*</span>}
                  </label>
                  {field.type === "textarea" ? (
                    <Textarea
                      id={`task-field-${field.key}`}
                      value={textValue}
                      className="min-h-24 resize-none"
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                  ) : field.type === "file" ? (
                    <FileUpload
                      bizType="task_submit"
                      bizId={taskInstanceId}
                      value={uploads[field.key] ?? null}
                      title={`上传${field.label}`}
                      description="图片、文档、视频和音频不超过 50MB，压缩包不超过 500MB"
                      onChange={(file) => {
                        if (submittingLock.current) return;
                        setUploads((current) => ({ ...current, [field.key]: file }));
                        setValues((current) => ({
                          ...current,
                          [field.key]: file ? { fileId: file.fileId } : null,
                        }));
                      }}
                    />
                  ) : field.type === "select" ? (
                    <Select
                      disabled={submitting}
                      value={textValue}
                      onValueChange={(nextValue: string | null) =>
                        setValues((current) => ({ ...current, [field.key]: nextValue ?? "" }))
                      }
                    >
                      <SelectTrigger id={`task-field-${field.key}`} className="w-full">
                        <SelectValue placeholder={`选择${field.label}`} />
                      </SelectTrigger>
                      <SelectContent>
                        {field.options.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id={`task-field-${field.key}`}
                      type={field.type === "number" ? "number" : "text"}
                      step={field.type === "number" ? "any" : undefined}
                      value={textValue}
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                  )}
                </div>
              );
            })
          )}
        </fieldset>

        <DialogFooter>
          {onSecondary && (
            <Button
              variant="outline"
              className="rounded-full"
              disabled={submitting || restoring || !extraValid}
              onClick={() => void handleSecondary()}
            >
              {secondaryLabel}
            </Button>
          )}
          <Button
            className="rounded-full"
            disabled={submitting || restoring || !extraValid}
            onClick={() => void handleSubmit()}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
