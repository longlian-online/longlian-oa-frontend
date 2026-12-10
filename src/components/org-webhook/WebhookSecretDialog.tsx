import type { ReactElement } from "react";

import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RevealedWebhookSecret {
  title: string;
  endpointName: string;
  secret: string;
}

export default function WebhookSecretDialog({
  secretInfo,
  onClose,
}: {
  secretInfo: RevealedWebhookSecret | null;
  onClose: () => void;
}): ReactElement {
  async function handleCopy(): Promise<void> {
    if (!secretInfo) return;
    try {
      await navigator.clipboard.writeText(secretInfo.secret);
      $tip("已复制到剪贴板", "success");
    } catch {
      $tip("复制失败，请手动复制", "error");
    }
  }

  return (
    <Dialog
      open={secretInfo !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{secretInfo?.title ?? "签名密钥"}</DialogTitle>
          <DialogDescription>
            {secretInfo
              ? `「${secretInfo.endpointName}」的签名密钥仅展示这一次，请立即复制保存：`
              : null}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 items-center gap-2">
          <code className="min-w-0 flex-1 rounded-xl border border-border bg-muted/60 p-3 font-mono text-xs break-all text-foreground">
            {secretInfo?.secret}
          </code>
          <Button variant="outline" className="shrink-0" onClick={() => void handleCopy()}>
            复制
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>完成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
