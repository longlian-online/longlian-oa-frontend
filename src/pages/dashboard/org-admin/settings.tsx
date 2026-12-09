import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";

import { useApiQuery, useApiMutation, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { updateOrganizationInfo } from "@/api/organizationAdmin";
import { organizationInfoQuery } from "@/queries/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import FileUpload from "@/components/FileUpload";
import { STATIC_IMAGE_ACCEPT } from "@/lib/imageCrop";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocTitleField } from "@/components/DocForm";
import {
  DOC_FORM_CARD_CLASS,
  DOC_FORM_HEADER_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_TEXTAREA_CLASS,
  DOC_TITLE_INPUT_CLASS,
} from "@/lib/formStyles";
import { getCurrentOrgId } from "@/lib/session";
import { cn } from "@/lib/utils";

import type { UploadedFileInfo } from "@/types/file";

interface OrganizationForm {
  name: string;
  description: string;
}

function OrganizationSettingsContent() {
  const session = useSessionSnapshot();
  const organizationQuery = useApiQuery(organizationInfoQuery());
  const organization = organizationQuery.data;
  const saveMutation = useApiMutation({
    mutationFn: updateOrganizationInfo,
    invalidate: [["organizationInfo"], ["organizations"]],
  });
  const initialized = useRef("");
  const [form, setForm] = useState<OrganizationForm>({ name: "", description: "" });
  const [avatarFile, setAvatarFile] = useState<UploadedFileInfo | null>(null);
  const loading = organizationQuery.isLoading;
  const saving = saveMutation.isPending;

  useEffect((): void => {
    const identity = `${session.appScope}:${session.orgId}`;
    if (!organization || initialized.current === identity) return;
    initialized.current = identity;
    setForm({ name: organization.name, description: organization.description ?? "" });
    setAvatarFile(
      organization.avatarUrl
        ? {
            fileId: organization.avatarFileId ?? "",
            fileName: "组织头像",
            fileSize: 0,
            fileMime: "image/*",
            previewUrl: organization.avatarUrl,
          }
        : null,
    );
  }, [organization, session.appScope, session.orgId]);

  async function handleSave(): Promise<void> {
    try {
      const name = form.name.trim();
      if (!name) {
        $tip("请输入组织名称", "error");
        return;
      }

      if (!organization) return;

      if (organization.avatarUrl && !avatarFile?.fileId) {
        $tip("当前组织头像缺少文件 ID，暂时无法安全保存资料，请重新上传头像后再保存", "error");
        return;
      }

      await saveMutation.mutateAsync({
        avatarFileId: avatarFile?.fileId ?? "",
        name,
        description: form.description.trim(),
      });
      $tip("组织信息已保存", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  if (organizationQuery.isError && !organization)
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => void organizationQuery.refetch()}
        >
          加载失败，重试
        </Button>
      </div>
    );

  if (loading) {
    return <CenteredLoading message="正在加载组织信息..." />;
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div className={DOC_FORM_HEADER_CLASS}>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">组织设置</h1>
        <Button
          type="button"
          size="sm"
          className="min-w-24 rounded-full"
          disabled={saving || !organization}
          onClick={() => void handleSave()}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          保存修改
        </Button>
      </div>

      <div className="grid items-start gap-5 @min-[44rem]:grid-cols-[16rem_minmax(0,1fr)]">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium text-foreground">组织头像</h2>
          </div>
          <FileUpload
            bizType="avatar"
            bizId={organization?.id ?? getCurrentOrgId() ?? "organization"}
            value={avatarFile}
            title="上传组织头像"
            description="最大 5MB"
            imagePreview
            accept={[...STATIC_IMAGE_ACCEPT]}
            maxSize={5 * 1024 * 1024}
            className="[&>button]:aspect-square [&>button]:h-auto [&>button]:min-h-0"
            onChange={setAvatarFile}
          />
        </section>

        <section className={DOC_FORM_CARD_CLASS}>
          <div className="border-b border-border/70 pb-5">
            <DocTitleField label="组织名称" htmlFor="org-settings-name" required>
              <Input
                id="org-settings-name"
                value={form.name}
                maxLength={50}
                placeholder="请输入组织名称"
                className={DOC_TITLE_INPUT_CLASS}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </DocTitleField>
          </div>
          <div className="space-y-2 pt-5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="org-settings-description" className={DOC_SECTION_LABEL_CLASS}>
                组织简介（选填）
              </label>
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {form.description.length}/500
              </span>
            </div>
            <Textarea
              id="org-settings-description"
              value={form.description}
              maxLength={500}
              placeholder="介绍一下你的组织，最多 500 个字符"
              className={cn(DOC_TEXTAREA_CLASS, "min-h-36 resize-y")}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </div>
        </section>
      </div>
    </div>
  );
}

export default function OrganizationSettingsPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationSettingsContent />
    </OrganizationAdminGuard>
  );
}
