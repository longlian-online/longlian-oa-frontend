import { useMemo, useState } from "react";
import { Copy, Download, KeyRound, Loader2, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";

import {
  confirmAdminTotpSetup,
  disableAdminMfa,
  initAdminTotpSetup,
  regenerateAdminRecoveryCodes,
} from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatDate } from "@/lib/format";
import { generateQrMatrix } from "@/lib/qrcode";
import { saveAdminToken } from "@/lib/session";
import { adminMfaStatusQuery } from "@/queries/admin";
import type { MfaTotpInitVO } from "@/types/admin";
import type { MfaVerifyMethod } from "@/types/auth";

function QrCodeSvg({ value }: { value: string }) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const quiet = 4;
  const size = matrix.length + quiet * 2;
  const cells: string[] = [];
  matrix.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (dark) {
        cells.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    });
  });

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="size-48 rounded-xl border border-border bg-white p-2"
      role="img"
      aria-label="两步验证二维码"
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={cells.join("")} fill="#000000" />
    </svg>
  );
}

export default function AdminSecurityPage() {
  const statusQuery = useApiQuery(adminMfaStatusQuery());
  const status = statusQuery.data;

  const initMutation = useApiMutation({
    scope: "admin",
    mutationFn: initAdminTotpSetup,
  });
  const confirmMutation = useApiMutation<
    Awaited<ReturnType<typeof confirmAdminTotpSetup>>,
    Parameters<typeof confirmAdminTotpSetup>
  >({
    scope: "admin",
    mutationFn: (args) => confirmAdminTotpSetup(...args),
    invalidate: [["adminMfaStatus"], ["adminAdmins"]],
  });
  const regenerateMutation = useApiMutation({
    scope: "admin",
    mutationFn: regenerateAdminRecoveryCodes,
    invalidate: [["adminMfaStatus"]],
  });
  const disableMutation = useApiMutation({
    scope: "admin",
    mutationFn: disableAdminMfa,
    invalidate: [["adminMfaStatus"], ["adminAdmins"]],
  });

  // 开启流程状态
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupPassword, setSetupPassword] = useState("");
  const [setupData, setSetupData] = useState<MfaTotpInitVO | null>(null);
  const [setupCode, setSetupCode] = useState("");

  // 恢复码一次性展示弹窗
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  // 重新生成恢复码弹窗
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenCode, setRegenCode] = useState("");

  // 关闭 2FA 弹窗
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableMethod, setDisableMethod] = useState<MfaVerifyMethod>("TOTP");
  const [disableCode, setDisableCode] = useState("");

  function closeSetupDialog(): void {
    setSetupOpen(false);
    setSetupPassword("");
    setSetupData(null);
    setSetupCode("");
  }

  async function handleInitSetup(): Promise<void> {
    if (!setupPassword) {
      $tip("请输入当前密码", "error");
      return;
    }
    try {
      const result = await initMutation.mutateAsync(setupPassword);
      setSetupData(result);
    } catch {
      /* QueryClient 统一提示错误 */
    }
  }

  async function handleConfirmSetup(): Promise<void> {
    if (!setupData) return;
    if (!/^\d{6}$/.test(setupCode.trim())) {
      $tip("请输入 6 位数字动态验证码", "error");
      return;
    }
    try {
      const result = await confirmMutation.mutateAsync([setupData.setupToken, setupCode.trim()]);
      closeSetupDialog();
      setRecoveryCodes(result.recoveryCodes);
      setSavedConfirmed(false);
      $tip("两步验证已开启", "success");
    } catch {
      /* QueryClient 统一提示错误 */
    }
  }

  async function handleRegenerate(): Promise<void> {
    if (!/^\d{6}$/.test(regenCode.trim())) {
      $tip("请输入 6 位数字动态验证码", "error");
      return;
    }
    try {
      const result = await regenerateMutation.mutateAsync(regenCode.trim());
      setRegenOpen(false);
      setRegenCode("");
      setRecoveryCodes(result.recoveryCodes);
      setSavedConfirmed(false);
      $tip("恢复码已重新生成", "success");
    } catch {
      /* QueryClient 统一提示错误 */
    }
  }

  async function handleDisable(): Promise<void> {
    if (!disablePassword) {
      $tip("请输入当前密码", "error");
      return;
    }
    if (!disableCode.trim()) {
      $tip(disableMethod === "TOTP" ? "请输入 6 位动态验证码" : "请输入一次性恢复码", "error");
      return;
    }
    try {
      const result = await disableMutation.mutateAsync({
        password: disablePassword,
        method: disableMethod,
        code: disableCode.trim(),
      });
      if (result.token) {
        saveAdminToken(result.token);
      }
      setDisableOpen(false);
      setDisablePassword("");
      setDisableCode("");
      $tip("两步验证已关闭", "success");
    } catch {
      /* QueryClient 统一提示错误 */
    }
  }

  async function handleCopyText(text: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      $tip(`已复制${label}`, "success");
    } catch {
      $tip("复制失败，请手动复制", "error");
    }
  }

  function handleDownloadCodes(codes: string[]): void {
    const content = `白箱管理端两步验证恢复码（每组仅可使用一次）\n\n${codes.join("\n")}\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "whitebox-admin-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminLayout title="账号安全">
      <div className="max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        {statusQuery.isError && !status ? (
          <Button variant="outline" onClick={() => void statusQuery.refetch()}>
            加载失败，重试
          </Button>
        ) : statusQuery.isLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            加载中...
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-muted/70 text-foreground">
                  <ShieldCheck className="size-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground">
                      两步验证（TOTP 验证器）
                    </h2>
                    <Badge
                      variant="outline"
                      className={
                        status?.enabled
                          ? "border-status-success/20 bg-status-success-soft text-status-success"
                          : "border-border bg-muted/60 text-muted-foreground"
                      }
                    >
                      {status?.enabled ? "已开启" : "未开启"}
                    </Badge>
                  </div>
                  {status?.enabled && (
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span>开启时间：{formatDate(status.enabledAt ?? undefined)}</span>
                      <span>剩余可用恢复码：{status.remainingRecoveryCodes} 组</span>
                    </div>
                  )}
                </div>
              </div>
              {!status?.enabled && (
                <Button type="button" onClick={() => setSetupOpen(true)}>
                  开启两步验证
                </Button>
              )}
            </div>

            {status?.enabled && (
              <div className="flex flex-wrap gap-3 border-t border-border pt-5">
                <Button type="button" variant="outline" onClick={() => setRegenOpen(true)}>
                  <RefreshCw className="size-4" />
                  重新生成恢复码
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setDisableMethod("TOTP");
                    setDisableOpen(true);
                  }}
                >
                  <ShieldOff className="size-4" />
                  关闭两步验证
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 开启 TOTP 弹窗 */}
      <Dialog
        open={setupOpen}
        onOpenChange={(open) => {
          if (!open) closeSetupDialog();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{setupData ? "扫码绑定验证器" : "核验当前密码"}</DialogTitle>
          </DialogHeader>
          {!setupData ? (
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="mfa-init-password">当前管理员密码 *</Label>
                <Input
                  id="mfa-init-password"
                  type="password"
                  value={setupPassword}
                  onChange={(event) => setSetupPassword(event.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <div className="flex justify-center">
                <QrCodeSvg value={setupData.otpauthUri} />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs text-muted-foreground">手动输入密钥</Label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs text-foreground">
                    {setupData.manualSecret}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyText(setupData.manualSecret, "密钥")}
                  >
                    <Copy className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="mfa-confirm-code">6 位动态验证码 *</Label>
                <Input
                  id="mfa-confirm-code"
                  inputMode="numeric"
                  maxLength={6}
                  className="font-mono tracking-widest"
                  value={setupCode}
                  onChange={(event) => setSetupCode(event.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeSetupDialog}>
              取消
            </Button>
            {!setupData ? (
              <Button
                type="button"
                disabled={initMutation.isPending}
                onClick={() => void handleInitSetup()}
              >
                {initMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                下一步
              </Button>
            ) : (
              <Button
                type="button"
                disabled={confirmMutation.isPending}
                onClick={() => void handleConfirmSetup()}
              >
                {confirmMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                确认开启
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 恢复码一次性展示弹窗 */}
      <Dialog
        open={recoveryCodes !== null}
        onOpenChange={(open) => {
          if (!open && savedConfirmed) {
            setRecoveryCodes(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>请保存一次性恢复码</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <p className="text-xs text-muted-foreground">
              恢复码仅展示这一次，每组仅可使用一次。设备丢失时可通过恢复码登录。
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/40 p-3 font-mono text-sm">
              {recoveryCodes?.map((code) => (
                <div key={code} className="text-center tracking-wider text-foreground">
                  {code}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() =>
                  recoveryCodes && void handleCopyText(recoveryCodes.join("\n"), "恢复码")
                }
              >
                <Copy className="size-4" />
                复制全部
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => recoveryCodes && handleDownloadCodes(recoveryCodes)}
              >
                <Download className="size-4" />
                下载文本
              </Button>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={savedConfirmed}
                onChange={(event) => setSavedConfirmed(event.target.checked)}
              />
              我已妥善保存以上恢复码
            </label>
          </div>
          <DialogFooter>
            <Button type="button" disabled={!savedConfirmed} onClick={() => setRecoveryCodes(null)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 重新生成恢复码弹窗 */}
      <Dialog
        open={regenOpen}
        onOpenChange={(open) => {
          setRegenOpen(open);
          if (!open) setRegenCode("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重新生成恢复码</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              重新生成后，之前的所有旧恢复码将立即失效。
            </p>
            <div className="grid gap-2">
              <Label htmlFor="mfa-regen-code">6 位动态验证码 *</Label>
              <Input
                id="mfa-regen-code"
                inputMode="numeric"
                maxLength={6}
                className="font-mono tracking-widest"
                value={regenCode}
                onChange={(event) => setRegenCode(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRegenOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={regenerateMutation.isPending}
              onClick={() => void handleRegenerate()}
            >
              {regenerateMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              重新生成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 关闭两步验证弹窗 */}
      <Dialog
        open={disableOpen}
        onOpenChange={(open) => {
          setDisableOpen(open);
          if (!open) {
            setDisablePassword("");
            setDisableCode("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>关闭两步验证</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="mfa-disable-password">当前管理员密码 *</Label>
              <Input
                id="mfa-disable-password"
                type="password"
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="mfa-disable-code">
                  {disableMethod === "TOTP" ? "6 位动态验证码 *" : "一次性恢复码 *"}
                </Label>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
                  onClick={() => {
                    setDisableMethod(disableMethod === "TOTP" ? "RECOVERY_CODE" : "TOTP");
                    setDisableCode("");
                  }}
                >
                  <KeyRound className="size-3.5" />
                  {disableMethod === "TOTP" ? "改用恢复码" : "改用动态验证码"}
                </button>
              </div>
              <Input
                id="mfa-disable-code"
                inputMode={disableMethod === "TOTP" ? "numeric" : "text"}
                maxLength={disableMethod === "TOTP" ? 6 : 16}
                className="font-mono tracking-widest"
                value={disableCode}
                onChange={(event) => setDisableCode(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDisableOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={disableMutation.isPending}
              onClick={() => void handleDisable()}
            >
              {disableMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              确认关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
