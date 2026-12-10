import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from "react";
import { z } from "zod";
import { useNavigate } from "react-router";
import { KeyRound, Lock, Mail, ShieldCheck, UserRound } from "lucide-react";

import { sendVerificationCode } from "@/api/auth";
import { bindEmail, changePassword, updateMyInfo } from "@/api/user";
import { DocFieldRow } from "@/components/DocForm";
import { $tip } from "@/components/tip";
import FieldError from "@/components/FieldError";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DOC_INPUT_CLASS, DOC_SUB_PANEL_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useUploadFile } from "@/hooks/useUploadFile";
import { STATIC_IMAGE_ACCEPT, STATIC_IMAGE_ACCEPT_ATTR } from "@/lib/imageCrop";
import { NICKNAME_MAX_LENGTH, nicknameFieldError, normalizeNickname } from "@/lib/nickname";
import { NEW_PASSWORD_HINT, newPasswordError } from "@/lib/password";
import { clearSession, getSessionSnapshot } from "@/lib/session";

const bindEmailSchema = z.string().max(100, "邮箱最多 100 个字符").email("请输入有效的邮箱地址");
const bindCodeSchema = z.string().regex(/^[A-Z0-9]{6}$/, "请输入 6 位大写字母或数字验证码");

export default function AccountSettingsPage(): ReactElement {
  const navigate = useNavigate();
  const { user, isLoading } = useCurrentUser();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const { uploading: isUploadingAvatar, uploadFile } = useUploadFile();
  const updateProfile = useApiMutation({
    scope: "account",
    mutationFn: updateMyInfo,
    invalidate: [["currentUser"]],
  });
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [editingPassword, setEditingPassword] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const passwordMutation = useApiMutation({ scope: "account", mutationFn: changePassword });
  const [bindingEmail, setBindingEmail] = useState(false);
  const [bindEmailAddress, setBindEmailAddress] = useState("");
  const [bindCode, setBindCode] = useState("");
  const [bindErrors, setBindErrors] = useState<{ email?: string; code?: string }>({});
  const [bindCountdown, setBindCountdown] = useState(0);
  const bindCountdownTimer = useRef<number | undefined>(undefined);
  const sendBindCode = useApiMutation({ scope: "account", mutationFn: sendVerificationCode });
  const bindEmailMutation = useApiMutation({
    scope: "account",
    mutationFn: bindEmail,
    invalidate: [["currentUser"]],
  });
  const bindEmailReady = bindEmailSchema.safeParse(bindEmailAddress).success;
  const emailBound = Boolean(user?.email?.trim());

  useEffect(() => {
    setNicknameDraft(user?.nickname ?? "");
  }, [user?.nickname]);

  useEffect(() => {
    return () => {
      clearInterval(bindCountdownTimer.current);
    };
  }, []);

  const handleChangeNickname = async (): Promise<void> => {
    const error = nicknameFieldError(nicknameDraft);
    setNicknameError(error);
    if (error) return;
    try {
      await updateProfile.mutateAsync({ nickname: normalizeNickname(nicknameDraft) });
    } catch {
      return;
    }
    $tip("昵称已更新", "success");
    setEditingNickname(false);
  };

  const handleStartNickname = (): void => {
    setNicknameDraft(user?.nickname ?? "");
    setNicknameError(null);
    setEditingNickname(true);
  };

  const handleCancelNickname = (): void => {
    setNicknameDraft(user?.nickname ?? "");
    setNicknameError(null);
    setEditingNickname(false);
  };

  const handleCancelPassword = (): void => {
    setOldPassword("");
    setNewPassword("");
    setEditingPassword(false);
  };

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user) return;
    try {
      const uploadedFile = await uploadFile(file, {
        bizType: "avatar",
        bizId: user.id,
        accept: [...STATIC_IMAGE_ACCEPT],
        maxSize: 5 * 1024 * 1024,
      });
      await updateProfile.mutateAsync({
        nickname: user.nickname || user.username,
        avatarFileId: uploadedFile.fileId,
      });
      $tip("头像已更新", "success");
    } catch {
      /* 上传和保存失败均由对应请求显示全局提示。 */
    }
  };

  const handleChangePassword = async (): Promise<void> => {
    if (!oldPassword.trim() || !newPassword.trim()) {
      $tip("请输入原密码和新密码", "error");
      return;
    }
    if (oldPassword.length < 6 || oldPassword.length > 20) {
      $tip("密码长度必须在6-20位之间", "error");
      return;
    }
    const newPasswordMessage = newPasswordError(newPassword);
    if (newPasswordMessage) {
      $tip(newPasswordMessage, "error");
      return;
    }
    const started = getSessionSnapshot();
    try {
      await passwordMutation.mutateAsync({ oldPassword, newPassword });
    } catch {
      return;
    }
    $tip("密码已修改", "success");
    if (getSessionSnapshot().appScope === started.appScope) {
      clearSession();
      void navigate("/login", { replace: true });
    }
  };

  const handleSendBindCode = async (): Promise<void> => {
    const parsed = bindEmailSchema.safeParse(bindEmailAddress);
    if (!parsed.success) {
      setBindErrors((current) => ({
        ...current,
        email: parsed.error.issues[0]?.message ?? "请输入有效的邮箱地址",
      }));
      return;
    }
    try {
      await sendBindCode.mutateAsync({ email: parsed.data, businessType: "BIND_EMAIL" });
    } catch {
      return;
    }
    $tip("验证码已发送", "success");
    setBindErrors((current) => ({ ...current, email: undefined }));
    clearInterval(bindCountdownTimer.current);
    setBindCountdown(60);
    bindCountdownTimer.current = window.setInterval(() => {
      setBindCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(bindCountdownTimer.current);
          bindCountdownTimer.current = undefined;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleBindEmail = async (): Promise<void> => {
    const parsedEmail = bindEmailSchema.safeParse(bindEmailAddress);
    const parsedCode = bindCodeSchema.safeParse(bindCode);
    if (!parsedEmail.success || !parsedCode.success) {
      setBindErrors({
        email: parsedEmail.success ? undefined : parsedEmail.error.issues[0]?.message,
        code: parsedCode.success ? undefined : parsedCode.error.issues[0]?.message,
      });
      return;
    }
    try {
      await bindEmailMutation.mutateAsync({ email: parsedEmail.data, code: parsedCode.data });
    } catch {
      return;
    }
    $tip("邮箱已绑定", "success");
    setBindEmailAddress("");
    setBindCode("");
    setBindErrors({});
    setBindingEmail(false);
  };

  const handleCancelBindEmail = (): void => {
    setBindEmailAddress("");
    setBindCode("");
    setBindErrors({});
    setBindingEmail(false);
  };

  if (isLoading || !user) {
    return <p className="text-sm text-muted-foreground">正在加载个人设置</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">账号与安全</h1>

      <section className="@container flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <div className="flex items-start gap-4">
          <input
            ref={avatarInputRef}
            type="file"
            className="hidden"
            accept={STATIC_IMAGE_ACCEPT_ATTR}
            onChange={handleAvatarChange}
          />
          <Avatar size="lg" className="size-14 ring-1 ring-border">
            <AvatarImage src={user.avatarUrl} alt="" />
            <AvatarFallback>
              <UserRound className="size-6" />
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {editingNickname ? (
              <div className="flex flex-col gap-3">
                <Input
                  id="nickname"
                  aria-label="昵称"
                  value={nicknameDraft}
                  maxLength={NICKNAME_MAX_LENGTH}
                  autoComplete="nickname"
                  aria-invalid={Boolean(nicknameError)}
                  aria-describedby={nicknameError ? "nickname-error" : undefined}
                  className={cn(DOC_INPUT_CLASS, nicknameError && "border-destructive")}
                  onChange={(event) => {
                    const next = event.target.value;
                    setNicknameDraft(next);
                    if (nicknameError) setNicknameError(nicknameFieldError(next));
                  }}
                />
                <FieldError id="nickname-error" message={nicknameError} />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="rounded-full"
                    onClick={() => void handleChangeNickname()}
                    disabled={updateProfile.isPending || isUploadingAvatar}
                  >
                    <StableButtonLabel
                      active={updateProfile.isPending ? "保存中..." : "保存"}
                      labels={["保存", "保存中..."]}
                    />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-full"
                    onClick={handleCancelNickname}
                    disabled={updateProfile.isPending}
                  >
                    取消
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span
                  className="truncate text-base font-medium text-foreground"
                  title={user.nickname?.trim() || "未设置昵称"}
                >
                  {user.nickname?.trim() || "未设置昵称"}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-full"
                  onClick={handleStartNickname}
                >
                  修改昵称
                </Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground wrap-anywhere">用户名 {user.username}</p>
            <p className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
              <span className="min-w-0 wrap-anywhere">邮箱 {user.email?.trim() || "未绑定"}</span>
              {emailBound || bindingEmail ? null : (
                <Button
                  size="xs"
                  variant="link"
                  className="h-auto p-0 text-xs"
                  onClick={() => setBindingEmail(true)}
                >
                  绑定
                </Button>
              )}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-1 w-fit rounded-full"
              disabled={isUploadingAvatar || updateProfile.isPending}
              onClick={() => avatarInputRef.current?.click()}
            >
              更换头像
            </Button>
          </div>
        </div>
        {!emailBound && bindingEmail ? (
          <div className={cn("@container flex flex-col gap-3", DOC_SUB_PANEL_CLASS)}>
            <div className="flex flex-col gap-0.5">
              <DocFieldRow
                label="邮箱"
                htmlFor="bind-email"
                icon={<Mail className="size-3.5" />}
                invalid={Boolean(bindErrors.email)}
                compact
              >
                <Input
                  id="bind-email"
                  type="email"
                  value={bindEmailAddress}
                  maxLength={100}
                  autoComplete="email"
                  className={cn(DOC_INPUT_CLASS, bindErrors.email && "border-destructive")}
                  onChange={(event) => {
                    setBindEmailAddress(event.target.value);
                    setBindErrors((current) => ({ ...current, email: undefined }));
                  }}
                />
                <FieldError message={bindErrors.email} />
              </DocFieldRow>
              <DocFieldRow
                label="验证码"
                htmlFor="bind-code"
                icon={<ShieldCheck className="size-3.5" />}
                invalid={Boolean(bindErrors.code)}
                compact
              >
                <div className="flex items-center gap-2">
                  <Input
                    id="bind-code"
                    value={bindCode}
                    maxLength={6}
                    autoComplete="one-time-code"
                    placeholder="请输入 6 位大写字母或数字验证码"
                    className={cn(DOC_INPUT_CLASS, bindErrors.code && "border-destructive")}
                    onChange={(event) => {
                      setBindCode(event.target.value.toUpperCase());
                      setBindErrors((current) => ({ ...current, code: undefined }));
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-w-14 shrink-0 rounded-full tabular-nums"
                    onClick={() => void handleSendBindCode()}
                    disabled={!bindEmailReady || bindCountdown > 0 || sendBindCode.isPending}
                  >
                    {bindCountdown > 0 ? `${bindCountdown}s` : "发送"}
                  </Button>
                </div>
                <FieldError message={bindErrors.code} />
              </DocFieldRow>
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => void handleBindEmail()}
                disabled={bindEmailMutation.isPending}
              >
                <StableButtonLabel
                  active={bindEmailMutation.isPending ? "绑定中..." : "绑定邮箱"}
                  labels={["绑定邮箱", "绑定中..."]}
                />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full"
                onClick={handleCancelBindEmail}
              >
                取消
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="@container flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-medium text-foreground">修改密码</h2>
          {editingPassword ? null : (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => setEditingPassword(true)}
            >
              修改
            </Button>
          )}
        </div>
        {editingPassword ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              {NEW_PASSWORD_HINT}。修改成功后，全部设备需要重新登录。
            </p>
            <div className="flex flex-col gap-0.5">
              <DocFieldRow
                label="原密码"
                htmlFor="old-password"
                icon={<Lock className="size-3.5" />}
                compact
              >
                <Input
                  id="old-password"
                  type="password"
                  value={oldPassword}
                  maxLength={20}
                  autoComplete="current-password"
                  className={DOC_INPUT_CLASS}
                  onChange={(event) => setOldPassword(event.target.value)}
                />
              </DocFieldRow>
              <DocFieldRow
                label="新密码"
                htmlFor="new-password"
                icon={<KeyRound className="size-3.5" />}
                compact
              >
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  maxLength={20}
                  autoComplete="new-password"
                  className={DOC_INPUT_CLASS}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </DocFieldRow>
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => void handleChangePassword()}
                disabled={passwordMutation.isPending}
              >
                <StableButtonLabel
                  active={passwordMutation.isPending ? "修改中..." : "保存"}
                  labels={["保存", "修改中..."]}
                />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full"
                onClick={handleCancelPassword}
                disabled={passwordMutation.isPending}
              >
                取消
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
