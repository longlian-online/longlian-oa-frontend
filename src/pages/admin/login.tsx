import { useState } from "react";
import { useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";

import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { adminLogin, verifyAdminMfaLogin } from "@/api/auth";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAdminSession } from "@/lib/session";
import type { MfaVerifyMethod } from "@/types/auth";

const adminLoginSchema = z.object({
  username: z.string().min(1, "请输入管理员账号").max(32, "账号最多32个字符"),
  password: z.string().min(6, "密码至少6个字符").max(64, "密码最多64个字符"),
});

type AdminLoginFormData = z.infer<typeof adminLoginSchema>;

interface MfaChallengeState {
  token: string;
  methods: string[];
}

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const loginMutation = useApiMutation({ scope: "public", mutationFn: adminLogin });
  const verifyMfaMutation = useApiMutation({ scope: "public", mutationFn: verifyAdminMfaLogin });
  const isLoading = loginMutation.isPending || verifyMfaMutation.isPending;
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [mfaMethod, setMfaMethod] = useState<MfaVerifyMethod>("TOTP");
  const [mfaCode, setMfaCode] = useState("");

  const form = useForm<AdminLoginFormData>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const handleSubmit = async (data: AdminLoginFormData): Promise<void> => {
    try {
      const result = await loginMutation.mutateAsync(data);
      if (result.mfaRequired && result.mfaChallengeToken) {
        const methods = result.mfaMethods ?? ["TOTP", "RECOVERY_CODE"];
        setMfaChallenge({ token: result.mfaChallengeToken, methods });
        setMfaMethod(methods.includes("TOTP") ? "TOTP" : "RECOVERY_CODE");
        setMfaCode("");
        return;
      }
      saveAdminSession(result);
      $tip("管理员登录成功", "success");
      void navigate("/admin", { replace: true });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  const handleVerifyMfa = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!mfaChallenge) return;
    const trimmed = mfaCode.trim();
    if (!trimmed) {
      $tip(mfaMethod === "TOTP" ? "请输入 6 位动态验证码" : "请输入一次性恢复码", "error");
      return;
    }
    try {
      const result = await verifyMfaMutation.mutateAsync({
        challengeToken: mfaChallenge.token,
        method: mfaMethod,
        code: trimmed,
      });
      saveAdminSession(result);
      if (typeof result.remainingRecoveryCodes === "number") {
        $tip(
          `登录成功，剩余 ${result.remainingRecoveryCodes} 组可用恢复码`,
          result.remainingRecoveryCodes <= 2 ? "warning" : "success",
        );
      } else {
        $tip("管理员登录成功", "success");
      }
      void navigate("/admin", { replace: true });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  const canUseRecovery = mfaChallenge?.methods.includes("RECOVERY_CODE") ?? false;
  const canUseTotp = mfaChallenge?.methods.includes("TOTP") ?? false;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="fixed right-5 top-5 z-10 rounded-full border border-border bg-card/85 p-1 shadow-[0_1px_3px_rgb(0_0_0/0.04)] backdrop-blur-sm dark:shadow-none">
        <ThemeToggle className="rounded-full" />
      </div>
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center">
          <img
            src="/logo-full.webp"
            alt="白箱"
            width={48}
            height={48}
            className="mb-4 h-12 w-12 object-contain"
          />
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {mfaChallenge ? "两步验证" : "管理员登录"}
          </h1>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          {mfaChallenge ? (
            <form onSubmit={(event) => void handleVerifyMfa(event)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-mfa-code" className="text-xs font-medium text-foreground/80">
                  {mfaMethod === "TOTP" ? "6 位动态验证码" : "一次性恢复码"}
                </Label>
                <Input
                  id="admin-mfa-code"
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode={mfaMethod === "TOTP" ? "numeric" : "text"}
                  maxLength={mfaMethod === "TOTP" ? 6 : 16}
                  placeholder={mfaMethod === "TOTP" ? "请输入 6 位数字" : "XXXX-XXXX"}
                  className="h-10 font-mono tracking-widest"
                  value={mfaCode}
                  onChange={(event) => setMfaCode(event.target.value)}
                />
              </div>

              <Button type="submit" className="mt-2 h-10 w-full rounded-full" disabled={isLoading}>
                {isLoading ? "验证中..." : "验证并登录"}
              </Button>

              <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallenge(null);
                    setMfaCode("");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  返回重新登录
                </button>
                {mfaMethod === "TOTP" && canUseRecovery && (
                  <button
                    type="button"
                    onClick={() => {
                      setMfaMethod("RECOVERY_CODE");
                      setMfaCode("");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <KeyRound className="size-3.5" />
                    使用恢复码
                  </button>
                )}
                {mfaMethod === "RECOVERY_CODE" && canUseTotp && (
                  <button
                    type="button"
                    onClick={() => {
                      setMfaMethod("TOTP");
                      setMfaCode("");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <ShieldCheck className="size-3.5" />
                    使用动态验证码
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-username" className="text-xs font-medium text-foreground/80">
                  管理员账号
                </Label>
                <Input
                  id="admin-username"
                  autoComplete="username"
                  placeholder="请输入管理员账号"
                  className="h-10"
                  {...form.register("username")}
                />
                {form.formState.errors.username && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password" className="text-xs font-medium text-foreground/80">
                  密码
                </Label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    className="h-10 pr-10"
                    {...form.register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden="true" className="size-4" />
                    ) : (
                      <Eye aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </div>
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="mt-2 h-10 w-full rounded-full" disabled={isLoading}>
                {isLoading ? "登录中..." : "登录管理端"}
              </Button>
            </form>
          )}

          <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
            <button
              type="button"
              onClick={() => void navigate("/login")}
              className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
            >
              返回用户端登录
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
