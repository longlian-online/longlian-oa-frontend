import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Check, CircleDot, LayoutGrid, Loader2, Type } from "lucide-react";

import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useUploadFile } from "@/hooks/useUploadFile";
import { createProject, updateProject } from "@/api/planning";
import FileUpload from "@/components/FileUpload";
import RemoteImage from "@/components/RemoteImage";
import ProjectCustomFieldsEditor from "@/components/ProjectCustomFieldsEditor";
import ProjectMetadataEditor from "@/components/ProjectMetadataEditor";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import {
  applyTypeCustomFields,
  buildProjectMetadata,
  missingRequiredFieldNames,
  normalizeProjectMetadataTagColor,
  parseProjectCustomFields,
  parseProjectMetadataTags,
} from "@/lib/projectMetadata";
import { getStatusLabel } from "@/lib/projectStatus";
import { planningListReturnTo } from "@/lib/pageQuery";
import { cn } from "@/lib/utils";
import { getCurrentOrgId } from "@/lib/session";
import {
  centerCropSquare,
  PROJECT_IMAGE_MAX_BYTES,
  STATIC_IMAGE_ACCEPT,
  STATIC_IMAGE_ACCEPT_ATTR,
} from "@/lib/imageCrop";
import { requestImageCrop, UploadCancelledError } from "@/lib/imageCropRequest";
import { fileFromPreview } from "@/lib/projectThumbnail";
import { presetFieldsQuery, presetTagsQuery } from "@/queries/planning";

import type { UploadedFileInfo } from "@/types/file";
import type {
  ProjectCreateDTO,
  ProjectUpdateDTO,
  ProjectDetailInfoVO,
  ProjectStatus,
} from "@/types/planning";
import type { EditableProjectCustomField } from "@/components/ProjectCustomFieldsEditor";
import type { EditableProjectMetadataTag } from "@/components/ProjectMetadataEditor";
import type { ProjectMetadataTag } from "@/lib/projectMetadata";

const titleInputClassName =
  "h-auto w-full rounded-none border-0 border-b border-border/60 bg-transparent px-0 pb-2.5 text-2xl font-semibold tracking-tight shadow-none transition-colors hover:border-foreground/25 focus-visible:border-foreground/50 focus-visible:bg-transparent focus-visible:ring-0 md:text-2xl dark:bg-transparent dark:focus-visible:bg-transparent";

interface CreateProjectProps {
  project?: ProjectDetailInfoVO;
}

