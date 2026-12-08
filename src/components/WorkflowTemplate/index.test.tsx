// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { WorkflowTemplateCard } from "./index";
import type { WorkshopTaskTemplateNodeVO, WorkshopTaskTemplateVO } from "@/types/workflowTemplate";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function createNode(sort: number, name: string, parallelSort = 1): WorkshopTaskTemplateNodeVO {
  return {
    id: `${sort}-${parallelSort}`,
    baseTaskId: `task-${sort}-${parallelSort}`,
    baseTaskName: name,
    customName: name,
    sort,
    parallelSort,
  };
}

function createTemplate(
  nodes: WorkshopTaskTemplateNodeVO[],
  overrides: Partial<WorkshopTaskTemplateVO> = {},
): WorkshopTaskTemplateVO {
  return {
    id: "tpl-1",
    name: "汉化流程",
    description: "正常利用图源等的汉化流程。",
    scope: "ORGANIZATION",
    isMine: true,
    taskCount: nodes.length,
    nodes,
    ...overrides,
  };
}

describe("WorkflowTemplateCard", () => {
  test("renders up to 5 stages with fluid diagram slots and no overflow chip", async () => {
    const template = createTemplate([
      createNode(1, "需求确认"),
      createNode(2, "美术需求文档"),
      createNode(3, "草图"),
      createNode(4, "构图"),
      createNode(5, "上色"),
    ]);

    await act(async () => {
      root.render(<WorkflowTemplateCard template={template} onEdit={vi.fn()} />);
    });

    expect(container.textContent).toContain("需求确认");
    expect(container.textContent).toContain("美术需求文档");
    expect(container.textContent).toContain("上色");
    expect(container.textContent).not.toContain("共 5 步");

    const stageTriggers = Array.from(
      container.querySelectorAll<HTMLElement>("[data-slot='tooltip-trigger']"),
    );
    expect(stageTriggers).toHaveLength(5);
    for (const trigger of stageTriggers) {
      expect(trigger.className).toContain("flex-1");
      expect(trigger.className).toContain("min-w-0");
      expect(trigger.className).not.toContain("w-14");
    }
  });

  test("collapses stages beyond 5 into +N summary and reveals hidden stages on focus", async () => {
    const template = createTemplate([
      createNode(1, "图源"),
      createNode(2, "翻译"),
      createNode(3, "校对"),
      createNode(4, "嵌字"),
      createNode(5, "监制"),
      createNode(6, "发布", 1),
      createNode(6, "归档", 2),
    ]);

    await act(async () => {
      root.render(<WorkflowTemplateCard template={template} onEdit={vi.fn()} />);
    });

    expect(container.textContent).toContain("+2");
    expect(container.textContent).toContain("共 6 步");
    expect(container.textContent).not.toContain("监制");

    const triggers = Array.from(
      container.querySelectorAll<HTMLElement>("[data-slot='tooltip-trigger']"),
    );
    const overflowTrigger = triggers[triggers.length - 1];
    expect(overflowTrigger).toBeDefined();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
      overflowTrigger.focus();
      overflowTrigger.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });

    const tooltip = document.body.querySelector("[data-slot='tooltip-content']");
    expect(tooltip?.textContent).toContain("后续阶段（共 6 步）");
    expect(tooltip?.textContent).toContain("5. 监制");
    expect(tooltip?.textContent).toContain("6. 发布（并行 2）");
  });

  test("shows full stage name and parallel tasks tooltip when focusing a parallel stage", async () => {
    const template = createTemplate([
      createNode(1, "图源"),
      createNode(2, "翻译（本地）", 1),
      createNode(2, "润色（本地）", 2),
      createNode(3, "发布"),
    ]);

    await act(async () => {
      root.render(<WorkflowTemplateCard template={template} onEdit={vi.fn()} />);
    });

    const triggers = Array.from(
      container.querySelectorAll<HTMLElement>("[data-slot='tooltip-trigger']"),
    );
    const parallelTrigger = triggers[1];
    expect(parallelTrigger).toBeDefined();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
      parallelTrigger.focus();
      parallelTrigger.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });

    const tooltip = document.body.querySelector("[data-slot='tooltip-content']");
    expect(tooltip?.textContent).toContain("第 2 阶段：翻译（本地）（并行 2 项）");
    expect(tooltip?.textContent).toContain("翻译（本地） / 润色（本地）");
  });

  test("renders empty placeholder when template has no nodes", async () => {
    const template = createTemplate([]);

    await act(async () => {
      root.render(<WorkflowTemplateCard template={template} onEdit={vi.fn()} />);
    });

    expect(container.textContent).toContain("暂无节点");
  });
});
