import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, Loader2, Pencil, Plus, Trash2, Workflow } from "lucide-react";

import { createItemDeletionRequest } from "@/api/projectItem";
import EmptyState from "@/components/EmptyState";
import PaginationBar from "@/components/PaginationBar";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { useDeleteProjectItem } from "@/hooks/queries/usePlanningDeletion";
import { useConfirm } from "@/hooks/useConfirm";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState } from "@/hooks/useListQueryState";
import { projectItemsDefaults, projectItemsChoices } from "@/lib/projectItemsListQuery";
import { DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { PROJECT_ITEMS_PAGE_SIZE as PAGE_SIZE, projectItemsQuery } from "@/queries/planning";
import ProjectItemNodeList from "./ProjectItemNodeList";
import ProjectItemOrderDialog from "./ProjectItemOrderDialog";
import ItemTitleInlineForm from "./ItemTitleInlineForm";

import type {
  ProjectItemListFilter,
  ProjectItemListVO,
  ProjectItemNodeVO,
} from "@/types/projectItem";

function getStageSegments(nodes: ProjectItemNodeVO[]): Array<"done" | "active" | "upcoming"> {
  if (nodes.length === 0) return [];
  const sorted = [...nodes].sort(
    (prev, next) => prev.sort - next.sort || prev.parallelSort - next.parallelSort,
  );
  const currentSort = sorted.find((node) => node.state === "IN_PROGRESS")?.sort;
  const stageSorts = [...new Set(sorted.map((node) => node.sort))].slice(0, 10);
  return stageSorts.map((sort) => {
    const group = sorted.filter((node) => node.sort === sort);
    if (group.every((node) => node.state === "COMPLETED")) return "done";
    if (sort === currentSort || group.some((node) => node.state === "COMPLETED")) return "active";
    return "upcoming";
  });
}

function projectListEmpty(
  status: ProjectItemListFilter | "",
  hasItems?: boolean,
  progressPercent?: number,
): {
  title: string;
  description: string;
} {
  if (status === "COMPLETED") {
    return hasItems
      ? {
          title: "已完成暂无项目",
          description: "当前企划还没有标记完成的项目，可切换查看「进行中」或「全部」。",
        }
      : {
          title: "已完成没有项目",
          description: "标记完成的项目会出现在这里，还在推进的在「进行中」。",
        };
  }
  if (status === "") {
    return {
      title: "还没有项目",
      description: "创建项目后，成员就可以围绕流程节点推进任务。",
    };
  }
  if (hasItems === true) {
    return {
      title: "进行中暂无项目",
      description:
        progressPercent === 100
          ? "当前企划的项目已全部推进完成，可切换查看「已完成」或「全部」。"
          : "当前企划已有其他状态的项目，可切换查看「已完成」或「全部」。",
    };
  }
  if (hasItems === false) {
    return {
      title: "进行中没有项目",
      description: "当前企划还没有创建项目，创建项目后成员即可围绕流程节点推进任务。",
    };
  }
  return {
    title: "进行中没有项目",
    description: "这里只列出还没标记完成的项目，可切换查看「已完成」或「全部」。",
  };
}

interface ProjectItemSectionProps {
  projectId: string;
  isCreator?: boolean;
  showCreateAction?: boolean;
  hasItems?: boolean;
  progressPercent?: number;
  renderHeader?: (onCreate: () => void) => ReactNode;
}

export default function ProjectItemSection({
  projectId,
  isCreator = false,
  showCreateAction = true,
  hasItems,
  progressPercent,
  renderHeader,
}: ProjectItemSectionProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const [filters, updateQuery] = useListQueryState(projectItemsDefaults, projectItemsChoices);
  const status = filters.status === "ALL" ? "" : (filters.status as ProjectItemListFilter);
  const itemState = {
    ...location.state,
    projectItemsReturnTo: location.pathname + location.search,
  };
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const renameButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [reasonItem, setReasonItem] = useState<ProjectItemListVO | null>(null);
  const [reason, setReason] = useState("");
  const actionLock = useRef(false);
  const projectLifecycle = useRef({ id: projectId, generation: 0 });
  if (projectLifecycle.current.id !== projectId) {
    projectLifecycle.current = {
      id: projectId,
      generation: projectLifecycle.current.generation + 1,
    };
  }
  const generation = projectLifecycle.current.generation;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const isCurrent = (): boolean =>
    mounted.current && projectLifecycle.current.generation === generation;
  const itemsQuery = useApiQuery(projectItemsQuery(projectId, page, status));
  const deleteMutation = useDeleteProjectItem(projectId);
  const requestMutation = useApiMutation({
    mutationFn: (input: { itemId: string; reason: string }) =>
      createItemDeletionRequest(projectId, input.itemId, input.reason),
    invalidate: [["deletionRequests"]],
  });
  const deleting = deleteMutation.isPending || requestMutation.isPending;
  const items = itemsQuery.data?.list ?? [];
  const total = itemsQuery.data?.total ?? 0;
  const loading = itemsQuery.isLoading;

  function openCreate(): void {
    void navigate(`/dashboard/planning/${projectId}/items/new`, { state: itemState });
  }

  async function handleDeleteItem(item: ProjectItemListVO): Promise<void> {
    if (actionLock.current) return;
    if (item.hasSubmissionRecord) {
      setReason("");
      setReasonItem(item);
      return;
    }
    const confirmed = await confirm({
      title: "删除项目？",
      description: `删除后「${item.title}」的流程与任务记录将不可恢复。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed || actionLock.current || !isCurrent()) return;
    actionLock.current = true;
    try {
      await deleteMutation.mutateAsync(item.id);
      if (!isCurrent()) return;
      $tip("项目已删除", "success");
    } catch {
      // Mutation 的最终失败由共享错误入口提示，保留当前列表。
    } finally {
      actionLock.current = false;
    }
  }

  async function handleSubmitItemDeletion(): Promise<void> {
    const trimmed = reason.trim();
    if (!reasonItem || !trimmed || actionLock.current) return;
    actionLock.current = true;
    try {
      await requestMutation.mutateAsync({ itemId: reasonItem.id, reason: trimmed });
      if (!isCurrent()) return;
      setReasonItem(null);
      $tip("已提交删除申请，请等待组织管理员审核", "success");
    } catch {
      // Mutation 的最终失败由共享错误入口提示，保留当前数据。
    } finally {
      actionLock.current = false;
    }
  }

  return (
    <>
      {renderHeader?.(openCreate)}
      <section
        id="project-workspace"
        aria-labelledby="project-workspace-title"
        className="@container scroll-mt-6 overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="project-workspace-title"
              tabIndex={-1}
              className="flex items-center gap-2 rounded-sm text-sm font-medium text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4"
            >
              <Workflow className="size-4 text-muted-foreground" />
              项目
            </h2>
            <Tabs
              value={status || "ALL"}
              onValueChange={(value) => {
                if (value === "IN_PROGRESS" || value === "COMPLETED" || value === "ALL") {
                  updateQuery({ status: value });
                }
              }}
            >
              <TabsList aria-label="项目完成情况">
                <TabsTrigger value="IN_PROGRESS">进行中</TabsTrigger>
                <TabsTrigger value="COMPLETED">已完成</TabsTrigger>
                <TabsTrigger value="ALL">全部</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="flex items-center gap-2">
            {isCreator && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() => setOrderDialogOpen(true)}
              >
                调整顺序
              </Button>
            )}
            {isCreator && showCreateAction && !renderHeader && (
              <Button size="sm" className="rounded-full" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                创建项目
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-36 items-center justify-center border-t border-border text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            正在加载项目...
          </div>
        ) : itemsQuery.isError && !itemsQuery.data ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 border-t border-border/70 py-8 text-center text-sm text-muted-foreground"
          >
            <p>项目加载失败</p>
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => void itemsQuery.refetch()}
            >
              重新加载
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
            {...projectListEmpty(status, hasItems, progressPercent)}
            className="min-h-44 rounded-none border-0 border-t border-border/70 bg-transparent px-0 py-8"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {status === "COMPLETED" ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => updateQuery({ status: "IN_PROGRESS" })}
                    >
                      查看进行中
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => updateQuery({ status: "ALL" })}
                    >
                      查看全部
                    </Button>
                  </>
                ) : null}
                {status === "IN_PROGRESS" && hasItems !== false ? (
                  <>
                    <Button
                      size="sm"
                      variant={hasItems === true ? "default" : "outline"}
                      className="rounded-full"
                      onClick={() => updateQuery({ status: "COMPLETED" })}
                    >
                      查看已完成
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => updateQuery({ status: "ALL" })}
                    >
                      查看全部
                    </Button>
                  </>
                ) : null}
                {isCreator && status !== "COMPLETED" ? (
                  <Button
                    size="sm"
                    variant={status === "IN_PROGRESS" && hasItems === true ? "outline" : "default"}
                    className="rounded-full"
                    onClick={openCreate}
                  >
                    <Plus className="h-4 w-4" />
                    创建项目
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : (
          <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
            {items.map((item) => {
              const totalNodes = item.nodes.length;
              const completedNodes = item.nodes.filter((node) => node.state === "COMPLETED").length;
              const segments = getStageSegments(item.nodes);

              return (
                <article
                  key={item.id}
                  className="group grid min-w-0 gap-x-4 gap-y-2 rounded-xl border border-border/60 bg-secondary/35 px-3.5 py-2.5 transition-[border-color,background-color] hover:border-foreground/15 hover:bg-secondary/75 @min-[30rem]:grid-cols-[minmax(0,1fr)_auto] @min-[30rem]:items-center @min-[48rem]:grid-cols-[minmax(8rem,1.1fr)_minmax(0,2.5fr)_minmax(10.5rem,auto)_auto]"
                >
                  {isCreator && editingItemId === item.id ? (
                    <div className="min-w-0 @min-[30rem]:col-span-2 @min-[48rem]:col-span-2">
                      <ItemTitleInlineForm
                        projectId={projectId}
                        itemId={item.id}
                        initialTitle={item.title}
                        size="row"
                        onCancel={() => {
                          setEditingItemId(null);
                          requestAnimationFrame(() =>
                            renameButtonRefs.current.get(item.id)?.focus(),
                          );
                        }}
                        onSaved={() => {
                          setEditingItemId(null);
                          requestAnimationFrame(() =>
                            renameButtonRefs.current.get(item.id)?.focus(),
                          );
                        }}
                      />
                    </div>
                  ) : (
                    <>
                      <h3
                        className="min-w-0 truncate text-sm font-medium text-foreground"
                        title={item.title}
                      >
                        {item.title}
                      </h3>

                      <div className="min-w-0 @min-[30rem]:order-3 @min-[30rem]:col-span-2 @min-[48rem]:order-none @min-[48rem]:col-span-1">
                        <ProjectItemNodeList nodes={item.nodes} />
                      </div>
                    </>
                  )}

                  <div
                    aria-label={`${item.title}完成度`}
                    className="hidden items-center justify-end gap-2 @min-[48rem]:flex"
                  >
                    {segments.length > 0 && (
                      <div className="flex items-center gap-0.5" aria-hidden>
                        {segments.map((seg, idx) => (
                          <span
                            key={idx}
                            className={cn(
                              "h-1.5 w-2 rounded-[2px]",
                              seg === "done"
                                ? "bg-status-success"
                                : seg === "active"
                                  ? "bg-status-info"
                                  : "bg-border",
                            )}
                          />
                        ))}
                      </div>
                    )}
                    <span className="min-w-10 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                      {totalNodes > 0 ? (
                        <>
                          <strong className="font-medium text-foreground">{completedNodes}</strong>/
                          {totalNodes}
                        </>
                      ) : (
                        "-"
                      )}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-full bg-card px-3 text-xs font-medium transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
                      onClick={() =>
                        void navigate(`/dashboard/planning/${projectId}/items/${item.id}`, {
                          state: itemState,
                        })
                      }
                    >
                      进入任务
                      <ArrowRight
                        data-icon="inline-end"
                        className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                      />
                    </Button>
                    {isCreator && (
                      <>
                        {editingItemId !== item.id && (
                          <Button
                            ref={(node) => {
                              if (node) renameButtonRefs.current.set(item.id, node);
                              else renameButtonRefs.current.delete(item.id);
                            }}
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`修改项目标题：${item.title}`}
                            title="修改项目标题"
                            className="rounded-full text-muted-foreground hover:text-foreground"
                            onClick={() => setEditingItemId(item.id)}
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`删除项目：${item.title}`}
                          title="删除项目"
                          className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          disabled={deleting}
                          onClick={() => void handleDeleteItem(item)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <PaginationBar
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          disabled={loading}
          className="pt-4"
          onPageChange={setPage}
        />

        {isCreator && (
          <ProjectItemOrderDialog
            key={projectId}
            projectId={projectId}
            open={orderDialogOpen}
            onOpenChange={setOrderDialogOpen}
            onSaved={() => {
              setPage(1);
              setOrderDialogOpen(false);
            }}
          />
        )}

        <Dialog open={reasonItem !== null} onOpenChange={(open) => !open && setReasonItem(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>删除项目？</DialogTitle>
              <DialogDescription>由于项目存在提交记录，删除需要管理员审核</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Textarea
                value={reason}
                maxLength={500}
                aria-label="删除原因"
                className={cn(DOC_TEXTAREA_CLASS, "min-h-24")}
                onChange={(event) => setReason(event.target.value)}
              />
              <span className="text-right text-xs tabular-nums text-muted-foreground">
                {reason.length} / 500
              </span>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => setReasonItem(null)}
              >
                取消
              </Button>
              <Button
                variant="destructive"
                className="rounded-full"
                disabled={!reason.trim() || requestMutation.isPending}
                onClick={() => void handleSubmitItemDeletion()}
              >
                提交申请
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    </>
  );
}
