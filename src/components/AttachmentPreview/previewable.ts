export const ARCHIVE_PREVIEW_LIMIT = 50 * 1024 * 1024;
export const ZIP_RANGE_PREVIEW_LIMIT = 500 * 1024 * 1024;
export const ARCHIVE_ENTRY_PREVIEW_LIMIT = 50 * 1024 * 1024;

export type PreviewCategory =
  | "image"
  | "video"
  | "audio"
  | "text"
  | "csv"
  | "archive"
  | "pdf"
  | "office";

const CATEGORY_BY_EXTENSION: Record<string, PreviewCategory> = {
  jpg: "image",
  jpeg: "image",
  png: "image",
  gif: "image",
  webp: "image",
  avif: "image",
  bmp: "image",
  mp4: "video",
  webm: "video",
  mp3: "audio",
  wav: "audio",
  ogg: "audio",
  oga: "audio",
  opus: "audio",
  m4a: "audio",
  aac: "audio",
  flac: "audio",
  weba: "audio",
  txt: "text",
  csv: "csv",
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  pdf: "pdf",
  doc: "office",
  docx: "office",
  xls: "office",
  xlsx: "office",
  ppt: "office",
  pptx: "office",
};

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/opus",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  weba: "audio/webm",
};

export interface PreviewLoadProgress {
  loadedBytes: number;
  totalBytes?: number;
}

export function fileExtension(fileName: string): string {
  const path = fileName.split(/[?#]/)[0] ?? fileName;
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function previewCategoryOf(fileName: string): PreviewCategory | null {
  return CATEGORY_BY_EXTENSION[fileExtension(fileName)] ?? null;
}

export function mimeTypeForFile(fileName: string, fallback = "application/octet-stream"): string {
  return MIME_BY_EXTENSION[fileExtension(fileName)] ?? fallback;
}

export function isArchiveFile(fileName: string): boolean {
  return previewCategoryOf(fileName) === "archive";
}

export function isZipFile(fileName: string): boolean {
  return fileExtension(fileName) === "zip";
}

export function isPreviewableFile(fileName: string): boolean {
  return previewCategoryOf(fileName) !== null;
}

/** 从展示用体积文案估算字节数；无法精确判断边界时返回 undefined，交给实际读取阶段校验。 */
export function archiveBytesFromSizeText(sizeText: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?) (B|KB|MB|GB)$/.exec(sizeText.trim());
  if (!match) return undefined;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return undefined;
  const unit = match[2];
  if (unit === "GB") return Math.round(value * 1024 * 1024 * 1024);
  if (unit === "MB") {
    if (value > 500) return ZIP_RANGE_PREVIEW_LIMIT + 1;
    if (value > 50 && value < 500) return Math.round(value * 1024 * 1024);
    return undefined;
  }
  return undefined;
}

export type PreviewRejection = "unsupported" | "archive-too-large";

export function rejectPreview(fileName: string, fileSize?: number): PreviewRejection | null {
  if (!isPreviewableFile(fileName)) return "unsupported";
  if (isArchiveFile(fileName) && fileSize !== undefined) {
    const limit = isZipFile(fileName) ? ZIP_RANGE_PREVIEW_LIMIT : ARCHIVE_PREVIEW_LIMIT;
    if (fileSize > limit) return "archive-too-large";
  }
  return null;
}

export function previewRejectionMessage(reason: PreviewRejection, fileName?: string): string {
  if (reason === "archive-too-large") {
    if (fileName && isZipFile(fileName)) {
      return "压缩包超过 500MB，请下载后查看。";
    }
    return "压缩包超过 50MB，请下载后查看。";
  }
  return "这个类型不能在页面内预览，请下载后查看。";
}

export type PreviewReadErrorReason =
  | "resolve_url_failed"
  | "network_error"
  | "http_error"
  | "archive_too_large";

export class PreviewReadError extends Error {
  readonly reason: PreviewReadErrorReason;

  constructor(message: string, reason: PreviewReadErrorReason = "network_error") {
    super(message);
    this.name = "PreviewReadError";
    this.reason = reason;
  }
}

export interface ReadPreviewOptions {
  maxBytes?: number;
  tooLargeMessage?: string;
  onProgress?: (progress: PreviewLoadProgress) => void;
}

export async function readPreviewBytes(
  fileName: string,
  url: string,
  signal: AbortSignal,
  options?: ReadPreviewOptions,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new PreviewReadError("无法读取文件，请稍后重试。", "network_error");
  }
  if (!response.ok) throw new PreviewReadError("无法读取文件，请稍后重试。", "http_error");

  const maxBytes =
    options?.maxBytes ?? (isArchiveFile(fileName) ? ARCHIVE_PREVIEW_LIMIT : undefined);
  const tooLargeMessage =
    options?.tooLargeMessage ?? previewRejectionMessage("archive-too-large", fileName);

  const declaredLength = Number(response.headers.get("content-length"));
  const totalBytes =
    Number.isFinite(declaredLength) && declaredLength > 0 ? declaredLength : undefined;

  if (maxBytes !== undefined && totalBytes !== undefined && totalBytes > maxBytes) {
    await response.body?.cancel();
    throw new PreviewReadError(tooLargeMessage, "archive_too_large");
  }

  const contentType =
    response.headers.get("content-type")?.split(";", 1)[0]?.trim() || mimeTypeForFile(fileName);

  const reader = response.body?.getReader?.();
  if (!reader) {
    const blob = await response.blob();
    if (maxBytes !== undefined && blob.size > maxBytes) {
      throw new PreviewReadError(tooLargeMessage, "archive_too_large");
    }
    options?.onProgress?.({ loadedBytes: blob.size, totalBytes: totalBytes ?? blob.size });
    const buffer = await blob.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      contentType: blob.type || contentType,
    };
  }

  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  options?.onProgress?.({ loadedBytes: 0, totalBytes });

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      loadedBytes += value.byteLength;
      if (maxBytes !== undefined && loadedBytes > maxBytes) {
        await reader.cancel();
        throw new PreviewReadError(tooLargeMessage, "archive_too_large");
      }
      chunks.push(value);
      options?.onProgress?.({ loadedBytes, totalBytes });
    }
  } catch (error) {
    if (signal.aborted || error instanceof PreviewReadError) throw error;
    throw new PreviewReadError("无法读取文件，请稍后重试。", "network_error");
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes: merged, contentType };
}

export async function readPreviewFile(
  fileName: string,
  url: string,
  signal: AbortSignal,
  options?: ReadPreviewOptions,
): Promise<File> {
  const { bytes, contentType } = await readPreviewBytes(fileName, url, signal, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], fileName, {
    type: contentType || mimeTypeForFile(fileName),
  });
}
