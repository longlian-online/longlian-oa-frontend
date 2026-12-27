import { useEffect, useState, type ReactElement } from "react";
import { Users } from "lucide-react";

import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { firstGraphemes, formatDate, formatNumber } from "@/lib/format";
import { PROJECT_MEMBERS_PAGE_SIZE, projectMembersQuery } from "@/queries/planning";

interface ProjectMembersProps {
  projectId: string;
  canAdminister?: boolean;
  onManageMaintainers?: () => void;
}

function MemberList({
  projectId,
  canAdminister = false,
  onManageMaintainers,
}: ProjectMembersProps): ReactElement {
  const [pageNum, setPageNum] = useState(1);
  const membersQuery = useApiQuery(projectMembersQuery(projectId, pageNum));
  const data = membersQuery.data;

  // 成员退出导致末页消失时回到有效页，不能将仍有成员的企划显示成空列表。
  useEffect((): void => {
    if (!data) return;
    const lastPage = Math.max(1, Math.ceil(data.total / PROJECT_MEMBERS_PAGE_SIZE));
    if (pageNum > lastPage) setPageNum(lastPage);
  }, [data, pageNum]);

  return (
    <section
      id="project-members"
      aria-labelledby="project-members-title"
      className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
    >
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2
          id="project-members-title"
          tabIndex={-1}
          className="flex items-center gap-2 rounded-sm text-sm font-medium text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4"
        >
          <Users className="size-4 text-muted-foreground" />
          企划成员
        </h2>
        <div className="flex items-center gap-2">
          {data && (
            <Badge
              variant="secondary"
              className="rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums"
            >
              {formatNumber(data.total)} 人
            </Badge>
          )}
          {canAdminister && onManageMaintainers && (
            <Button
              variant="outline"
              size="xs"
              className="rounded-full"
              onClick={onManageMaintainers}
            >
              管理维护者
            </Button>
          )}
        </div>
      </div>
      {membersQuery.isError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-3 border-t border-border pt-3 text-xs"
        >
          <span>{membersQuery.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void membersQuery.refetch()}
          >
            重试
          </Button>
        </div>
      )}
      {membersQuery.isLoading ? (
        <div
          role="status"
          aria-label="加载中..."
          className="mt-3 divide-y divide-border/70 border-t border-border/70"
        >
          <span className="sr-only">加载中...</span>
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center justify-between gap-2.5 py-2.5">
              <span className="flex items-center gap-2.5">
                <span className="size-8 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
                <span className="space-y-1.5">
                  <span className="block h-3.5 w-16 animate-pulse rounded bg-muted motion-reduce:animate-none" />
                  <span className="block h-3 w-20 animate-pulse rounded bg-muted motion-reduce:animate-none" />
                </span>
              </span>
              <span className="h-3.5 w-10 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : data && data.total === 0 ? (
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          暂无企划成员
        </p>
      ) : data ? (
        <>
          <ul
            className="mt-3 divide-y divide-border/70 border-t border-border/70"
            aria-label="当前企划成员"
          >
            {data.list.map((member) => (
              <li
                key={member.userId}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 py-2.5"
              >
                {member.avatarUrl ? (
                  <RemoteImage
                    src={member.avatarUrl}
                    alt=""
                    className="row-span-2 size-8 shrink-0 rounded-full ring-1 ring-border/70"
                    fallback={firstGraphemes(member.nickname, 1, "?")}
                  />
                ) : (
                  <span
                    aria-hidden
                    className="row-span-2 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-1 ring-border/70"
                  >
                    {firstGraphemes(member.nickname, 1, "?")}
                  </span>
                )}
                <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-1.5">
                  <span className="min-w-0 truncate text-sm font-medium" title={member.nickname}>
                    {member.nickname}
                  </span>
                  {(member.isLeader ?? member.isCreator) ? (
                    <Badge
                      variant="outline"
                      className="h-4 shrink-0 rounded-full px-1.5 text-[11px] font-normal"
                    >
                      负责人
                    </Badge>
                  ) : member.isMaintainer ? (
                    <Badge
                      variant="secondary"
                      className="h-4 shrink-0 rounded-full px-1.5 text-[11px] font-normal"
                    >
                      维护者
                    </Badge>
                  ) : null}
                </div>
                <dl className="col-start-3 row-span-2 row-start-1 shrink-0 text-right text-xs text-muted-foreground">
                  <dt className="inline">完成</dt>
                  <dd
                    className={`ml-1.5 inline text-sm font-medium tabular-nums ${
                      member.lastSubmittedAt && member.completedCount != null
                        ? "text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    {member.lastSubmittedAt && member.completedCount != null
                      ? formatNumber(member.completedCount)
                      : "-"}
                  </dd>
                </dl>
                <dl className="col-start-2 row-start-2 min-w-0 text-xs text-muted-foreground">
                  <dt className="sr-only">最近提交</dt>
                  <dd className="truncate tabular-nums">
                    {member.lastSubmittedAt ? formatDate(member.lastSubmittedAt) : "-"}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <PaginationBar
              compact
              page={pageNum}
              pageSize={PROJECT_MEMBERS_PAGE_SIZE}
              total={data.total}
              disabled={membersQuery.isFetching}
              onPageChange={setPageNum}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}

export default function ProjectMembers({
  projectId,
  canAdminister,
  onManageMaintainers,
}: ProjectMembersProps): ReactElement {
  const session = useSessionSnapshot();
  return (
    <MemberList
      key={`${session.userId}:${session.orgId}:${projectId}`}
      projectId={projectId}
      canAdminister={canAdminister}
      onManageMaintainers={onManageMaintainers}
    />
  );
}
