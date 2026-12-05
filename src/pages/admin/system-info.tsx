import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatBuildTime } from "@/lib/format";
import { APP_BUILD_TIME, APP_VERSION } from "@/release";
import { systemInfoQuery } from "@/queries/admin";

import type { ReactElement } from "react";

function formatVersion(value?: string | null): string {
  const version = value?.trim();
  if (!version) return "未知";
  return version.startsWith("v") ? version : `v${version}`;
}

export default function SystemInfoPage(): ReactElement {
  const query = useApiQuery(systemInfoQuery());
  const failed = query.isError && !query.data;
  const serverStatus = failed ? "获取失败" : "加载中…";

  return (
    <AdminLayout title="系统信息">
      <section
        className="flex max-w-2xl flex-col rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
        aria-live="polite"
      >
        <h2 className="mb-4 text-base font-medium text-foreground wrap-anywhere">
          {query.data?.displayName?.trim() || "管理平台"}
        </h2>
        <dl className="divide-y divide-border/70 border-t border-border/70 text-sm">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-baseline gap-x-4 py-3">
            <dt className="text-muted-foreground">前端版本</dt>
            <dd className="min-w-0 text-right font-semibold text-foreground tabular-nums wrap-anywhere">
              {formatVersion(APP_VERSION)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-baseline gap-x-4 py-3">
            <dt className="text-muted-foreground">服务端版本</dt>
            <dd className="min-w-0 text-right font-semibold text-foreground tabular-nums wrap-anywhere">
              {query.data ? formatVersion(query.data.version) : serverStatus}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-baseline gap-x-4 py-3">
            <dt className="text-muted-foreground">前端构建时间</dt>
            <dd className="min-w-0 text-right text-muted-foreground tabular-nums wrap-anywhere">
              {formatBuildTime(APP_BUILD_TIME)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-baseline gap-x-4 pt-3">
            <dt className="text-muted-foreground">服务端构建时间</dt>
            <dd className="min-w-0 text-right text-muted-foreground tabular-nums wrap-anywhere">
              {query.data ? formatBuildTime(query.data.buildTime) : serverStatus}
            </dd>
          </div>
        </dl>
        {failed && (
          <Button variant="outline" className="mt-4 self-end" onClick={() => void query.refetch()}>
            加载失败，重试
          </Button>
        )}
      </section>
    </AdminLayout>
  );
}
