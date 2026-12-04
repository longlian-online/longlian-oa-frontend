import { useEffect, useState, type ReactElement } from "react";

import { updateMyMemberProfile } from "@/api/member";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiMutation, useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { organizationsQuery } from "@/queries/session";
import { myMemberProfileQuery } from "@/queries/staffTemplate";

const MAX_STAFF_NAME_LENGTH = 50;

interface MemberStaffProfileSettingsProps {
  fallbackNickname?: string | null;
}

export default function MemberStaffProfileSettings({
  fallbackNickname,
}: MemberStaffProfileSettingsProps): ReactElement | null {
  const currentOrgId = useSessionSnapshot().orgId;
  const orgsQuery = useApiQuery({ ...organizationsQuery, enabled: Boolean(currentOrgId) });
  const profileQuery = useApiQuery(myMemberProfileQuery(currentOrgId));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const updateMutation = useApiMutation({
    mutationFn: updateMyMemberProfile,
    invalidate: [["myMemberProfile"], ["instances"], ["members"]],
  });

  const savedStaffName = profileQuery.data?.staffName?.trim() ?? "";

  useEffect(() => {
    if (!editing) {
      setDraft(savedStaffName);
    }
  }, [editing, savedStaffName]);

  if (!currentOrgId) return null;

  const currentOrgName = orgsQuery.data?.find((org) => org.id === currentOrgId)?.name ?? "";

  function validate(value: string): string | null {
    if (value.trim().length > MAX_STAFF_NAME_LENGTH) {
      return `Staff 署名最多 ${MAX_STAFF_NAME_LENGTH} 个字符`;
    }
    return null;
  }

  function handleStartEdit(): void {
    setDraft(savedStaffName);
    setError(null);
    setEditing(true);
  }

  function handleCancel(): void {
    setDraft(savedStaffName);
    setError(null);
    setEditing(false);
  }

  async function handleSave(): Promise<void> {
    const validationError = validate(draft);
    setError(validationError);
    if (validationError) return;
    const normalized = draft.trim() || null;
    try {
      await updateMutation.mutateAsync({ staffName: normalized });
    } catch {
      return;
    }
    $tip(normalized ? "Staff 署名已更新" : "Staff 署名已清空", "success");
    setEditing(false);
  }

  async function handleClear(): Promise<void> {
    try {
      await updateMutation.mutateAsync({ staffName: null });
    } catch {
      return;
    }
    $tip("Staff 署名已清空", "success");
    setDraft("");
    setError(null);
    setEditing(false);
  }

  const fallbackLabel = fallbackNickname?.trim();

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-medium">组织档案</h2>
          {currentOrgName ? <Badge variant="secondary">{currentOrgName}</Badge> : null}
        </div>
      </div>

      {profileQuery.isError && !profileQuery.data ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">组织档案加载失败</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void profileQuery.refetch()}
          >
            重试
          </Button>
        </div>
      ) : profileQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">正在加载组织档案...</p>
      ) : editing ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="staff-name" className="text-sm font-medium text-foreground">
              Staff 署名
            </label>
            <Input
              id="staff-name"
              aria-label="Staff 署名"
              value={draft}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "staff-name-error" : undefined}
              onChange={(event) => {
                const next = event.target.value;
                setDraft(next);
                if (error) setError(validate(next));
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleSave();
              }}
            />
            {error ? (
              <p id="staff-name-error" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSave()}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "保存中..." : "保存署名"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleCancel}
              disabled={updateMutation.isPending}
            >
              取消
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Staff 署名</p>
            <p className="truncate text-sm font-medium text-foreground">
              {savedStaffName ||
                (fallbackLabel ? `跟随系统昵称（${fallbackLabel}）` : "跟随系统昵称")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {savedStaffName ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={updateMutation.isPending}
                onClick={() => void handleClear()}
              >
                清空署名
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updateMutation.isPending}
              onClick={handleStartEdit}
            >
              修改署名
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
