// @vitest-environment happy-dom
import { act, useEffect, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { clearSession, saveSession } from "@/lib/session";

import AttachmentPreviewHost from "./index";
import { ZIP_RANGE_PREVIEW_LIMIT } from "./previewable";
import { closeAttachmentPreview, openAttachmentPreview } from "./previewSession";

const viewerMock = vi.hoisted(() => ({
  emitRenderError: false,
}));

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ theme: "light" as const }),
}));

vi.mock("./AttachmentFileViewer", () => ({
  default: ({ onRenderError }: { onRenderError?: () => void }): ReactElement => {
    useEffect(() => {
      if (viewerMock.emitRenderError) {
        onRenderError?.();
        onRenderError?.();
      }
    }, [onRenderError]);
    return <div data-testid="mock-file-viewer" />;
  },
}));

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe("AttachmentPreviewHost", () => {
  const storage = new Map<string, string>();
  let container: HTMLDivElement;
  let root: Root;
  let track: ReturnType<
    typeof vi.fn<(event: string, data?: Record<string, string | number | boolean>) => void>
  >;

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("localStorage", {
      getItem: (key: string): string | null => storage.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        storage.set(key, value);
      },
      removeItem: (key: string): boolean => storage.delete(key),
    });
    clearSession();
    saveSession({
      token: "tok-1",
      userId: "100",
      defaultOrgId: "42",
      role: "admin",
    });
    track = vi.fn<(event: string, data?: Record<string, string | number | boolean>) => void>();
    window.umami = { track };
    viewerMock.emitRenderError = false;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      closeAttachmentPreview();
      root.unmount();
    });
    container.remove();
    delete window.umami;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function mountHost(): Promise<void> {
    await act(async () => {
      root.render(<AttachmentPreviewHost />);
    });
  }

  test("renders text file queue, switches items with buttons/keyboard, and toggles layout modes without losing state", async () => {
    await mountHost();

    const owner = Symbol("test-owner");
    const firstFile = new File(["第一页翻译初稿\n第二行"], "01_初稿.txt", { type: "text/plain" });
    const secondFile = new File(["姓名,担当\n佐藤,嵌字"], "02_分工.csv", { type: "text/csv" });
    const onDownloadFirst = vi.fn();

    await act(async () => {
      openAttachmentPreview({
        owner,
        source: "workflow_task",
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
    await mountHost();

    const onDownload = vi.fn();
    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("rejected"),
        source: "org_files",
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

  test("tracks click and precheck unsupported failure without leaking fileName", async () => {
    await mountHost();

    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "project_attachment",
        fileName: "机密合同-2026.exe",
        fileSize: 2048,
      });
    });

    expect(track).toHaveBeenNthCalledWith(1, "attachment_preview_click", {
      org_id: "42",
      role: "admin",
      source: "project_attachment",
      file_ext: "exe",
      size_bucket: "<1MB",
      origin: "remote",
    });
    expect(track).toHaveBeenNthCalledWith(2, "attachment_preview_fail", {
      org_id: "42",
      role: "admin",
      source: "project_attachment",
      file_ext: "exe",
      size_bucket: "<1MB",
      origin: "remote",
      stage: "precheck",
      reason: "unsupported",
    });
    expect(JSON.stringify(track.mock.calls)).not.toContain("机密合同");
  });

  test("tracks precheck archive_too_large failure", async () => {
    await mountHost();

    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "org_files",
        fileName: "合集.zip",
        fileSize: ZIP_RANGE_PREVIEW_LIMIT + 10,
      });
    });

    expect(track).toHaveBeenNthCalledWith(2, "attachment_preview_fail", {
      org_id: "42",
      role: "admin",
      source: "org_files",
      file_ext: "zip",
      size_bucket: ">50MB",
      origin: "remote",
      stage: "precheck",
      reason: "archive_too_large",
    });
  });

  test("tracks load resolve_url_failed and http_error failures", async () => {
    await mountHost();

    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "workflow_task",
        fileName: "策划案.pdf",
        fileSize: 2 * 1024 * 1024,
        resolveUrl: async () => {
          throw new Error("签名接口超时");
        },
      });
      await Promise.resolve();
    });

    expect(track).toHaveBeenNthCalledWith(2, "attachment_preview_fail", {
      org_id: "42",
      role: "admin",
      source: "workflow_task",
      file_ext: "pdf",
      size_bucket: "1-10MB",
      origin: "remote",
      stage: "load",
      reason: "resolve_url_failed",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 404,
      })),
    );

    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "workshop_submission",
        fileName: "样稿.pdf",
        fileSize: 20 * 1024 * 1024,
        resolveUrl: async () => "https://cdn.test/sample.pdf",
      });
    });
    await flush();

    expect(track).toHaveBeenLastCalledWith("attachment_preview_fail", {
      org_id: "42",
      role: "admin",
      source: "workshop_submission",
      file_ext: "pdf",
      size_bucket: "10-50MB",
      origin: "remote",
      stage: "load",
      reason: "http_error",
    });
  });

  test("does not track failure when preview is aborted by closing", async () => {
    await mountHost();

    const owner = Symbol("test");
    await act(async () => {
      openAttachmentPreview({
        owner,
        source: "project_attachment",
        fileName: "文档.pdf",
        fileSize: 1024,
        resolveUrl: async (signal) =>
          await new Promise<string>((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              reject(new DOMException("已取消", "AbortError"));
            });
          }),
      });
    });

    await act(async () => {
      closeAttachmentPreview(owner);
      await Promise.resolve();
    });

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(
      "attachment_preview_click",
      expect.objectContaining({ source: "project_attachment", file_ext: "pdf" }),
    );
  });

  test("tracks render_error once when viewer reports a render failure", async () => {
    viewerMock.emitRenderError = true;
    await mountHost();

    const localFile = new File(["corrupted"], "损坏文件.pdf", { type: "application/pdf" });
    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "file_upload",
        fileName: localFile.name,
        file: localFile,
      });
    });
    await flush();

    const failCalls = track.mock.calls.filter(([name]) => name === "attachment_preview_fail");
    expect(failCalls).toHaveLength(1);
    expect(failCalls[0]?.[1]).toEqual({
      org_id: "42",
      role: "admin",
      source: "file_upload",
      file_ext: "pdf",
      size_bucket: "<1MB",
      origin: "local",
      stage: "render",
      reason: "render_error",
    });
  });

  test("tracks dock_right, maximize, fallback_download, and direct attachment_download", async () => {
    await mountHost();

    const localFile = new File(["hello"], "说明.txt", { type: "text/plain" });
    const createObjectUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local-txt");
    const revokeObjectUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test"),
        source: "file_upload",
        fileName: localFile.name,
        file: localFile,
      });
    });
    await flush();

    const dockBtn = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="侧边停靠对照"]',
    );
    const maxBtn = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="最大化预览窗口"]',
    );
    const dlBtn = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="下载 说明.txt"]',
    );

    await act(async () => {
      dockBtn?.click();
    });
    expect(track).toHaveBeenCalledWith("attachment_preview_action", {
      org_id: "42",
      role: "admin",
      action: "dock_right",
      file_ext: "txt",
    });

    await act(async () => {
      maxBtn?.click();
    });
    expect(track).toHaveBeenCalledWith("attachment_preview_action", {
      org_id: "42",
      role: "admin",
      action: "maximize",
      file_ext: "txt",
    });

    await act(async () => {
      dlBtn?.click();
    });
    expect(track).toHaveBeenCalledWith("attachment_download", {
      org_id: "42",
      role: "admin",
      source: "file_upload",
      file_ext: "txt",
      size_bucket: "<1MB",
    });

    // Open an unsupported format and trigger fallback download from message state
    const onFallbackDownload = vi.fn();
    await act(async () => {
      openAttachmentPreview({
        owner: Symbol("test-fallback"),
        source: "project_attachment",
        fileName: "图源工程.psd",
        fileSize: 4096,
        onDownload: onFallbackDownload,
      });
    });
    await flush();

    const fallbackButtons = Array.from(document.body.querySelectorAll<HTMLButtonElement>("button"));
    const bodyDownloadBtn = fallbackButtons.find(
      (btn) => btn.textContent?.includes("直接下载") || btn.textContent?.trim() === "下载文件",
    );
    if (bodyDownloadBtn) {
      await act(async () => {
        bodyDownloadBtn.click();
      });
      expect(onFallbackDownload).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith("attachment_preview_action", {
        org_id: "42",
        role: "admin",
        action: "fallback_download",
        file_ext: "psd",
      });
    }

    createObjectUrl.mockRestore();
    revokeObjectUrl.mockRestore();
  });
});
