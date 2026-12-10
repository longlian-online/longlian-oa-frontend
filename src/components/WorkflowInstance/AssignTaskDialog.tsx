import { useRef, useState } from "react";

import FieldError from "@/components/FieldError";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import MemberOptionField from "./MemberOptionField";

interface AssignTaskDialogProps {
  projectId?: string;
  taskTitle: string;
  onClose: () => void;
  onConfirm: (assigneeId: string) => Promise<boolean>;
}

export default function AssignTaskDialog({
  projectId,
  taskTitle,
  onClose,
  onConfirm,
}: AssignTaskDialogProps) {
  const [selectedId, setSelectedId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);

  function close(): void {
    if (!lock.current) onClose();
  }

  async function confirm(): Promise<void> {
    if (!selectedId || lock.current) return;
    lock.current = true;
    setSubmitting(true);
    setFailed(false);
    try {
      if (await onConfirm(selectedId)) onClose();
      else setFailed(true);
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>分配任务</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            将「{taskTitle}」分配给组员，无需再领取。
          </DialogDescription>
        </DialogHeader>
        <MemberOptionField
          id="assign-member"
          listId="assign-member-list"
          projectId={projectId}
          value={selectedId}
          onChange={setSelectedId}
        />
        <FieldError
          message={failed ? "分配失败，请确认任务仍未接取且组员属于当前组织。" : null}
          className="min-h-5 text-sm leading-5"
        />
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" disabled={submitting} onClick={close}>
            取消
          </Button>
          <Button
            className="rounded-full"
            disabled={!selectedId || submitting}
            onClick={() => void confirm()}
          >
            确认分配
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
