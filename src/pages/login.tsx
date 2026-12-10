import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Eye, EyeOff } from "lucide-react";

import { useApiMutation } from "@/hooks/queries/useApiQuery";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { loginByPassword, loginByCode, sendVerificationCode } from "@/api/auth";
import { $tip } from "@/components/tip";
import { DOC_FIELD_LABEL_CLASS, DOC_SOFT_INPUT_CLASS } from "@/lib/formStyles";
import { saveSession } from "@/lib/session";
import { loginResumePath } from "@/lib/externalEntry";
import { cn } from "@/lib/utils";

const passwordSchema = z.object({
  username: z.string().min(1, "请输入用户名").max(50, "用户名最多50个字符"),
  password: z.string().min(1, "请输入密码").max(20, "密码最多20个字符"),
});

const codeSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址").max(100, "邮箱最多100个字符"),
  code: z.string().regex(/^[A-Z0-9]{6}$/, "请输入 6 位大写字母或数字验证码"),
});

type PasswordFormData = z.infer<typeof passwordSchema>;
type CodeFormData = z.infer<typeof codeSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const passwordLogin = useApiMutation({ scope: "public", mutationFn: loginByPassword });
  const codeLogin = useApiMutation({ scope: "public", mutationFn: loginByCode });
  const sendCode = useApiMutation({ scope: "public", mutationFn: sendVerificationCode });
  const isLoading = passwordLogin.isPending || codeLogin.isPending;
  const [showPassword, setShowPassword] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [activeTab, setActiveTab] = useState<"password" | "code">("password");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { username: "", password: "" },
  });

  const codeForm = useForm<CodeFormData>({
    resolver: zodResolver(codeSchema),
    defaultValues: { email: "", code: "" },
  });

  const handleTabChange = (value: string): void => {
    setActiveTab(value as "password" | "code");
  };

  const tabPanelClassName = "motion-page-enter";

  const onPasswordSubmit = async (data: PasswordFormData) => {
    try {
      const result = await passwordLogin.mutateAsync(data);
      saveSession(result);
      $tip("登录成功", "success");
      void navigate(loginResumePath(searchParams.get("next")) ?? "/dashboard", {
        replace: true,
      });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  const onCodeSubmit = async (data: CodeFormData) => {
    try {
      const result = await codeLogin.mutateAsync(data);
      saveSession(result);
      $tip("登录成功", "success");
      void navigate(loginResumePath(searchParams.get("next")) ?? "/dashboard", {
        replace: true,
      });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

  const handleSendCode = async () => {
    const email = codeForm.getValues("email");
    const isValid = await codeForm.trigger("email");
    if (!isValid) return;

    try {
      await sendCode.mutateAsync({ email, businessType: "LOGIN" });
    } catch {
      return;
    }
    $tip("验证码已发送", "success");
    if (timerRef.current) clearInterval(timerRef.current);
    setCountdown(60);
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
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
          <h1 className="text-xl font-semibold tracking-tight text-foreground">欢迎回来</h1>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="mb-6 grid h-9 w-full grid-cols-2 rounded-xl">
              <TabsTrigger value="password" className="rounded-lg">
                密码
              </TabsTrigger>
              <TabsTrigger value="code" className="rounded-lg">
                邮箱
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="password"
              className={activeTab === "password" ? tabPanelClassName : undefined}
            >
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="username" className={DOC_FIELD_LABEL_CLASS}>
                    用户名
                  </Label>
                  <Input
                    id="username"
                    autoComplete="username"
                    maxLength={50}
                    placeholder="请输入用户名"
                    className={DOC_SOFT_INPUT_CLASS}
                    {...passwordForm.register("username")}
                  />
                  {passwordForm.formState.errors.username && (
                    <p className="text-xs text-destructive">
                      {passwordForm.formState.errors.username.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="password" className={DOC_FIELD_LABEL_CLASS}>
                      密码
                    </Label>
                    <button
                      type="button"
                      onClick={() => void navigate("/forgot-password")}
                      className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      忘记密码？
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      maxLength={20}
                      placeholder="请输入密码"
                      className={cn(DOC_SOFT_INPUT_CLASS, "pr-10")}
                      {...passwordForm.register("password")}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "隐藏密码" : "显示密码"}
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
                  {passwordForm.formState.errors.password && (
                    <p className="text-xs text-destructive">
                      {passwordForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="mt-2 h-10 w-full rounded-full"
                  disabled={isLoading}
                >
                  {isLoading ? "登录中..." : "登录"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent
              value="code"
              className={activeTab === "code" ? tabPanelClassName : undefined}
            >
              <form onSubmit={codeForm.handleSubmit(onCodeSubmit)} className="space-y-4">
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
                    {...codeForm.register("email")}
                  />
                  {codeForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {codeForm.formState.errors.email.message}
                    </p>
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
                      placeholder="请输入 6 位大写字母或数字验证码"
                      maxLength={6}
                      className={cn(
                        DOC_SOFT_INPUT_CLASS,
                        "font-medium uppercase tabular-nums tracking-[0.18em] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal",
                      )}
                      {...codeForm.register("code")}
                      onChange={(event) => {
                        event.target.value = event.target.value.toUpperCase();
                        void codeForm.register("code").onChange(event);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 min-w-16 shrink-0 rounded-full tabular-nums"
                      onClick={handleSendCode}
                      disabled={countdown > 0 || sendCode.isPending}
                    >
                      {countdown > 0 ? `${countdown}s` : "发送"}
                    </Button>
                  </div>
                  {codeForm.formState.errors.code && (
                    <p className="text-xs text-destructive">
                      {codeForm.formState.errors.code.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="mt-2 h-10 w-full rounded-full"
                  disabled={isLoading}
                >
                  {isLoading ? "登录中..." : "登录"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
            还没有账号？{" "}
            <button
              type="button"
              onClick={() => void navigate("/register")}
              className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
            >
              去注册
            </button>
          </div>
        </div>
        <Link
          to="/docs/"
          className="mt-5 block rounded-md text-center text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          使用帮助
        </Link>
      </div>
    </div>
  );
}
