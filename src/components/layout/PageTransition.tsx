import { useLocation } from "react-router";

import { cn } from "@/lib/utils";

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export default function PageTransition({ children, className }: PageTransitionProps) {
  const location = useLocation();

  // 按路径重挂载以重置页面内的未提交草稿；导航高频，不做入场动画。
  return (
    <div key={location.pathname} className={cn("flex min-h-0 flex-1 flex-col", className)}>
      {children}
    </div>
  );
}
