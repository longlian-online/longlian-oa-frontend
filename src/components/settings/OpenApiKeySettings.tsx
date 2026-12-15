import { useState, type ReactElement } from "react";
import { KeyRound, LoaderCircle, Plus, RotateCw } from "lucide-react";

import { ApiError } from "@/api/apiError";
import { createOpenApiKey, listOpenApiKeys, revokeOpenApiKey } from "@/api/openApiKey";
import { DocFieldRow } from "@/components/DocForm";
import { $tip } from "@/components/tip";
import FieldError from "@/components/FieldError";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/hooks/useConfirm";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { DOC_INPUT_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { OpenApiKeyVO } from "@/types/openApiKey";

const OPEN_API_KEYS_KEY = ["openApiKeys"] as const;

interface CreatedKey {
  name: string;
  key: string;
}

function handleFailure(error: unknown, fallback: string): void {
  if (error instanceof ApiError) {
    error.silence();
    $tip(error.message, "error");
  } else {
    $tip(fallback, "error");
  }
}

/** 单条密钥：名称 + 吊销一行，创建时间/最近使用分行展示。 */
function KeyRow({
  apiKey,
  revocable,
  onRevoke,
}: {
  apiKey: OpenApiKeyVO;
  revocable: boolean;
  onRevoke: () => void;
}): ReactElement {
  return (
    <li className="rounded-xl border border-border bg-background/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-foreground" title={apiKey.name}>
          {apiKey.name}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!revocable}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={onRevoke}
        >
          吊销
        </Button>
      </div>
      <dl className="mt-2.5 flex flex-col gap-1.5 border-t border-border/70 pt-2.5 text-xs">
        <div className="flex gap-3">
          <dt className="w-16 shrink-0 text-muted-foreground">创建时间</dt>
          <dd className="text-foreground/80 tabular-nums">{formatDate(apiKey.createdAt)}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-16 shrink-0 text-muted-foreground">最近使用</dt>
          <dd className="text-foreground/80 tabular-nums">
            {apiKey.lastUsedAt ? formatDate(apiKey.lastUsedAt) : "从未使用"}
          </dd>
        </div>
      </dl>
    </li>
  );
}

