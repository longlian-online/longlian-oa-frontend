import {
  ARCHIVE_ENTRY_PREVIEW_LIMIT,
  PreviewReadError,
  fileExtension,
  isPreviewableFile,
  mimeTypeForFile,
} from "./previewable";
import {
  isIgnoredArchiveSystemPath,
  normalizeArchiveEntryPath,
  type ArchiveEntryItem,
  type OpenedArchiveHandle,
} from "./zipArchive";

const LIBARCHIVE_WORKER_URL = "/vendor/libarchive/worker-bundle.js";
const PASSWORD_ERROR_PATTERN = /passphrase|password|encrypted|decrypt|crypto|wrong key|incorrect/i;
const MAX_LISTED_ENTRIES = 5000;

interface LibarchiveFileEntry {
  name: string;
  size: number;
  extract: () => Promise<File>;
}

function isLibarchiveLeaf(node: unknown): node is LibarchiveFileEntry {
  return (
    typeof node === "object" &&
    node !== null &&
    typeof (node as LibarchiveFileEntry).extract === "function" &&
    typeof (node as LibarchiveFileEntry).size === "number"
  );
}

function collectLibarchiveEntries(
  tree: Record<string, unknown>,
  prefix = "",
  out: Array<{ rawPath: string; handle: LibarchiveFileEntry }> = [],
): Array<{ rawPath: string; handle: LibarchiveFileEntry }> {
  for (const [key, value] of Object.entries(tree)) {
    if (out.length >= MAX_LISTED_ENTRIES) break;
    const currentPath = prefix ? `${prefix}/${key}` : key;
    if (isLibarchiveLeaf(value)) {
      out.push({ rawPath: currentPath, handle: value });
    } else if (typeof value === "object" && value !== null) {
      collectLibarchiveEntries(value as Record<string, unknown>, currentPath, out);
    }
  }
  return out;
}

function isEncryptedError(reason: unknown): boolean {
  const message = reason instanceof Error ? reason.message : String(reason);
  return PASSWORD_ERROR_PATTERN.test(message);
}

export async function openLibarchiveFile(
  file: File,
  signal: AbortSignal,
): Promise<OpenedArchiveHandle> {
  if (typeof Worker === "undefined") {
    throw new PreviewReadError("当前环境不支持解压该压缩包，请下载后查看。");
  }

  const { Archive } = await import("libarchive.js");
  if (signal.aborted) throw new DOMException("已取消", "AbortError");

  const spawnedWorkers: Worker[] = [];
  const terminateAll = (): void => {
    for (const worker of spawnedWorkers) {
      worker.terminate();
    }
    spawnedWorkers.length = 0;
  };

  const onAbort = (): void => terminateAll();
  signal.addEventListener("abort", onAbort, { once: true });

  try {
    Archive.init({
      getWorker: () => {
        const worker = new Worker(LIBARCHIVE_WORKER_URL, { type: "module" });
        spawnedWorkers.push(worker);
        return worker;
      },
    });

    const archive = await Archive.open(file);
    if (signal.aborted) throw new DOMException("已取消", "AbortError");

    const encrypted = Boolean(await archive.hasEncryptedData());
    if (encrypted) {
      terminateAll();
      throw new PreviewReadError("该压缩包已加密，无法在页面内预览，请下载后查看。");
    }

    let filesTree: Record<string, unknown>;
    try {
      filesTree = (await archive.getFilesObject()) as Record<string, unknown>;
    } catch (error) {
      terminateAll();
      if (isEncryptedError(error)) {
        throw new PreviewReadError("该压缩包已加密，无法在页面内预览，请下载后查看。");
      }
      throw new PreviewReadError("无法读取压缩包目录，文件可能已损坏，请下载后查看。");
    }

    const leaves = collectLibarchiveEntries(filesTree);
    const items: Array<{ publicEntry: ArchiveEntryItem; handle: LibarchiveFileEntry }> = [];

    for (const leaf of leaves) {
      if (isIgnoredArchiveSystemPath(leaf.rawPath)) continue;
      const normalized = normalizeArchiveEntryPath(leaf.rawPath);
      if (!normalized.path) continue;
      const extension = fileExtension(normalized.name);
      items.push({
        publicEntry: {
          id: `${items.length}:${normalized.path}`,
          path: normalized.path,
          name: normalized.name,
          extension,
          size: leaf.handle.size,
          compressedSize: leaf.handle.size,
          depth: normalized.depth,
          encrypted: false,
          previewable:
            isPreviewableFile(normalized.name) &&
            extension !== "zip" &&
            extension !== "rar" &&
            extension !== "7z",
        },
        handle: leaf.handle,
      });
    }

    items.sort((a, b) =>
      a.publicEntry.path.localeCompare(b.publicEntry.path, "zh-CN", { numeric: true }),
    );
    const handleById = new Map(items.map((item) => [item.publicEntry.id, item]));

    return {
      entries: items.map((item) => item.publicEntry),
      hasEncryptedEntries: false,
      dispose: terminateAll,
      extractEntry: async (entryId: string, extractSignal: AbortSignal): Promise<File> => {
        const target = handleById.get(entryId);
        if (!target) throw new PreviewReadError("未找到该压缩包条目。");
        const { publicEntry, handle } = target;
        if (!publicEntry.previewable) {
          throw new PreviewReadError("压缩包内的这个文件类型不支持页面内预览，请下载后查看。");
        }
        if (publicEntry.size > ARCHIVE_ENTRY_PREVIEW_LIMIT) {
          throw new PreviewReadError("压缩包内该文件超过 50MB，请下载压缩包后查看。");
        }
        try {
          const extracted = await handle.extract();
          if (extractSignal.aborted) throw new DOMException("已取消", "AbortError");
          if (extracted.size > ARCHIVE_ENTRY_PREVIEW_LIMIT) {
            throw new PreviewReadError("压缩包内该文件超过 50MB，请下载压缩包后查看。");
          }
          return new File([extracted], publicEntry.name, {
            type: mimeTypeForFile(publicEntry.name, extracted.type || "application/octet-stream"),
          });
        } catch (error) {
          if (extractSignal.aborted || error instanceof PreviewReadError) throw error;
          if (isEncryptedError(error)) {
            throw new PreviewReadError("该文件已加密，无法在页面内预览，请下载压缩包后查看。");
          }
          throw new PreviewReadError("无法解压该内部文件，请下载压缩包后查看。");
        }
      },
    };
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
