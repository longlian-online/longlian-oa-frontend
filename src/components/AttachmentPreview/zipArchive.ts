import {
  ARCHIVE_ENTRY_PREVIEW_LIMIT,
  ARCHIVE_PREVIEW_LIMIT,
  PreviewReadError,
  fileExtension,
  isPreviewableFile,
  mimeTypeForFile,
  previewRejectionMessage,
  readPreviewBytes,
  type PreviewLoadProgress,
} from "./previewable";
import { detectTextEncoding } from "./textEncoding";

const ZIP_EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const ZIP_CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;

const ZIP_ENCRYPTED_FLAG = 0x0001;
const ZIP_STRONG_ENCRYPTED_FLAG = 0x0040;
const ZIP_UTF8_FLAG = 0x0800;
const ZIP_AES_EXTRA_ID = 0x9901;

const EOCD_TAIL_SEARCH_BYTES = 65558;
const MAX_LISTED_ARCHIVE_ENTRIES = 5000;

export interface ArchiveEntryItem {
  id: string;
  path: string;
  name: string;
  extension: string;
  size: number;
  compressedSize: number;
  depth: number;
  encrypted: boolean;
  previewable: boolean;
}

export interface OpenedArchiveHandle {
  entries: ArchiveEntryItem[];
  hasEncryptedEntries: boolean;
  extractEntry: (entryId: string, signal: AbortSignal) => Promise<File>;
  dispose: () => void;
}

interface RandomAccessByteSource {
  size: number;
  readSlice: (start: number, endExclusive: number, signal: AbortSignal) => Promise<Uint8Array>;
}

interface ZipInternalEntry extends ArchiveEntryItem {
  compressionMethod: number;
  localHeaderOffset: number;
}

export class ZipUnsupportedCompressionError extends Error {
  constructor(method: number) {
    super(`不支持的 ZIP 压缩方式 (${method})`);
    this.name = "ZipUnsupportedCompressionError";
  }
}

export function isIgnoredArchiveSystemPath(rawPath: string): boolean {
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.endsWith("/")) return true;
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  if (segments[0] === "__MACOSX") return true;
  const last = segments[segments.length - 1] ?? "";
  return last === ".DS_Store" || last === "Thumbs.db" || last.startsWith("._");
}

export function normalizeArchiveEntryPath(rawPath: string): {
  path: string;
  name: string;
  depth: number;
} {
  const clean = rawPath
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..");
  const path = clean.join("/");
  const name = clean[clean.length - 1] ?? rawPath;
  return {
    path,
    name,
    depth: Math.max(0, clean.length - 1),
  };
}

