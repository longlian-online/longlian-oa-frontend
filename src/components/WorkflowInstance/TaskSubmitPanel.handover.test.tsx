// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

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

function setNativeValue(element: HTMLTextAreaElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  Reflect.apply(descriptor?.set as (v: string) => void, element, [value]);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  api.getTaskDraft.mockReset();
  api.getTaskHandoverNotes.mockReset();
  api.getTaskDraft.mockResolvedValue({ values: {}, handoverNote: null });
  api.getTaskHandoverNotes.mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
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

    await act(async () => {
      root?.render(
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
    });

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

  test("submits trimmed handoverNote and restores handoverNote from draft", async () => {
    api.getTaskDraft.mockResolvedValue({
      values: {},
      handoverNote: "暂存译名说明",
    });
    const onSubmit = vi.fn(async () => true);

    await act(async () => {
      root?.render(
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
    });

    const textarea = document.getElementById("task-handover-note") as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    await vi.waitFor(() => expect(textarea.value).toBe("暂存译名说明"));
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

  test("omits handoverNote when input is blank", async () => {
    const onSubmit = vi.fn(async () => true);

    await act(async () => {
      root?.render(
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
    });

    const textarea = document.getElementById("task-handover-note") as HTMLTextAreaElement;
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
});
