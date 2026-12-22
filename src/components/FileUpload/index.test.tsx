// @vitest-environment happy-dom
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import FileUpload from "./index";
import type { UploadedFileInfo } from "@/types/file";

const uploadMock = vi.hoisted(() => ({
  uploading: false,
  progress: null,
  uploadFile: vi.fn(),
  retryUpload: vi.fn(),
  cancelUpload: vi.fn(),
}));
const previewMock = vi.hoisted(() => ({
  openAttachmentPreview: vi.fn(),
  closeAttachmentPreview: vi.fn(),
}));

vi.mock("@/hooks/useUploadFile", () => ({
  useUploadFile: () => uploadMock,
}));
vi.mock("@/components/AttachmentPreview/previewSession", () => previewMock);

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function selectFile(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [file],
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function ControlledFileUpload({
  initialValue = null,
  onChangeSpy,
}: {
  initialValue?: UploadedFileInfo | null;
  onChangeSpy?: (file: UploadedFileInfo | null) => void;
}): ReactElement {
  const [value, setValue] = useState<UploadedFileInfo | null>(initialValue);
  return (
    <FileUpload
      id="tail-field"
      bizType="task_submit"
      bizId="9902"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
    />
  );
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  uploadMock.uploading = false;
  uploadMock.progress = null;
  uploadMock.uploadFile.mockReset();
  uploadMock.retryUpload.mockReset();
  uploadMock.cancelUpload.mockReset();
  previewMock.openAttachmentPreview.mockReset();
  previewMock.closeAttachmentPreview.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("FileUpload task_submit card", () => {
  test("uses cropped uploaded previewUrl and cropped file for thumbnail and preview", async () => {
    const originalFile = new File(["x".repeat(8000)], "original.png", { type: "image/png" });
    const croppedFile = new File(["y".repeat(2447)], "original.png", { type: "image/png" });
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL");
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    uploadMock.uploadFile.mockResolvedValue({
      fileId: "1001",
      fileName: croppedFile.name,
      fileSize: croppedFile.size,
      fileMime: "image/png",
      previewUrl: "blob:cropped-preview",
      file: croppedFile,
    } satisfies UploadedFileInfo);

    await act(async () => {
      root?.render(<ControlledFileUpload />);
    });

    const input = container?.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    await act(async () => {
      selectFile(input!, originalFile);
    });

    // Does not create an extra object URL from the pre-crop original file.
    expect(createObjectUrlSpy).not.toHaveBeenCalled();

    const thumb = container?.querySelector<HTMLImageElement>("img");
    expect(thumb?.getAttribute("src")).toBe("blob:cropped-preview");

    const previewButton = container?.querySelector<HTMLButtonElement>(
      'button[aria-label="预览 original.png"]',
    );
    expect(previewButton).not.toBeNull();
    await act(async () => {
      previewButton?.click();
    });

    expect(previewMock.openAttachmentPreview).toHaveBeenCalledTimes(1);
    expect(previewMock.openAttachmentPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "original.png",
        fileSize: croppedFile.size,
        file: croppedFile,
      }),
    );
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();
  });

  test("supports click-to-replace while preserving previous file if replacement fails", async () => {
    const firstFile = new File(["first"], "first.zip", { type: "application/zip" });
    const secondFile = new File(["second"], "second.zip", { type: "application/zip" });
    const onChangeSpy = vi.fn();

    await act(async () => {
      root?.render(
        <ControlledFileUpload
          initialValue={{
            fileId: "2001",
            fileName: firstFile.name,
            fileSize: firstFile.size,
            fileMime: "application/zip",
            file: firstFile,
          }}
          onChangeSpy={onChangeSpy}
        />,
      );
    });

    const replaceButton = container?.querySelector<HTMLButtonElement>(
      'button[aria-label="更换文件"]',
    );
    const input = container?.querySelector<HTMLInputElement>('input[type="file"]');
    expect(replaceButton).not.toBeNull();
    expect(input).not.toBeNull();

    const inputClickSpy = vi.spyOn(input!, "click");
    await act(async () => {
      replaceButton?.click();
    });
    expect(inputClickSpy).toHaveBeenCalledTimes(1);

    // Failed replacement preserves the existing file without clearing it.
    uploadMock.uploadFile.mockRejectedValueOnce(new Error("上传取消"));
    await act(async () => {
      selectFile(input!, secondFile);
    });
    expect(onChangeSpy).not.toHaveBeenCalled();
    expect(container?.textContent).toContain("first.zip");

    // Successful replacement swaps to the new file.
    uploadMock.uploadFile.mockResolvedValueOnce({
      fileId: "2002",
      fileName: secondFile.name,
      fileSize: secondFile.size,
      fileMime: "application/zip",
      file: secondFile,
    } satisfies UploadedFileInfo);
    await act(async () => {
      selectFile(input!, secondFile);
    });
    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    expect(container?.textContent).toContain("second.zip");
    expect(container?.textContent).not.toContain("first.zip");
  });

  test("uses container query stacking and nowrap status badges for narrow uploaded cards", async () => {
    const sampleFile = new File(["x".repeat(2048)], "红发精灵_第9话_嵌字终稿.zip", {
      type: "application/zip",
    });
    await act(async () => {
      root?.render(
        <ControlledFileUpload
          initialValue={{
            fileId: "3001",
            fileName: sampleFile.name,
            fileSize: 18.6 * 1024 * 1024,
            fileMime: "application/zip",
            file: sampleFile,
          }}
        />,
      );
    });

    const card = container?.querySelector(".\\@container");
    expect(card).not.toBeNull();
    const uploadedBadge = Array.from(container?.querySelectorAll("span") ?? []).find((el) =>
      el.textContent?.includes("已上传"),
    );
    expect(uploadedBadge?.className).toContain("whitespace-nowrap");
  });
});