export default function CreateProject({ project }: CreateProjectProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { projectTypes, loading: loadingProjectTypes } = useProjectTypes();
  const presetTagQuery = useApiQuery(presetTagsQuery());
  const presetTags = (presetTagQuery.data ?? []).map((tag) => ({
    id: tag.id,
    name: tag.name,
    color: normalizeProjectMetadataTagColor(tag.color),
  }));
  const presetFieldQuery = useApiQuery(presetFieldsQuery());
  const presetFields = (presetFieldQuery.data ?? []).map((field) => ({
    id: field.id,
    name: field.name,
  }));
  const isEditing = Boolean(project);
  const coverBizId = project ? String(project.id) : (getCurrentOrgId() ?? "cover");
  const createMutation = useApiMutation({
    mutationFn: (payload: ProjectCreateDTO) => createProject(payload),
    invalidate: [["projects"], ["workshop"], ["plaza"]],
  });
  const updateMutation = useApiMutation({
    mutationFn: (payload: ProjectUpdateDTO) => updateProject(project!.id, payload),
    invalidate: [["projects"], ["workshop"], ["plaza"]],
  });
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const loading = createMutation.isPending || updateMutation.isPending || saveSucceeded;
  const [showInvalid, setShowInvalid] = useState(false);
  const [formData, setFormData] = useState({
    title: project?.title ?? "",
    alias: project?.alias ?? "",
    typeId: "",
    description: project?.description ?? "",
    status: project ? getStatusLabel(project.status) : "",
  });
  const [tags, setTags] = useState<EditableProjectMetadataTag[]>(() =>
    parseProjectMetadataTags(project?.metadata).map((tag) => ({ ...tag, id: crypto.randomUUID() })),
  );
  const [customFields, setCustomFields] = useState<EditableProjectCustomField[]>(() =>
    parseProjectCustomFields(project?.metadata).map((field) => ({
      ...field,
      id: crypto.randomUUID(),
    })),
  );
  const [tagDraft, setTagDraft] = useState<ProjectMetadataTag>({ key: "", value: "" });
  const [coverFile, setCoverFile] = useState<UploadedFileInfo | null>(
    project?.coverUrl
      ? {
          fileId: "",
          fileName: project.title,
          fileSize: 0,
          fileMime: "image/*",
          previewUrl: project.coverUrl,
        }
      : null,
  );
  const [thumbnailFile, setThumbnailFile] = useState<UploadedFileInfo | null>(
    project?.thumbnailUrl
      ? {
          fileId: "",
          fileName: project.title,
          fileSize: 0,
          fileMime: "image/*",
          previewUrl: project.thumbnailUrl,
        }
      : null,
  );
  const thumbnailOrigin = useRef<"cover" | "custom">(project?.thumbnailUrl ? "custom" : "cover");
  const [thumbnailFollowsCover, setThumbnailFollowsCover] = useState(
    thumbnailOrigin.current === "cover",
  );
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const thumbnailToken = useRef(0);
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const { uploadFile } = useUploadFile();

  function rememberThumbnailOrigin(origin: "cover" | "custom"): void {
    thumbnailOrigin.current = origin;
    setThumbnailFollowsCover(origin === "cover");
  }

  async function uploadPreparedThumbnail(
    file: File,
    origin: "cover" | "custom",
    token: number,
  ): Promise<void> {
    const uploaded = await uploadFile(file, {
      bizType: "thumbnail",
      bizId: coverBizId,
      accept: [...STATIC_IMAGE_ACCEPT],
      maxSize: PROJECT_IMAGE_MAX_BYTES,
      skipCrop: true,
    });
    if (token !== thumbnailToken.current) return;
    rememberThumbnailOrigin(origin);
    setThumbnailFile(uploaded);
  }

  async function generateThumbnailFromCover(previewUrl: string, fileName: string): Promise<void> {
    const token = ++thumbnailToken.current;
    setThumbnailBusy(true);
    try {
      const source = await fileFromPreview(previewUrl, fileName);
      const cropped = await centerCropSquare(source);
      if (token !== thumbnailToken.current) return;
      await uploadPreparedThumbnail(cropped, "cover", token);
    } catch (error) {
      if (token !== thumbnailToken.current || error instanceof UploadCancelledError) return;
      setThumbnailFile(null);
    } finally {
      if (token === thumbnailToken.current) setThumbnailBusy(false);
    }
  }

  async function handleCoverChange(next: UploadedFileInfo | null): Promise<void> {
    setCoverFile(next);
    if (thumbnailOrigin.current !== "cover") return;
    if (!next?.previewUrl) {
      thumbnailToken.current += 1;
      setThumbnailFile(null);
      setThumbnailBusy(false);
      return;
    }
    await generateThumbnailFromCover(next.previewUrl, next.fileName);
  }

  async function cropThumbnailFromCover(): Promise<void> {
    if (!coverFile?.previewUrl || thumbnailBusy) return;
    const token = ++thumbnailToken.current;
    setThumbnailBusy(true);
    try {
      const source = await fileFromPreview(coverFile.previewUrl, coverFile.fileName);
      const cropped = await requestImageCrop(source, 1, {
        shape: "rect",
        allowOriginal: false,
        bizType: "thumbnail",
      });
      if (token !== thumbnailToken.current) return;
      await uploadPreparedThumbnail(cropped, "cover", token);
    } catch (error) {
      if (error instanceof UploadCancelledError) return;
    } finally {
      if (token === thumbnailToken.current) setThumbnailBusy(false);
    }
  }

  async function uploadCustomThumbnail(file: File): Promise<void> {
    const token = ++thumbnailToken.current;
    setThumbnailBusy(true);
    try {
      const uploaded = await uploadFile(file, {
        bizType: "thumbnail",
        bizId: coverBizId,
        accept: [...STATIC_IMAGE_ACCEPT],
        maxSize: PROJECT_IMAGE_MAX_BYTES,
      });
      if (token !== thumbnailToken.current) return;
      rememberThumbnailOrigin("custom");
      setThumbnailFile(uploaded);
    } catch (error) {
      if (error instanceof UploadCancelledError) return;
    } finally {
      if (token === thumbnailToken.current) setThumbnailBusy(false);
    }
  }

  const selectedProjectType = projectTypes.find((type) => type.id === formData.typeId);

  const titleMissing = !formData.title.trim();
  const typeMissing = !formData.typeId;
  const coverMissing = !isEditing && !coverFile?.fileId;

  const initializedProjectType = useRef(false);
  useEffect(() => {
    if (initializedProjectType.current || !project || formData.typeId || projectTypes.length === 0)
      return;
    const matchedType = projectTypes.find((type) => type.name === project.typeName);
    if (matchedType) {
      initializedProjectType.current = true;
      setFormData((current) => ({ ...current, typeId: matchedType.id }));
    }
  }, [formData.typeId, project, projectTypes]);

  const appliedTypeId = useRef<string | null>(null);
  useEffect(() => {
    if (!formData.typeId || appliedTypeId.current === formData.typeId) return;
    const selectedType = projectTypes.find((type) => type.id === formData.typeId);
    if (!selectedType) return;
    const defaults = (selectedType.customFields ?? []).map((field) => ({
      presetFieldId: field.presetFieldId,
      name: field.name,
      required: field.required,
    }));
    setCustomFields((current) =>
      applyTypeCustomFields(current, defaults, isEditing ? "required" : "all"),
    );
    appliedTypeId.current = formData.typeId;
  }, [formData.typeId, isEditing, projectTypes]);

  const submitLock = useRef(false);
  async function handleSubmit(): Promise<void> {
    if (submitLock.current || loading || thumbnailBusy) return;
    if (titleMissing || typeMissing || coverMissing) {
      setShowInvalid(true);
      return;
    }

    const pendingTagKey = tagDraft.key.trim();
    const pendingTagValue = tagDraft.value.trim();
    if (!pendingTagKey && pendingTagValue) {
      $tip("请填写标签名", "error");
      return;
    }
    const missingRequired = missingRequiredFieldNames(customFields);
    if (missingRequired.length > 0) {
      setShowInvalid(true);
      $tip(`请填写必填字段：${missingRequired.join("、")}`, "error");
      return;
    }

    const submittedTags: ProjectMetadataTag[] = tags.map(({ key, value, color }) => ({
      key,
      value,
      color,
    }));
    if (pendingTagKey) {
      submittedTags.push({ key: pendingTagKey, value: pendingTagValue, color: tagDraft.color });
    }

    submitLock.current = true;
    let succeeded = false;
    try {
      if (isEditing && project) {
        await updateMutation.mutateAsync({
          title: formData.title.trim(),
          alias: formData.alias.trim() || formData.title.trim(),
          typeId: formData.typeId,
          description: formData.description.trim(),
          metadata: buildProjectMetadata(submittedTags, customFields),
          coverFileId: coverFile?.fileId || undefined,
          thumbnailFileId: thumbnailFile?.fileId || undefined,
          status:
            formData.status === "进行中" || formData.status === "已完成"
              ? formData.status
              : undefined,
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("企划已更新", "success");
        void navigate(`/dashboard/planning/${project.id}`, { state: location.state });
      } else if (coverFile) {
        await createMutation.mutateAsync({
          title: formData.title.trim(),
          alias: formData.alias.trim() || formData.title.trim(),
          typeId: formData.typeId,
          description: formData.description.trim(),
          coverFileId: coverFile.fileId,
          thumbnailFileId: thumbnailFile?.fileId || undefined,
          metadata: buildProjectMetadata(submittedTags, customFields),
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("企划创建成功", "success");
        void navigate(planningListReturnTo(location.state) ?? "/dashboard/planning", {
          state: location.state,
        });
      }
    } catch {
      /* 保留表单，由共享 Mutation 提示错误。 */
    } finally {
      if (!succeeded) submitLock.current = false;
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] sm:flex-row sm:items-center sm:justify-between dark:shadow-none">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {isEditing ? "编辑企划" : "发布新企划"}
        </h1>
        <Button
          size="sm"
          className="min-w-24 rounded-full"
          onClick={handleSubmit}
          disabled={loading || thumbnailBusy}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {isEditing ? "保存修改" : "创建企划"}
        </Button>
      </div>

      <div className="grid items-start gap-5 @min-[50rem]:grid-cols-[18rem_minmax(0,1fr)]">
        <aside>
          <section className="flex w-full flex-col rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">
                封面
                {!isEditing && <span className="text-destructive"> *</span>}
              </h2>
            </div>

            <FileUpload
              bizType="cover"
              bizId={coverBizId}
              value={coverFile}
              title={isEditing ? "更换企划封面" : "上传企划封面"}
              description={`${isEditing ? "不上传则保留原封面；" : "推荐 2:3 竖版图片；"}最大 10MB`}
              imagePreview
              accept={[...STATIC_IMAGE_ACCEPT]}
              maxSize={PROJECT_IMAGE_MAX_BYTES}
              invalid={showInvalid && coverMissing}
              onChange={(file) => void handleCoverChange(file)}
            />
            <div className="mt-4 border-t border-border/70 pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-foreground">缩略图</h2>
                <span className="text-xs tabular-nums text-muted-foreground">1:1 · 最大 10MB</span>
              </div>
              <div className="mt-3 flex items-start gap-3">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-xl border border-border/80 bg-muted after:pointer-events-none after:absolute after:inset-0 after:ring-1 after:ring-inset after:ring-foreground/8">
                  {thumbnailFile?.previewUrl ? (
                    <RemoteImage
                      src={thumbnailFile.previewUrl}
                      alt="缩略图预览"
                      className="size-full"
                      fallback={<span className="text-xs">1:1</span>}
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-xs font-medium text-muted-foreground">
                      1:1
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  {(thumbnailBusy || thumbnailFollowsCover) && (
                    <p className="text-xs leading-5 text-muted-foreground">
                      {thumbnailBusy
                        ? "正在处理缩略图"
                        : thumbnailFile
                          ? "从封面中心截取"
                          : "上传封面后自动截取，也可自行上传"}
                    </p>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      disabled={!coverFile?.previewUrl || thumbnailBusy}
                      onClick={() => void cropThumbnailFromCover()}
                    >
                      从封面裁剪
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      disabled={thumbnailBusy}
                      onClick={() => thumbnailInputRef.current?.click()}
                    >
                      上传缩略图
                    </Button>
                  </div>
                </div>
              </div>
              <input
                ref={thumbnailInputRef}
                type="file"
                accept={STATIC_IMAGE_ACCEPT_ATTR}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void uploadCustomThumbnail(file);
                }}
              />
            </div>
          </section>
        </aside>

        <main className="@container min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] sm:p-6 dark:shadow-none">
          <section className="border-b border-border/70 pb-5">
            <div className="mb-4 space-y-1">
              <label
                className={cn(
                  "block text-xs font-medium transition-colors",
                  showInvalid && titleMissing ? "text-destructive" : "text-muted-foreground",
                )}
              >
                企划名<span className="ml-0.5 text-destructive">*</span>
              </label>
              <Input
                aria-label="企划名"
                value={formData.title}
                aria-invalid={showInvalid && titleMissing}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                className={cn(
                  titleInputClassName,
                  showInvalid && titleMissing && "border-destructive",
                )}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="group flex min-w-0 flex-col rounded-xl px-2.5 py-1.5 transition-colors hover:bg-muted/40 focus-within:bg-muted/50 @min-[28rem]:flex-row @min-[28rem]:items-center @min-[28rem]:gap-3">
                <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground transition-colors group-focus-within:text-foreground @min-[28rem]:w-32">
                  <Type className="size-3.5 shrink-0 text-muted-foreground/80" />
                  <span>别名</span>
                </label>
                <Input
                  aria-label="别名"
                  value={formData.alias}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setFormData({ ...formData, alias: e.target.value })
                  }
                  className="h-9 min-w-0 flex-1 rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm shadow-none transition-colors group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:focus-visible:bg-transparent"
                />
              </div>

              <div
                className={cn(
                  "group flex min-w-0 flex-col rounded-xl px-2.5 py-1.5 transition-colors @min-[28rem]:flex-row @min-[28rem]:items-center @min-[28rem]:gap-3",
                  showInvalid && typeMissing
                    ? "bg-destructive/8 focus-within:bg-destructive/10"
                    : "hover:bg-muted/40 focus-within:bg-muted/50",
                )}
              >
                <label
                  className={cn(
                    "flex shrink-0 items-center gap-2 text-sm transition-colors @min-[28rem]:w-32",
                    showInvalid && typeMissing
                      ? "text-destructive"
                      : "text-muted-foreground group-focus-within:text-foreground",
                  )}
                >
                  <LayoutGrid className="size-3.5 shrink-0 text-muted-foreground/80" />
                  <span>
                    企划类型<span className="ml-0.5 text-destructive">*</span>
                  </span>
                </label>
                <Select
                  value={formData.typeId}
                  onValueChange={(value: string | null) =>
                    setFormData({ ...formData, typeId: value || "" })
                  }
                >
                  <SelectTrigger
                    className={cn(
                      "h-9 min-w-0 flex-1 justify-between rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm font-medium shadow-none transition-colors hover:bg-transparent group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent",
                      showInvalid && typeMissing && "border-destructive",
                    )}
                    disabled={loadingProjectTypes}
                    aria-invalid={showInvalid && typeMissing}
                  >
                    <span
                      className={cn("truncate", !selectedProjectType && "text-muted-foreground")}
                    >
                      {loadingProjectTypes
                        ? "正在加载类型"
                        : selectedProjectType?.name || "选择类型"}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {projectTypes.map((type) => (
                      <SelectItem key={type.id} value={type.id}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isEditing && (
                <div className="group flex min-w-0 flex-col rounded-xl px-2.5 py-1.5 transition-colors hover:bg-muted/40 focus-within:bg-muted/50 @min-[28rem]:flex-row @min-[28rem]:items-center @min-[28rem]:gap-3">
                  <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground transition-colors group-focus-within:text-foreground @min-[28rem]:w-32">
                    <CircleDot className="size-3.5 shrink-0 text-muted-foreground/80" />
                    <span>状态</span>
                  </label>
                  <Select
                    value={formData.status}
                    onValueChange={(value: string | null) =>
                      setFormData({ ...formData, status: (value ?? "") as ProjectStatus | "" })
                    }
                  >
                    <SelectTrigger className="h-9 min-w-0 flex-1 justify-between rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm font-medium shadow-none transition-colors hover:bg-transparent group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent">
                      <span className={cn("truncate", !formData.status && "text-muted-foreground")}>
                        {formData.status || "选择状态"}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {formData.status === "已归档" && (
                        <SelectItem value="已归档" disabled>
                          已归档
                        </SelectItem>
                      )}
                      <SelectItem value="进行中">进行中</SelectItem>
                      <SelectItem value="已完成">已完成</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <ProjectCustomFieldsEditor
                fields={customFields}
                presets={presetFields}
                presetsStatus={
                  presetFieldQuery.isPending
                    ? "loading"
                    : presetFieldQuery.isError
                      ? "error"
                      : "ready"
                }
                showErrors={showInvalid}
                disabled={loading}
                onChange={setCustomFields}
              />
            </div>
          </section>

          <ProjectMetadataEditor
            tags={tags}
            draft={tagDraft}
            presets={presetTags}
            presetsStatus={
              presetTagQuery.isPending ? "loading" : presetTagQuery.isError ? "error" : "ready"
            }
            onTagsChange={setTags}
            onDraftChange={setTagDraft}
            disabled={loading}
          />

          <section className="pt-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">简介</label>
              <Textarea
                aria-label="简介"
                value={formData.description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                className="min-h-[124px] resize-none rounded-xl border-transparent bg-muted/25 px-3.5 py-3 shadow-none transition-colors hover:bg-muted/40 focus-visible:border-foreground/25 focus-visible:bg-background focus-visible:ring-0 dark:bg-muted/20 dark:hover:bg-muted/30 dark:focus-visible:bg-background/60"
              />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
