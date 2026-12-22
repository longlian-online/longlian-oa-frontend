import { useState } from "react";

import DateTimeField from "@/components/DateTimeField";
import FieldError from "@/components/FieldError";
import {
  DOC_FIELD_LABEL_CLASS,
  DOC_SUB_PANEL_CLASS,
  DOC_TRIGGER_BUTTON_CLASS,
} from "@/lib/formStyles";
import type { TaskFormField } from "@/types/task";
import type { TaskProxySubmitDTO } from "@/types/workflowInstance";

import MemberOptionField from "./MemberOptionField";
import TaskSubmitPanel, { type TaskSubmitContext } from "./TaskSubmitPanel";
import { toDateTimeLocalValue, toSubmitTimestamp } from "./proxySubmitTime";

interface ProxySubmitDialogProps {
  projectId?: string;
  taskInstanceId: string;
  taskName: string;
  context?: TaskSubmitContext;
  expectedRevision: string;
  submitFields: TaskFormField[];
  showHandoverNoteInput?: boolean;
  loadHandoverNotes?: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (submission: TaskProxySubmitDTO) => Promise<boolean>;
}

export default function ProxySubmitDialog({
  projectId,
  taskInstanceId,
  taskName,
  context,
  expectedRevision,
  submitFields,
  showHandoverNoteInput = true,
  loadHandoverNotes = true,
  submitting,
  onClose,
  onSubmit,
}: ProxySubmitDialogProps) {
  const [assigneeId, setAssigneeId] = useState("");
  const [submittedAt, setSubmittedAt] = useState(() => toDateTimeLocalValue(new Date()));
  const timestamp = toSubmitTimestamp(submittedAt);
  const ready = Boolean(assigneeId && timestamp);

  return (
    <TaskSubmitPanel
      open
      taskInstanceId={taskInstanceId}
      taskName={taskName}
      context={context}
      submitFields={submitFields}
      showHandoverNoteInput={showHandoverNoteInput}
      loadHandoverNotes={loadHandoverNotes}
      submitting={submitting}
      title="代提交"
      confirmLabel="确认代提交"
      extraValid={ready}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onSubmit={(submission) => {
        if (!timestamp || !assigneeId) return Promise.resolve(false);
        return onSubmit({
          assigneeId,
          submittedAt: timestamp,
          expectedRevision,
          values: submission.values,
          ...(submission.handoverNote ? { handoverNote: submission.handoverNote } : {}),
        });
      }}
      extra={
        <div className={`${DOC_SUB_PANEL_CLASS} space-y-3`}>
          <p className="text-xs leading-5 text-muted-foreground">
            记录归所选组员，提交时间使用这里设定的时间，而不是当前时间。
          </p>
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @min-[24rem]:grid-cols-2">
              <MemberOptionField
                id="proxy-submit-member"
                listId="proxy-submit-member-list"
                projectId={projectId}
                value={assigneeId}
                onChange={setAssigneeId}
                className="min-w-0"
              />
              <div className="flex min-w-0 flex-col gap-2 text-sm text-foreground">
                <label htmlFor="proxy-submit-time" className={DOC_FIELD_LABEL_CLASS}>
                  提交时间
                </label>
                <DateTimeField
                  id="proxy-submit-time"
                  mode="datetime"
                  max={toDateTimeLocalValue(new Date())}
                  value={submittedAt}
                  className={DOC_TRIGGER_BUTTON_CLASS}
                  onChange={setSubmittedAt}
                />
                <FieldError
                  message={submittedAt && !timestamp ? "提交时间不能晚于当前时间" : null}
                />
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}