function decodeZipPathBytes(bytes: Uint8Array, isUtf8Flagged: boolean): string {
  if (isUtf8Flagged) {
    return new TextDecoder("utf-8").decode(bytes);
  }
  const encoding = detectTextEncoding(bytes);
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function readUint64Safe(view: DataView, byteOffset: number): number {
  const low = view.getUint32(byteOffset, true);
  const high = view.getUint32(byteOffset + 4, true);
  return high * 0x100000000 + low;
}

function parseZip64Extra(
  extra: Uint8Array,
  needUncompressed: boolean,
  needCompressed: boolean,
  needLocalOffset: boolean,
): { uncompressedSize?: number; compressedSize?: number; localHeaderOffset?: number } {
  const view = new DataView(extra.buffer, extra.byteOffset, extra.byteLength);
  let pos = 0;
  while (pos + 4 <= extra.byteLength) {
    const headerId = view.getUint16(pos, true);
    const dataSize = view.getUint16(pos + 2, true);
    const dataStart = pos + 4;
    if (dataStart + dataSize > extra.byteLength) break;
    if (headerId === 0x0001) {
      let cursor = dataStart;
      const out: {
        uncompressedSize?: number;
        compressedSize?: number;
        localHeaderOffset?: number;
      } = {};
      if (needUncompressed && cursor + 8 <= dataStart + dataSize) {
        out.uncompressedSize = readUint64Safe(view, cursor);
        cursor += 8;
      }
      if (needCompressed && cursor + 8 <= dataStart + dataSize) {
        out.compressedSize = readUint64Safe(view, cursor);
        cursor += 8;
      }
      if (needLocalOffset && cursor + 8 <= dataStart + dataSize) {
        out.localHeaderOffset = readUint64Safe(view, cursor);
      }
      return out;
    }
    pos = dataStart + dataSize;
  }
  return {};
}

function hasAesEncryptionExtra(extra: Uint8Array): boolean {
  const view = new DataView(extra.buffer, extra.byteOffset, extra.byteLength);
  let pos = 0;
  while (pos + 4 <= extra.byteLength) {
    const headerId = view.getUint16(pos, true);
    const dataSize = view.getUint16(pos + 2, true);
    if (headerId === ZIP_AES_EXTRA_ID) return true;
    pos += 4 + dataSize;
  }
  return false;
}

async function decompressDeflateRaw(
  compressed: Uint8Array,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new PreviewReadError("当前浏览器不支持流式解压，请下载后查看。");
  }
  const inputCopy = new Uint8Array(compressed.byteLength);
  inputCopy.set(compressed);
  const stream = new Blob([inputCopy.buffer])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      if (signal.aborted) {
        await reader.cancel();
        throw new DOMException("已取消", "AbortError");
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new PreviewReadError("压缩包内该文件超过 50MB，请下载压缩包后查看。");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (signal.aborted || error instanceof PreviewReadError) throw error;
    throw new PreviewReadError("无法解压该内部文件，压缩包可能已加密或损坏。");
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

async function openZipFromSource(
  source: RandomAccessByteSource,
  signal: AbortSignal,
): Promise<OpenedArchiveHandle> {
  if (source.size < 22) {
    throw new PreviewReadError("压缩包结构无效或文件已损坏，请下载后查看。");
  }

  const tailStart = Math.max(0, source.size - EOCD_TAIL_SEARCH_BYTES);
  const tailBytes = await source.readSlice(tailStart, source.size, signal);
  const tailView = new DataView(tailBytes.buffer, tailBytes.byteOffset, tailBytes.byteLength);

  let eocdOffsetInTail = -1;
  for (let i = tailBytes.byteLength - 22; i >= 0; i -= 1) {
    if (tailView.getUint32(i, true) === ZIP_EOCD_SIGNATURE) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen <= tailBytes.byteLength) {
        eocdOffsetInTail = i;
        break;
      }
    }
  }

  if (eocdOffsetInTail < 0) {
    throw new PreviewReadError("无法识别 ZIP 目录结构，请下载后查看。");
  }

  let centralDirSize = tailView.getUint32(eocdOffsetInTail + 12, true);
  let centralDirOffset = tailView.getUint32(eocdOffsetInTail + 16, true);

  if (
    eocdOffsetInTail >= 20 &&
    tailView.getUint32(eocdOffsetInTail - 20, true) === ZIP64_EOCD_LOCATOR_SIGNATURE
  ) {
    const zip64EocdOffset = readUint64Safe(tailView, eocdOffsetInTail - 12);
    const zip64Header = await source.readSlice(zip64EocdOffset, zip64EocdOffset + 56, signal);
    if (zip64Header.byteLength >= 56) {
      const z64View = new DataView(
        zip64Header.buffer,
        zip64Header.byteOffset,
        zip64Header.byteLength,
      );
      if (z64View.getUint32(0, true) === ZIP64_EOCD_SIGNATURE) {
        centralDirSize = readUint64Safe(z64View, 40);
        centralDirOffset = readUint64Safe(z64View, 48);
      }
    }
  }

  if (
    centralDirOffset < 0 ||
    centralDirSize < 0 ||
    centralDirOffset + centralDirSize > source.size
  ) {
    throw new PreviewReadError("压缩包目录偏移异常，请下载后查看。");
  }

  const cdBytes =
    centralDirOffset >= tailStart && centralDirOffset + centralDirSize <= source.size
      ? tailBytes.subarray(
          centralDirOffset - tailStart,
          centralDirOffset - tailStart + centralDirSize,
        )
      : await source.readSlice(centralDirOffset, centralDirOffset + centralDirSize, signal);

  const cdView = new DataView(cdBytes.buffer, cdBytes.byteOffset, cdBytes.byteLength);
  const internalEntries: ZipInternalEntry[] = [];
  let cursor = 0;
  let hasEncryptedEntries = false;

  while (cursor + 46 <= cdBytes.byteLength && internalEntries.length < MAX_LISTED_ARCHIVE_ENTRIES) {
    if (cdView.getUint32(cursor, true) !== ZIP_CENTRAL_HEADER_SIGNATURE) break;
    const flags = cdView.getUint16(cursor + 8, true);
    const compressionMethod = cdView.getUint16(cursor + 10, true);
    const rawCompressedSize = cdView.getUint32(cursor + 20, true);
    const rawUncompressedSize = cdView.getUint32(cursor + 24, true);
    const nameLen = cdView.getUint16(cursor + 28, true);
    const extraLen = cdView.getUint16(cursor + 30, true);
    const commentLen = cdView.getUint16(cursor + 32, true);
    const rawLocalOffset = cdView.getUint32(cursor + 42, true);

    const headerEnd = cursor + 46 + nameLen + extraLen + commentLen;
    if (headerEnd > cdBytes.byteLength) break;

    const nameBytes = cdBytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const extraBytes = cdBytes.subarray(cursor + 46 + nameLen, cursor + 46 + nameLen + extraLen);
    const rawPath = decodeZipPathBytes(nameBytes, (flags & ZIP_UTF8_FLAG) !== 0);

    if (!isIgnoredArchiveSystemPath(rawPath)) {
      const z64 = parseZip64Extra(
        extraBytes,
        rawUncompressedSize === 0xffffffff,
        rawCompressedSize === 0xffffffff,
        rawLocalOffset === 0xffffffff,
      );
      const size = z64.uncompressedSize ?? rawUncompressedSize;
      const compressedSize = z64.compressedSize ?? rawCompressedSize;
      const localHeaderOffset = z64.localHeaderOffset ?? rawLocalOffset;
      const encrypted =
        (flags & (ZIP_ENCRYPTED_FLAG | ZIP_STRONG_ENCRYPTED_FLAG)) !== 0 ||
        compressionMethod === 99 ||
        hasAesEncryptionExtra(extraBytes);
      if (encrypted) hasEncryptedEntries = true;

      const normalized = normalizeArchiveEntryPath(rawPath);
      if (normalized.path) {
        const extension = fileExtension(normalized.name);
        internalEntries.push({
          id: `${internalEntries.length}:${normalized.path}`,
          path: normalized.path,
          name: normalized.name,
          extension,
          size,
          compressedSize,
          depth: normalized.depth,
          encrypted,
          previewable:
            !encrypted &&
            isPreviewableFile(normalized.name) &&
            extension !== "zip" &&
            extension !== "rar" &&
            extension !== "7z",
          compressionMethod,
          localHeaderOffset,
        });
      }
    }

    cursor = headerEnd;
  }

  internalEntries.sort((a, b) => a.path.localeCompare(b.path, "zh-CN", { numeric: true }));
  const byId = new Map(internalEntries.map((item) => [item.id, item]));

  return {
    entries: internalEntries.map(
      ({ compressionMethod: _m, localHeaderOffset: _o, ...publicEntry }) => publicEntry,
    ),
    hasEncryptedEntries,
    dispose: () => undefined,
    extractEntry: async (entryId: string, extractSignal: AbortSignal): Promise<File> => {
      const target = byId.get(entryId);
      if (!target) throw new PreviewReadError("未找到该压缩包条目。");
      if (target.encrypted) {
        throw new PreviewReadError("该文件已加密，无法在页面内预览，请下载压缩包后查看。");
      }
      if (
        !isPreviewableFile(target.name) ||
        target.extension === "zip" ||
        target.extension === "rar" ||
        target.extension === "7z"
      ) {
        throw new PreviewReadError("压缩包内的这个文件类型不支持页面内预览，请下载后查看。");
      }
      if (target.size > ARCHIVE_ENTRY_PREVIEW_LIMIT) {
        throw new PreviewReadError("压缩包内该文件超过 50MB，请下载压缩包后查看。");
      }

      if (target.compressionMethod !== 0 && target.compressionMethod !== 8) {
        throw new ZipUnsupportedCompressionError(target.compressionMethod);
      }

      const preReadLength = Math.min(
        source.size - target.localHeaderOffset,
        30 + 1024 + target.compressedSize,
      );
      const initialChunk = await source.readSlice(
        target.localHeaderOffset,
        target.localHeaderOffset + preReadLength,
        extractSignal,
      );
      if (initialChunk.byteLength < 30) {
        throw new PreviewReadError("压缩包内部文件头损坏，请下载后查看。");
      }
      const localView = new DataView(
        initialChunk.buffer,
        initialChunk.byteOffset,
        initialChunk.byteLength,
      );
      if (localView.getUint32(0, true) !== ZIP_LOCAL_HEADER_SIGNATURE) {
        throw new PreviewReadError("压缩包内部文件偏移不匹配，请下载后查看。");
      }
      const localFlags = localView.getUint16(6, true);
      if ((localFlags & (ZIP_ENCRYPTED_FLAG | ZIP_STRONG_ENCRYPTED_FLAG)) !== 0) {
        throw new PreviewReadError("该文件已加密，无法在页面内预览，请下载压缩包后查看。");
      }
      const localNameLen = localView.getUint16(26, true);
      const localExtraLen = localView.getUint16(28, true);
      const dataOffsetInLocal = 30 + localNameLen + localExtraLen;
      const totalNeeded = dataOffsetInLocal + target.compressedSize;

      const compressedBytes =
        totalNeeded <= initialChunk.byteLength
          ? initialChunk.subarray(dataOffsetInLocal, totalNeeded)
          : await source.readSlice(
              target.localHeaderOffset + dataOffsetInLocal,
              target.localHeaderOffset + totalNeeded,
              extractSignal,
            );

      const rawBytes =
        target.compressionMethod === 0
          ? compressedBytes
          : await decompressDeflateRaw(compressedBytes, ARCHIVE_ENTRY_PREVIEW_LIMIT, extractSignal);

      if (rawBytes.byteLength > ARCHIVE_ENTRY_PREVIEW_LIMIT) {
        throw new PreviewReadError("压缩包内该文件超过 50MB，请下载压缩包后查看。");
      }

      const outputCopy = new Uint8Array(rawBytes.byteLength);
      outputCopy.set(rawBytes);
      return new File([outputCopy.buffer], target.name, {
        type: mimeTypeForFile(target.name),
      });
    },
  };
}

