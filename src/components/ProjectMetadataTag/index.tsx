import { Badge } from "@/components/ui/badge";
import { normalizeProjectMetadataTagColor } from "@/lib/projectMetadata";
import { cn } from "@/lib/utils";
import type {
  ProjectMetadataTag as ProjectMetadataTagData,
  ProjectMetadataTagColor,
} from "@/lib/projectMetadata";

interface ProjectMetadataTagProps {
  tag: ProjectMetadataTagData;
  compact?: boolean;
}

export const PROJECT_METADATA_TAG_COLOR_LABELS: Record<ProjectMetadataTagColor, string> = {
  blue: "蓝色",
  green: "绿色",
  amber: "琥珀色",
  rose: "玫瑰色",
  violet: "紫色",
};

const TAG_COLOR_CLASSES: Record<ProjectMetadataTagColor, string> = {
  blue: "border-blue-500/20 bg-blue-500/8 text-blue-900 dark:border-blue-400/25 dark:bg-blue-400/12 dark:text-blue-100",
  green:
    "border-green-500/20 bg-green-500/8 text-green-900 dark:border-green-400/25 dark:bg-green-400/12 dark:text-green-100",
  amber:
    "border-amber-500/25 bg-amber-500/10 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-100",
  rose: "border-rose-500/20 bg-rose-500/8 text-rose-900 dark:border-rose-400/25 dark:bg-rose-400/12 dark:text-rose-100",
  violet:
    "border-violet-500/20 bg-violet-500/8 text-violet-900 dark:border-violet-400/25 dark:bg-violet-400/12 dark:text-violet-100",
};

const TAG_KEY_COLOR_CLASSES: Record<ProjectMetadataTagColor, string> = {
  blue: "bg-blue-500/12 dark:bg-blue-400/18",
  green: "bg-green-500/12 dark:bg-green-400/18",
  amber: "bg-amber-500/14 dark:bg-amber-400/18",
  rose: "bg-rose-500/12 dark:bg-rose-400/18",
  violet: "bg-violet-500/12 dark:bg-violet-400/18",
};

export default function ProjectMetadataTag({ tag, compact = false }: ProjectMetadataTagProps) {
  const color = normalizeProjectMetadataTagColor(tag.color);
  const hasValue = tag.value.trim().length > 0;

  return (
    <Badge
      variant="outline"
      title={hasValue ? `${tag.key}: ${tag.value}` : tag.key}
      className={cn(
        "h-auto min-w-0 max-w-full items-stretch justify-start gap-0 overflow-hidden p-0 leading-5",
        compact ? "shrink-0 text-[11px]" : "whitespace-normal",
        color ? TAG_COLOR_CLASSES[color] : "border-border/80 bg-secondary/70 text-foreground",
      )}
    >
      <span
        className={cn(
          "min-w-0 font-medium",
          compact ? "max-w-full truncate px-1.5 py-0" : "px-2 py-0.5 [overflow-wrap:anywhere]",
          hasValue && (color ? TAG_KEY_COLOR_CLASSES[color] : "bg-foreground/8"),
        )}
      >
        {tag.key}
      </span>
      {hasValue && (
        <span
          className={cn(
            "min-w-0 font-normal",
            compact ? "max-w-full truncate px-1.5 py-0" : "px-2 py-0.5 [overflow-wrap:anywhere]",
          )}
        >
          {tag.value}
        </span>
      )}
    </Badge>
  );
}
