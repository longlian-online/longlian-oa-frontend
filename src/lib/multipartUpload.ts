import { completeMultipartUpload, signMultipartPartUrls } from "@/api/file";
import type { UploadProgress } from "@/types/file";

export const MULTIPART_THRESHOLD_BYTES = 10 * 1024 * 1024;
export const MULTIPART_CONCURRENCY = 3;
export const MULTIPART_BATCH_SIZE = 20;
export const MULTIPART_MAX_RETRIES = 3;

export class PartUploadHttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "PartUploadHttpError";
    this.status = status;
  }
}

export class MultipartInterruptedError extends Error {
  constructor(message = "上传中断，网络恢复后可点击重试继续上传") {
    super(message);
    this.name = "MultipartInterruptedError";
  }
}

export interface MultipartSession {
  file: File;
  fileName: string;
  fileSize: number;
  fileMime: string;
  fileId: string;
  uploadId: string;
  partSize: number;
  partCount: number;
  completedParts: Map<number, string>;
  partUrls: Map<number, string>;
}

export interface MultipartRunOptions {
  signal: AbortSignal;
  onProgress: (progress: UploadProgress) => void;
  ensureCurrent: () => void;
  retryBaseDelayMs?: number;
}

function createAbortError(): DOMException {
  return new DOMException("已取消上传", "AbortError");
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(createAbortError());
      },
      { once: true },
    );
  });
}

export async function putPartWithProgress(
  uploadUrl: string,
  chunk: Blob,
  signal: AbortSignal,
  onLoaded: (loaded: number) => void,
): Promise<string> {
  if (signal.aborted) throw createAbortError();

  if (typeof XMLHttpRequest !== "undefined") {
    return new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const handleAbort = (): void => {
        xhr.abort();
        reject(createAbortError());
      };
      signal.addEventListener("abort", handleAbort, { once: true });

      const cleanup = (): void => {
        signal.removeEventListener("abort", handleAbort);
      };

      xhr.open("PUT", uploadUrl, true);
      xhr.upload.onprogress = (event: ProgressEvent): void => {
        if (event.lengthComputable) {
          onLoaded(Math.min(event.loaded, chunk.size));
        }
      };
      xhr.onload = (): void => {
        cleanup();
        if (xhr.status >= 200 && xhr.status < 300) {
          const eTag = xhr.getResponseHeader("ETag") ?? xhr.getResponseHeader("etag");
          if (!eTag) {
            reject(new Error("对象存储未返回 ETag，请检查 COS CORS Expose-Headers 配置"));
            return;
          }
          onLoaded(chunk.size);
          resolve(eTag);
          return;
        }
        reject(new PartUploadHttpError(xhr.status, `分块上传失败：${xhr.status}`));
      };
      xhr.onerror = (): void => {
        cleanup();
        reject(new PartUploadHttpError(0, "网络异常，分块上传失败"));
      };
      xhr.onabort = (): void => {
        cleanup();
        reject(createAbortError());
      };
      xhr.send(chunk);
    });
  }

  const response = await fetch(uploadUrl, {
    method: "PUT",
    body: chunk,
    signal,
  });
  if (!response.ok) {
    throw new PartUploadHttpError(response.status, `分块上传失败：${response.status}`);
  }
  const eTag = response.headers.get("ETag") ?? response.headers.get("etag");
  if (!eTag) {
    throw new Error("对象存储未返回 ETag，请检查 COS CORS Expose-Headers 配置");
  }
  onLoaded(chunk.size);
  return eTag;
}

export function computeCompletedBytes(session: MultipartSession): number {
  let bytes = 0;
  for (const partNumber of session.completedParts.keys()) {
    const start = (partNumber - 1) * session.partSize;
    const end = Math.min(session.fileSize, start + session.partSize);
    bytes += Math.max(0, end - start);
  }
  return bytes;
}

