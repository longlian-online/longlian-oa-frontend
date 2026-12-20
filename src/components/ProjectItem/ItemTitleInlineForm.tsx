import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from "react";

import { updateProjectItem } from "@/api/projectItem";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { cn } from "@/lib/utils";

interface ItemTitleInlineFormProps {
  projectId: string;
  itemId: string;
  initialTitle: string;
  size?: "heading" | "row";
  onCancel: () => void;
  onSaved: (nextTitle: string) => void;
}

export default function ItemTitleInlineForm({
  projectId,
  itemId,
  initialTitle,
  size = "row",
  onCancel,
  onSaved,
}: ItemTitleInlineFormProps): ReactElement {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const submitLock = useRef(false);
  const lastCompositionEndAt = useRef<number | null>(null);
  const [draft, setDraft] = useState(initialTitle);
  const [error, setError] = useState("");

  const renameMutation = useApiMutation({
    mutationFn: (title: string) => updateProjectItem(projectId, itemId, { title }),
    invalidate: [
      ["flow"],
      ["items"],
      ["deletionRequests"],
      ["myTasks"],
      ["mySubmissions"],
      ["workshop"],
      ["plaza"],
    ],
  });

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitLock.current || renameMutation.isPending) return;

    const trimmed = draft.trim();
    if (!trimmed) {
      setError("请输入项目标题");
      inputRef.current?.focus();
      return;
    }
    if (trimmed.length > 100) {
      setError("项目标题长度不能超过100个字符");
      inputRef.current?.focus();
      return;
    }
    if (trimmed === initialTitle.trim()) {
      onSaved(trimmed);
      return;
    }

    submitLock.current = true;
    try {
      await renameMutation.mutateAsync(trimmed);
      $tip("项目标题已修改", "success");
      onSaved(trimmed);
    } catch {
      // 全局 Mutation 错误入口负责提示服务端异常，保留当前草稿便于继续修改。
    } finally {
      submitLock.current = false;
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex min-w-0 flex-1 flex-col gap-1"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <label htmlFor={inputId} className="sr-only">
          项目标题
        </label>
        <Input
          id={inputId}
          ref={inputRef}
          name="title"
          type="text"
          value={draft}
          maxLength={100}
          enterKeyHint="done"
          disabled={renameMutation.isPending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "min-w-40 flex-1 bg-background",
            size === "heading"
              ? "h-9 max-w-md text-base font-medium md:text-base"
              : "h-8 max-w-xs text-sm",
          )}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError("");
          }}
          onCompositionEnd={(event) => {
            lastCompositionEndAt.current = event.nativeEvent.timeStamp;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (
                event.nativeEvent.isComposing ||
                event.nativeEvent.keyCode === 229 ||
                (lastCompositionEndAt.current !== null &&
                  Math.abs(event.nativeEvent.timeStamp - lastCompositionEndAt.current) < 50)
              ) {
                return;
              }
              event.currentTarget.form?.requestSubmit();
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              if (!renameMutation.isPending) {
                onCancel();
              }
            }
          }}
        />
        <Button
          type="submit"
          size="sm"
          className={cn("shrink-0 rounded-full px-3", size === "heading" ? "h-8" : "h-7 text-xs")}
          disabled={renameMutation.isPending}
        >
          保存
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("shrink-0 rounded-full px-3", size === "heading" ? "h-8" : "h-7 text-xs")}
          disabled={renameMutation.isPending}
          onClick={onCancel}
        >
          取消
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs leading-4 text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
