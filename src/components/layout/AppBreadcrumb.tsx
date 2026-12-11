import { ChevronRight } from "lucide-react";
import { Link, useLocation } from "react-router";

import { cn } from "@/lib/utils";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { itemFlowQuery, projectDetailQuery } from "@/queries/planning";
import { organizationsQuery } from "@/queries/session";
import { workshopReturnTo } from "@/lib/workshopNavigation";
import { planningListReturnTo } from "@/lib/pageQuery";
import { getListReturnTo, getProjectItemsReturnTo } from "@/lib/listReturnTo";

interface BreadcrumbItem {
  label: string;
  to?: string;
  loading?: boolean;
  dynamic?: boolean;
}

function getBreadcrumbItems(
  pathname: string,
  projectTitle?: string,
  itemTitle?: string,
  orgName?: string,
): BreadcrumbItem[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] !== "dashboard") return [];

  if (segments[1] === "planning") {
    const items: BreadcrumbItem[] = [{ label: "企划", to: "/dashboard/planning" }];
    if (!segments[2]) return items;
    if (segments[2] === "create") return [...items, { label: "创建企划" }];
    if (segments[2] === "item") return [...items, { label: "项目详情" }];

    const projectPath = `/dashboard/planning/${segments[2]}`;
    items.push({
      label: projectTitle ?? "正在加载企划…",
      to: projectPath,
      loading: projectTitle == null,
      dynamic: true,
    });
    if (segments[3] === "items") {
      if (segments[4] === "new") {
        items.push({ label: "创建项目" });
        return items;
      }
      if (segments[4] && segments[5] === "workflow") {
        items.push({
          label: itemTitle ?? "正在加载项目…",
          to: `${projectPath}/items/${segments[4]}`,
          loading: itemTitle == null,
          dynamic: true,
        });
        items.push({ label: "编辑工作流" });
      } else if (segments[4]) {
        items.push({
          label: itemTitle ?? "正在加载项目…",
          loading: itemTitle == null,
          dynamic: true,
        });
      }
    }
    return items;
  }

  if (segments[1] === "workshop") {
    const items: BreadcrumbItem[] = [{ label: "工坊", to: "/dashboard/workshop" }];
    if (segments[2] === "blockers") items.push({ label: "阻塞追踪" });
    if (segments[2] === "submissions") items.push({ label: "历史任务" });
    if (segments[2] === "tasks") items.push({ label: "任务" });
    if (segments[2] === "workflows") items.push({ label: "工作流" });
    if (segments[2] === "create") items.push({ label: "创建工作流" });
    return items;
  }

  if (segments[1] === "org-admin") {
    const items: BreadcrumbItem[] = [{ label: "组织管理", to: "/dashboard/org-admin" }];
    if (segments[2] === "projects") items.push({ label: "企划" });
    if (segments[2] === "files") items.push({ label: "文件" });
    if (segments[2] === "project-types") items.push({ label: "企划类型" });
    if (segments[2] === "preset-tags") items.push({ label: "标签" });
    if (segments[2] === "preset-fields") items.push({ label: "表单字段" });
    if (segments[2] === "sites") items.push({ label: "站点导航" });
    if (segments[2] === "members") items.push({ label: "成员" });
    if (segments[2] === "overview") items.push({ label: "协作概况" });
    if (segments[2] === "roles") items.push({ label: "角色" });
    if (segments[2] === "invites") items.push({ label: "邀请码" });
    if (segments[2] === "applications") items.push({ label: "入组申请" });
    if (segments[2] === "deletion-requests") items.push({ label: "删除请求" });
    if (segments[2] === "tasks") items.push({ label: "任务" });
    if (segments[2] === "workflows") items.push({ label: "工作流" });
    if (segments[2] === "create") items.push({ label: "创建工作流" });
    if (segments[2] === "webhooks") items.push({ label: "Webhook" });
    if (segments[2] === "settings") items.push({ label: "组织设置" });
    return items;
  }

  if (segments[1] === "settings") {
    const items: BreadcrumbItem[] = [{ label: "设置", to: "/dashboard/settings/account" }];
    if (segments[2] === "account") {
      items.push({ label: "个人设置" }, { label: "账号与安全" });
    } else if (segments[2] === "notifications") {
      items.push({ label: "个人设置" }, { label: "全局通知" });
    } else if (segments[2] === "organizations" && segments[3]) {
      items.push(
        { label: "组织设置" },
        { label: orgName ?? "正在加载组织…", loading: orgName == null, dynamic: true },
      );
    }
    return items;
  }

  return [];
}

