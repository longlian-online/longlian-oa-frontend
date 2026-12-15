import { useState, type ReactElement } from "react";
import { Link2 } from "lucide-react";

import { ApiError } from "@/api/apiError";
import { createOrgWebhook, updateOrgWebhook } from "@/api/orgWebhook";
import { DocFieldRow, DocTitleField } from "@/components/DocForm";
import { $tip } from "@/components/tip";
import FieldError from "@/components/FieldError";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { trackEvent } from "@/lib/analytics";
import {
  DOC_COMPACT_TITLE_INPUT_CLASS,
  DOC_INPUT_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_SUB_PANEL_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { ORG_WEBHOOKS_QUERY_KEY } from "@/queries/orgWebhook";
import {
  WEBHOOK_EVENT_GROUPS,
  WEBHOOK_WILDCARD_EVENT,
  type OrgWebhookEndpointVO,
} from "@/types/orgWebhook";

interface WebhookFormDialogProps {
  open: boolean;
  editingEndpoint: OrgWebhookEndpointVO | null;
  onClose: () => void;
  onCreatedSecret: (name: string, secret: string) => void;
}

function validateUrl(raw: string, allowHttp: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "投递地址不能为空";
  if (trimmed.length > 500) return "投递地址最多 500 个字符";
  try {
    const parsed = new URL(trimmed);
    if (allowHttp) {
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return "仅支持 HTTP/HTTPS 协议";
      }
    } else {
      if (parsed.protocol !== "https:") return "仅支持 HTTPS 协议";
      if (parsed.port && parsed.port !== "443") return "仅允许 443 端口";
    }
    return null;
  } catch {
    return "投递地址格式无效";
  }
}

