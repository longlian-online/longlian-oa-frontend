import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import {
  computeCompletedBytes,
  executeMultipartSession,
  MultipartInterruptedError,
  type MultipartSession,
} from "@/lib/multipartUpload";
import type { UploadProgress } from "@/types/file";

const { signParts, completeUpload } = vi.hoisted(() => ({
  signParts: vi.fn(),
  completeUpload: vi.fn(),
}));

vi.mock("@/api/file", () => ({
  signMultipartPartUrls: signParts,
  completeMultipartUpload: completeUpload,
}));

function makeSession(fileSize: number, partSize: number): MultipartSession {
  const content = new Uint8Array(fileSize);
  const file = new File([content], "archive.zip", { type: "application/zip" });
  return {
    file,
    fileName: file.name,
    fileSize,
    fileMime: "application/zip",
    fileId: "1001",
    uploadId: "up-1001",
    partSize,
    partCount: Math.ceil(fileSize / partSize),
    completedParts: new Map<number, string>(),
    partUrls: new Map<number, string>(),
  };
}

beforeEach(() => {
  signParts.mockReset();
  completeUpload.mockReset();
  vi.stubGlobal("XMLHttpRequest", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("按分块上传并按编号升序提交 ETag 合并", async () => {
  const session = makeSession(120, 50);
  signParts.mockImplementation(async ({ partNumbers }: { partNumbers: number[] }) => ({
    urls: partNumbers.map((partNumber) => ({
      partNumber,
      uploadUrl: `https://cos.example.com/part/${partNumber}`,
    })),
  }));
  completeUpload.mockResolvedValue(undefined);

  const fetchMock = vi.fn(async (url: string) => {
    const partNumber = Number(url.split("/").pop());
    return new Response(null, {
      status: 200,
      headers: { ETag: `"etag-${partNumber}"` },
    });
  });
  vi.stubGlobal("fetch", fetchMock);

  const phases: UploadProgress["phase"][] = [];
  await executeMultipartSession(session, {
    signal: new AbortController().signal,
    onProgress: (p) => phases.push(p.phase),
    ensureCurrent: () => {},
    retryBaseDelayMs: 1,
  });

  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(phases).toContain("uploading");
  expect(phases.at(-1)).toBe("completing");
  expect(completeUpload).toHaveBeenCalledWith({
    fileId: "1001",
    uploadId: "up-1001",
    parts: [
      { partNumber: 1, eTag: '"etag-1"' },
      { partNumber: 2, eTag: '"etag-2"' },
      { partNumber: 3, eTag: '"etag-3"' },
    ],
  });
});

test("单块 403 过期时自动重新签发 URL 并重试成功", async () => {
  const session = makeSession(100, 50);
  let signRound = 0;
  signParts.mockImplementation(async ({ partNumbers }: { partNumbers: number[] }) => {
    signRound += 1;
    return {
      urls: partNumbers.map((partNumber) => ({
        partNumber,
        uploadUrl: `https://cos.example.com/r${signRound}/part/${partNumber}`,
      })),
    };
  });
  completeUpload.mockResolvedValue(undefined);

  let part2Attempts = 0;
  const fetchMock = vi.fn(async (url: string) => {
    const partNumber = Number(url.split("/").pop());
    if (partNumber === 2 && part2Attempts === 0) {
      part2Attempts += 1;
      return new Response(null, { status: 403 });
    }
    return new Response(null, { status: 200, headers: { ETag: `"etag-${partNumber}"` } });
  });
  vi.stubGlobal("fetch", fetchMock);

  await executeMultipartSession(session, {
    signal: new AbortController().signal,
    onProgress: () => {},
    ensureCurrent: () => {},
    retryBaseDelayMs: 1,
  });

  expect(signParts).toHaveBeenCalledTimes(2);
  expect(completeUpload).toHaveBeenCalledTimes(1);
});

test("单块连续失败超过 3 次中断并保留已传分块，续传时仅补传剩余分块", async () => {
  const session = makeSession(150, 50);
  signParts.mockImplementation(async ({ partNumbers }: { partNumbers: number[] }) => ({
    urls: partNumbers.map((partNumber) => ({
      partNumber,
      uploadUrl: `https://cos.example.com/part/${partNumber}`,
    })),
  }));
  completeUpload.mockResolvedValue(undefined);

  let failPart2 = true;
  const uploadedParts: number[] = [];
  const fetchMock = vi.fn(async (url: string) => {
    const partNumber = Number(url.split("/").pop());
    if (partNumber === 2 && failPart2) {
      return new Response(null, { status: 500 });
    }
    uploadedParts.push(partNumber);
    return new Response(null, { status: 200, headers: { ETag: `"etag-${partNumber}"` } });
  });
  vi.stubGlobal("fetch", fetchMock);

  await expect(
    executeMultipartSession(session, {
      signal: new AbortController().signal,
      onProgress: () => {},
      ensureCurrent: () => {},
      retryBaseDelayMs: 1,
    }),
  ).rejects.toBeInstanceOf(MultipartInterruptedError);

  expect(completeUpload).not.toHaveBeenCalled();
  expect(session.completedParts.has(1)).toBe(true);
  expect(session.completedParts.has(2)).toBe(false);
  expect(computeCompletedBytes(session)).toBeGreaterThanOrEqual(50);

  // 模拟网络恢复后原地续传：只传剩余未完成分块
  failPart2 = false;
  uploadedParts.length = 0;
  await executeMultipartSession(session, {
    signal: new AbortController().signal,
    onProgress: () => {},
    ensureCurrent: () => {},
    retryBaseDelayMs: 1,
  });

  expect(uploadedParts).not.toContain(1);
  expect(uploadedParts).toContain(2);
  expect(completeUpload).toHaveBeenCalledTimes(1);
});
