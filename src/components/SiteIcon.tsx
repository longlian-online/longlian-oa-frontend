import { memo, type ReactElement } from "react";

import RemoteImage from "@/components/RemoteImage";
import SiteLucideIcon from "@/components/SiteLucideIcon";
import { cn } from "@/lib/utils";

interface SiteIconProps {
  iconName?: string | null;
  iconUrl?: string | null;
  alt?: string;
  variant?: "resident" | "ledger" | "admin";
  className?: string;
  iconClassName?: string;
}

const VARIANT_CONTAINER_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  resident:
    "size-11 rounded-full border border-accent-soft-border bg-accent-soft text-accent-soft-foreground",
  ledger: "size-11 rounded-full border border-border/70 bg-muted text-foreground",
  admin: "size-9 rounded-full border border-border/70 bg-muted text-foreground",
};

const VARIANT_CUSTOM_CONTAINER_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  resident:
    "size-11 rounded-full border border-border/75 bg-white dark:border-border/80 dark:bg-zinc-100",
  ledger:
    "size-11 rounded-full border border-border/75 bg-white dark:border-border/80 dark:bg-zinc-100",
  admin:
    "size-9 rounded-full border border-border/75 bg-white dark:border-border/80 dark:bg-zinc-100",
};

const VARIANT_ICON_CLASSES: Record<NonNullable<SiteIconProps["variant"]>, string> = {
  resident: "size-5",
  ledger: "size-5",
  admin: "size-4",
};

const SiteIcon = memo(function SiteIcon({
  iconName,
  iconUrl,
  alt = "",
  variant = "ledger",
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
