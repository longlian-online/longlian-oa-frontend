// @vitest-environment happy-dom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { createQueryClient } from "@/lib/queryClient";
import TaskSubmitPanel from "./TaskSubmitPanel";
import type { TaskHandoverNoteVO } from "@/types/workflowInstance";

const api = vi.hoisted(() => ({
  getTaskDraft: vi.fn(),
  getTaskHandoverNotes: vi.fn(),
}));
vi.mock("@/api/workflowInstance", () => api);
vi.mock("@/components/tip", () => ({ $tip: vi.fn() }));

let root: Root | undefined;
let container: HTMLDivElement | undefined;
let queryClient: QueryClient;

function setNativeValue(element: HTMLTextAreaElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  descriptor?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function renderPanel(element: ReactElement): Promise<void> {
  return act(async () => {
    root?.render(<QueryClientProvider client={queryClient}>{element}</QueryClientProvider>);
  });
}

beforeEach(() => {
  api.getTaskDraft.mockReset();
  api.getTaskHandoverNotes.mockReset();
  api.getTaskDraft.mockResolvedValue({ values: {}, handoverNote: null });
  api.getTaskHandoverNotes.mockResolvedValue([]);
  queryClient = createQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  queryClient.clear();
  container?.remove();
  root = undefined;
  container = undefined;
});

describe("TaskSubmitPanel handover notes", () => {
  test("pins previous-stage handover notes at the top and supports collapse", async () => {
    const notes: TaskHandoverNoteVO[] = [
      {
        taskInstanceId: "101",
        taskName: "修图",
        submitter: { id: "1", nickname: "白露" },
        submittedAt: "2026-12-06 14:00:00",
        handoverNote: "P7 左下角跨页已补齐",
      },
      {
        taskInstanceId: "102",
        taskName: "嵌字",
        submitter: { id: "2", nickname: "木子" },
        submittedAt: "2026-12-06 14:30:00",
        handoverNote: "P11 注释已竖排",
      },
    ];
    api.getTaskHandoverNotes.mockResolvedValue(notes);

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="201"
        taskName="终审"
        submitFields={[]}
        submitting={false}
        showHandoverNoteInput={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn(async () => true)}
      />,
    );

    await vi.waitFor(() => {
      const region = document.querySelector("[aria-label='上一阶段交接备注']");
      expect(region).not.toBeNull();
      expect(region?.textContent).toContain("2 条");
      expect(region?.textContent).toContain("修图");
      expect(region?.textContent).toContain("P7 左下角跨页已补齐");
      expect(region?.textContent).toContain("嵌字");
      expect(region?.textContent).toContain("P11 注释已竖排");
    });

    // Final stage hides the handover note input
    expect(document.getElementById("task-handover-note")).toBeNull();

    // Collapse hides note cards
    const collapseButton = Array.from(document.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("收起"),
    );
    expect(collapseButton).toBeDefined();
    await act(async () => {
      collapseButton?.click();
    });
    expect(document.body.textContent).not.toContain("P7 左下角跨页已补齐");
  });

  test("omits redundant count badge when only one previous-stage note exists", async () => {
    api.getTaskHandoverNotes.mockResolvedValue([
      {
        taskInstanceId: "101",
        taskName: "嵌字",
        submitter: { id: "1", nickname: "滑稽" },
        submittedAt: "2026-12-19 23:11",
        handoverNote: "尽情享受.jpg",
      },
    ]);

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="201"
        taskName="尾页追加发布"
        submitFields={[]}
        submitting={false}
        showHandoverNoteInput={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn(async () => true)}
      />,
    );

    await vi.waitFor(() => {
      const region = document.querySelector("[aria-label='上一阶段交接备注']");
      expect(region).not.toBeNull();
      expect(region?.textContent).toContain("尽情享受.jpg");
      expect(region?.textContent).not.toContain("1 条");
    });
  });

  test("submits trimmed handoverNote and auto-expands restored draft handoverNote", async () => {
    api.getTaskDraft.mockResolvedValue({
      values: {},
      handoverNote: "暂存译名说明",
    });
    const onSubmit = vi.fn(async () => true);

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="101"
        taskName="翻译"
        submitFields={[]}
        submitting={false}
        restoreDraft
        loadHandoverNotes={false}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const textarea = await vi.waitFor(() => {
      const el = document.getElementById("task-handover-note") as HTMLTextAreaElement | null;
      expect(el).not.toBeNull();
      expect(el?.value).toBe("暂存译名说明");
      return el!;
    });
    expect(api.getTaskHandoverNotes).not.toHaveBeenCalled();

    await act(async () => {
      setNativeValue(textarea, "  更新后的译名说明  ");
    });

    const submitButton = Array.from(document.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "提交",
    );
    await act(async () => {
      submitButton?.click();
    });

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      values: {},
      handoverNote: "更新后的译名说明",
    });
  });

  test("expands handover note on demand and omits blank input on submit", async () => {
    const onSubmit = vi.fn(async () => true);

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="101"
        taskName="翻译"
        submitFields={[]}
        submitting={false}
        loadHandoverNotes={false}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(document.getElementById("task-handover-note")).toBeNull();
    const expandButton = Array.from(document.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("添加交接备注"),
    );
    expect(expandButton).toBeDefined();
    await act(async () => {
      expandButton?.click();
    });

    const textarea = document.getElementById("task-handover-note") as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    await act(async () => {
      setNativeValue(textarea, "   ");
    });

    const submitButton = Array.from(document.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "提交",
    );
    await act(async () => {
      submitButton?.click();
    });

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ values: {} });
  });

  test("disables submit when required fields are empty and supports cancel button", async () => {
    const onOpenChange = vi.fn();

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="101"
        taskName="尾页追加发布"
        submitFields={[{ key: "tail", label: "尾页", type: "file", required: true, options: [] }]}
        submitting={false}
        showHandoverNoteInput={false}
        loadHandoverNotes={false}
        onOpenChange={onOpenChange}
        onSubmit={vi.fn(async () => true)}
      />,
    );

    const submitButton = Array.from(document.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "提交",
    );
    expect(submitButton?.disabled).toBe(true);

    const cancelButton = Array.from(document.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "取消",
    );
    expect(cancelButton).toBeDefined();
    await act(async () => {
      cancelButton?.click();
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  test("replaces empty dropzone in-place when a file value is present and restores dropzone on remove", async () => {
    api.getTaskDraft.mockResolvedValue({
      values: { tail: { fileId: "9001" } },
      handoverNote: null,
    });

    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="101"
        taskName="尾页追加发布"
        submitFields={[{ key: "tail", label: "尾页", type: "file", required: true, options: [] }]}
        submitting={false}
        restoreDraft
        showHandoverNoteInput={false}
        loadHandoverNotes={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn(async () => true)}
      />,
    );

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain("已暂存附件");
      expect(document.body.textContent).not.toContain("点击选择文件");
    });

    const removeButton = document.querySelector<HTMLButtonElement>("button[aria-label='移除文件']");
    expect(removeButton).not.toBeNull();
    await act(async () => {
      removeButton?.click();
    });

    expect(document.body.textContent).toContain("点击选择文件");
    const submitButton = Array.from(document.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "提交",
    );
    expect(submitButton?.disabled).toBe(true);
  });

  test("keeps context breadcrumb single-line and allows narrow footer stacking in draft mode", async () => {
    await renderPanel(
      <TaskSubmitPanel
        open
        taskInstanceId="101"
        taskName="很长的作品名 · 第9话 · 尾页追加发布"
        context={{
          projectTitle: "这是一个非常非常长用于验证省略优先级的漫画作品名称",
          itemTitle: "第9话",
          taskLabel: "尾页追加发布",
        }}
        submitFields={[]}
        submitting={false}
        title="暂存任务"
        confirmLabel="暂存"
        skipRequired
        onSecondary={vi.fn(async () => true)}
        secondaryLabel="提交这份暂存"
        showHandoverNoteInput={false}
        loadHandoverNotes={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn(async () => true)}
      />,
    );

    const contextBar = document.querySelector("[data-slot='task-submit-context']");
    expect(contextBar?.className).toContain("flex-nowrap");
    expect(contextBar?.className).not.toContain("flex-wrap");
    const projectSpan = contextBar?.querySelector(
      "span[title='这是一个非常非常长用于验证省略优先级的漫画作品名称']",
    );
    expect(projectSpan?.className).toContain("min-w-[4em]");
    expect(projectSpan?.className).not.toContain("shrink-[100000]");

    const footer = document.querySelector("[data-slot='dialog-footer']");
    expect(footer?.className).toContain("flex-col-reverse");
    expect(footer?.className).toContain("sm:flex-row");
  });
});
