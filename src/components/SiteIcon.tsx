import { memo, type ReactElement } from "react";

import RemoteImage from "@/components/RemoteImage";
import SiteLucideIcon from "@/components/SiteLucideIcon";
import { cn } from "@/lib/utils";

interface SiteIconProps {
  iconName?: string | null;
  iconUrl?: string | null;
  alt?: string;
  variant?: "card" | "admin";
  className?: string;
  iconClassName?: string;
}

const VARIANT_CONTAINER_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  card: "size-11 rounded-full border border-border/80 bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:bg-secondary dark:shadow-none",
  admin: "size-9 rounded-full border border-border/70 bg-muted text-foreground",
};

const VARIANT_CUSTOM_CONTAINER_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  card: "size-11 rounded-full border border-border/75 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:border-border/80 dark:bg-zinc-100 dark:shadow-none",
  admin:
    "size-9 rounded-full border border-border/75 bg-white dark:border-border/80 dark:bg-zinc-100",
};

const VARIANT_ICON_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  card: "size-5",
  admin: "size-4",
};

const SiteIcon = memo(function SiteIcon({
  iconName,
  iconUrl,
  alt = "",
  variant = "card",
  className,
  iconClassName,
}: SiteIconProps): ReactElement {
  const normalizedUrl = iconUrl?.trim();
  const resolvedIconClass = cn(VARIANT_ICON_CLASSES[variant], iconClassName);

  if (normalizedUrl) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden",
          VARIANT_CUSTOM_CONTAINER_CLASSES[variant],
          className,
        )}
      >
        <RemoteImage
          src={normalizedUrl}
          alt={alt}
          fit="cover"
          className="size-full rounded-full bg-transparent"
          imgClassName="size-full rounded-full"
          fallback={
            <SiteLucideIcon
              iconName={iconName}
              aria-hidden="true"
              className={cn(resolvedIconClass, "text-zinc-700")}
            />
          }
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center",
        VARIANT_CONTAINER_CLASSES[variant],
        className,
      )}
    >
      <SiteLucideIcon iconName={iconName} aria-hidden="true" className={resolvedIconClass} />
    </div>
  );
});

export default SiteIcon;
