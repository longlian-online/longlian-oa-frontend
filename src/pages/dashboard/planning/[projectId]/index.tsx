import { useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { Menu } from "@base-ui/react/menu";
import {
  ArrowRightLeft,
  BookOpen,
  ChevronDown,
  CirclePlus,
  Ellipsis,
  Loader2,
  Pencil,
  Plus,
  Share2,
  Trash2,
  UserCog,
  X,
} from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { useDeleteProject } from "@/hooks/queries/usePlanningDeletion";
import {
  addProjectToWorkshop,
  createProjectDeletionRequest,
  removeProjectFromWorkshop,
  transferProjectLeader,
} from "@/api/planning";
import { projectDetailQuery } from "@/queries/planning";
import PageLoading from "@/components/PageLoading";
import ProjectItemSection from "@/components/ProjectItem";
import ProjectMaintainersDialog from "@/components/ProjectMaintainersDialog";
import ProjectMembers from "@/components/ProjectMembers";
import ProjectWorkflowPreset from "@/components/ProjectWorkflowPreset";
import ProjectAttachments from "@/components/ProjectAttachments";
import ProjectCustomFields from "@/components/ProjectCustomFields";
import ProjectMetadataTag from "@/components/ProjectMetadataTag";
import MemberOptionField from "@/components/WorkflowInstance/MemberOptionField";
import RemoteImage from "@/components/RemoteImage";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfirm } from "@/hooks/useConfirm";
import { trackEvent } from "@/lib/analytics";
import { clampPercent, formatDate, formatNumber } from "@/lib/format";
import { getStatusLabel } from "@/lib/projectStatus";
import { planningListReturnTo } from "@/lib/pageQuery";
import { getListReturnTo } from "@/lib/listReturnTo";
import { workshopReturnTo } from "@/lib/workshopNavigation";
import { parseProjectCustomFields, parseProjectMetadataTags } from "@/lib/projectMetadata";

