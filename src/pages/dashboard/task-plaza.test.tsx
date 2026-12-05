// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { clearSession, saveSession } from "@/lib/session";

vi.mock("@/components/FilterToolbar", () => ({
  default: ({
    searchValue,
    searchPlaceholder,
    children,
    onSearchChange,
    onSearchSubmit,
    onSearchClear,
    actions,
  }: {
    searchValue?: string;
    searchPlaceholder?: string;
    children?: ReactNode;
    onSearchChange?: (value: string) => void;
    onSearchSubmit?: () => void;
    onSearchClear?: () => void;
    actions?: ReactNode;
  }): ReactElement => (
    <div>
      {children}
      <input
        placeholder={searchPlaceholder}
        value={searchValue ?? ""}
        onChange={(event) => onSearchChange?.(event.target.value)}
      />
      <button type="button" onClick={() => onSearchSubmit?.()}>
        搜索
      </button>
      {searchValue ? (
        <button type="button" aria-label="清空搜索" onClick={() => onSearchClear?.()}>
          清空
        </button>
      ) : null}
      {actions}
    </div>
  ),
}));

import TaskPlaza from "@/pages/dashboard/task-plaza";

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
const requests: URL[] = [];

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output aria-label="地址">{location.search}</output>;
}

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "11" });
  requests.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string): Promise<Response> => {
      const url = new URL(input, "http://localhost");
      requests.push(url);
      if (url.pathname.endsWith("/plaza/task-types")) {
        return new Response(JSON.stringify({ code: 0, data: [] }));
      }
      if (url.pathname.endsWith("/projects/types")) {
        return new Response(JSON.stringify({ code: 0, data: [] }));
      }
      return new Response(JSON.stringify({ code: 0, data: { list: [], total: 0 } }));
    }),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("任务大厅点击清空搜索会同时清空草稿与 URL keyword 并重置页码", async (): Promise<void> => {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard/task-plaza?keyword=翻译&page=2"]}>
          <TaskPlaza />
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });

  await vi.waitFor(() => {
    expect(
      container.querySelector<HTMLInputElement>('input[placeholder="搜索任务或企划..."]')?.value,
    ).toBe("翻译");
    expect(container.querySelector('[aria-label="清空搜索"]')).not.toBeNull();
  });

  await act(async () => {
    container.querySelector<HTMLButtonElement>('[aria-label="清空搜索"]')?.click();
  });

  await vi.waitFor(() => {
    expect(
      container.querySelector<HTMLInputElement>('input[placeholder="搜索任务或企划..."]')?.value,
    ).toBe("");
    expect(container.querySelector("output")?.textContent).toBe("");
    const lastPlaza = requests.filter((url) => url.pathname.endsWith("/plaza")).at(-1);
    expect(lastPlaza?.searchParams.has("keyword")).toBe(false);
    expect(lastPlaza?.searchParams.get("pageNum")).toBe("1");
  });
});
