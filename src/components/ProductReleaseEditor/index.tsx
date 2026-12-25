import { useState } from "react";
import { Link, useLocation } from "react-router";
import { Monitor, Server, Tag, UserRound } from "lucide-react";

import { DocFieldRow, DocTitleField } from "@/components/DocForm";
import FieldError from "@/components/FieldError";
import ReleaseMarkdown from "@/components/ReleaseMarkdown";
import { formatNumber } from "@/lib/format";
import { getListReturnTo } from "@/lib/listReturnTo";
import {
  DOC_FORM_CARD_CLASS,
  DOC_INPUT_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_TEXTAREA_CLASS,
  DOC_TITLE_INPUT_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { ReactElement } from "react";
import type { ProductReleaseFormValues } from "@/types/productRelease";

import { componentVersionFromBuild } from "@/lib/productRelease";

export type ProductReleaseEditorMode = "create" | "draft" | "published" | "withdrawn";

interface ProductReleaseEditorProps {
  mode: ProductReleaseEditorMode;
  values: ProductReleaseFormValues;
  error?: string | null;
  pending?: boolean;
  onChange: (values: ProductReleaseFormValues) => void;
  onSave: () => void;
  onPublish?: () => void;
  onWithdraw?: () => void;
}

export function emptyProductReleaseForm(
  current?: { frontendVersion?: string | null; backendVersion?: string | null } | null,
): ProductReleaseFormValues {
  return {
    version: "",
    frontendVersion: componentVersionFromBuild(current?.frontendVersion),
    backendVersion: componentVersionFromBuild(current?.backendVersion),
    publisher: "",
    title: "",
    summary: "",
    content: "",
  };
}

export default function ProductReleaseEditor({
  mode,
  values,
  error,
  pending = false,
  onChange,
  onSave,
  onPublish,
  onWithdraw,
}: ProductReleaseEditorProps): ReactElement {
  const location = useLocation();
  const returnTo = getListReturnTo(location.state, "/admin/product-releases");
  const locked = mode === "published" || mode === "withdrawn";
  const readOnly = mode === "withdrawn";
  const [contentMode, setContentMode] = useState<"edit" | "preview">("edit");

  function patch(partial: Partial<ProductReleaseFormValues>): void {
    onChange({ ...values, ...partial });
  }

  return (
    <form
      className={cn(DOC_FORM_CARD_CLASS, "flex max-w-3xl flex-col")}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <section className="border-b border-border/70 pb-5">
        <DocTitleField
          label={
            <span className="flex items-center justify-between gap-2">
              <span>标题</span>
              <span className="font-normal text-muted-foreground tabular-nums">
                {formatNumber(values.title.length)} / 40
              </span>
            </span>
          }
          htmlFor="release-title"
          className="mb-4"
        >
          <Input
            id="release-title"
            value={values.title}
            disabled={readOnly || pending}
            maxLength={40}
            className={DOC_TITLE_INPUT_CLASS}
            onChange={(event) => patch({ title: event.target.value })}
          />
        </DocTitleField>
        <div className="flex min-w-0 flex-col gap-0.5">
          <VersionField
            id="release-version"
            label="产品版本"
            icon={<Tag className="size-3.5" />}
            value={values.version}
            disabled={locked || pending}
            onChange={(version) => patch({ version })}
          />
          <VersionField
            id="release-frontend-version"
            label="前端版本"
            icon={<Monitor className="size-3.5" />}
            value={values.frontendVersion}
            disabled={locked || pending}
            onChange={(frontendVersion) => patch({ frontendVersion })}
          />
          <VersionField
            id="release-backend-version"
            label="后端版本"
            icon={<Server className="size-3.5" />}
            value={values.backendVersion}
            disabled={locked || pending}
            onChange={(backendVersion) => patch({ backendVersion })}
          />
          <DocFieldRow
            label="发版人"
            htmlFor="release-publisher"
            icon={<UserRound className="size-3.5" />}
          >
            <Input
              id="release-publisher"
              value={values.publisher}
              maxLength={50}
              disabled={readOnly || pending}
              className={DOC_INPUT_CLASS}
              onChange={(event) => patch({ publisher: event.target.value })}
            />
          </DocFieldRow>
        </div>
      </section>

      <section className="space-y-4 border-b border-border/70 py-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="release-summary" className={DOC_SECTION_LABEL_CLASS}>
              摘要
            </label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatNumber(values.summary.length)} / 120
            </span>
          </div>
          <Textarea
            id="release-summary"
            value={values.summary}
            disabled={readOnly || pending}
            maxLength={120}
            className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
            onChange={(event) => patch({ summary: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label htmlFor="release-content" className={DOC_SECTION_LABEL_CLASS}>
                更新说明
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatNumber(values.content.length)} / {formatNumber(4000)}
              </span>
            </div>
            <div
              role="group"
              aria-label="更新说明视图"
              className="inline-flex shrink-0 rounded-full border border-border bg-muted/40 p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={contentMode === "edit"}
                className={cn(
                  "cursor-pointer rounded-full px-2.5 py-1 transition-colors",
                  contentMode === "edit"
                    ? "bg-background font-medium text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setContentMode("edit")}
              >
                编辑
              </button>
              <button
                type="button"
                aria-pressed={contentMode === "preview"}
                className={cn(
                  "cursor-pointer rounded-full px-2.5 py-1 transition-colors",
                  contentMode === "preview"
                    ? "bg-background font-medium text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setContentMode("preview")}
              >
                预览
              </button>
            </div>
          </div>
          {contentMode === "edit" ? (
            <Textarea
              id="release-content"
              value={values.content}
              disabled={readOnly || pending}
              maxLength={4000}
              rows={12}
              className={cn(DOC_TEXTAREA_CLASS, "min-h-56 resize-y")}
              onChange={(event) => patch({ content: event.target.value })}
            />
          ) : (
            <div className="min-h-56 rounded-xl border border-border/80 bg-muted/20 p-4">
              {values.content.trim() ? (
                <ReleaseMarkdown text={values.content} />
              ) : (
                <p className="text-sm text-muted-foreground">暂无更新说明</p>
              )}
            </div>
          )}
        </div>
      </section>

      <FieldError message={error} className="mt-3 min-h-5 text-sm leading-5" />
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="ghost"
          className="rounded-full"
          nativeButton={false}
          render={<Link to={returnTo!} state={location.state} />}
        >
          返回
        </Button>
        {mode === "published" ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={pending}
            onClick={onWithdraw}
          >
            撤回
          </Button>
        ) : null}
        {mode !== "withdrawn" ? (
          <Button type="submit" variant="outline" className="rounded-full" disabled={pending}>
            {mode === "published" ? "保存" : "保存草稿"}
          </Button>
        ) : null}
        {mode === "create" || mode === "draft" ? (
          <Button type="button" className="rounded-full" disabled={pending} onClick={onPublish}>
            发布
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function VersionField({
  id,
  label,
  icon,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  icon: ReactElement;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <DocFieldRow label={label} htmlFor={id} icon={icon}>
      <Input
        id={id}
        value={value}
        maxLength={32}
        disabled={disabled}
        className={cn(DOC_INPUT_CLASS, "tabular-nums")}
        onChange={(event) => onChange(event.target.value)}
      />
    </DocFieldRow>
  );
}
