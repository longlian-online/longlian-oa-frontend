import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronRight, Loader2, Plus, X } from "lucide-react";

import { getTaskDraft, getTaskHandoverNotes } from "@/api/workflowInstance";
import { DocFieldRow } from "@/components/DocForm";
import FileUpload from "@/components/FileUpload";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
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
import { DOC_INPUT_CLASS, DOC_SELECT_TRIGGER_CLASS, DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import type { UploadedFileInfo } from "@/types/file";
import type { TaskFormField, TaskSubmitValue } from "@/types/task";
import type { TaskHandoverNoteVO, TaskSubmitDTO } from "@/types/workflowInstance";
import PreviousStageHandoverNotes from "./PreviousStageHandoverNotes";

export const HANDOVER_NOTE_MAX_LENGTH = 500;

export interface TaskSubmitContext {
  projectTitle?: string;
  itemTitle?: string;
  taskLabel: string;
  taskBaseName?: string;
  taskIcon?: string;
}

interface TaskSubmitPanelProps {
  open: boolean;
  taskInstanceId: string;
  taskName: string;
  context?: TaskSubmitContext;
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

function isFieldValueEmpty(value: TaskSubmitValue | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "") ||
    (typeof value === "object" && value.fileId.trim() === "")
  );
}

export function validateRequiredFields(
  fields: TaskFormField[],
  values: Record<string, TaskSubmitValue>,
): string[] {
  return fields.flatMap((field) => {
    if (!field.required) return [];
    return isFieldValueEmpty(values[field.key]) ? [`请填写${field.label}`] : [];
  });
}