export default function WebhookFormDialog({
  open,
  editingEndpoint,
  onClose,
  onCreatedSecret,
}: WebhookFormDialogProps): ReactElement {
  const isEditing = editingEndpoint !== null;
  const [name, setName] = useState(editingEndpoint?.name ?? "");
  const [url, setUrl] = useState(editingEndpoint?.url ?? "");
  const [allowHttp, setAllowHttp] = useState(editingEndpoint?.allowHttp ?? false);
  const [selectedEvents, setSelectedEvents] = useState<string[]>(
    editingEndpoint?.events ?? [WEBHOOK_WILDCARD_EVENT],
  );
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useApiMutation({
    mutationFn: createOrgWebhook,
    invalidate: [ORG_WEBHOOKS_QUERY_KEY],
  });
  const updateMutation = useApiMutation({
    mutationFn: (input: {
      id: string;
      name: string;
      url: string;
      allowHttp: boolean;
      events: string[];
      enabled?: boolean;
    }) =>
      updateOrgWebhook(input.id, {
        name: input.name,
        url: input.url,
        allowHttp: input.allowHttp,
        events: input.events,
        enabled: input.enabled,
      }),
    invalidate: [ORG_WEBHOOKS_QUERY_KEY],
  });

  const busy = createMutation.isPending || updateMutation.isPending;
  const allSelected = selectedEvents.includes(WEBHOOK_WILDCARD_EVENT);

  function toggleWildcard(): void {
    setFormError(null);
    setSelectedEvents((prev) =>
      prev.includes(WEBHOOK_WILDCARD_EVENT) ? [] : [WEBHOOK_WILDCARD_EVENT],
    );
  }

  function toggleEvent(eventType: string): void {
    setFormError(null);
    setSelectedEvents((prev) => {
      const withoutWildcard = prev.filter((item) => item !== WEBHOOK_WILDCARD_EVENT);
      if (withoutWildcard.includes(eventType)) {
        return withoutWildcard.filter((item) => item !== eventType);
      }
      return [...withoutWildcard, eventType];
    });
  }

  async function handleSubmit(): Promise<void> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError("名称不能为空");
      return;
    }
    if (trimmedName.length > 50) {
      setFormError("名称最多 50 个字符");
      return;
    }
    const urlError = validateUrl(url, allowHttp);
    if (urlError !== null) {
      setFormError(urlError);
      return;
    }
    if (selectedEvents.length === 0) {
      setFormError("请至少选择一个订阅事件");
      return;
    }
    setFormError(null);

    try {
      if (isEditing) {
        await updateMutation.mutateAsync({
          id: editingEndpoint.id,
          name: trimmedName,
          url: url.trim(),
          allowHttp,
          events: selectedEvents,
        });
        trackEvent("org_webhook_action", { action: "update" });
        $tip("已更新端点", "success");
        onClose();
      } else {
        const result = await createMutation.mutateAsync({
          name: trimmedName,
          url: url.trim(),
          allowHttp,
          events: selectedEvents,
        });
        trackEvent("org_webhook_action", { action: "create" });
        onClose();
        onCreatedSecret(trimmedName, result.secret);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        error.silence();
        setFormError(error.message);
      } else {
        setFormError(isEditing ? "更新失败，请稍后重试" : "创建失败，请稍后重试");
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "编辑 Webhook 端点" : "新建 Webhook 端点"}</DialogTitle>
        </DialogHeader>
        <form
          className="@container flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          <DocTitleField label="名称" htmlFor="webhook-name" required>
            <Input
              id="webhook-name"
              maxLength={50}
              value={name}
              className={DOC_COMPACT_TITLE_INPUT_CLASS}
              onChange={(event) => {
                setName(event.target.value);
                if (formError !== null) setFormError(null);
              }}
            />
          </DocTitleField>

          <DocFieldRow
            label="投递地址"
            htmlFor="webhook-url"
            icon={<Link2 className="size-3.5" />}
            align="start"
            required
            compact
          >
            <Input
              id="webhook-url"
              maxLength={500}
              placeholder={allowHttp ? "https:// 或 http://" : "https://"}
              value={url}
              className={cn(DOC_INPUT_CLASS, "font-mono")}
              onChange={(event) => {
                setUrl(event.target.value);
                if (formError !== null) setFormError(null);
              }}
            />
            <label className="mt-1 flex cursor-pointer items-center gap-2 px-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={allowHttp}
                onChange={(event) => {
                  setAllowHttp(event.target.checked);
                  if (formError !== null) setFormError(null);
                }}
                className="size-3.5 accent-primary"
              />
              <span>允许 HTTP 协议（含非 443 端口）</span>
            </label>
          </DocFieldRow>

          <div className="flex flex-col gap-2 border-t border-border/70 pt-4">
            <span className={DOC_SECTION_LABEL_CLASS}>订阅事件</span>
            <div className={cn("flex flex-col gap-3", DOC_SUB_PANEL_CLASS)}>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleWildcard}
                  className="size-4 accent-primary"
                />
                <span>全部事件 (*)</span>
              </label>

              {WEBHOOK_EVENT_GROUPS.map((group) => (
                <div
                  key={group.group}
                  className="flex flex-col gap-1.5 border-t border-border/60 pt-2"
                >
                  <span className="text-xs font-medium text-muted-foreground">{group.group}</span>
                  <div className="grid grid-cols-1 gap-1.5 @min-[22rem]:grid-cols-2">
                    {group.options.map((option) => (
                      <label
                        key={option.value}
                        className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                      >
                        <input
                          type="checkbox"
                          checked={allSelected || selectedEvents.includes(option.value)}
                          disabled={allSelected}
                          onChange={() => toggleEvent(option.value)}
                          className="size-3.5 accent-primary"
                        />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <FieldError message={formError} className="min-h-5 text-sm leading-5 wrap-anywhere" />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={onClose}
              disabled={busy}
            >
              取消
            </Button>
            <Button type="submit" className="rounded-full" disabled={busy}>
              <StableButtonLabel
                active={
                  busy ? (isEditing ? "保存中..." : "创建中...") : isEditing ? "保存" : "创建"
                }
                labels={isEditing ? ["保存", "保存中..."] : ["创建", "创建中..."]}
              />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
