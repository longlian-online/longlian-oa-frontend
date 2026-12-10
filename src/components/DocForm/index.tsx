import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface DocFieldRowProps {
  label: ReactNode;
  labelId?: string;
  htmlFor?: string;
  icon?: ReactNode;
  required?: boolean;
  invalid?: boolean;
  compact?: boolean;
  align?: "center" | "start";
  className?: string;
  children: ReactNode;
}

/**
 * 文档流属性行：左侧图标与字段名，右侧下划线控件；悬停/聚焦时整行呈现轻柔底色。
 * 需置于 `@container` 容器内以按容器宽度自动切换上下/左右排版。
 */
export function DocFieldRow({
  label,
  labelId,
  htmlFor,
  icon,
  required = false,
  invalid = false,
  compact = false,
  align = "center",
  className,
  children,
}: DocFieldRowProps): ReactElement {
  const rowLayout = compact
    ? align === "start"
      ? "@min-[22rem]:flex-row @min-[22rem]:items-start @min-[22rem]:gap-3"
      : "@min-[22rem]:flex-row @min-[22rem]:items-center @min-[22rem]:gap-3"
    : align === "start"
      ? "@min-[28rem]:flex-row @min-[28rem]:items-start @min-[28rem]:gap-3"
      : "@min-[28rem]:flex-row @min-[28rem]:items-center @min-[28rem]:gap-3";

  const labelLayout = compact
    ? cn("@min-[22rem]:w-24", align === "start" && "@min-[22rem]:pt-2")
    : cn("@min-[28rem]:w-32", align === "start" && "@min-[28rem]:pt-2");

  const labelClassName = cn(
    "flex shrink-0 items-center gap-2 text-sm transition-colors",
    invalid ? "text-destructive" : "text-muted-foreground group-focus-within:text-foreground",
    labelLayout,
  );

  const labelTitle = typeof label === "string" ? label : undefined;

  const labelContent = (
    <>
      {icon ? (
        <span aria-hidden="true" className="flex shrink-0 items-center text-muted-foreground/80">
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 items-center">
        <span className="truncate" title={labelTitle}>
          {label}
        </span>
        {required ? <span className="ml-0.5 shrink-0 text-destructive">*</span> : null}
      </span>
    </>
  );

  return (
    <div
      className={cn(
        "group flex min-w-0 flex-col rounded-xl px-2.5 py-1.5 transition-colors",
        rowLayout,
        invalid
          ? "bg-destructive/8 focus-within:bg-destructive/10"
          : "hover:bg-muted/40 focus-within:bg-muted/50",
        className,
      )}
    >
      <label id={labelId} htmlFor={htmlFor} className={labelClassName}>
        {labelContent}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

interface DocTitleFieldProps {
  label: ReactNode;
  htmlFor?: string;
  required?: boolean;
  invalid?: boolean;
  className?: string;
  children: ReactNode;
}

/** 文档流主标题输入区：上方轻标签 + 下方大字号底线输入。 */
export function DocTitleField({
  label,
  htmlFor,
  required = false,
  invalid = false,
  className,
  children,
}: DocTitleFieldProps): ReactElement {
  return (
    <div className={cn("space-y-1", className)}>
      <label
        htmlFor={htmlFor}
        className={cn(
          "block text-xs font-medium transition-colors",
          invalid ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </label>
      {children}
    </div>
  );
}
