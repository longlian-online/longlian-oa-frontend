import { useState, type ReactElement } from "react";

import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OverviewChartMode } from "@/pages/dashboard/org-admin/overviewView";
import type { OrgOverviewTrendPointVO } from "@/types/organizationAdmin";

interface OverviewTrendChartProps {
  trend: OrgOverviewTrendPointVO[];
  chartMode: OverviewChartMode;
  onChartModeChange: (mode: OverviewChartMode) => void;
}

const CHART_WIDTH = 880;
const CHART_HEIGHT = 184;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;
const PAD_LEFT = 48;
const PAD_RIGHT = 12;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;

const compactTickFormatter = new Intl.NumberFormat("zh-CN", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const avgFormatter = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function computeNiceMax(rawMax: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 4) return 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  if (normalized <= 1.2) return Math.ceil(1.2 * magnitude);
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

export default function OverviewTrendChart({
  trend,
  chartMode,
  onChartModeChange,
}: OverviewTrendChartProps): ReactElement {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const taskTotal = trend.reduce((sum, point) => sum + point.completedTaskCount, 0);
  const avgTasksPerBucket = trend.length > 0 ? taskTotal / trend.length : 0;

  const maxRawValue = trend.reduce((max, point) => {
    if (chartMode === "tasks") {
      return Math.max(max, point.completedTaskCount);
    }
    return Math.max(max, point.createdItemCount, point.completedItemCount);
  }, 0);
  const niceMax = computeNiceMax(maxRawValue);
  const yTicks =
    niceMax === 4
      ? [0, 1, 2, 3, 4]
      : [0, Math.round(niceMax / 3), Math.round((niceMax * 2) / 3), niceMax];

  const slotWidth = trend.length > 0 ? PLOT_WIDTH / trend.length : PLOT_WIDTH;
  const labelStep = Math.max(1, Math.ceil((trend.length * 52) / PLOT_WIDTH));
  const avgY =
    niceMax > 0
      ? PAD_TOP + PLOT_HEIGHT - (avgTasksPerBucket / niceMax) * PLOT_HEIGHT
      : PAD_TOP + PLOT_HEIGHT;

  const hoveredPoint = hoveredIndex !== null ? trend[hoveredIndex] : null;
  const isAllEmpty =
    trend.length === 0 ||
    (chartMode === "tasks"
      ? taskTotal === 0
      : trend.every((p) => p.createdItemCount === 0 && p.completedItemCount === 0));

  return (
    <section className="rounded-xl border border-border/80 bg-card px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="趋势图表切换"
          className="inline-flex h-8 items-center rounded-full border border-border/80 bg-muted/50 p-0.5"
        >
          <button
            type="button"
            aria-pressed={chartMode === "tasks"}
            onClick={() => onChartModeChange("tasks")}
            className={cn(
              "h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors",
              chartMode === "tasks"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            提交走势
          </button>
          <button
            type="button"
            aria-pressed={chartMode === "items"}
            onClick={() => onChartModeChange("items")}
            className={cn(
              "h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors",
              chartMode === "items"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            新开与完成
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground tabular-nums">
          {chartMode === "tasks" ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-primary" aria-hidden="true" />
                完成任务
              </span>
              {trend.length > 0 && taskTotal > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-3.5 border-t border-dashed border-muted-foreground"
                    aria-hidden="true"
                  />
                  均值 {avgFormatter.format(avgTasksPerBucket)}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-muted-foreground/45" aria-hidden="true" />
                新开项目
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-primary" aria-hidden="true" />
                标记完成
              </span>
            </>
          )}
        </div>
      </div>

      <div className="relative">
        {isAllEmpty ? (
          <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">
            当前时间范围内暂无记录
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-label={chartMode === "tasks" ? "完成任务走势图" : "项目新开与完成走势图"}
            className="h-44 w-full overflow-visible select-none"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {yTicks.map((tick, idx) => {
              const y = PAD_TOP + PLOT_HEIGHT - (tick / niceMax) * PLOT_HEIGHT;
              return (
                <g key={`${tick}-${idx}`}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={y}
                    className="stroke-border/70"
                    strokeWidth={1}
                  />
                  <text
                    x={40}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-muted-foreground text-[11px] tabular-nums"
                  >
                    {compactTickFormatter.format(tick)}
                  </text>
                </g>
              );
            })}

            {chartMode === "tasks" && taskTotal > 0 && (
              <line
                x1={PAD_LEFT}
                y1={avgY}
                x2={CHART_WIDTH - PAD_RIGHT}
                y2={avgY}
                className="stroke-muted-foreground/60"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            )}

            {trend.map((point, index) => {
              const slotX = PAD_LEFT + index * slotWidth;
              const centerX = slotX + slotWidth / 2;
              const isHovered = hoveredIndex === index;
              const showLabel =
                index === trend.length - 1 ||
                (index % labelStep === 0 &&
                  trend.length - 1 - index >= Math.max(1, Math.ceil(labelStep * 0.7)));

              if (chartMode === "tasks") {
                const barWidth = Math.min(28, Math.max(2, slotWidth * 0.6));
                const barHeight =
                  point.completedTaskCount > 0
                    ? Math.max(3, (point.completedTaskCount / niceMax) * PLOT_HEIGHT)
                    : 0;
                const barY = PAD_TOP + PLOT_HEIGHT - barHeight;
                return (
                  <g
                    key={`${point.label}-${point.startDate}`}
                    onMouseEnter={() => setHoveredIndex(index)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={slotX}
                      y={PAD_TOP}
                      width={slotWidth}
                      height={PLOT_HEIGHT + PAD_BOTTOM}
                      className={cn(
                        "transition-colors",
                        isHovered ? "fill-muted/40" : "fill-transparent",
                      )}
                      rx={4}
                    />
                    {barHeight > 0 && (
                      <rect
                        x={centerX - barWidth / 2}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={Math.min(4, barWidth / 2)}
                        className={cn(
                          "transition-opacity",
                          isHovered ? "fill-primary opacity-100" : "fill-primary/85",
                        )}
                      />
                    )}
                    {showLabel && (
                      <text
                        x={centerX}
                        y={CHART_HEIGHT - 8}
                        textAnchor="middle"
                        className="fill-muted-foreground text-[11px] tabular-nums"
                      >
                        {point.label}
                      </text>
                    )}
                  </g>
                );
              }

              const pairBarWidth = Math.min(16, Math.max(2, (slotWidth - 4) / 2));
              const gap = Math.min(3, Math.max(1, slotWidth - pairBarWidth * 2));
              const createdH =
                point.createdItemCount > 0
                  ? Math.max(3, (point.createdItemCount / niceMax) * PLOT_HEIGHT)
                  : 0;
              const completedH =
                point.completedItemCount > 0
                  ? Math.max(3, (point.completedItemCount / niceMax) * PLOT_HEIGHT)
                  : 0;

              return (
                <g
                  key={`${point.label}-${point.startDate}`}
                  onMouseEnter={() => setHoveredIndex(index)}
                  className="cursor-pointer"
                >
                  <rect
                    x={slotX}
                    y={PAD_TOP}
                    width={slotWidth}
                    height={PLOT_HEIGHT + PAD_BOTTOM}
                    className={cn(
                      "transition-colors",
                      isHovered ? "fill-muted/40" : "fill-transparent",
                    )}
                    rx={4}
                  />
                  {createdH > 0 && (
                    <rect
                      x={centerX - pairBarWidth - gap / 2}
                      y={PAD_TOP + PLOT_HEIGHT - createdH}
                      width={pairBarWidth}
                      height={createdH}
                      rx={Math.min(3, pairBarWidth / 2)}
                      className="fill-muted-foreground/45"
                    />
                  )}
                  {completedH > 0 && (
                    <rect
                      x={centerX + gap / 2}
                      y={PAD_TOP + PLOT_HEIGHT - completedH}
                      width={pairBarWidth}
                      height={completedH}
                      rx={Math.min(3, pairBarWidth / 2)}
                      className={cn(
                        "transition-opacity",
                        isHovered ? "fill-primary opacity-100" : "fill-primary/85",
                      )}
                    />
                  )}
                  {showLabel && (
                    <text
                      x={centerX}
                      y={CHART_HEIGHT - 8}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[11px] tabular-nums"
                    >
                      {point.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}

        {hoveredPoint && (
          <div
            className={cn(
              "pointer-events-none absolute top-1 rounded-lg border border-border bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-sm tabular-nums",
              hoveredIndex !== null && hoveredIndex >= trend.length / 2 ? "left-14" : "right-2",
            )}
          >
            <div className="font-medium text-foreground">
              {hoveredPoint.label}
              {hoveredPoint.startDate !== hoveredPoint.endDate
                ? ` (${hoveredPoint.startDate} ~ ${hoveredPoint.endDate})`
                : ` (${hoveredPoint.startDate})`}
            </div>
            {chartMode === "tasks" ? (
              <div className="mt-0.5 text-muted-foreground">
                完成任务{" "}
                <span className="font-semibold text-foreground">
                  {formatNumber(hoveredPoint.completedTaskCount)}
                </span>{" "}
                项
              </div>
            ) : (
              <div className="mt-0.5 flex items-center gap-3 text-muted-foreground">
                <span>
                  新开{" "}
                  <span className="font-semibold text-foreground">
                    {formatNumber(hoveredPoint.createdItemCount)}
                  </span>
                </span>
                <span>
                  完成{" "}
                  <span className="font-semibold text-foreground">
                    {formatNumber(hoveredPoint.completedItemCount)}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
