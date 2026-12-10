import { useState } from "react";
import { useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Eye, EyeOff } from "lucide-react";

import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { resetPassword, sendVerificationCode } from "@/api/auth";
import { DOC_FIELD_LABEL_CLASS, DOC_SOFT_INPUT_CLASS } from "@/lib/formStyles";
import { newPasswordSchema } from "@/lib/password";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const forgotPasswordSchema = z
  .object({
    email: z.string().email("请输入有效的邮箱地址").max(100, "邮箱最多100个字符"),
    code: z.string().regex(/^[A-Z0-9]{6}$/, "请输入 6 位大写字母或数字验证码"),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "请再次输入新密码").max(20, "密码最多20个字符"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const sendCode = useApiMutation({ scope: "public", mutationFn: sendVerificationCode });
  const isSending = sendCode.isPending;
  const reset = useApiMutation({ scope: "public", mutationFn: resetPassword });
  const isResetting = reset.isPending;
  const [hasSent, setHasSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const form = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
      code: "",
      password: "",
      confirmPassword: "",
    },
  });

  const handleSendCode = async (): Promise<void> => {
    const isEmailValid = await form.trigger("email");
    if (!isEmailValid) return;

    try {
      await sendCode.mutateAsync({
        email: form.getValues("email"),
        businessType: "FORGOT_PASSWORD",
      });
      setHasSent(true);
      $tip("验证码已发送", "success");
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  const handleSubmit = async (data: ForgotPasswordFormData): Promise<void> => {
    try {
      await reset.mutateAsync({
        email: data.email,
        code: data.code,
        password: data.password,
      });
      $tip("密码已重置，请使用新密码登录", "success");
      void navigate("/login", { replace: true });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 pt-16 pb-10">
      <div className="absolute right-5 top-4 z-10 rounded-full border border-border bg-card/85 p-1 shadow-[0_1px_3px_rgb(0_0_0/0.04)] backdrop-blur-sm dark:shadow-none">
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
          <h1 className="text-xl font-semibold tracking-tight text-foreground">找回密码</h1>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="email" className={DOC_FIELD_LABEL_CLASS}>
                邮箱
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                maxLength={100}
                placeholder="请输入邮箱"
                className={DOC_SOFT_INPUT_CLASS}
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="code" className={DOC_FIELD_LABEL_CLASS}>
                验证码
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="code"
                  autoComplete="one-time-code"
                  placeholder="6 位大写字母或数字"
                  maxLength={6}
                  className={cn(
                    DOC_SOFT_INPUT_CLASS,
                    "min-w-0 font-medium uppercase tabular-nums tracking-[0.18em] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal",
                  )}
                  {...form.register("code")}
                  onChange={(event) => {
                    event.target.value = event.target.value.toUpperCase();
                    void form.register("code").onChange(event);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 shrink-0 rounded-full px-3.5 tabular-nums"
                  disabled={isSending}
                  onClick={() => void handleSendCode()}
                >
                  {isSending ? "发送中..." : hasSent ? "重新发送" : "发送验证码"}
                </Button>
              </div>
              {form.formState.errors.code && (
                <p className="text-xs text-destructive">{form.formState.errors.code.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="password" className={DOC_FIELD_LABEL_CLASS}>
                新密码
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={20}
                  placeholder="6-20位，含大写、小写和数字"
                  className={cn(DOC_SOFT_INPUT_CLASS, "pr-10")}
                  {...form.register("password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "隐藏新密码" : "显示新密码"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="size-4" />
                  ) : (
                    <Eye aria-hidden="true" className="size-4" />
                  )}
                </button>
              </div>
              {form.formState.errors.password && (
                <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="confirm-password" className={DOC_FIELD_LABEL_CLASS}>
                确认新密码
              </Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={20}
                  placeholder="再次输入新密码"
                  className={cn(DOC_SOFT_INPUT_CLASS, "pr-10")}
                  {...form.register("confirmPassword")}
                />
                <button
                  type="button"
                  aria-label={showConfirmPassword ? "隐藏确认新密码" : "显示确认新密码"}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showConfirmPassword ? (
                    <EyeOff aria-hidden="true" className="size-4" />
                  ) : (
                    <Eye aria-hidden="true" className="size-4" />
                  )}
                </button>
              </div>
              {form.formState.errors.confirmPassword && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button type="submit" className="mt-2 h-10 w-full rounded-full" disabled={isResetting}>
              {isResetting ? "重置中..." : "确认重置密码"}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
            <button
              type="button"
              onClick={() => void navigate("/login")}
              className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
            >
              返回登录
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