export async function executeMultipartSession(
  session: MultipartSession,
  options: MultipartRunOptions,
): Promise<void> {
  const { signal, onProgress, ensureCurrent, retryBaseDelayMs = 1000 } = options;

  const pendingParts: number[] = [];
  for (let partNumber = 1; partNumber <= session.partCount; partNumber += 1) {
    if (!session.completedParts.has(partNumber)) {
      pendingParts.push(partNumber);
    }
  }

  const inFlightLoaded = new Map<number, number>();
  let retryAttempt = 0;
  let signingPromise: Promise<void> | null = null;

  const emitProgress = (phase: UploadProgress["phase"]): void => {
    let loaded = computeCompletedBytes(session);
    for (const partLoaded of inFlightLoaded.values()) {
      loaded += partLoaded;
    }
    const clampedLoaded = Math.min(session.fileSize, loaded);
    const rawPercent = session.fileSize > 0 ? (clampedLoaded / session.fileSize) * 100 : 100;
    const percent = phase === "completing" ? 99 : Math.min(99, Math.floor(rawPercent));
    onProgress({
      fileName: session.fileName,
      loadedBytes: clampedLoaded,
      totalBytes: session.fileSize,
      percent,
      phase,
      retryAttempt: phase === "retrying" ? retryAttempt : undefined,
      maxRetries: phase === "retrying" ? MULTIPART_MAX_RETRIES : undefined,
    });
  };

  const ensurePartUrl = async (targetPartNumber: number, forceRefresh = false): Promise<string> => {
    if (!forceRefresh) {
      const cached = session.partUrls.get(targetPartNumber);
      if (cached) return cached;
    }

    if (signingPromise) {
      await signingPromise;
      const afterWait = session.partUrls.get(targetPartNumber);
      if (afterWait && !forceRefresh) return afterWait;
    }

    const requestBatch = async (): Promise<void> => {
      ensureCurrent();
      const batch: number[] = [targetPartNumber];
      if (!forceRefresh) {
        for (const num of pendingParts) {
          if (batch.length >= MULTIPART_BATCH_SIZE) break;
          if (
            num !== targetPartNumber &&
            !session.completedParts.has(num) &&
            !session.partUrls.has(num)
          ) {
            batch.push(num);
          }
        }
      }
      const res = await signMultipartPartUrls({
        fileId: session.fileId,
        uploadId: session.uploadId,
        partNumbers: batch,
      });
      for (const item of res.urls) {
        session.partUrls.set(item.partNumber, item.uploadUrl);
      }
    };

    signingPromise = requestBatch();
    try {
      await signingPromise;
    } finally {
      signingPromise = null;
    }

    const signed = session.partUrls.get(targetPartNumber);
    if (!signed) {
      throw new MultipartInterruptedError();
    }
    return signed;
  };

  emitProgress("uploading");

  let cursor = 0;
  let failedError: Error | null = null;

  const worker = async (): Promise<void> => {
    while (true) {
      if (signal.aborted || failedError) return;
      const index = cursor;
      cursor += 1;
      if (index >= pendingParts.length) return;

      const partNumber = pendingParts[index];
      const start = (partNumber - 1) * session.partSize;
      const end = Math.min(session.fileSize, start + session.partSize);
      const chunk = session.file.slice(start, end);

      let attempt = 0;
      let forceRefresh = false;

      while (true) {
        if (signal.aborted || failedError) return;
        try {
          ensureCurrent();
          const url = await ensurePartUrl(partNumber, forceRefresh);
          forceRefresh = false;
          const eTag = await putPartWithProgress(url, chunk, signal, (loaded) => {
            inFlightLoaded.set(partNumber, loaded);
            emitProgress(retryAttempt > 0 ? "retrying" : "uploading");
          });
          inFlightLoaded.delete(partNumber);
          session.completedParts.set(partNumber, eTag);
          if (attempt > 0) {
            retryAttempt = 0;
          }
          emitProgress("uploading");
          break;
        } catch (error) {
          inFlightLoaded.delete(partNumber);
          if (signal.aborted || (error instanceof Error && error.name === "AbortError")) {
            return;
          }
          if (error instanceof Error && error.message.includes("ETag")) {
            failedError = error;
            return;
          }
          attempt += 1;
          if (attempt > MULTIPART_MAX_RETRIES) {
            failedError = new MultipartInterruptedError();
            return;
          }
          if (error instanceof PartUploadHttpError && error.status === 403) {
            session.partUrls.delete(partNumber);
            forceRefresh = true;
          }
          retryAttempt = attempt;
          emitProgress("retrying");
          const delay = retryBaseDelayMs * 2 ** (attempt - 1);
          await sleep(delay, signal);
        }
      }
    }
  };

  const workerCount = Math.min(MULTIPART_CONCURRENCY, Math.max(1, pendingParts.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (signal.aborted) throw createAbortError();
  ensureCurrent();
  if (failedError) throw failedError;

  emitProgress("completing");
  const completedList = Array.from(session.completedParts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([partNumber, eTag]) => ({ partNumber, eTag }));

  await completeMultipartUpload({
    fileId: session.fileId,
    uploadId: session.uploadId,
    parts: completedList,
  });
}