function createMemoryZipSource(bytes: Uint8Array): RandomAccessByteSource {
  return {
    size: bytes.byteLength,
    readSlice: async (start, endExclusive) =>
      bytes.subarray(Math.max(0, start), Math.min(bytes.byteLength, endExclusive)),
  };
}

function createBlobZipSource(blob: Blob): RandomAccessByteSource {
  return {
    size: blob.size,
    readSlice: async (start, endExclusive, signal) => {
      if (signal.aborted) throw new DOMException("已取消", "AbortError");
      const slice = blob.slice(Math.max(0, start), Math.min(blob.size, endExclusive));
      const buf = await slice.arrayBuffer();
      if (signal.aborted) throw new DOMException("已取消", "AbortError");
      return new Uint8Array(buf);
    },
  };
}

function parseContentRangeTotal(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const match = /bytes\s+(?:\d+-\d+|\*)\/(\d+)/i.exec(headerValue.trim());
  if (!match) return null;
  const total = Number(match[1]);
  return Number.isFinite(total) && total >= 0 ? total : null;
}

async function probeRemoteRangeSource(
  url: string,
  signal: AbortSignal,
  knownSize?: number,
): Promise<RandomAccessByteSource | null> {
  let resolvedTotal = knownSize;
  try {
    const probe = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-0" },
      signal,
    });
    if (probe.status !== 206) {
      await probe.body?.cancel();
      return null;
    }
    const totalFromHeader = parseContentRangeTotal(probe.headers.get("content-range"));
    await probe.body?.cancel();
    if (totalFromHeader !== null) {
      resolvedTotal = totalFromHeader;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }

  if (resolvedTotal === undefined || resolvedTotal <= 0) {
    return null;
  }

  const totalSize = resolvedTotal;
  return {
    size: totalSize,
    readSlice: async (start, endExclusive, sliceSignal) => {
      const clampedStart = Math.max(0, start);
      const clampedEnd = Math.min(totalSize, endExclusive) - 1;
      if (clampedEnd < clampedStart) return new Uint8Array(0);
      let response: Response;
      try {
        response = await fetch(url, {
          method: "GET",
          headers: { Range: `bytes=${clampedStart}-${clampedEnd}` },
          signal: sliceSignal,
        });
      } catch (error) {
        if (sliceSignal.aborted) throw error;
        throw new PreviewReadError("分片读取压缩包失败，请稍后重试或直接下载。");
      }
      if (response.status !== 206) {
        await response.body?.cancel();
        throw new PreviewReadError("存储服务未返回分片内容，请直接下载查看。");
      }
      const buffer = await response.arrayBuffer();
      return new Uint8Array(buffer);
    },
  };
}

