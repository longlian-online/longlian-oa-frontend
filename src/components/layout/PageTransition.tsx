import { useLocation } from "react-router";

import { cn } from "@/lib/utils";

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export default function PageTransition({ children, className }: PageTransitionProps) {
  const location = useLocation();

  return (
    <div
      key={location.pathname}
      className={cn("flex min-h-0 flex-1 flex-col motion-page-enter", className)}
    >
      {children}
    </div>
  );
}
