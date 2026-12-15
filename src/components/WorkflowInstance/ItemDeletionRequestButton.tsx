import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Trash2 } from "lucide-react";

import { createItemDeletionRequest } from "@/api/projectItem";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { useDeleteProjectItem } from "@/hooks/queries/usePlanningDeletion";
import { useConfirm } from "@/hooks/useConfirm";
import { DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { getProjectItemsReturnTo } from "@/lib/listReturnTo";
import { cn } from "@/lib/utils";

interface ItemDeletionRequestButtonProps {
  projectId: string;
  itemId: string;
  itemTitle: string;
  hasSubmissionRecord: boolean;
}

export default function ItemDeletionRequestButton({
  projectId,
  itemId,
  itemTitle,
  hasSubmissionRecord,
}: ItemDeletionRequestButtonProps) {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const actionLock = useRef(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const deleteMutation = useDeleteProjectItem(projectId);
  const requestMutation = useApiMutation({
    mutationFn: (nextReason: string) => createItemDeletionRequest(projectId, itemId, nextReason),
    invalidate: [["deletionRequests"]],
  });
  const pending = deleteMutation.isPending || requestMutation.isPending;

  async function handleDelete(): Promise<void> {
    if (actionLock.current) return;
    if (hasSubmissionRecord) {
      setReason("");
      setOpen(true);
      return;
    }
    const confirmed = await confirm({
      title: "删除项目？",
      description: `删除后「${itemTitle}」的流程与任务记录将不可恢复。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed || actionLock.current) return;
    actionLock.current = true;
    try {
      await deleteMutation.mutateAsync(itemId);
      trackEvent("deletion_request_trigger", { target: "item", mode: "direct_delete" });
      $tip("项目已删除", "success");
      void navigate(
        getProjectItemsReturnTo(location.state, projectId) ?? `/dashboard/planning/${projectId}`,
        { replace: true, state: location.state },
      );
    } catch {
      // Mutation 的最终失败由共享错误入口提示，保留当前项目。
    } finally {
      actionLock.current = false;
    }
  }

  async function handleSubmit(): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed || actionLock.current) return;
    actionLock.current = true;
    try {
      await requestMutation.mutateAsync(trimmed);
      trackEvent("deletion_request_trigger", { target: "item", mode: "request_review" });
      setOpen(false);
      $tip("已提交删除申请，请等待组织管理员审核", "success");
    } catch {
      // Mutation 的最终失败由共享错误入口提示，保留当前原因。
    } finally {
      actionLock.current = false;
    }
  }

  return (
    <>
      <Button
        variant="destructive"
        size="sm"
        className="h-8 shrink-0 rounded-full px-3.5"
        disabled={pending}
        onClick={() => void handleDelete()}
      >
        <Trash2 data-icon="inline-start" />
        删除项目
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除项目？</DialogTitle>
            <DialogDescription>由于项目存在提交记录，删除需要管理员审核</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Textarea
              value={reason}
              maxLength={500}
              aria-label={`删除${itemTitle}的原因`}
              className={cn(DOC_TEXTAREA_CLASS, "min-h-24")}
              onChange={(event) => setReason(event.target.value)}
            />
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              {reason.length} / 500
            </span>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={!reason.trim() || pending}
              onClick={() => void handleSubmit()}
            >
              提交申请
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
