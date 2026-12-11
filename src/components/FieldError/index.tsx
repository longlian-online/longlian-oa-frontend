import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

interface FieldErrorProps {
  id?: string;
  message?: string | null;
  className?: string;
}

/** 固定预留单行高度的表单校验错误位，避免出错时把下方输入与提交按钮挤动。 */
export default function FieldError({ id, message, className }: FieldErrorProps): ReactElement {
  return (
    <p
      id={id}
      role={message ? "alert" : undefined}
      aria-live="polite"
      className={cn("min-h-4 text-xs leading-4 text-destructive", className)}
    >
      {message ?? ""}
    </p>
  );
}