/** 组织设置页内「OpenAPI 密钥」一节的内容：按目标组织直接创建与吊销。 */
export default function OpenApiKeySettings({ orgId }: { orgId: string }): ReactElement | null {
  const confirm = useConfirm();
  const groupsQuery = useApiQuery({
    key: OPEN_API_KEYS_KEY,
    queryFn: listOpenApiKeys,
    scope: "account",
    staleTime: 0,
    refetchOnMount: true,
  });
  const createMutation = useApiMutation({
    key: OPEN_API_KEYS_KEY,
    mutationFn: (dto: { name: string }) => createOpenApiKey(dto, orgId),
    invalidate: [OPEN_API_KEYS_KEY],
    scope: "account",
  });
  const revokeMutation = useApiMutation({
    key: OPEN_API_KEYS_KEY,
    mutationFn: (id: string) => revokeOpenApiKey(id, orgId),
    invalidate: [OPEN_API_KEYS_KEY],
    scope: "account",
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogStage, setDialogStage] = useState<"form" | "created">("form");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const busy = createMutation.isPending || revokeMutation.isPending;

  const group = groupsQuery.data?.find((entry) => entry.orgId === orgId);
  const atLimit = group !== undefined && group.keys.length >= group.maxKeys;

  function closeDialog(): void {
    setDialogOpen(false);
    setDialogStage("form");
    setCreated(null);
    setName("");
    setNameError(null);
  }

  async function handleCreate(): Promise<void> {
    const trimmed = name.trim();
    if (trimmed === "") {
      setNameError("名称不能为空");
      return;
    }
    if (trimmed.length > 50) {
      setNameError("名称最多 50 个字符");
      return;
    }
    setNameError(null);
    try {
      const result = await createMutation.mutateAsync({ name: trimmed });
      trackEvent("openapi_key_action", { action: "create" });
      setCreated({ name: trimmed, key: result.key });
      setDialogStage("created");
    } catch (error) {
      handleFailure(error, "创建失败，请稍后重试");
    }
  }

  async function handleRevoke(apiKey: OpenApiKeyVO): Promise<void> {
    const confirmed = await confirm({
      title: "吊销密钥？",
      description: `吊销后「${apiKey.name}」立即失效，不可恢复。`,
      confirmText: "吊销",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await revokeMutation.mutateAsync(apiKey.id);
      trackEvent("openapi_key_action", { action: "revoke" });
    } catch (error) {
      handleFailure(error, "吊销失败，请稍后重试");
    }
  }

  async function handleCopy(): Promise<void> {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.key);
      $tip("已复制到剪贴板", "success");
    } catch {
      $tip("复制失败，请手动复制", "error");
    }
  }

  const dialog = (
    <Dialog
      open={dialogOpen}
      onOpenChange={(open) => {
        if (!open) closeDialog();
      }}
    >
      <DialogContent showCloseButton={false} className="max-w-md">
        {dialogStage === "form" ? (
          <>
            <DialogHeader>
              <DialogTitle>新建 OpenAPI 密钥</DialogTitle>
              <DialogDescription>
                {group ? `每个组织最多 ${group.maxKeys} 个。` : null}
                创建后完整密钥只展示一次，关闭后无法再查看。
              </DialogDescription>
            </DialogHeader>
            <form
              noValidate
              className="@container flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void handleCreate();
              }}
            >
              <DocFieldRow
                label="名称"
                htmlFor="openapi-key-name"
                icon={<KeyRound className="size-3.5" />}
                invalid={nameError !== null}
                required
                compact
              >
                <Input
                  id="openapi-key-name"
                  value={name}
                  maxLength={50}
                  className={cn(DOC_INPUT_CLASS, nameError !== null && "border-destructive")}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (nameError !== null) setNameError(null);
                  }}
                />
              </DocFieldRow>
              <FieldError id="openapi-key-name-error" message={nameError} />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={closeDialog}
                >
                  取消
                </Button>
                <Button type="submit" className="rounded-full" disabled={createMutation.isPending}>
                  <StableButtonLabel
                    active={createMutation.isPending ? "创建中..." : "创建"}
                    labels={["创建", "创建中..."]}
                  />
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>密钥已创建</DialogTitle>
              <DialogDescription>
                {created === null
                  ? null
                  : `「${created.name}」的完整密钥仅展示这一次，请立即复制保存：`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-xl border border-border bg-muted/60 p-3 font-mono text-xs break-all text-foreground">
                {created?.key}
              </code>
              <Button variant="outline" className="rounded-full" onClick={() => void handleCopy()}>
                复制
              </Button>
            </div>
            <DialogFooter>
              <Button className="rounded-full" onClick={closeDialog}>
                完成
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );

  if (groupsQuery.isError) {
    return (
      <Button
        variant="outline"
        className="w-fit"
        disabled={groupsQuery.isFetching}
        onClick={() => void groupsQuery.refetch()}
      >
        <RotateCw aria-hidden="true" />
        密钥列表加载失败，重试
      </Button>
    );
  }
  if (groupsQuery.data === undefined) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        正在读取密钥列表
      </p>
    );
  }
  if (!group) {
    // 后端按成员资格返回分组；缺组（如列表缓存滞后）按空态展示，不影响创建入口
    return (
      <div className="flex flex-col gap-3">
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={busy}
          onClick={() => {
            setDialogStage("form");
            setDialogOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          新建密钥
        </Button>
        <p className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          还没有密钥，点击上方按钮新建
        </p>
        {dialog}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          已用 {group.keys.length}/{group.maxKeys}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={busy || atLimit}
          title={atLimit ? "已达上限，请先吊销不用的密钥" : undefined}
          onClick={() => {
            setDialogStage("form");
            setDialogOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          新建密钥
        </Button>
      </div>
      {group.keys.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          还没有密钥，点击上方按钮新建
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {group.keys.map((apiKey) => (
            <KeyRow
              key={apiKey.id}
              apiKey={apiKey}
              revocable={!busy}
              onRevoke={() => void handleRevoke(apiKey)}
            />
          ))}
        </ul>
      )}
      {dialog}
    </div>
  );
}