export default function AppBreadcrumb() {
  const location = useLocation();
  const { pathname } = location;
  const segments = pathname.split("/").filter(Boolean);
  const projectId =
    segments[1] === "planning" && segments[2] && !["create", "item"].includes(segments[2])
      ? segments[2]
      : undefined;
  const itemId =
    projectId && segments[3] === "items" && segments[4] && segments[4] !== "new"
      ? segments[4]
      : undefined;
  const settingsOrgId =
    segments[1] === "settings" && segments[2] === "organizations" ? segments[3] : undefined;
  const orgsQuery = useApiQuery({
    ...organizationsQuery,
    enabled: Boolean(settingsOrgId),
  });
  const settingsOrgName = settingsOrgId
    ? orgsQuery.data?.find((org) => org.id === settingsOrgId)?.name
    : undefined;
  const projectQuery = useApiQuery(projectDetailQuery(projectId));
  const flowQuery = useApiQuery(itemFlowQuery(itemId ?? ""));
  const items = getBreadcrumbItems(
    pathname,
    projectQuery.data?.title,
    flowQuery.data?.itemTitle,
    settingsOrgName,
  );
  const projectItemsReturn = projectId
    ? getProjectItemsReturnTo(location.state, projectId)
    : undefined;
  const sources = [...new Set([getListReturnTo(location.state), projectItemsReturn])];
  for (const genericReturn of sources) {
    if (!genericReturn || genericReturn.split("?")[0] === pathname) continue;
    const sourcePath = genericReturn.split("?")[0];
    const index = items.findIndex((item) => item.to === sourcePath);
    if (index >= 0) items[index] = { ...items[index], to: genericReturn };
    else {
      const labels: Record<string, string> = {
        projects: "企划",
        files: "文件",
        "project-types": "企划类型",
        "preset-tags": "标签",
        "preset-fields": "表单字段",
        sites: "站点导航",
        members: "成员",
        overview: "协作概况",
        applications: "入组申请",
        "deletion-requests": "删除请求",
        invites: "邀请码",
        tasks: "任务",
        workflows: "工作流",
        blockers: "阻塞追踪",
        submissions: "历史任务",
        "task-plaza": "任务广场",
        planning: "企划",
        workshop: "工坊",
      };
      const label = labels[sourcePath.split("/").at(-1) ?? ""] ?? "列表";
      items.unshift({ label, to: genericReturn });
    }
  }
  const listReturn = planningListReturnTo(location.state);
  if (listReturn && segments[1] === "planning") {
    const index = items.findIndex((item) => item.to?.split("?")[0] === "/dashboard/planning");
    const current = items[index];
    if (current) items[index] = { ...current, to: listReturn };
  }
  const returnTo = workshopReturnTo(location.state);
  if (returnTo && segments[1] === "workshop" && segments[2]) {
    const index = items.findIndex((item) => item.to?.split("?")[0] === "/dashboard/workshop");
    const current = items[index];
    if (current) items[index] = { ...current, to: returnTo };
  }
  if (returnTo && segments[1] === "planning") {
    const index = items.findIndex((item) => item.to?.split("?")[0] === "/dashboard/workshop");
    if (index >= 0) items.splice(index, 1);
    items.unshift({ label: "工坊", to: returnTo });
  }
  if (items.length < 2) return null;

  return (
    <nav aria-label="页面路径" className="mb-4 flex min-h-6 items-center overflow-x-auto">
      <ol className="flex min-w-max items-center text-xs text-muted-foreground">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const content = item.loading ? (
            <span className="inline-flex items-center">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-12 animate-pulse rounded bg-muted align-middle motion-reduce:animate-none"
              />
              <span className="sr-only">{item.label}</span>
            </span>
          ) : (
            <span className="min-w-0 truncate">{item.label}</span>
          );
          return (
            <li key={`${index}-${item.to ?? "current"}`} className="flex items-center">
              {index > 0 && (
                <ChevronRight
                  aria-hidden="true"
                  className="mx-1 size-3 shrink-0 text-muted-foreground/50"
                />
              )}
              {item.to && !isLast ? (
                <Link
                  to={item.to}
                  state={location.state}
                  title={item.loading ? undefined : item.label}
                  className={cn(
                    "-mx-1.5 inline-flex max-w-48 items-center rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    item.dynamic && "min-w-15",
                  )}
                >
                  {content}
                </Link>
              ) : (
                <span
                  title={item.loading ? undefined : item.label}
                  className={cn(
                    "inline-flex max-w-48 items-center",
                    item.dynamic && "min-w-12",
                    isLast && "font-medium text-foreground",
                  )}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
