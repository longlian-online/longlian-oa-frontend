import { ArrowRight } from "lucide-react";

import RemoteImage from "@/components/RemoteImage";
import { Button } from "@/components/ui/button";
import { firstGraphemes } from "@/lib/format";
import { projectThumbnailSrc } from "@/lib/projectThumbnail";
import type { WorkshopProjectInfoVO } from "@/types/workshop";

interface WorkshopProjectCardProps {
  project: WorkshopProjectInfoVO;
  onOpenProject: (project: WorkshopProjectInfoVO) => void;
}

function formatTime(value?: string): string {
  if (!value) return "暂无提交";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function WorkshopProjectCard({ project, onOpenProject }: WorkshopProjectCardProps) {
  const imageUrl = projectThumbnailSrc(project.thumbnailUrl, project.coverUrl);
  const initial = firstGraphemes(project.title, 1, "?");
  return (
    <article className="motion-card-lift group flex min-w-0 items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/18 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/22">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-inset after:ring-foreground/8">
        {imageUrl ? (
          <RemoteImage
            src={imageUrl}
            alt={project.title}
            className="size-full transition-transform duration-300 ease-smooth motion-safe:group-hover:scale-[1.045]"
            fallback={
              <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-lg font-semibold text-muted-foreground/80">
                {initial}
              </div>
            }
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-lg font-semibold text-muted-foreground/80">
            {initial}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
        <div className="min-w-0">
          <h3
            title={project.title}
            className="truncate text-[15px] font-semibold leading-snug text-foreground"
          >
            {project.title}
          </h3>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            最近提交：{formatTime(project.lastSubmitterAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="group/btn h-7 gap-1 rounded-full border-border/80 px-3 text-xs"
            onClick={() => onOpenProject(project)}
          >
            查看企划
            <ArrowRight className="size-3 transition-transform duration-150 motion-safe:group-hover/btn:translate-x-0.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}
