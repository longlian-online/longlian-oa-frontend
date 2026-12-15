import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";

import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  registerCreateOrganization,
  registerJoinOrganization,
  sendVerificationCode,
} from "@/api/auth";
import { getInviteInfo } from "@/api/user";
import { $tip } from "@/components/tip";
import FieldError from "@/components/FieldError";
import StableButtonLabel from "@/components/StableButtonLabel";
import { DOC_FIELD_LABEL_CLASS, DOC_SOFT_INPUT_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { newPasswordSchema } from "@/lib/password";

type RegisterMode = "join" | "create";

/** 创建组织时邀请码由平台下发，文案与加入组织区分。 */
const INVITE_CODE_LABELS: Record<RegisterMode, string> = {
  join: "邀请码",
  create: "组织邀请码",
};

const registerObjectSchema = z.object({
  inviteCode: z.string().min(1, `${INVITE_CODE_LABELS.join}不能为空`),
  orgName: z.string().max(100, "组织名称最多100个字符").optional(),
  nickname: z
    .string()
    .max(20, "昵称最多20个字符")
    .refine((value) => value.trim().length > 0, "昵称不能为空"),
  username: z
    .string()
    .min(4, "用户名至少4个字符")
    .max(20, "用户名最多20个字符")
    .regex(/^[A-Za-z0-9_]+$/, "用户名只能包含英文字母、数字和下划线"),
  email: z.string().email("请输入有效的邮箱地址").max(100, "邮箱最多100个字符"),
  code: z.string().regex(/^[A-Z0-9]{6}$/, "请输入 6 位大写字母或数字验证码"),
  password: newPasswordSchema,
  confirmPassword: z.string().min(6, "请确认密码").max(20, "密码最多20个字符"),
});

const joinOrganizationSchema = registerObjectSchema.refine(
  (data) => data.password === data.confirmPassword,
  { message: "两次输入的密码不一致", path: ["confirmPassword"] },
);

const createOrganizationSchema = registerObjectSchema
  .extend({
    inviteCode: z.string().min(1, `${INVITE_CODE_LABELS.create}不能为空`),
  })
  .refine((data) => (data.orgName?.trim().length ?? 0) > 0, {
    message: "组织名称不能为空",
    path: ["orgName"],
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

const joinOrganizationResolver = zodResolver(joinOrganizationSchema);
const createOrganizationResolver = zodResolver(createOrganizationSchema);

type RegisterFormData = z.infer<typeof registerObjectSchema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const createOrg = useApiMutation({ scope: "public", mutationFn: registerCreateOrganization });
  const joinOrg = useApiMutation({ scope: "public", mutationFn: registerJoinOrganization });
  const sendCode = useApiMutation({ scope: "public", mutationFn: sendVerificationCode });
  const isLoading = createOrg.isPending || joinOrg.isPending;
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [mode, setMode] = useState<RegisterMode>("join");
  const [isJoinSubmitted, setIsJoinSubmitted] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // react-hook-form 只在首次渲染捕获 resolver，校验时通过 ref 判断当前模式。
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [queriedInvite, setQueriedInvite] = useState("");
  const inviteQuery = useApiQuery({
    scope: "public",
    key: ["inviteInfo", queriedInvite],
    queryFn: () => getInviteInfo(queriedInvite),
    enabled: Boolean(queriedInvite),
  });
  const inviteInfo = queriedInvite ? inviteQuery.data : undefined;
  const isInviteLoading = inviteQuery.isFetching;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const defaultInviteCode = searchParams.get("invite") || searchParams.get("inviteCode") || "";

  const form = useForm<RegisterFormData>({
    resolver: async (values, context, options) => {
      const resolver =
        modeRef.current === "create" ? createOrganizationResolver : joinOrganizationResolver;
      return resolver(values, context, options);
    },
    defaultValues: {
      inviteCode: defaultInviteCode,
      orgName: "",
      nickname: "",
      username: "",
      email: "",
      code: "",
      password: "",
      confirmPassword: "",
    },
  });

  const handleModeChange = (value: string): void => {
    const nextMode = value as RegisterMode;
    setMode(nextMode);
    setQueriedInvite("");
    form.clearErrors(["inviteCode", "orgName"]);
  };

  const modePanelClassName = "motion-page-enter";

  const onSubmit = async (data: RegisterFormData) => {
    const analyticsMode = mode === "create" ? "create_org" : "join_org";
    try {
      if (mode === "create") {
        await createOrg.mutateAsync(data);
        trackEvent("auth_register", { mode: analyticsMode, result: "success" });
        $tip("注册成功，请登录", "success");
        void navigate("/login");
      } else {
        await joinOrg.mutateAsync(data);
        trackEvent("auth_register", { mode: analyticsMode, result: "success" });
        setIsJoinSubmitted(true);
      }
    } catch {
      trackEvent("auth_register", { mode: analyticsMode, result: "fail" });
    }
  };

  const handleQueryInviteInfo = async (): Promise<void> => {
    if (mode !== "join") return;

    const isValid = await form.trigger("inviteCode");
    if (!isValid) return;

    const code = form.getValues("inviteCode").trim();
    if (queriedInvite === code) await inviteQuery.refetch();
    else setQueriedInvite(code);
  };

  const handleSendCode = async () => {
    const email = form.getValues("email");
    const isValid = await form.trigger("email");
    if (!isValid) return;

    try {
      await sendCode.mutateAsync({ email, businessType: "REGISTER" });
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
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 pt-16 pb-8">
      <div className="absolute right-5 top-4 z-10 rounded-full border border-border bg-card/85 p-1 shadow-[0_1px_3px_rgb(0_0_0/0.04)] backdrop-blur-sm dark:shadow-none">
        <ThemeToggle className="rounded-full" />
      </div>
      <div className="w-full max-w-[420px]">
        <div className="mb-4 flex flex-col items-center">
          <img
            src="/logo-full.webp"
            alt="白箱"
            width={48}
            height={48}
            className="mb-2.5 h-12 w-12 object-contain"
          />
          {!isJoinSubmitted ? (
            <h1 className="text-xl font-semibold tracking-tight text-foreground">注册</h1>
          ) : null}
        </div>

        <div className="rounded-2xl border border-border bg-card px-6 py-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          {isJoinSubmitted ? (
            <div role="status" className="space-y-3 py-4 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-status-success-soft text-status-success ring-1 ring-border">
                <CheckCircle2 aria-hidden="true" className="size-6" />
              </div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                申请已提交，等待审核
              </h2>
              <p className="text-sm leading-6 text-muted-foreground">
                请等待组织管理员审核，通过后再登录。
              </p>
            </div>
          ) : (
            <>
              <Tabs value={mode} onValueChange={handleModeChange}>
                <TabsList className="mb-4 grid h-9 w-full grid-cols-2 rounded-xl">
                  <TabsTrigger value="join" className="rounded-lg">
                    加入组织
                  </TabsTrigger>
                  <TabsTrigger value="create" className="rounded-lg">
                    创建组织
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <form
                key={mode}
                onSubmit={form.handleSubmit(onSubmit)}
                className={cn("space-y-1.5", modePanelClassName)}
              >
                <div className="space-y-1">
                  <Label htmlFor="inviteCode" className={DOC_FIELD_LABEL_CLASS}>
                    {INVITE_CODE_LABELS[mode]}
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="inviteCode"
                      placeholder={`请输入${INVITE_CODE_LABELS[mode]}`}
                      className={cn(DOC_SOFT_INPUT_CLASS, "h-9")}
                      {...form.register("inviteCode", {
                        onChange: () => setQueriedInvite(""),
                      })}
                    />
                    {mode === "join" && (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 shrink-0 rounded-full px-3.5"
                        onClick={handleQueryInviteInfo}
                        disabled={isInviteLoading}
                      >
                        <StableButtonLabel
                          active={isInviteLoading ? "查询中" : "查询"}
                          labels={["查询", "查询中"]}
                        />
                      </Button>
                    )}
                  </div>
                  <p
                    role={form.formState.errors.inviteCode ? "alert" : undefined}
                    aria-live="polite"
                    title={
                      !form.formState.errors.inviteCode && mode === "join" && inviteInfo
                        ? `将加入：${inviteInfo.orgName}`
                        : undefined
                    }
                    className={cn(
                      "min-h-4 truncate text-xs leading-4",
                      form.formState.errors.inviteCode
                        ? "text-destructive"
                        : mode === "join" && inviteInfo
                          ? "font-medium text-accent-soft-foreground"
                          : "text-transparent",
                    )}
                  >
                    {form.formState.errors.inviteCode?.message ??
                      (mode === "join" && inviteInfo ? `将加入：${inviteInfo.orgName}` : "")}
                  </p>
                </div>

                {mode === "create" && (
                  <div className="space-y-1">
                    <Label htmlFor="orgName" className={DOC_FIELD_LABEL_CLASS}>
                      组织
                    </Label>
                    <Input
                      id="orgName"
                      maxLength={100}
                      placeholder="请输入组织名称"
                      className={cn(DOC_SOFT_INPUT_CLASS, "h-9")}
                      {...form.register("orgName")}
                    />
                    <FieldError message={form.formState.errors.orgName?.message} />
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="nickname" className={DOC_FIELD_LABEL_CLASS}>
                    昵称
                  </Label>
                  <Input
                    id="nickname"
                    maxLength={20}
                    placeholder="请输入昵称"
                    className={cn(DOC_SOFT_INPUT_CLASS, "h-9")}
                    {...form.register("nickname")}
                  />
                  <FieldError message={form.formState.errors.nickname?.message} />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="username" className={DOC_FIELD_LABEL_CLASS}>
                    用户名
                  </Label>
                  <Input
                    id="username"
                    autoComplete="username"
                    maxLength={20}
                    placeholder="4-20位英文字母、数字或下划线"
                    className={cn(DOC_SOFT_INPUT_CLASS, "h-9")}
                    {...form.register("username")}
                  />
                  <FieldError message={form.formState.errors.username?.message} />
                </div>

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
                    className={cn(DOC_SOFT_INPUT_CLASS, "h-9")}
                    {...form.register("email")}
                  />
                  <FieldError message={form.formState.errors.email?.message} />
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
                        "h-9 font-medium uppercase tabular-nums tracking-[0.18em] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal",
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
                      className="h-9 min-w-16 shrink-0 rounded-full tabular-nums"
                      onClick={handleSendCode}
                      disabled={countdown > 0 || sendCode.isPending}
                    >
                      {countdown > 0 ? `${countdown}s` : "发送"}
                    </Button>
                  </div>
                  <FieldError message={form.formState.errors.code?.message} />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="password" className={DOC_FIELD_LABEL_CLASS}>
                    密码
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={20}
                      placeholder="6-20位，含大写、小写和数字"
                      className={cn(DOC_SOFT_INPUT_CLASS, "h-9 pr-10")}
                      {...form.register("password")}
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
                  <FieldError message={form.formState.errors.password?.message} />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="confirmPassword" className={DOC_FIELD_LABEL_CLASS}>
                    确认密码
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={20}
                      placeholder="请再次输入密码"
                      className={cn(DOC_SOFT_INPUT_CLASS, "h-9 pr-10")}
                      {...form.register("confirmPassword")}
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? "隐藏确认密码" : "显示确认密码"}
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
                  <FieldError message={form.formState.errors.confirmPassword?.message} />
                </div>

                <Button type="submit" className="mt-1 h-9 w-full rounded-full" disabled={isLoading}>
                  {isLoading ? "注册中..." : "注册"}
                </Button>

                <div className="mt-4 border-t border-border pt-3.5 text-center text-sm text-muted-foreground">
                  已有账号？{" "}
                  <button
                    type="button"
                    onClick={() => void navigate("/login")}
                    className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
                  >
                    去登录
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