export async function openZipArchive(options: {
  fileName: string;
  file?: File;
  url?: string;
  knownSize?: number;
  signal: AbortSignal;
  onProgress?: (progress: PreviewLoadProgress) => void;
}): Promise<{ handle: OpenedArchiveHandle; fallbackFile?: File }> {
  const { fileName, file, url, knownSize, signal, onProgress } = options;

  if (file) {
    const handle = await openZipFromSource(createBlobZipSource(file), signal);
    return {
      handle,
      fallbackFile: file.size <= ARCHIVE_PREVIEW_LIMIT ? file : undefined,
    };
  }

  if (!url) {
    throw new PreviewReadError("无法读取压缩包地址，请稍后重试。");
  }

  const rangeSource = await probeRemoteRangeSource(url, signal, knownSize);
  if (rangeSource) {
    const handle = await openZipFromSource(rangeSource, signal);
    return { handle };
  }

  if (knownSize !== undefined && knownSize > ARCHIVE_PREVIEW_LIMIT) {
    throw new PreviewReadError(previewRejectionMessage("archive-too-large"));
  }

  const { bytes } = await readPreviewBytes(fileName, url, signal, {
    maxBytes: ARCHIVE_PREVIEW_LIMIT,
    tooLargeMessage: previewRejectionMessage("archive-too-large"),
    onProgress,
  });
  const handle = await openZipFromSource(createMemoryZipSource(bytes), signal);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const fallbackFile = new File([copy.buffer], fileName, { type: "application/zip" });
  return { handle, fallbackFile };
}
