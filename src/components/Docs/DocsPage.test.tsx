// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import type { AppEnv } from "@/lib/appEnv";

const { envState, getPageMock } = vi.hoisted(() => ({
  envState: { value: "prod" as AppEnv },
  getPageMock: vi.fn<(slugs: string[]) => { url: string; data: { title: string } } | undefined>(),
}));

vi.mock("@/release", () => ({
  get APP_ENV(): AppEnv {
    return envState.value;
  },
}));

vi.mock("@/lib/docs", () => ({
  docsSource: {
    getPage: (slugs: string[]) => getPageMock(slugs),
    getPageTree: () => ({ name: "docs", children: [] }),
  },
}));

vi.mock("@/components/Docs/DocsArticle", () => ({
  default: ({ page }: { page: { data: { title: string } } }) => (
    <article>{page.data.title}</article>
  ),
}));

vi.mock("@/components/Docs/DocsSearchDialog", () => ({
  default: () => null,
}));

vi.mock("@/components/theme/ThemeToggle", () => ({
  default: () => null,
}));

vi.mock("fumadocs-ui/provider/react-router", () => ({
  RootProvider: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("fumadocs-ui/layouts/docs", () => ({
  DocsLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("fumadocs-ui/layouts/docs/page", () => ({
  DocsPage: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DocsTitle: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
  DocsBody: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import DocsPage from "./DocsPage";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  getPageMock.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

async function mountDocs(path: string): Promise<void> {
  const router = createMemoryRouter([{ path: "/docs/*", element: <DocsPage /> }], {
    initialEntries: [path],
  });
  await act(async () => {
    root?.render(<RouterProvider router={router} />);
  });
}

describe("DocsPage document title by environment", () => {
  test("keeps original docs title in prod and restores previous title on unmount", async () => {
    envState.value = "prod";
    document.title = "白箱";
    getPageMock.mockReturnValue({ url: "/docs/quickstart", data: { title: "快速开始" } });

    await mountDocs("/docs/quickstart");
    expect(document.title).toBe("快速开始 | 白箱使用手册");

    await act(async () => {
      root?.unmount();
    });
    expect(document.title).toBe("白箱");
  });

  test("adds 【测试】 prefix in test environment for docs articles and fallback page", async () => {
    envState.value = "test";
    document.title = "【测试】白箱";
    getPageMock.mockReturnValue({ url: "/docs/quickstart", data: { title: "快速开始" } });

    await mountDocs("/docs/quickstart");
    expect(document.title).toBe("【测试】快速开始 | 白箱使用手册");

    getPageMock.mockReturnValue(undefined);
    await mountDocs("/docs/missing-page");
    expect(document.title).toBe("【测试】没有找到这篇说明 | 白箱使用手册");

    await act(async () => {
      root?.unmount();
    });
    expect(document.title).toBe("【测试】白箱");
  });
});