export default function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const browseView = searchParams.get("view") === "about";
  const pageRef = useRef<HTMLDivElement>(null);
  const confirm = useConfirm();
  const projectQuery = useApiQuery(projectDetailQuery(projectId));
  const project = projectQuery.data;
  const loading = projectQuery.isLoading;
  const workshopMutation = useApiMutation({
    mutationFn: (remove: boolean) =>
      remove ? removeProjectFromWorkshop(projectId!) : addProjectToWorkshop(projectId!),
    invalidate: [["projects"], ["workshop"], ["plaza"]],
  });
  const workshopLoading = workshopMutation.isPending;
  const workshopLock = useRef(false);
  const deleteMutation = useDeleteProject(projectId ?? "");
  const deleteLoading = deleteMutation.isPending;
  const deleteLock = useRef(false);
  const requestMutation = useApiMutation({
    mutationFn: (reason: string) => createProjectDeletionRequest(projectId!, reason),
    invalidate: [["deletionRequests"]],
  });
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");
  const transferMutation = useApiMutation({
    mutationFn: (leaderId: string) => transferProjectLeader(projectId!, leaderId),
    invalidate: [["projects"], ["workshop"]],
  });
  const [transferOpen, setTransferOpen] = useState(false);
  const [maintainersOpen, setMaintainersOpen] = useState(false);
  const [targetLeaderId, setTargetLeaderId] = useState("");
  const transferLock = useRef(false);
  const [expandedDescProjectId, setExpandedDescProjectId] = useState<string | null>(null);
  const [expandedTagsProjectId, setExpandedTagsProjectId] = useState<string | null>(null);
  if (projectQuery.isError && !project) {
    return (
      <div
        role="alert"
        className="my-auto flex flex-col items-center gap-3 py-12 text-center text-sm text-muted-foreground"
      >
        <p>{projectQuery.error.message}</p>
        <Button
          size="sm"
          variant="outline"
          className="rounded-full"
          onClick={() => void projectQuery.refetch()}
        >
          重试
        </Button>
      </div>
    );
  }
  async function handleToggleWorkshop(): Promise<void> {
    if (workshopLock.current) return;
    if (!project || !projectId) return;

    if (project.inWorkshop) {
      const isMaintainerMember = !project.isLeader && project.isMaintainer === true;
      const confirmed = await confirm({
        title: "退出企划？",
        description: isMaintainerMember
          ? "退出企划将同步撤销你的维护者权限，退出后可以在企划详情里重新加入。"
          : "退出后可以在企划详情里重新加入。",
        confirmText: "退出企划",
      });
      if (!confirmed) return;
    }

    if (workshopLock.current) return;
    workshopLock.current = true;
    try {
      if (project.inWorkshop) {
        await workshopMutation.mutateAsync(true);
        $tip("已退出企划", "success");
      } else {
        await workshopMutation.mutateAsync(false);
        $tip("已加入企划", "success");
      }
    } catch {
      /* 全局 Mutation 错误提示保留当前数据。 */
    } finally {
      workshopLock.current = false;
    }
  }

  async function handleShare(): Promise<void> {
    try {
      await navigator.clipboard.writeText(window.location.href);
      $tip("企划链接已复制", "success");
    } catch {
      $tip("复制链接失败，请手动复制当前地址", "error");
    }
  }

  async function handleDelete(): Promise<void> {
    if (deleteLock.current || !project || !projectId) return;
    if (project.hasItems) {
      setReason("");
      setReasonOpen(true);
      return;
    }
    const confirmed = await confirm({
      title: "删除企划？",
      description: `删除后「${project.title}」将不可恢复。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed || deleteLock.current) return;
    deleteLock.current = true;
    try {
      await deleteMutation.mutateAsync();
      trackEvent("deletion_request_trigger", { target: "planning", mode: "direct_delete" });
      $tip("企划已删除", "success");
      const source =
        planningListReturnTo(location.state) ??
        workshopReturnTo(location.state) ??
        getListReturnTo(location.state);
      const target = source?.startsWith(`/dashboard/planning/${project.id}/`) ? undefined : source;
      void navigate(target ?? "/dashboard/planning", {
        replace: true,
        state: location.state,
      });
    } catch {
      /* 全局 Mutation 错误提示保留当前数据。 */
    } finally {
      deleteLock.current = false;
    }
  }

  async function handleSubmitDeletionRequest(): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed || deleteLock.current) return;
    deleteLock.current = true;
    try {
      await requestMutation.mutateAsync(trimmed);
      trackEvent("deletion_request_trigger", { target: "planning", mode: "request_review" });
      setReasonOpen(false);
      $tip("已提交删除申请，请等待组织管理员审核", "success");
    } catch {
      /* 全局 Mutation 错误提示保留当前数据。 */
    } finally {
      deleteLock.current = false;
    }
  }

  function handleOpenTransfer(): void {
    setTargetLeaderId("");
    setTransferOpen(true);
  }

  async function handleSubmitTransfer(): Promise<void> {
    if (!targetLeaderId || transferLock.current) return;
    transferLock.current = true;
    try {
      await transferMutation.mutateAsync(targetLeaderId);
      setTransferOpen(false);
      $tip("已转移企划负责人", "success");
    } catch {
      /* 全局 Mutation 错误提示保留当前数据。 */
    } finally {
      transferLock.current = false;
    }
  }

  if (loading) {
    return <PageLoading />;
  }

  if (!project) {
    return <div className="py-8 text-center text-muted-foreground">企划不存在</div>;
  }

  const isLeader = project.isLeader ?? project.isCreator;
  const isMaintainer = !isLeader && project.isMaintainer === true;
  const canManage = project.canManage ?? (isLeader || isMaintainer);
  const canAdminister = project.canAdminister ?? (isMaintainer ? false : canManage);
  const tags = parseProjectMetadataTags(project.metadata);
  const customFields = parseProjectCustomFields(project.metadata);
  const statusLabel = getStatusLabel(project.status);
  const progressPercent = clampPercent(project.progressPercent);
  const trimmedAlias = project.alias?.trim() ?? "";
  const distinctAlias = trimmedAlias && trimmedAlias !== project.title.trim() ? trimmedAlias : "";
  const hasLongDescription = Boolean(
    project.description &&
    (project.description.length > 180 || (project.description.match(/\n/g)?.length ?? 0) >= 5),
  );
  const descriptionExpanded = expandedDescProjectId === (projectId ?? null);
  const tagsExpanded = expandedTagsProjectId === (projectId ?? null);

  function handleOpenCreateItem(): void {
    if (!projectId) return;
    void navigate(`/dashboard/planning/${projectId}/items/new`, {
      state: {
        ...location.state,
        projectItemsReturnTo: location.pathname + location.search,
      },
    });
  }

  return (
    <div ref={pageRef} className="flex w-full flex-col gap-4">
      <header
        id="project-overview"
        className="flex scroll-mt-6 flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between dark:shadow-none"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <div className="relative flex aspect-[2/3] h-16 w-auto shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground after:pointer-events-none after:absolute after:inset-0 after:ring-1 after:ring-inset after:ring-foreground/8">
            {project.coverUrl ? (
              <RemoteImage
                src={project.coverUrl}
                alt={project.title}
                className="size-full"
                fallback={<BookOpen className="size-5" />}
              />
            ) : (
              <BookOpen className="size-5" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                tabIndex={-1}
                className="min-w-0 wrap-anywhere rounded-sm text-base font-medium tracking-tight text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4 sm:text-lg"
              >
                {project.title}
              </h1>
              <Badge variant="outline">{statusLabel}</Badge>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span className="wrap-anywhere">{project.typeName}</span>
              {distinctAlias && <span className="wrap-anywhere">· {distinctAlias}</span>}
              {(isLeader || isMaintainer || project.inWorkshop) && (
                <span>· {isLeader ? "负责人" : isMaintainer ? "维护者" : "已加入"}</span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span>整体进度</span>
                <span className="font-medium tabular-nums text-foreground">{progressPercent}%</span>
                <Progress value={progressPercent} aria-label="企划整体进度" className="w-20" />
              </div>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span>
                  待提交{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatNumber(project.claimedTaskCount)}
                  </span>
                </span>
                <span>·</span>
                <span>
                  待接取{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatNumber(project.pendingTaskCount)}
                  </span>
                </span>
              </p>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canManage ? (
            <>
              <Button size="sm" className="rounded-full" onClick={handleOpenCreateItem}>
                <Plus data-icon="inline-start" />
                创建项目
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() =>
                  void navigate(`/dashboard/planning/${project.id}/edit`, {
                    state: location.state,
                  })
                }
              >
                <Pencil data-icon="inline-start" />
                编辑资料
              </Button>
            </>
          ) : null}
          {!isLeader && !project.inWorkshop ? (
            <Button
              size="sm"
              className="rounded-full"
              disabled={workshopLoading}
              onClick={handleToggleWorkshop}
            >
              {workshopLoading ? <Loader2 className="animate-spin" /> : <CirclePlus />}
              加入企划
            </Button>
          ) : null}
          <Menu.Root>
            <Menu.Trigger render={<Button size="sm" variant="ghost" className="rounded-full" />}>
              更多
              <Ellipsis data-icon="inline-end" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner align="end" sideOffset={6} className="isolate z-50">
                <Menu.Popup className="motion-floating-popup min-w-40 origin-top-right rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] outline-none dark:shadow-none">
                  <Menu.Group>
                    <Menu.Item
                      className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-highlighted:bg-muted"
                      onClick={() => void handleShare()}
                    >
                      <Share2 className="size-4" />
                      分享企划
                    </Menu.Item>
                    {isLeader && !project.inWorkshop && (
                      <Menu.Item
                        disabled={workshopLoading}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-disabled:opacity-50 data-highlighted:bg-muted"
                        onClick={() => void handleToggleWorkshop()}
                      >
                        <CirclePlus className="size-4" />
                        加入企划
                      </Menu.Item>
                    )}
                    {!isLeader && project.inWorkshop && (
                      <Menu.Item
                        disabled={workshopLoading}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-disabled:opacity-50 data-highlighted:bg-muted"
                        onClick={() => void handleToggleWorkshop()}
                      >
                        <X className="size-4" />
                        退出企划
                      </Menu.Item>
                    )}
                  </Menu.Group>
                  {canAdminister && (
                    <>
                      <Menu.Separator className="my-1 h-px bg-border" />
                      <Menu.Group>
                        <Menu.Item
                          className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-highlighted:bg-muted"
                          onClick={() => setMaintainersOpen(true)}
                        >
                          <UserCog className="size-4" />
                          管理维护者
                        </Menu.Item>
                        <Menu.Item
                          disabled={transferMutation.isPending}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-disabled:opacity-50 data-highlighted:bg-muted"
                          onClick={handleOpenTransfer}
                        >
                          <ArrowRightLeft className="size-4" />
                          转移负责人
                        </Menu.Item>
                        <Menu.Item
                          disabled={deleteLoading || requestMutation.isPending}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-destructive outline-none data-disabled:opacity-50 data-highlighted:bg-destructive/10"
                          onClick={() => void handleDelete()}
                        >
                          <Trash2 className="size-4" />
                          删除企划
                        </Menu.Item>
                      </Menu.Group>
                    </>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 @min-[58rem]:grid-cols-[minmax(0,1fr)_21rem] @min-[72rem]:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="@container flex min-w-0 flex-col gap-4">
          <ProjectItemSection
            key={projectId}
            projectId={projectId!}
            isCreator={canManage}
            showCreateAction={false}
            hasItems={project.hasItems}
            progressPercent={progressPercent}
          />
          <ProjectAttachments projectId={projectId!} isCreator={canManage} />
        </div>

        <aside className="@container flex min-w-0 flex-col gap-4">
          <section
            aria-labelledby="project-info-title"
            className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
          >
            <details
              key={`${projectId}-${browseView}`}
              id="project-info"
              open={browseView}
              className="peer group scroll-mt-6"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <h2
                  tabIndex={-1}
                  id="project-info-title"
                  className="flex items-center gap-2 rounded-sm text-sm font-medium text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4"
                >
                  <BookOpen className="size-4 text-muted-foreground" />
                  关于作品
                </h2>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="group-open:hidden">展开详情</span>
                  <span className="hidden group-open:inline">收起资料</span>
                  <ChevronDown className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </span>
              </summary>
              <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
                <div className="flow-root">
                  <div className="float-right mb-2 ml-3.5 aspect-[2/3] w-22 overflow-hidden rounded-md bg-muted">
                    {project.coverUrl ? (
                      <RemoteImage
                        src={project.coverUrl}
                        alt={`${project.title}完整封面`}
                        className="size-full"
                        fit="cover"
                        loading="lazy"
                        fallback={<span className="px-1 text-center text-xs">暂无封面</span>}
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-muted-foreground">
                        <span className="px-1 text-center text-xs">暂无封面</span>
                      </div>
                    )}
                  </div>
                  {project.description ? (
                    <div>
                      <p
                        className={cn(
                          "whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-foreground",
                          hasLongDescription && !descriptionExpanded && "line-clamp-6",
                        )}
                      >
                        {project.description}
                      </p>
                      {hasLongDescription && (
                        <button
                          type="button"
                          className="mt-1 cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() =>
                            setExpandedDescProjectId(
                              descriptionExpanded ? null : (projectId ?? null),
                            )
                          }
                        >
                          {descriptionExpanded ? "收起" : "展开全部"}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">暂无简介</p>
                  )}
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5" aria-label="作品标签">
                    {(tagsExpanded ? tags : tags.slice(0, 10)).map((tag, index) => (
                      <ProjectMetadataTag key={index} tag={tag} />
                    ))}
                    {tags.length > 10 && (
                      <button
                        type="button"
                        className="inline-flex h-6 cursor-pointer items-center rounded-full border border-border/80 bg-secondary/60 px-2 text-xs tabular-nums text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() =>
                          setExpandedTagsProjectId(tagsExpanded ? null : (projectId ?? null))
                        }
                      >
                        {tagsExpanded ? "收起" : `+${formatNumber(tags.length - 10)} 展开`}
                      </button>
                    )}
                  </div>
                )}
                <dl className="grid grid-cols-[minmax(4rem,7.5rem)_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-border pt-3 text-sm">
                  <dt className="wrap-anywhere text-muted-foreground">类型</dt>
                  <dd className="wrap-anywhere">{project.typeName}</dd>
                  {distinctAlias && (
                    <>
                      <dt className="wrap-anywhere text-muted-foreground">别名</dt>
                      <dd className="wrap-anywhere">{distinctAlias}</dd>
                    </>
                  )}
                  <dt className="wrap-anywhere text-muted-foreground">状态</dt>
                  <dd className="wrap-anywhere">{statusLabel}</dd>
                  <dt className="wrap-anywhere text-muted-foreground">工坊</dt>
                  <dd className="wrap-anywhere">{project.inWorkshop ? "已加入" : "未加入"}</dd>
                  <dt className="wrap-anywhere text-muted-foreground">创建时间</dt>
                  <dd className="wrap-anywhere tabular-nums">{formatDate(project.createdAt)}</dd>
                  <ProjectCustomFields fields={customFields} />
                </dl>
              </div>
            </details>
            <div className="mt-3 flex flex-col gap-2.5 border-t border-border pt-3 peer-open:hidden">
              <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-start gap-3">
                {project.description ? (
                  <p className="line-clamp-5 whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-muted-foreground">
                    {project.description}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">暂无简介</p>
                )}
                <div className="aspect-[2/3] w-full overflow-hidden rounded-md bg-muted">
                  {project.coverUrl ? (
                    <RemoteImage
                      src={project.coverUrl}
                      alt={`${project.title}封面缩略`}
                      className="size-full"
                      fit="cover"
                      loading="lazy"
                      fallback={<span className="px-1 text-center text-xs">暂无封面</span>}
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-muted-foreground">
                      <span className="px-1 text-center text-xs">暂无封面</span>
                    </div>
                  )}
                </div>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="作品标签摘要">
                  {tags.slice(0, 4).map((tag, index) => (
                    <ProjectMetadataTag key={index} tag={tag} />
                  ))}
                  {tags.length > 4 && (
                    <span className="self-center text-xs tabular-nums text-muted-foreground">
                      另有 {formatNumber(tags.length - 4)} 个标签
                    </span>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                <span className="flex min-w-0 items-center" title={project.typeName}>
                  <span className="shrink-0">类型：</span>
                  <span className="min-w-0 truncate text-foreground">{project.typeName}</span>
                </span>
                <span className="flex min-w-0 items-center">
                  <span className="shrink-0">状态：</span>
                  <span className="min-w-0 truncate text-foreground">{statusLabel}</span>
                </span>
                <span className="col-span-2 tabular-nums">
                  创建：{formatDate(project.createdAt)}
                </span>
              </div>
            </div>
          </section>

          {canManage && <ProjectWorkflowPreset projectId={projectId!} />}
          <ProjectMembers
            projectId={projectId!}
            canAdminister={canAdminister}
            onManageMaintainers={() => setMaintainersOpen(true)}
          />
        </aside>
      </div>

      <ProjectMaintainersDialog
        projectId={projectId!}
        leaderId={project.leaderId}
        open={maintainersOpen}
        onOpenChange={setMaintainersOpen}
      />

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>转移企划负责人</DialogTitle>
            <DialogDescription>
              选择本组织启用中的成员作为新的企划负责人。转移后原负责人不保留维护者权限。
            </DialogDescription>
          </DialogHeader>
          <MemberOptionField
            id="transfer-leader-member"
            listId="transfer-leader-member-list"
            projectId={projectId}
            label="新负责人"
            value={targetLeaderId}
            onChange={setTargetLeaderId}
            excludeUserId={project.leaderId}
          />
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setTransferOpen(false)}
            >
              取消
            </Button>
            <Button
              className="rounded-full"
              disabled={!targetLeaderId || transferMutation.isPending}
              onClick={() => void handleSubmitTransfer()}
            >
              {transferMutation.isPending && <Loader2 className="animate-spin" />}
              确认转移
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除企划？</DialogTitle>
            <DialogDescription>由于企划中已存在项目，删除需要管理员审核</DialogDescription>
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
            <Button variant="outline" className="rounded-full" onClick={() => setReasonOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={!reason.trim() || requestMutation.isPending}
              onClick={() => void handleSubmitDeletionRequest()}
            >
              提交申请
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
