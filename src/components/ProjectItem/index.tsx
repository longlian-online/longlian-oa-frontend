import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, Check, Loader2, Plus, Trash2, Workflow } from "lucide-react";

import { createItemDeletionRequest } from "@/api/projectItem";
import EmptyState from "@/components/EmptyState";
import PaginationBar from "@/components/PaginationBar";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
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
import { cn } from "@/lib/utils";
import { PROJECT_ITEMS_PAGE_SIZE as PAGE_SIZE, projectItemsQuery } from "@/queries/planning";
import ProjectItemNodeList from "./ProjectItemNodeList";
import ProjectItemOrderDialog from "./ProjectItemOrderDialog";

import type {
  ProjectItemListFilter,
  ProjectItemListVO,
  ProjectItemNodeVO,
} from "@/types/projectItem";

const STAGE_TONE_CLASSES = {
  blue: "border-blue-300 bg-blue-100 text-blue-950 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-100",
  emerald:
    "border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100",
  violet:
    "border-violet-300 bg-violet-100 text-violet-950 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-100",
  amber:
    "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100",
  rose: "border-rose-300 bg-rose-100 text-rose-950 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-100",
} as const;

const FALLBACK_STAGE_TONES = ["blue", "violet", "amber", "emerald", "rose"] as const;

function getStageToneClass(stageName: string): string {
  if (stageName.includes("翻译") || stageName.includes("听译")) return STAGE_TONE_CLASSES.blue;
  if (stageName.includes("校对") || stageName.includes("润色")) return STAGE_TONE_CLASSES.emerald;
  if (
    stageName.includes("嵌字") ||
    stageName.includes("修图") ||
    stageName.includes("美工") ||
    stageName.includes("轴")
  ) {
    return STAGE_TONE_CLASSES.violet;
  }
  if (
    stageName.includes("图源") ||
    stageName.includes("扫图") ||
    stageName.includes("审核") ||
    stageName.includes("编辑")
  ) {
    return STAGE_TONE_CLASSES.amber;
  }
  if (stageName.includes("发布") || stageName.includes("压制") || stageName.includes("合成")) {
    return STAGE_TONE_CLASSES.rose;
  }
  let hash = 0;
  for (const ch of stageName) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return STAGE_TONE_CLASSES[FALLBACK_STAGE_TONES[hash % FALLBACK_STAGE_TONES.length]!];
}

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

function projectListEmpty(status: ProjectItemListFilter | ""): {
  title: string;
  description: string;
} {
  if (status === "COMPLETED") {
    return {
      title: "已完成没有项目",
      description: "标记完成的项目会出现在这里。还在做的在「进行中」。",
    };
  }
  if (status === "") {
    return {
      title: "还没有项目",
      description: "创建项目后，成员就可以围绕流程节点推进任务。",
    };
  }
  return {
    title: "进行中没有项目",
    description: "这里只列出还没标记完成的项目。做完的在「已完成」。",
  };
}

interface ProjectItemSectionProps {
  projectId: string;
  isCreator?: boolean;
  showCreateAction?: boolean;
  renderHeader?: (onCreate: () => void) => ReactNode;
}

export default function ProjectItemSection({
  projectId,
  isCreator = false,
  showCreateAction = true,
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
        className="scroll-mt-6 rounded-xl border border-border bg-card p-4"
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
              <Button size="sm" variant="outline" onClick={() => setOrderDialogOpen(true)}>
                调整顺序
              </Button>
            )}
            {isCreator && showCreateAction && !renderHeader && (
              <Button size="sm" onClick={openCreate}>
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
          <div className="border-t border-border py-6 text-center">
            <p>项目加载失败</p>
            <Button onClick={() => void itemsQuery.refetch()}>重新加载</Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
            {...projectListEmpty(status)}
            className="min-h-40 rounded-none border-0 border-t border-border bg-transparent px-0 py-8"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {status === "COMPLETED" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => updateQuery({ status: "IN_PROGRESS" })}
                  >
                    查看进行中
                  </Button>
                ) : null}
                {status === "IN_PROGRESS" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => updateQuery({ status: "COMPLETED" })}
                  >
                    查看已完成
                  </Button>
                ) : null}
                {isCreator && status !== "COMPLETED" ? (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    创建项目
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            {items.map((item) => {
              const totalNodes = item.nodes.length;
              const completedNodes = item.nodes.filter((node) => node.state === "COMPLETED").length;
              const allCompleted = totalNodes > 0 && completedNodes === totalNodes;
              const stageName = item.currentNodeName?.trim() ?? "";
              const sortedNodes = [...item.nodes].sort(
                (prev, next) => prev.sort - next.sort || prev.parallelSort - next.parallelSort,
              );
              const activeNode =
                sortedNodes.find((node) => node.state === "IN_PROGRESS") ??
                sortedNodes.find((node) => node.name === stageName);
              const segments = getStageSegments(item.nodes);

              return (
                <article
                  key={item.id}
                  className="group grid gap-x-4 gap-y-2 rounded-xl bg-secondary/45 px-3.5 py-2.5 transition-colors hover:bg-secondary/85 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center lg:grid-cols-[minmax(10rem,1.2fr)_8.5rem_minmax(0,2.2fr)_8.5rem_auto]"
                >
                  <h3
                    className="min-w-0 truncate text-sm font-medium text-foreground"
                    title={item.title}
                  >
                    {item.title}
                  </h3>

                  <div className="flex min-w-0 items-center">
                    {allCompleted ? (
                      <span
                        className={cn(
                          "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          STAGE_TONE_CLASSES.emerald,
                        )}
                      >
                        <Check className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">已完成</span>
                      </span>
                    ) : stageName ? (
                      <span
                        title={stageName}
                        className={cn(
                          "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          getStageToneClass(stageName),
                        )}
                      >
                        <WorkflowTaskIcon
                          taskName={activeNode?.name ?? stageName}
                          iconName={activeNode?.baseTaskIcon ?? undefined}
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{stageName}</span>
                      </span>
                    ) : (
                      <span className="inline-flex max-w-full items-center rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                        尚未开始
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 sm:col-span-3 lg:col-span-1">
                    <ProjectItemNodeList nodes={item.nodes} />
                  </div>

                  <div
                    aria-label={`${item.title}完成度`}
                    className="hidden items-center justify-end gap-2 lg:flex"
                  >
                    {segments.length > 0 && (
                      <div className="flex items-center gap-0.5" aria-hidden>
                        {segments.map((seg, idx) => (
                          <span
                            key={idx}
                            className={cn(
                              "h-1.5 w-2.5 rounded-[2px]",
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
                    <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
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
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`删除项目：${item.title}`}
                        title="删除项目"
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        disabled={deleting}
                        onClick={() => void handleDeleteItem(item)}
                      >
                        <Trash2 />
                      </Button>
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
            <Textarea
              value={reason}
              maxLength={500}
              aria-label="删除原因"
              onChange={(event) => setReason(event.target.value)}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setReasonItem(null)}>
                取消
              </Button>
              <Button
                variant="destructive"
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
