import { useParams } from "react-router";

import PageLoading from "@/components/PageLoading";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { projectDetailQuery } from "@/queries/planning";
import CreateProject from "@/pages/dashboard/planning/create";

export default function EditProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const projectQuery = useApiQuery(projectDetailQuery(projectId));
  const project = projectQuery.data;
  const loading = projectQuery.isLoading;
  if (projectQuery.isError && !project) {
    return (
      <div
        role="alert"
        className="mx-auto flex w-full max-w-5xl flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card py-12 text-sm text-muted-foreground shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
      >
        <p>{projectQuery.error.message}</p>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => void projectQuery.refetch()}
        >
          重试
        </Button>
      </div>
    );
  }

  if (loading) {
    return <PageLoading />;
  }

  if (!project) {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-2xl border border-border bg-card py-12 text-center text-sm text-muted-foreground shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        企划不存在
      </div>
    );
  }

  if (!(project.canManage ?? project.isCreator)) {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-2xl border border-border bg-card py-12 text-center text-sm text-muted-foreground shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        无权编辑该企划
      </div>
    );
  }

  return <CreateProject key={project.id} project={project} />;
}
