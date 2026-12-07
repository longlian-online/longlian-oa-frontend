// @vitest-environment happy-dom
import { act, useEffect, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { clearSession, saveSession } from "@/lib/session";

import AttachmentPreviewHost from "./index";
import { ARCHIVE_PREVIEW_LIMIT } from "./previewable";
import { closeAttachmentPreview, openAttachmentPreview } from "./previewSession";

const viewerMock = vi.hoisted(() => ({
  emitRenderError: false,
}));

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ theme: "light" as const }),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div data-testid="preview-dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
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

describe("AttachmentPreviewHost analytics", () => {
  const storage = new Map<string, string>();
  let container: HTMLDivElement;
  let root: Root;
  let track: ReturnType<
    typeof vi.fn<(event: string, data?: Record<string, string | number | boolean>) => void>
  >;

  beforeEach(() => {
    storage.clear();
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
        fileSize: ARCHIVE_PREVIEW_LIMIT + 10,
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
        fileName: "样片.mp4",
        fileSize: 20 * 1024 * 1024,
        resolveUrl: async () => "https://cdn.test/sample.mp4",
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(track).toHaveBeenLastCalledWith("attachment_preview_fail", {
      org_id: "42",
      role: "admin",
      source: "workshop_submission",
      file_ext: "mp4",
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
      await Promise.resolve();
    });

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
});
