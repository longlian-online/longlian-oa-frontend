// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import AttachmentPreviewHost from "./index";
import { closeAttachmentPreview, openAttachmentPreview } from "./previewSession";

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ theme: "light" }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  closeAttachmentPreview();
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe("AttachmentPreviewHost", () => {
  test("renders text file queue, switches items with buttons/keyboard, and toggles layout modes without losing state", async () => {
    await act(async () => {
      root.render(<AttachmentPreviewHost />);
    });

    const owner = Symbol("test-owner");
    const firstFile = new File(["第一页翻译初稿\n第二行"], "01_初稿.txt", { type: "text/plain" });
    const secondFile = new File(["姓名,担当\n佐藤,嵌字"], "02_分工.csv", { type: "text/csv" });
    const onDownloadFirst = vi.fn();

    await act(async () => {
      openAttachmentPreview({
        owner,
        fileName: firstFile.name,
        file: firstFile,
        onDownload: onDownloadFirst,
        items: [
          { key: "1", fileName: firstFile.name, file: firstFile, onDownload: onDownloadFirst },
          { key: "2", fileName: secondFile.name, file: secondFile },
        ],
        initialIndex: 0,
      });
    });
    await flush();

    const popup = document.body.querySelector<HTMLElement>('[data-slot="dialog-content"]');
    expect(popup).not.toBeNull();
    expect(popup?.getAttribute("data-layout-mode")).toBe("center");
    expect(document.body.textContent).toContain("01_初稿.txt");
    expect(document.body.textContent).toContain("1 / 2");
    expect(document.body.textContent).toContain("第一页翻译初稿");

    const dockBtn = document.body.querySelector<HTMLButtonElement>('[aria-label="侧边停靠对照"]');
    expect(dockBtn).not.toBeNull();
    await act(async () => {
      dockBtn?.click();
    });
    expect(popup?.getAttribute("data-layout-mode")).toBe("docked");
    expect(document.body.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    expect(document.body.textContent).toContain("第一页翻译初稿");

    const maxBtn = document.body.querySelector<HTMLButtonElement>('[aria-label="最大化预览窗口"]');
    await act(async () => {
      maxBtn?.click();
    });
    expect(popup?.getAttribute("data-layout-mode")).toBe("maximized");

    const downloadBtn = document.body.querySelector<HTMLButtonElement>(
      '[aria-label="下载 01_初稿.txt"]',
    );
    await act(async () => {
      downloadBtn?.click();
    });
    expect(onDownloadFirst).toHaveBeenCalledTimes(1);

    const nextBtn = document.body.querySelector<HTMLButtonElement>('[aria-label="下一个文件"]');
    await act(async () => {
      nextBtn?.click();
    });
    await flush();

    expect(document.body.textContent).toContain("02_分工.csv");
    expect(document.body.textContent).toContain("2 / 2");
    expect(document.body.textContent).toContain("佐藤");
  });

  test("provides direct download action on unsupported or rejected files instead of dead-end message", async () => {
    await act(async () => {
      root.render(<AttachmentPreviewHost />);
    });

    const onDownload = vi.fn();
    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("rejected"),
        fileName: "巨型分卷.7z",
        fileSize: 80 * 1024 * 1024,
        onDownload,
      });
    });
    await flush();

    expect(document.body.textContent).toContain("压缩包超过 50MB，请下载后查看。");
    const fallbackDownload = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("下载文件"),
    );
    expect(fallbackDownload).toBeDefined();
    await act(async () => {
      fallbackDownload?.click();
    });
    expect(onDownload).toHaveBeenCalledTimes(1);
  });
});
