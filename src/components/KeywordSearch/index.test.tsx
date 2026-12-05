// @vitest-environment happy-dom
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import KeywordSearch from "./index";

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

function ControlledKeywordSearch({
  initialValue = "",
  onSearch,
  onClear,
}: {
  initialValue?: string;
  onSearch: (submitted: string) => void;
  onClear?: () => void;
}): ReactElement {
  const [value, setValue] = useState(initialValue);
  return (
    <KeywordSearch
      value={value}
      placeholder="搜索企划"
      onChange={setValue}
      onSearch={() => onSearch(value)}
      onClear={
        onClear
          ? () => {
              setValue("");
              onClear();
            }
          : undefined
      }
    />
  );
}

describe("KeywordSearch", () => {
  test("shows clear button when non-empty and resets submitted search with empty query by default", async () => {
    const onSearch = vi.fn();
    await act(async () => {
      root.render(<ControlledKeywordSearch initialValue="翻译" onSearch={onSearch} />);
    });

    const input = container.querySelector("input")!;
    const searchButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "搜索",
    )!;
    expect(searchButton.className).toContain("bg-transparent");
    expect(searchButton.className).toContain("hover:bg-secondary");

    const clearButton = container.querySelector<HTMLButtonElement>("button[aria-label='清空搜索']");
    expect(clearButton).not.toBeNull();

    await act(async () => {
      clearButton!.click();
    });

    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
    expect(container.querySelector("button[aria-label='清空搜索']")).toBeNull();
  });

  test("submits on Enter key and invokes optional onClear without double-firing onSearch", async () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    await act(async () => {
      root.render(
        <ControlledKeywordSearch initialValue="嵌字" onSearch={onSearch} onClear={onClear} />,
      );
    });

    const input = container.querySelector("input")!;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("嵌字");

    onSearch.mockClear();
    const clearButton = container.querySelector<HTMLButtonElement>(
      "button[aria-label='清空搜索']",
    )!;
    await act(async () => {
      clearButton.click();
    });
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSearch).not.toHaveBeenCalled();
    expect(input.value).toBe("");
  });
});
