import type { ReactElement } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";

import EmptyState from "@/components/EmptyState";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { OrgOverviewBaseTaskVO } from "@/types/organizationAdmin";

interface OverviewBaseTaskTableProps {
  items: OrgOverviewBaseTaskVO[];
  loading: boolean;
  onlyBottleneck: boolean;
  selectedBaseTaskId: string;
  onToggleOnlyBottleneck: (checked: boolean) => void;
  onSelectBaseTask: (baseTaskId: string) => void;
}

export default function OverviewBaseTaskTable({
  items,
  loading,
  onlyBottleneck,
  selectedBaseTaskId,
  onToggleOnlyBottleneck,
  onSelectBaseTask,
}: OverviewBaseTaskTableProps): ReactElement {
  const visibleItems = onlyBottleneck
    ? items.filter((item) => item.unclaimedCount > 0 || item.singleContributor)
    : items;

  const maxMedianDays = visibleItems.reduce(
    (max, item) => Math.max(max, item.medianDurationDays ?? 0),
    0,
  );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground">各环节情况</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
            {visibleItems.length}
          </span>
          {selectedBaseTaskId && (
            <span className="text-xs text-muted-foreground">
              点击行可切换下方成员列表的环节筛选
            </span>
          )}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
          <Switch
            checked={onlyBottleneck}
            onCheckedChange={onToggleOnlyBottleneck}
            aria-label="只看待接或单人"
          />
          <span>只看待接或单人</span>
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        {loading && items.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">正在加载环节数据...</div>
        ) : visibleItems.length === 0 ? (
          <EmptyState
            title={onlyBottleneck ? "当前没有待接取或单人环节" : "暂无启用中的任务定义"}
            description={
              onlyBottleneck
                ? "关闭筛选开关可查看全部环节情况。"
                : "在任务管理中启用任务定义后，这里会自动统计各环节数据。"
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[180px]">环节</TableHead>
                <TableHead>待接与进行中</TableHead>
                <TableHead>参与成员</TableHead>
                <TableHead className="text-right">本期完成</TableHead>
                <TableHead className="w-[170px]">常见用时</TableHead>
                <TableHead className="text-right">一次完成</TableHead>
                <TableHead className="w-[104px] text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleItems.map((row) => {
                const isSelected = selectedBaseTaskId === row.baseTaskId;
                const barRatio =
                  row.medianDurationDays != null && maxMedianDays > 0
                    ? Math.max(0.08, row.medianDurationDays / maxMedianDays)
                    : 0;
                return (
                  <TableRow
                    key={row.baseTaskId}
                    onClick={() => onSelectBaseTask(isSelected ? "" : row.baseTaskId)}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isSelected ? "bg-accent-soft/70 hover:bg-accent-soft" : "hover:bg-muted/40",
                    )}
                  >
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-muted-foreground">
                          <WorkflowTaskIcon
                            taskName={row.name}
                            iconName={row.icon ?? undefined}
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="truncate font-medium text-foreground">{row.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        {row.unclaimedCount > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-status-warning/40 bg-status-warning-soft text-status-warning"
                          >
                            待接取 {row.unclaimedCount}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">暂无待接</span>
                        )}
                        <span aria-hidden="true" className="h-3 w-px bg-border" />
                        <span className="text-muted-foreground">进行中 {row.inProgressCount}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="text-foreground">{row.activeMemberCount} 人参与</span>
                        <span aria-hidden="true" className="h-3 w-px bg-border" />
                        <span className="text-muted-foreground">
                          {row.holdingMemberCount} 人接取中
                        </span>
                        {row.singleContributor && (
                          <Badge
                            variant="outline"
                            className="border-status-warning/40 bg-status-warning-soft text-status-warning"
                          >
                            仅 1 人
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium text-foreground tabular-nums">
                      {row.completedCount}
                    </TableCell>
                    <TableCell>
                      {row.medianDurationDays == null ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <span className="w-12 shrink-0 text-xs text-foreground tabular-nums">
                            {row.medianDurationDays.toFixed(1)} 天
                          </span>
                          <svg
                            viewBox="0 0 80 6"
                            aria-hidden="true"
                            className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full"
                          >
                            <rect x={0} y={0} width={80} height={6} rx={3} className="fill-muted" />
                            <rect
                              x={0}
                              y={0}
                              width={Math.round(barRatio * 80)}
                              height={6}
                              rx={3}
                              className="fill-primary/70"
                            />
                          </svg>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {row.firstPassRate == null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className="font-medium text-foreground">{row.firstPassRate}%</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                      <Link
                        to={`/dashboard/task-plaza?taskType=${encodeURIComponent(row.name)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <span>任务大厅</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}
