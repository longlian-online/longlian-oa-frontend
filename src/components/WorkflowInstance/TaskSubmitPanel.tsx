import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import { getTaskDraft, getTaskHandoverNotes } from "@/api/workflowInstance";
import { Loader2 } from "lucide-react";

import { DocFieldRow } from "@/components/DocForm";
import FileUpload from "@/components/FileUpload";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import {
  DOC_INPUT_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_SELECT_TRIGGER_CLASS,
  DOC_TEXTAREA_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";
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
import type { TaskHandoverNoteVO, TaskSubmitDTO } from "@/types/workflowInstance";
import PreviousStageHandoverNotes from "./PreviousStageHandoverNotes";

export const HANDOVER_NOTE_MAX_LENGTH = 500;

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
  showHandoverNoteInput?: boolean;
  loadHandoverNotes?: boolean;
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
  showHandoverNoteInput = true,
  loadHandoverNotes = true,
  onSecondary,
  secondaryLabel,
  extra,
  extraValid = true,
}: TaskSubmitPanelProps) {
  const [values, setValues] = useState<Record<string, TaskSubmitValue>>({});
  const [handoverNote, setHandoverNote] = useState("");
  const [previousNotes, setPreviousNotes] = useState<TaskHandoverNoteVO[]>([]);
  const [uploads, setUploads] = useState<Record<string, UploadedFileInfo | null>>({});
  const [busyFields, setBusyFields] = useState<Record<string, boolean>>({});
  const [restoring, setRestoring] = useState(restoreDraft);
  const submittingLock = useRef(false);
  const hasBusyUpload = Object.values(busyFields).some(Boolean);

  useEffect(() => {
    if (!restoreDraft) return;
    let alive = true;
    void getTaskDraft(taskInstanceId)
      .then((draft) => {
        if (!alive) return;
        const restored = draft?.values ?? {};
        setValues(restored);
        setHandoverNote(draft?.handoverNote ?? "");
        setUploads(uploadsFromDraft(restored));
      })
      .finally(() => {
        if (alive) setRestoring(false);
      });
    return () => {
      alive = false;
    };
  }, [restoreDraft, taskInstanceId]);

  useEffect(() => {
    if (!open || !loadHandoverNotes) {
      setPreviousNotes([]);
      return;
    }
    const controller = new AbortController();
    void getTaskHandoverNotes(taskInstanceId, controller.signal)
      .then((notes) => {
        if (!controller.signal.aborted) setPreviousNotes(notes ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPreviousNotes([]);
      });
    return () => {
      controller.abort();
    };
  }, [open, loadHandoverNotes, taskInstanceId]);

  function buildSubmission(): TaskSubmitDTO {
    const trimmedNote = handoverNote.trim();
    if (showHandoverNoteInput && trimmedNote) {
      return { values, handoverNote: trimmedNote };
    }
    return { values };
  }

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
      const succeeded = await onSubmit(buildSubmission());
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
      const succeeded = await onSecondary(buildSubmission());
      if (succeeded) onOpenChange(false);
    } finally {
      submittingLock.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (submitting || hasBusyUpload || details.reason !== "close-press") {
          details.cancel();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{title ?? `提交任务：${taskName}`}</DialogTitle>
        </DialogHeader>

        <div className="min-w-0 max-h-[60vh] space-y-4 overflow-y-auto pr-0.5">
          <PreviousStageHandoverNotes notes={previousNotes} />

          {/* fieldset 默认 min-inline-size: min-content，超长文件名会把弹窗撑出边界 */}
          <fieldset disabled={submitting || restoring} className="@container min-w-0 space-y-3">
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
                if (field.type === "textarea") {
                  return (
                    <div key={field.key} className="flex min-w-0 flex-col gap-1.5">
                      <label
                        htmlFor={`task-field-${field.key}`}
                        className={DOC_SECTION_LABEL_CLASS}
                      >
                        {field.label}
                        {field.required && <span className="ml-0.5 text-destructive">*</span>}
                      </label>
                      <Textarea
                        id={`task-field-${field.key}`}
                        value={textValue}
                        className={cn(DOC_TEXTAREA_CLASS, "min-h-24")}
                        onChange={(event) =>
                          setValues((current) => ({ ...current, [field.key]: event.target.value }))
                        }
                      />
                    </div>
                  );
                }
                if (field.type === "file") {
                  return (
                    <div key={field.key} className="flex min-w-0 flex-col gap-1.5">
                      <label
                        htmlFor={`task-field-${field.key}`}
                        className={DOC_SECTION_LABEL_CLASS}
                      >
                        {field.label}
                        {field.required && <span className="ml-0.5 text-destructive">*</span>}
                      </label>
                      <FileUpload
                        bizType="task_submit"
                        bizId={taskInstanceId}
                        value={uploads[field.key] ?? null}
                        title={`上传${field.label}`}
                        description="图片、文档、视频和音频不超过 50MB，压缩包不超过 500MB"
                        onBusyChange={(busy) =>
                          setBusyFields((current) =>
                            current[field.key] === busy
                              ? current
                              : { ...current, [field.key]: busy },
                          )
                        }
                        onChange={(file) => {
                          if (submittingLock.current) return;
                          setUploads((current) => ({ ...current, [field.key]: file }));
                          setValues((current) => ({
                            ...current,
                            [field.key]: file ? { fileId: file.fileId } : null,
                          }));
                        }}
                      />
                    </div>
                  );
                }
                return (
                  <DocFieldRow
                    key={field.key}
                    label={field.label}
                    htmlFor={`task-field-${field.key}`}
                    required={field.required}
                    compact
                  >
                    {field.type === "select" ? (
                      <Select
                        disabled={submitting}
                        value={textValue}
                        onValueChange={(nextValue: string | null) =>
                          setValues((current) => ({ ...current, [field.key]: nextValue ?? "" }))
                        }
                      >
                        <SelectTrigger
                          id={`task-field-${field.key}`}
                          className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                        >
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
                        className={DOC_INPUT_CLASS}
                        onChange={(event) =>
                          setValues((current) => ({ ...current, [field.key]: event.target.value }))
                        }
                      />
                    )}
                  </DocFieldRow>
                );
              })
            )}
            {showHandoverNoteInput && (
              <div className="flex min-w-0 flex-col gap-1.5 border-t border-border/70 pt-4 text-sm text-foreground">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="task-handover-note"
                    className={cn(DOC_SECTION_LABEL_CLASS, "flex items-center gap-1.5")}
                  >
                    <span>交接备注</span>
                    <span className="rounded-full bg-secondary px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
                      选填
                    </span>
                  </label>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {handoverNote.length}/{HANDOVER_NOTE_MAX_LENGTH}
                  </span>
                </div>
                <Textarea
                  id="task-handover-note"
                  maxLength={HANDOVER_NOTE_MAX_LENGTH}
                  value={handoverNote}
                  className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
                  onChange={(event) => setHandoverNote(event.target.value)}
                />
              </div>
            )}
          </fieldset>
        </div>

        <DialogFooter>
          {onSecondary && (
            <Button
              variant="outline"
              className="rounded-full"
              disabled={submitting || restoring || hasBusyUpload || !extraValid}
              onClick={() => void handleSecondary()}
            >
              {secondaryLabel}
            </Button>
          )}
          <Button
            className="rounded-full"
            disabled={submitting || restoring || hasBusyUpload || !extraValid}
            onClick={() => void handleSubmit()}
          >
            <StableButtonLabel active={confirmLabel} loading={submitting} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
