import { useEffect, useState, type ReactElement } from "react";
import { Building2, FolderOpen, RotateCw } from "lucide-react";
import { Link, useLocation, useParams } from "react-router";

import OpenApiKeySettings from "@/components/settings/OpenApiKeySettings";
import OrganizationNotificationPreferences from "@/components/settings/OrganizationNotificationPreferences";
import { $tip } from "@/components/tip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { hasOrgFileManageAccess, organizationMemberRoleLabel } from "@/lib/organizationRole";
import {
  DirectoryAccessError,
  loadOrgDirectory,
  pickDownloadDirectory,
  saveOrgDirectory,
  type SavedDownloadDirectory,
} from "@/pages/dashboard/org-admin/downloadDirectory";
import { rememberDownloadDirectory } from "@/pages/dashboard/org-admin/downloadSession";
import { organizationsQuery } from "@/queries/session";

export default function OrganizationSettingsPage(): ReactElement {
  const { orgId } = useParams<{ orgId: string }>();
  const location = useLocation();
  const orgsQuery = useApiQuery(organizationsQuery);
  const currentOrgId = useSessionSnapshot().orgId;
  const memberOrgs = orgsQuery.data ?? [];
  const organization = orgId ? memberOrgs.find((org) => org.id === orgId) : undefined;
  const isManager = hasOrgFileManageAccess(organization?.role, organization?.permissions);
  const [directory, setDirectory] = useState<SavedDownloadDirectory | null>(null);
  const [pickingDirectory, setPickingDirectory] = useState(false);

  useEffect(() => {
    if (!organization || !isManager) {
      setDirectory(null);
      return;
    }
    let cancelled = false;
    void loadOrgDirectory(organization.id).then((saved) => {
      if (!cancelled) setDirectory(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [organization, isManager]);

  useEffect(() => {
    if (location.hash === "#notifications") {
      document
        .getElementById("notifications")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash, orgId]);

  async function chooseDirectory(): Promise<void> {
    if (!organization || pickingDirectory) return;
    setPickingDirectory(true);
    try {
      const handle = await pickDownloadDirectory();
      const saved = await saveOrgDirectory(organization.id, handle);
      setDirectory(saved);
      if (organization.id === currentOrgId) rememberDownloadDirectory(saved);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (error instanceof DirectoryAccessError) $tip(error.message, "error");
      else $tip("无法选择存放位置", "error");
    } finally {
      setPickingDirectory(false);
    }
  }

  if (orgsQuery.isError) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <p className="text-sm text-muted-foreground">组织列表加载失败</p>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          disabled={orgsQuery.isFetching}
          onClick={() => void orgsQuery.refetch()}
        >
          <RotateCw aria-hidden="true" />
          重试
        </Button>
      </div>
    );
  }

  if (orgsQuery.isLoading && orgsQuery.data === undefined) {
    return <p className="text-sm text-muted-foreground">正在加载组织设置</p>;
  }

  if (!organization) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <p className="text-sm text-muted-foreground">未找到该组织或你已不在该组织中</p>
        <Link
          to="/dashboard/settings/account"
          className="w-fit text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          返回账号与安全
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Avatar className="size-9 shrink-0 ring-1 ring-border">
          <AvatarImage src={organization.avatarUrl} alt="" />
          <AvatarFallback>
            <Building2 aria-hidden="true" className="size-4" />
          </AvatarFallback>
        </Avatar>
        <h1
          className="truncate text-xl font-semibold tracking-tight text-foreground"
          title={organization.name}
        >
          {organization.name}
        </h1>
        <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs text-muted-foreground">
          {organizationMemberRoleLabel(organization.role)}
        </span>
      </div>

      <section
        id="notifications"
        className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
      >
        <h2 className="text-base font-medium text-foreground">邮件通知</h2>
        <OrganizationNotificationPreferences orgId={organization.id} />
      </section>

      {isManager ? (
        <section className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <h2 className="text-base font-medium text-foreground">存储设置</h2>
          <div className="flex flex-col gap-2">
            <Label>存放位置</Label>
            <Button
              type="button"
              variant="outline"
              className="w-fit max-w-full"
              disabled={pickingDirectory}
              onClick={() => void chooseDirectory()}
            >
              <FolderOpen />
              <span className="truncate" title={directory?.name ?? undefined}>
                {directory?.name ?? "选择文件夹"}
              </span>
            </Button>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <h2 className="text-base font-medium text-foreground">OpenAPI 密钥</h2>
        <OpenApiKeySettings orgId={organization.id} />
      </section>
    </div>
  );
}
