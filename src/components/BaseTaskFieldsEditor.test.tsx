// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import BaseTaskFieldsEditor, { FIELD_TYPE_LABELS } from "./BaseTaskFieldsEditor";

import type { TaskFormField } from "@/types/task";

let root: Root | undefined;
let container: HTMLDivElement | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
});

function renderEditor(initial: TaskFormField[]): {
  fields: () => TaskFormField[];
  onAdd: ReturnType<typeof vi.fn>;
} {
  let fields = initial;
  const onAdd = vi.fn();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const render = (): void => {
    act(() => {
      root?.render(
        <BaseTaskFieldsEditor
          fields={fields}
          onAdd={onAdd}
          onChange={(fieldKey, patch) => {
            fields = fields.map((field) =>
              field.key === fieldKey ? { ...field, ...patch } : field,
            );
            render();
          }}
          onRemove={(fieldKey) => {
            fields = fields.filter((field) => field.key !== fieldKey);
            render();
          }}
        />,
      );
    });
  };
  render();
  return { fields: () => fields, onAdd };
}

test("初次渲染每种字段类型均直接显示中文标签，不暴露内部英文枚举", () => {
  const allTypes: TaskFormField["type"][] = ["text", "textarea", "file", "number", "select"];
  renderEditor(
    allTypes.map((type, index) => ({
      key: `field-${index}`,
      label: `字段${index + 1}`,
      type,
      required: false,
      options: type === "select" ? ["通过", "需修改"] : [],
    })),
  );

  allTypes.forEach((type, index) => {
    const trigger = container?.querySelector<HTMLButtonElement>(
      `button[aria-label="字段 ${index + 1} 类型"]`,
    );
    expect(trigger).not.toBeNull();
    const valueNode = trigger?.querySelector('[data-slot="select-value"]');
    expect(valueNode?.textContent?.trim()).toBe(FIELD_TYPE_LABELS[type]);
    expect(trigger?.textContent).not.toContain(type);
  });
});

test("支持切换必填、编辑下拉选项以及删除字段", async () => {
  const editor = renderEditor([
    { key: "k1", label: "审核结果", type: "select", required: false, options: ["通过"] },
  ]);

  const requiredCheckbox = container?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(requiredCheckbox).not.toBeNull();
  await act(async () => requiredCheckbox!.click());
  expect(editor.fields()[0]?.required).toBe(true);

  const optionsInput = container?.querySelector<HTMLInputElement>(
    'input[aria-label="字段 1 选项"]',
  );
  expect(optionsInput?.value).toBe("通过");

  const removeButton = container?.querySelector<HTMLButtonElement>(
    'button[aria-label="删除字段 1"]',
  );
  expect(removeButton).not.toBeNull();
  await act(async () => removeButton!.click());
  expect(editor.fields()).toEqual([]);
  expect(container?.textContent).toContain("没有额外提交内容，成员可直接完成任务。");
});