export default function TaskSubmitPanel({
  open,
  taskInstanceId,
  taskName,
  context,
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
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [previousNotes, setPreviousNotes] = useState<TaskHandoverNoteVO[]>([]);
  const [uploads, setUploads] = useState<Record<string, UploadedFileInfo | null>>({});
  const [busyFields, setBusyFields] = useState<Record<string, boolean>>({});
  const [restoring, setRestoring] = useState(restoreDraft);
  const submittingLock = useRef(false);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const hasBusyUpload = Object.values(busyFields).some(Boolean);

  const missingRequiredFields = submitFields.filter(
    (field) => field.required && isFieldValueEmpty(values[field.key]),
  );
  const primaryDisabled =
    submitting ||
    restoring ||
    hasBusyUpload ||
    !extraValid ||
    (!skipRequired && missingRequiredFields.length > 0);
  const secondaryDisabled =
    submitting || restoring || hasBusyUpload || !extraValid || missingRequiredFields.length > 0;
  const closeBlocked = submitting || hasBusyUpload;

  useEffect(() => {
    if (!restoreDraft) return;
    let alive = true;
    void getTaskDraft(taskInstanceId)
      .then((draft) => {
        if (!alive) return;
        const restored = draft?.values ?? {};
        const restoredNote = draft?.handoverNote ?? "";
        setValues(restored);
        setHandoverNote(restoredNote);
        if (restoredNote.trim()) setNoteExpanded(true);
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

  const projectSegment = context?.projectTitle?.trim();
  const itemSegment = context?.itemTitle?.trim();
  const longProjectSegment = Boolean(projectSegment && projectSegment.length > 4);
  const contextGridColumnsClass =
    projectSegment && itemSegment
      ? longProjectSegment
        ? "grid-cols-[auto_minmax(4em,1fr)_auto_auto_auto_minmax(0,max-content)]"
        : "grid-cols-[auto_auto_auto_auto_auto_minmax(0,max-content)]"
      : projectSegment
        ? longProjectSegment
          ? "grid-cols-[auto_minmax(4em,1fr)_auto_minmax(0,max-content)]"
          : "grid-cols-[auto_auto_auto_minmax(0,max-content)]"
        : itemSegment
          ? "grid-cols-[auto_auto_auto_minmax(0,max-content)]"
          : "grid-cols-[minmax(0,max-content)]";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (closeBlocked || details.reason !== "close-press") {
          details.cancel();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[540px]"
      >
        <DialogHeader className="relative shrink-0 gap-1.5 px-5 pt-5 pb-3.5 sm:px-6 sm:pt-6 sm:pb-4">
          <DialogTitle className="pr-10 text-lg leading-snug font-semibold tracking-tight text-foreground wrap-anywhere">
            {title ?? "提交任务"}
          </DialogTitle>
          {context ? (
            <div
              data-slot="task-submit-context"
              className={cn(
                "grid w-fit max-w-full items-center gap-x-1.5 overflow-hidden whitespace-nowrap text-[13px] leading-5 text-muted-foreground",
                contextGridColumnsClass,
              )}
            >
              {(projectSegment || itemSegment) && (
                <BookOpen className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
              )}
              {projectSegment && (
                <>
                  <span title={projectSegment} className="min-w-0 truncate">
                    {projectSegment}
                  </span>
                  <ChevronRight className="size-3 shrink-0 opacity-45" aria-hidden="true" />
                </>
              )}
              {itemSegment && (
                <>
                  <span title={itemSegment} className="min-w-0 max-w-[8.5em] truncate">
                    {itemSegment}
                  </span>
                  <ChevronRight className="size-3 shrink-0 opacity-45" aria-hidden="true" />
                </>
              )}
              <span
                title={context.taskLabel}
                className="inline-flex min-w-0 max-w-full items-center gap-1 font-medium text-foreground/85"
              >
                <WorkflowTaskIcon
                  taskName={context.taskBaseName ?? context.taskLabel}
                  iconName={context.taskIcon}
                  className="size-3.5 shrink-0 opacity-85"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">{context.taskLabel}</span>
              </span>
            </div>
          ) : (
            taskName && (
              <p
                data-slot="task-submit-context"
                className="min-w-0 truncate text-[13px] leading-5 text-muted-foreground"
                title={taskName}
              >
                {taskName}
              </p>
            )
          )}
          <DialogClose
            data-slot="dialog-close"
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={closeBlocked}
                className="absolute top-3.5 right-3.5 size-8 rounded-full text-muted-foreground hover:text-foreground sm:top-4 sm:right-4"
              />
            }
          >
            <X className="size-4" />
            <span className="sr-only">关闭</span>
          </DialogClose>
        </DialogHeader>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 pt-1 pb-5 sm:px-6">
          <div className="min-w-0 space-y-4">
            <PreviousStageHandoverNotes notes={previousNotes} />

            {/* fieldset 默认 min-inline-size: min-content，超长文件名会把弹窗撑出边界 */}
            <fieldset disabled={submitting || restoring} className="@container min-w-0 space-y-4">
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
                      <div key={field.key} className="flex min-w-0 flex-col gap-2">
                        <label
                          htmlFor={`task-field-${field.key}`}
                          className="text-sm font-medium text-foreground"
                        >
                          {field.label}
                          {field.required && <span className="ml-0.5 text-destructive">*</span>}
                        </label>
                        <Textarea
                          id={`task-field-${field.key}`}
                          value={textValue}
                          className={cn(DOC_TEXTAREA_CLASS, "min-h-24")}
                          onChange={(event) =>
                            setValues((current) => ({
                              ...current,
                              [field.key]: event.target.value,
                            }))
                          }
                        />
                      </div>
                    );
                  }
                  if (field.type === "file") {
                    return (
                      <div key={field.key} className="flex min-w-0 flex-col gap-2">
                        <label
                          htmlFor={`task-field-${field.key}`}
                          className="text-sm font-medium text-foreground"
                        >
                          {field.label}
                          {field.required && <span className="ml-0.5 text-destructive">*</span>}
                        </label>
                        <FileUpload
                          id={`task-field-${field.key}`}
                          bizType="task_submit"
                          bizId={taskInstanceId}
                          value={uploads[field.key] ?? null}
                          title={
                            <>
                              点击选择文件{" "}
                              <span className="font-normal text-muted-foreground">
                                或拖放到这里
                              </span>
                            </>
                          }
                          description={
                            <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 tabular-nums">
                              <span>图片、文档、音视频 ≤ 50 MB</span>
                              <span aria-hidden="true" className="opacity-35">
                                |
                              </span>
                              <span>压缩包 ≤ 500 MB</span>
                            </span>
                          }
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
                            setValues((current) => ({
                              ...current,
                              [field.key]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </DocFieldRow>
                  );
                })
              )}
              {showHandoverNoteInput && (
                <div className="border-t border-border/70 pt-3.5 text-sm text-foreground">
                  {noteExpanded || handoverNote.length > 0 ? (
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="task-handover-note"
                          className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                        >
                          <span>交接备注</span>
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] leading-4 font-normal text-muted-foreground">
                            选填
                          </span>
                        </label>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {handoverNote.length}/{HANDOVER_NOTE_MAX_LENGTH}
                        </span>
                      </div>
                      <Textarea
                        ref={noteInputRef}
                        id="task-handover-note"
                        maxLength={HANDOVER_NOTE_MAX_LENGTH}
                        value={handoverNote}
                        className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
                        onChange={(event) => setHandoverNote(event.target.value)}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="-ml-1.5 inline-flex cursor-pointer items-center gap-2 rounded-full py-1 pr-2.5 pl-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                      onClick={() => {
                        setNoteExpanded(true);
                        requestAnimationFrame(() => noteInputRef.current?.focus());
                      }}
                    >
                      <span className="flex size-5 items-center justify-center rounded-full bg-secondary text-foreground">
                        <Plus className="size-3.5" aria-hidden="true" />
                      </span>
                      <span>添加交接备注</span>
                      <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] leading-4 font-normal text-muted-foreground">
                        选填
                      </span>
                    </button>
                  )}
                </div>
              )}
            </fieldset>
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 flex-col-reverse gap-2 border-t border-border/70 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6">
          <Button
            type="button"
            variant="ghost"
            className="h-9 rounded-full px-3.5 text-muted-foreground hover:text-foreground"
            disabled={closeBlocked}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          {onSecondary && (
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-full px-4"
              disabled={secondaryDisabled}
              onClick={() => void handleSecondary()}
            >
              {secondaryLabel}
            </Button>
          )}
          <Button
            type="button"
            className="h-9 rounded-full px-5"
            disabled={primaryDisabled}
            onClick={() => void handleSubmit()}
          >
            <StableButtonLabel active={confirmLabel} loading={submitting} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
