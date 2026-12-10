import { useState, type ReactElement } from "react";
import { Workflow } from "lucide-react";

import RemoteImage from "@/components/RemoteImage";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { firstGraphemes } from "@/lib/format";
import { projectWorkflowPresetQuery } from "@/queries/planning";

import ProjectWorkflowPresetDialog from "./ProjectWorkflowPresetDialog";

interface ProjectWorkflowPresetProps {
  projectId: string;
}

function PresetCard({ projectId }: ProjectWorkflowPresetProps): ReactElement {
  const [dialogOpen, setDialogOpen] = useState(false);
  const presetQuery = useApiQuery(projectWorkflowPresetQuery(projectId));
  const data = presetQuery.data;
  const isEmpty = data != null && !data.defaultTaskTemplateName && data.assignees.length === 0;

  return (
    <section
      id="project-workflow-preset"
      aria-labelledby="project-workflow-preset-title"
      className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="project-workflow-preset-title"
          tabIndex={-1}
          className="flex items-center gap-2 rounded-sm text-sm font-medium text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4"
        >
          <Workflow className="size-4 text-muted-foreground" />
          默认分工
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={presetQuery.isLoading || !data}
          onClick={() => setDialogOpen(true)}
        >
          设置
        </Button>
      </div>

      {presetQuery.isError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-3 border-t border-border pt-3 text-xs"
        >
          <span>{presetQuery.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void presetQuery.refetch()}
          >
            重试
          </Button>
        </div>
      )}

      {presetQuery.isLoading ? (
        <div
          role="status"
          aria-label="加载中..."
          className="mt-3 divide-y divide-border/70 border-t border-border/70 pt-3"
        >
          <span className="sr-only">加载中...</span>
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center justify-between gap-3 py-2">
              <span className="h-4 w-16 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <span className="flex items-center gap-2">
                <span className="size-6 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
                <span className="h-3.5 w-12 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              </span>
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">暂未设置</p>
      ) : data ? (
        <div className="mt-3 border-t border-border/70 pt-3">
          {data.defaultTaskTemplateName && (
            <div
              className={`flex items-center justify-between gap-3 text-xs ${
                data.assignees.length > 0 ? "border-b border-border/70 pb-2.5" : ""
              }`}
            >
              <span className="shrink-0 text-muted-foreground">默认流程</span>
              <Badge
                variant="secondary"
                className="max-w-48 min-w-0 rounded-full px-2.5 py-0.5 text-xs font-medium"
                title={data.defaultTaskTemplateName}
              >
                <span className="min-w-0 truncate">{data.defaultTaskTemplateName}</span>
              </Badge>
            </div>
          )}

          {data.assignees.length > 0 && (
            <ul className="divide-y divide-border/70" aria-label="固定组员分工">
              {data.assignees.map((item) => (
                <li
                  key={item.baseTaskId}
                  className="flex min-w-0 items-center justify-between gap-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                    <WorkflowTaskIcon
                      taskName={item.baseTaskName}
                      iconName={item.baseTaskIcon ?? undefined}
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate" title={item.baseTaskName}>
                      {item.baseTaskName}
                    </span>
                  </span>
                  <span className="flex min-w-0 shrink-0 items-center gap-2">
                    {item.avatarUrl ? (
                      <RemoteImage
                        src={item.avatarUrl}
                        alt=""
                        className="size-6 shrink-0 rounded-full ring-1 ring-border/70"
                        fallback={firstGraphemes(item.nickname, 1, "?")}
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-1 ring-border/70"
                      >
                        {firstGraphemes(item.nickname, 1, "?")}
                      </span>
                    )}
                    <span
                      className="max-w-28 truncate text-sm font-medium text-foreground"
                      title={item.nickname}
                    >
                      {item.nickname}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {dialogOpen && data && (
        <ProjectWorkflowPresetDialog
          projectId={projectId}
          preset={data}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </section>
  );
}

export default function ProjectWorkflowPreset({
  projectId,
}: ProjectWorkflowPresetProps): ReactElement {
  const session = useSessionSnapshot();
  return (
    <PresetCard key={`${session.userId}:${session.orgId}:${projectId}`} projectId={projectId} />
  );
}
