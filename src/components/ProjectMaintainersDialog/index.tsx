import { useRef, useState, type ReactElement } from "react";
import { Loader2, UserMinus } from "lucide-react";

import { addProjectMaintainer, removeProjectMaintainer } from "@/api/planning";
import RemoteImage from "@/components/RemoteImage";
import MemberOptionField from "@/components/WorkflowInstance/MemberOptionField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { firstGraphemes } from "@/lib/format";
import { $tip } from "@/components/tip";
import { projectMaintainersQuery } from "@/queries/planning";

interface ProjectMaintainersDialogProps {
  projectId: string;
  leaderId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ProjectMaintainersDialog({
  projectId,
  leaderId,
  open,
  onOpenChange,
}: ProjectMaintainersDialogProps): ReactElement {
  const [selectedUserId, setSelectedUserId] = useState("");
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const actionLock = useRef(false);

  const maintainersQuery = useApiQuery(projectMaintainersQuery(projectId, open));
  const maintainers = maintainersQuery.data?.list ?? [];
  const maxCount = maintainersQuery.data?.maxCount ?? 10;
  const atLimit = maintainers.length >= maxCount;

  const invalidateKeys = [
    ["projects", "maintainers", projectId],
    ["projects", "members", projectId],
    ["projects", "detail", projectId],
  ];

  const addMutation = useApiMutation({
    mutationFn: (userId: string) => addProjectMaintainer(projectId, userId),
    invalidate: invalidateKeys,
  });

  const removeMutation = useApiMutation({
    mutationFn: (userId: string) => removeProjectMaintainer(projectId, userId),
    invalidate: invalidateKeys,
  });

  const excludeUserIds = [
    ...(leaderId ? [leaderId] : []),
    ...maintainers.map((item) => item.userId),
  ];

  async function handleAdd(): Promise<void> {
    if (!selectedUserId || atLimit || actionLock.current) return;
    actionLock.current = true;
    try {
      await addMutation.mutateAsync(selectedUserId);
      setSelectedUserId("");
      $tip("已添加企划维护者", "success");
    } catch {
      /* 全局 Mutation 错误提示 */
    } finally {
      actionLock.current = false;
    }
  }

  async function handleRemove(userId: string): Promise<void> {
    if (actionLock.current) return;
    actionLock.current = true;
    setRemovingUserId(userId);
    try {
      await removeMutation.mutateAsync(userId);
      $tip("已移除企划维护者", "success");
    } catch {
      /* 全局 Mutation 错误提示 */
    } finally {
      setRemovingUserId(null);
      actionLock.current = false;
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>管理企划维护者</DialogTitle>
          <DialogDescription>
            维护者可执行日常维护并接收任务/项目完成通知；不可删除企划、转移负责人或管理维护者。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>添加本组织成员</span>
              <Badge variant="secondary" className="rounded-full px-2 py-0.5 tabular-nums">
                {maintainers.length} / {maxCount}
              </Badge>
            </div>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <MemberOptionField
                  id="project-maintainer-member"
                  listId="project-maintainer-member-list"
                  projectId={projectId}
                  label="维护者"
                  hideLabel
                  value={selectedUserId}
                  onChange={setSelectedUserId}
                  excludeUserIds={excludeUserIds}
                  placeholder={atLimit ? `已达 ${maxCount} 人上限` : "搜索组员昵称"}
                />
              </div>
              <Button
                className="shrink-0 rounded-lg"
                disabled={!selectedUserId || atLimit || addMutation.isPending}
                onClick={() => void handleAdd()}
              >
                {addMutation.isPending && <Loader2 className="animate-spin" />}
                添加
              </Button>
            </div>
            {atLimit && (
              <p className="text-xs text-muted-foreground">
                每个企划最多设置 {maxCount} 名维护者，移除现有维护者后可继续添加。
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">当前维护者</span>
            {maintainersQuery.isError ? (
              <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
                <span>{maintainersQuery.error.message}</span>
                <Button
                  size="xs"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => void maintainersQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : maintainersQuery.isLoading ? (
              <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
                <Loader2 className="mr-2 size-4 animate-spin" />
                加载中...
              </div>
            ) : maintainers.length === 0 ? (
              <p className="rounded-xl border border-border bg-muted/30 px-3 py-5 text-center text-xs text-muted-foreground">
                暂无企划维护者
              </p>
            ) : (
              <ul
                aria-label="当前企划维护者"
                className="max-h-60 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border px-3"
              >
                {maintainers.map((maintainer) => {
                  const isRemoving = removingUserId === maintainer.userId;
                  return (
                    <li
                      key={maintainer.userId}
                      className="flex items-center justify-between gap-2.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {maintainer.avatarUrl ? (
                          <RemoteImage
                            src={maintainer.avatarUrl}
                            alt=""
                            className="size-7 shrink-0 rounded-full ring-1 ring-border/70"
                            fallback={firstGraphemes(maintainer.nickname, 1, "?")}
                          />
                        ) : (
                          <span
                            aria-hidden
                            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-1 ring-border/70"
                          >
                            {firstGraphemes(maintainer.nickname, 1, "?")}
                          </span>
                        )}
                        <span className="min-w-0 truncate text-sm font-medium">
                          {maintainer.nickname}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="shrink-0 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={removeMutation.isPending}
                        onClick={() => void handleRemove(maintainer.userId)}
                      >
                        {isRemoving ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <UserMinus className="size-3.5" />
                        )}
                        移除
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
