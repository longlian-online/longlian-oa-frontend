// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import type { MemberOption } from "@/types/member";

import MemberOptionField from "./MemberOptionField";

const useApiQueryMock = vi.fn();

vi.mock("@/hooks/queries/useApiQuery", () => ({
  useApiQuery: (options: unknown) => useApiQueryMock(options),
}));

let container: HTMLDivElement;
let root: Root;

const SAMPLE_MEMBERS: MemberOption[] = [
  { userId: "3", nickname: "阿橘" },
  { userId: "4", nickname: "白茶" },
  { userId: "5", nickname: "阿青" },
];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useApiQueryMock.mockReset();
  useApiQueryMock.mockReturnValue({
    data: SAMPLE_MEMBERS,
    isLoading: false,
    isError: false,
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  if (descriptor?.set) {
    Reflect.apply(descriptor.set, input, [value]);
  }
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

test("filters members by keyword and selects the first option on Enter", () => {
  const onChange = vi.fn();
  const onFormSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());

  act(() => {
    root.render(
      <form onSubmit={onFormSubmit}>
        <MemberOptionField id="member-input" listId="member-list" value="" onChange={onChange} />
      </form>,
    );
  });

  const input = container.querySelector<HTMLInputElement>("#member-input");
  expect(input).not.toBeNull();

  act(() => {
    input?.click();
  });
  act(() => {
    setNativeInputValue(input!, "阿");
  });

  const options = document.body.querySelectorAll<HTMLButtonElement>('#member-list [role="option"]');
  expect(Array.from(options).map((option) => option.textContent)).toEqual(["阿橘", "阿青"]);

  act(() => {
    input!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
  });

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith("3");
  expect(onFormSubmit).not.toHaveBeenCalled();
  expect(document.body.querySelector("#member-list")).toBeNull();
});

test("ignores Enter while IME composing or when no member matches", () => {
  const onChange = vi.fn();

  act(() => {
    root.render(
      <MemberOptionField id="member-input" listId="member-list" value="" onChange={onChange} />,
    );
  });

  const input = container.querySelector<HTMLInputElement>("#member-input")!;
  act(() => {
    input.click();
  });

  act(() => {
    const composingEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEvent, "isComposing", { value: true });
    input.dispatchEvent(composingEvent);
  });
  expect(onChange).not.toHaveBeenCalled();

  act(() => {
    setNativeInputValue(input, "不存在的昵称");
  });
  act(() => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
  });
  expect(onChange).not.toHaveBeenCalled();
});

test("clears selection when clearable button is clicked", () => {
  const onChange = vi.fn();

  act(() => {
    root.render(
      <MemberOptionField
        id="member-input"
        listId="member-list"
        value="4"
        clearable
        clearLabel="清除组员筛选"
        onChange={onChange}
      />,
    );
  });

  const input = container.querySelector<HTMLInputElement>("#member-input");
  expect(input?.value).toBe("白茶");

  const clearBtn = container.querySelector<HTMLButtonElement>('button[aria-label="清除组员筛选"]');
  expect(clearBtn).not.toBeNull();

  act(() => {
    clearBtn?.click();
  });
  expect(onChange).toHaveBeenCalledWith("");
});

test("passes projectId in query key and marks joined project members", () => {
  const onChange = vi.fn();
  useApiQueryMock.mockReturnValue({
    data: [
      { userId: "8", nickname: "晴川", projectMember: true },
      { userId: "9", nickname: "阿星", projectMember: false },
    ],
    isLoading: false,
    isError: false,
  });

  act(() => {
    root.render(
      <MemberOptionField
        id="member-input"
        listId="member-list"
        projectId="proj-100"
        value=""
        onChange={onChange}
      />,
    );
  });

  expect(useApiQueryMock).toHaveBeenCalledWith(
    expect.objectContaining({ key: ["memberOptions", "proj-100"] }),
  );

  const input = container.querySelector<HTMLInputElement>("#member-input")!;
  act(() => {
    input.click();
  });

  const options = Array.from(
    document.body.querySelectorAll<HTMLButtonElement>('#member-list [role="option"]'),
  );
  expect(options).toHaveLength(2);
  expect(options[0]?.textContent).toContain("晴川");
  expect(options[0]?.textContent).toContain("本企划");
  expect(options[1]?.textContent).toBe("阿星");
});
