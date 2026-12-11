import { ShieldAlert } from "lucide-react";
import { Link } from "react-router";

import { buttonVariants } from "@/components/ui/button";

interface ForbiddenStateProps {
  message?: string;
  backTo?: string;
  backLabel?: string;
}

export default function ForbiddenState({
  message = "您没有权限访问此页面",
  backTo,
  backLabel = "返回",
}: ForbiddenStateProps) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ShieldAlert className="size-6" />
      </div>
      <p className="text-muted-foreground text-sm">{message}</p>
      {backTo && (
        <Link to={backTo} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {backLabel}
        </Link>
      )}
    </div>
  );
}
