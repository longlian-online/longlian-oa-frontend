import type { ReactElement } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

interface StableButtonLabelProps {
  /** 当前展示的文案。 */
  active: string;
  /** 参与撑起稳定宽度的候选文案（省略时仅以 active 撑宽，常用于纯 loading 覆盖场景）。 */
  labels?: readonly string[];
  /** 加载中时保持文案占宽不可见，并在同格居中叠加旋转图标，避免按钮宽度跳动。 */
  loading?: boolean;
  className?: string;
}

function widestLabel(active: string, labels?: readonly string[]): string | undefined {
  if (!labels || labels.length === 0) return undefined;
  let longest = active;
  for (const label of labels) {
    if (label.length > longest.length) longest = label;
  }
  return longest === active ? undefined : longest;
}

export default function StableButtonLabel({
  active,
  labels,
  loading = false,
  className,
}: StableButtonLabelProps): ReactElement {
  const reserved = widestLabel(active, labels);
  return (
    <span
      data-reserve={reserved}
      className={cn(
        "inline-grid items-center justify-items-center",
        reserved &&
          "after:invisible after:col-start-1 after:row-start-1 after:h-0 after:select-none after:overflow-hidden after:whitespace-nowrap after:content-[attr(data-reserve)]",
        className,
      )}
    >
      <span
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center justify-center whitespace-nowrap",
          loading && "invisible",
        )}
      >
        {active}
      </span>
      {loading && (
        <Loader2 aria-hidden="true" className="col-start-1 row-start-1 size-4 animate-spin" />
      )}
    </span>
  );
}
