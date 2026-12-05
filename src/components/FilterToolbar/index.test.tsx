// @vitest-environment happy-dom
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import FilterToolbar from "./index";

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

function ControlledToolbar({
  initialValue = "",
  onSearchSubmit,
  onSearchClear,
}: {
  initialValue?: string;
  onSearchSubmit?: (submitted: string) => void;
  onSearchClear?: () => void;
}): ReactElement {
  const [value, setValue] = useState(initialValue);
  return (
    <FilterToolbar
      searchValue={value}
      searchPlaceholder="搜索任务或企划..."
      onSearchChange={setValue}
      onSearchSubmit={onSearchSubmit ? () => onSearchSubmit(value) : undefined}
      onSearchClear={
        onSearchClear
          ? () => {
              setValue("");
              onSearchClear();
            }
          : undefined
      }
    />
  );
}

function setInputValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("FilterToolbar", () => {
  test("provides an explicit search submit button and triggers submit without Enter", async () => {
    const onSubmit = vi.fn();
    await act(async () => {
      root.render(<ControlledToolbar onSearchSubmit={onSubmit} />);
    });

    const input = container.querySelector("input");
    expect(input).not.toBeNull();
    expect(container.querySelector("button[aria-label='清空搜索']")).toBeNull();

    const submitButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "搜索",
    );
    expect(submitButton).toBeDefined();
    expect(submitButton!.className).toContain("bg-transparent");
    expect(submitButton!.className).toContain("hover:bg-secondary");

    await act(async () => {
      setInputValue(input!, "樱花汉化");
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector("button[aria-label='清空搜索']")).not.toBeNull();

    await act(async () => {
      submitButton!.click();
    });
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("樱花汉化");
  });

  test("clear button clears draft and resets active search query via onSearchSubmit by default", async () => {
    const onSubmit = vi.fn();
    await act(async () => {
      root.render(<ControlledToolbar initialValue="初音" onSearchSubmit={onSubmit} />);
    });

    const input = container.querySelector("input")!;
    const clearButton = container.querySelector<HTMLButtonElement>("button[aria-label='清空搜索']");
    expect(clearButton).not.toBeNull();

    await act(async () => {
      clearButton!.click();
    });

    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("");
    expect(container.querySelector("button[aria-label='清空搜索']")).toBeNull();
  });

  test("invokes optional onSearchClear without double-firing onSearchSubmit", async () => {
    const onSubmit = vi.fn();
    const onClear = vi.fn();
    await act(async () => {
      root.render(
        <ControlledToolbar
          initialValue="第 1 话"
          onSearchSubmit={onSubmit}
          onSearchClear={onClear}
        />,
      );
    });

    const clearButton = container.querySelector<HTMLButtonElement>(
      "button[aria-label='清空搜索']",
    )!;
    await act(async () => {
      clearButton.click();
    });

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector("input")?.value).toBe("");
  });

  test("places children filters on the left and search + actions on the right when children are provided", async () => {
    await act(async () => {
      root.render(
        <FilterToolbar
          searchValue=""
          onSearchChange={() => undefined}
          onSearchSubmit={() => undefined}
          actions={<span data-testid="toolbar-sort">排序</span>}
        >
          <span data-testid="toolbar-filter">企划类型</span>
        </FilterToolbar>,
      );
    });

    const toolbar = container.firstElementChild as HTMLElement;
    expect(toolbar.className).toContain("rounded-2xl");
    expect(toolbar.className).toContain("bg-card/80");
    expect(toolbar.children).toHaveLength(2);
    expect(toolbar.children[0].querySelector("[data-testid='toolbar-filter']")).not.toBeNull();
    expect(toolbar.children[1].querySelector("input")).not.toBeNull();
    expect(toolbar.children[1].querySelector("[data-testid='toolbar-sort']")).not.toBeNull();
  });
});
