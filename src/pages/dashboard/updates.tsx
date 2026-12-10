import { useEffect } from "react";
import { usePageQuery } from "@/hooks/usePageQuery";
import { Loader2, ScrollText } from "lucide-react";

import { ApiError } from "@/api/apiError";
import { markProductReleaseSeen } from "@/api/productRelease";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import ReleaseMarkdown from "@/components/ReleaseMarkdown";
import { formatProductVersion, formatReleaseTime } from "@/lib/productRelease";
import {
  ADMIN_PRODUCT_RELEASE_PAGE_SIZE,
  productReleaseHistoryQuery,
} from "@/queries/productRelease";

import type { ReactElement } from "react";
import type { ProductReleaseNotice } from "@/types/productRelease";

export default function ProductReleaseHistoryPage(): ReactElement {
  const [page, setPage] = usePageQuery();
  const query = useApiQuery(productReleaseHistoryQuery(page));
  const latestId = page === 1 ? query.data?.list[0]?.id : undefined;

  useEffect(() => {
    if (!latestId) return;
    void markProductReleaseSeen(latestId).catch((error: unknown) => {
      if (error instanceof ApiError) error.silence();
    });
  }, [latestId]);

  return (
    <ListPageLayout className="mx-auto w-full max-w-2xl gap-5">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">更新记录</h1>
      {query.isError && !query.data ? (
        <Button variant="outline" className="self-start" onClick={() => void query.refetch()}>
          加载失败，重试
        </Button>
      ) : query.isLoading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />
          加载中…
        </div>
      ) : (query.data?.list.length ?? 0) === 0 ? (
        <EmptyState
          icon={<ScrollText aria-hidden="true" className="size-5 text-muted-foreground" />}
          title="还没有更新说明"
          description=""
          className="my-auto"
        />
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {query.data?.list.map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </div>
          <PaginationBar
            variant="page"
            unit="条记录"
            page={page}
            pageSize={ADMIN_PRODUCT_RELEASE_PAGE_SIZE}
            total={query.data?.total ?? 0}
            onPageChange={setPage}
          />
        </>
      )}
    </ListPageLayout>
  );
}

function ReleaseCard({ release }: { release: ProductReleaseNotice }): ReactElement {
  const versionLabel = formatProductVersion(release.version);
  const publishedLabel = formatReleaseTime(release.publishedAt);

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
      {versionLabel || publishedLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          {versionLabel ? (
            <h2 className="inline-flex max-w-full items-center break-all rounded-full bg-accent-soft px-2.5 py-0.5 text-sm font-semibold tabular-nums text-accent-soft-foreground ring-1 ring-accent-soft-border">
              {versionLabel}
            </h2>
          ) : null}
          {publishedLabel ? (
            <time className="text-xs tabular-nums text-muted-foreground">{publishedLabel}</time>
          ) : null}
        </div>
      ) : null}
      {release.summary ? (
        <p className="wrap-anywhere text-sm font-medium leading-6 text-foreground">
          {release.summary}
        </p>
      ) : null}
      <ReleaseMarkdown text={release.content} />
    </article>
  );
}
