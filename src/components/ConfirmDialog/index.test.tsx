// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import { useConfirm } from "@/hooks/useConfirm";

let container: HTMLDivElement;
let root: Root;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async (): Promise<void> => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("初始挂载时不渲染确认弹窗，触发后懒加载并正确返回确认或取消结果", async (): Promise<void> => {
  const results: boolean[] = [];

  function Trigger(): ReactElement {
    const confirm = useConfirm();
    return (
      <button
        type="button"
        onClick={() => {
          void confirm({
            title: "删除项目？",
            description: "删除后不可恢复。",
            confirmText: "确认删除",
            cancelText: "再想想",
            variant: "destructive",
          }).then((ok) => {
            results.push(ok);
          });
        }}
      >
        触发确认
      </button>
    );
  }

  await act(async () => {
    root.render(
      <ConfirmDialogProvider>
        <Trigger />
      </ConfirmDialogProvider>,
    );
  });

  expect(document.querySelector("[role='dialog']")).toBeNull();

  const trigger = container.querySelector("button");
  if (!trigger) throw new Error("缺少触发按钮");

  await act(async () => {
    trigger.click();
  });

  const confirmButton = await vi.waitFor(() => {
    const dialog = document.querySelector("[role='dialog']");
    expect(dialog?.textContent).toContain("删除项目？");
    expect(dialog?.textContent).toContain("删除后不可恢复。");
    const button = [...(dialog?.querySelectorAll("button") ?? [])].find(
      (entry) => entry.textContent?.trim() === "确认删除",
    );
    if (!(button instanceof HTMLButtonElement)) throw new Error("缺少确认按钮");
    return button;
  });

  await act(async () => {
    confirmButton.click();
  });

  await vi.waitFor(() => expect(results).toEqual([true]));

  await act(async () => {
    trigger.click();
  });

  const cancelButton = await vi.waitFor(() => {
    const dialog = document.querySelector("[role='dialog']");
    const button = [...(dialog?.querySelectorAll("button") ?? [])].find(
      (entry) => entry.textContent?.trim() === "再想想",
    );
    if (!(button instanceof HTMLButtonElement)) throw new Error("缺少取消按钮");
    return button;
  });

  await act(async () => {
    cancelButton.click();
  });

  await vi.waitFor(() => expect(results).toEqual([true, false]));
});
