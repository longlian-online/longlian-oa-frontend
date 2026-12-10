import { useState } from "react";
import { useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Eye, EyeOff } from "lucide-react";

import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { adminLogin } from "@/api/auth";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOC_FIELD_LABEL_CLASS, DOC_SOFT_INPUT_CLASS } from "@/lib/formStyles";
import { saveAdminSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const adminLoginSchema = z.object({
  username: z.string().min(1, "请输入管理员账号").max(64, "账号最多64个字符"),
  password: z.string().min(6, "密码至少6个字符").max(64, "密码最多64个字符"),
});

type AdminLoginFormData = z.infer<typeof adminLoginSchema>;

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const loginMutation = useApiMutation({ scope: "public", mutationFn: adminLogin });
  const isLoading = loginMutation.isPending;
  const [showPassword, setShowPassword] = useState(false);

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
      saveAdminSession(result);
      $tip("管理员登录成功", "success");
      void navigate("/admin", { replace: true });
    } catch {
      /* 共享 Mutation 负责错误提示。 */
    }
  };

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
          <h1 className="text-xl font-semibold tracking-tight text-foreground">管理员登录</h1>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="admin-username" className={DOC_FIELD_LABEL_CLASS}>
                管理员账号
              </Label>
              <Input
                id="admin-username"
                autoComplete="username"
                maxLength={64}
                placeholder="请输入管理员账号"
                className={DOC_SOFT_INPUT_CLASS}
                {...form.register("username")}
              />
              {form.formState.errors.username && (
                <p className="text-xs text-destructive">{form.formState.errors.username.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="admin-password" className={DOC_FIELD_LABEL_CLASS}>
                密码
              </Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="请输入密码"
                  className={cn(DOC_SOFT_INPUT_CLASS, "pr-10")}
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
              {form.formState.errors.password && (
                <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="mt-2 h-10 w-full rounded-full" disabled={isLoading}>
              {isLoading ? "登录中..." : "登录管理端"}
            </Button>
          </form>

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
