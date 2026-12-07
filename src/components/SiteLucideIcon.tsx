import { memo, useEffect, useState, type ReactElement } from "react";
import {
  Bookmark,
  BookOpen,
  Code,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Globe,
  HardDrive,
  Image,
  Languages,
  Library,
  Link2,
  MessageSquare,
  Music,
  PenTool,
  Radio,
  Send,
  Sparkles,
  Terminal,
  Tv,
  Video,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { loadLucideIconCatalog } from "@/lib/lucideIconCatalog";

const COMMON_SITE_ICONS: Record<string, LucideIcon> = {
  Bookmark,
  BookOpen,
  Code,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Globe,
  HardDrive,
  Image,
  Languages,
  Library,
  Link2,
  MessageSquare,
  Music,
  PenTool,
  Radio,
  Send,
  Sparkles,
  Terminal,
  Tv,
  Video,
  Wrench,
};

const VALID_ICON_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

let loadedCatalog: Record<string, LucideIcon> | null = null;
let catalogPromise: Promise<Record<string, LucideIcon>> | null = null;

function lookupSyncSiteIcon(iconName?: string | null): LucideIcon | undefined {
  const normalized = iconName?.trim();
  if (!normalized || !VALID_ICON_NAME_PATTERN.test(normalized)) return undefined;
  if (Object.hasOwn(COMMON_SITE_ICONS, normalized)) {
    return COMMON_SITE_ICONS[normalized];
  }
  if (loadedCatalog && Object.hasOwn(loadedCatalog, normalized)) {
    return loadedCatalog[normalized];
  }
  return undefined;
}

interface SiteLucideIconProps {
  iconName?: string | null;
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

const SiteLucideIcon = memo(function SiteLucideIcon({
  iconName,
  className,
  "aria-hidden": ariaHidden,
}: SiteLucideIconProps): ReactElement {
  const normalized = iconName?.trim() ?? "";
  const syncIcon = lookupSyncSiteIcon(normalized);
  const [resolved, setResolved] = useState<{ key: string; icon: LucideIcon } | null>(null);

  useEffect(() => {
    if (!normalized || !VALID_ICON_NAME_PATTERN.test(normalized)) return;
    if (lookupSyncSiteIcon(normalized)) return;
    let cancelled = false;
    catalogPromise ??= loadLucideIconCatalog().then((catalog) => {
      loadedCatalog = catalog;
      return catalog;
    });
    void catalogPromise.then((catalog) => {
      if (cancelled) return;
      const found = Object.hasOwn(catalog, normalized) ? catalog[normalized] : undefined;
      setResolved({ key: normalized, icon: found ?? Globe });
    });
    return () => {
      cancelled = true;
    };
  }, [normalized]);

  const Icon = syncIcon ?? (resolved?.key === normalized ? resolved.icon : Globe);
  return <Icon className={className} aria-hidden={ariaHidden} />;
});

export default SiteLucideIcon;
