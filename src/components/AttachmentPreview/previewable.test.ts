import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { parseCsvTable } from "./csvParser";
import {
  ARCHIVE_PREVIEW_LIMIT,
  ZIP_RANGE_PREVIEW_LIMIT,
  archiveBytesFromSizeText,
  previewCategoryOf,
  previewRejectionMessage,
  readPreviewBytes,
  readPreviewFile,
  rejectPreview,
} from "./previewable";
import { decodeTextBytes, detectTextEncoding, isLikelyBinaryBytes } from "./textEncoding";
import { openZipArchive } from "./zipArchive";

afterEach(() => {
  vi.unstubAllGlobals();
});

function buildStoredZip(entries: Array<{ path: string; content: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const localHeader = new Uint8Array(30 + nameBytes.byteLength + entry.content.byteLength);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, entry.content.byteLength, true);
    lv.setUint32(22, entry.content.byteLength, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);
    localHeader.set(entry.content, 30 + nameBytes.byteLength);
    localParts.push(localHeader);

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, entry.content.byteLength, true);
    cv.setUint32(24, entry.content.byteLength, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    localOffset += localHeader.byteLength;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, localOffset, true);

  const total = localOffset + centralSize + eocd.byteLength;
  const archive = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    archive.set(part, pos);
    pos += part.byteLength;
  }
  return archive;
}

describe("attachment preview decisions", () => {
  test("classifies existing upload types and rejects unsupported extensions", () => {
    expect(rejectPreview("设定集.PDF")).toBeNull();
    expect(previewCategoryOf("设定集.PDF")).toBe("pdf");
    expect(previewCategoryOf("嵌字稿.webp")).toBe("image");
    expect(previewCategoryOf("样片.mp4")).toBe("video");
    expect(previewCategoryOf("对白.flac")).toBe("audio");
    expect(previewCategoryOf("台词本.txt")).toBe("text");
    expect(previewCategoryOf("术语表.csv")).toBe("csv");
    expect(previewCategoryOf("术语表.xlsx")).toBe("office");
    expect(rejectPreview("原图包.7z", ARCHIVE_PREVIEW_LIMIT)).toBeNull();
    expect(rejectPreview("脚本.exe")).toBe("unsupported");
    expect(rejectPreview("样片.mov")).toBe("unsupported");
    expect(rejectPreview("乐谱.mid")).toBe("unsupported");
    expect(rejectPreview("没有扩展名")).toBe("unsupported");
    expect(previewRejectionMessage("unsupported")).toBe("这个类型不能在页面内预览，请下载后查看。");
  });

  test("enforces 50MB limit on rar/7z and 500MB range limit on zip", () => {
    expect(rejectPreview("成品包.7z", ARCHIVE_PREVIEW_LIMIT + 1)).toBe("archive-too-large");
    expect(rejectPreview("成品包.rar", ARCHIVE_PREVIEW_LIMIT + 1)).toBe("archive-too-large");
    expect(rejectPreview("图源包.zip", 120 * 1024 * 1024)).toBeNull();
    expect(rejectPreview("超大包.zip", ZIP_RANGE_PREVIEW_LIMIT + 1)).toBe("archive-too-large");
    expect(previewRejectionMessage("archive-too-large", "成品包.7z")).toBe(
      "压缩包超过 50MB，请下载后查看。",
    );
    expect(previewRejectionMessage("archive-too-large", "超大包.zip")).toBe(
      "压缩包超过 500MB，请下载后查看。",
    );
    expect(archiveBytesFromSizeText("50.0 MB")).toBeUndefined();
    expect(archiveBytesFromSizeText("80.0 MB")).toBeGreaterThan(ARCHIVE_PREVIEW_LIMIT);
    expect(archiveBytesFromSizeText("1.2 GB")).toBeGreaterThan(ZIP_RANGE_PREVIEW_LIMIT);
  });

  test("stops reading an archive once the response declares it exceeds limit", async () => {
    const cancel = vi.fn(async () => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        headers: new Headers({ "content-length": String(ARCHIVE_PREVIEW_LIMIT + 1) }),
        body: { cancel },
        blob: vi.fn(),
      })),
    );

    await expect(
      readPreviewFile("成品包.7z", "https://cdn.test/pack", new AbortController().signal),
    ).rejects.toMatchObject({
      name: "PreviewReadError",
      message: "压缩包超过 50MB，请下载后查看。",
      reason: "archive_too_large",
    });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test("streams byte progress and aborts mid-stream if body exceeds maxBytes", async () => {
    const cancel = vi.fn(async () => undefined);
    const chunks = [new Uint8Array(600), new Uint8Array(600)];
    let index = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        headers: new Headers({ "content-type": "text/plain" }),
        body: {
          getReader: () => ({
            read: async () =>
              index < chunks.length
                ? { done: false, value: chunks[index++] }
                : { done: true, value: undefined },
            cancel,
          }),
        },
      })),
    );

    const progresses: number[] = [];
    await expect(
      readPreviewBytes("大文件.txt", "https://cdn.test/big.txt", new AbortController().signal, {
        maxBytes: 1000,
        tooLargeMessage: "文件过大",
        onProgress: (p) => progresses.push(p.loadedBytes),
      }),
    ).rejects.toMatchObject({
      name: "PreviewReadError",
      message: "文件过大",
      reason: "archive_too_large",
    });
    expect(progresses).toEqual([0, 600]);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test("names a failed read without retrying it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(
      readPreviewFile("设定集.pdf", "https://cdn.test/file", new AbortController().signal),
    ).rejects.toMatchObject({
      name: "PreviewReadError",
      reason: "network_error",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("marks non-ok HTTP responses with http_error reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 403,
      })),
    );

    await expect(
      readPreviewFile("设定集.pdf", "https://cdn.test/file", new AbortController().signal),
    ).rejects.toMatchObject({
      name: "PreviewReadError",
      reason: "http_error",
    });
  });
});

describe("text encoding & CSV parsing", () => {
  test("detects UTF-8, UTF-16LE BOM, GB18030, and binary bytes", () => {
    const utf8 = new TextEncoder().encode("第一话 台词校对");
    expect(detectTextEncoding(utf8)).toBe("utf-8");
    expect(decodeTextBytes(utf8, "auto").text).toBe("第一话 台词校对");

    const utf16leBom = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x42, 0x00]);
    expect(detectTextEncoding(utf16leBom)).toBe("utf-16le");
    expect(decodeTextBytes(utf16leBom, "auto").text).toBe("AB");

    // "汉化组" in GBK: BA BA BB AF D7 E9
    const gbkBytes = new Uint8Array([0xba, 0xba, 0xbb, 0xaf, 0xd7, 0xe9]);
    expect(detectTextEncoding(gbkBytes)).toBe("gb18030");
    expect(decodeTextBytes(gbkBytes, "auto").text).toBe("汉化组");

    expect(isLikelyBinaryBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a]))).toBe(true);
  });

  test("parses RFC-4180 CSV with quoted commas, newlines, and escaped quotes", () => {
    const csv = '角色,原名,备注\r\n"阿库娅","Aqua","喜欢""宴会"",\n负责搞笑"\r\n和真,Kazuma\r\n';
    const table = parseCsvTable(csv);
    expect(table.headers).toEqual(["角色", "原名", "备注"]);
    expect(table.columnCount).toBe(3);
    expect(table.rows).toEqual([
      ["阿库娅", "Aqua", '喜欢"宴会",\n负责搞笑'],
      ["和真", "Kazuma", ""],
    ]);
  });
});

describe("ZIP HTTP Range archive preview", () => {
  test("lists directory and extracts single entry over HTTP 206 Range without full download", async () => {
    const rawZip = buildStoredZip([
      { path: "__MACOSX/._001.txt", content: new Uint8Array([1, 2]) },
      { path: "第01话/001.txt", content: new TextEncoder().encode("嵌字说明") },
      { path: "第01话/工具.exe", content: new Uint8Array([0x4d, 0x5a]) },
    ]);

    const requestedRanges: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const rangeHeader =
          init?.headers && "Range" in init.headers
            ? String((init.headers as Record<string, string>).Range)
            : "";
        requestedRanges.push(rangeHeader);
        const match = /^bytes=(\d+)-(\d+)$/.exec(rangeHeader);
        if (!match) {
          return new Response(rawZip.slice().buffer, { status: 200 });
        }
        const start = Number(match[1]);
        const end = Math.min(rawZip.byteLength - 1, Number(match[2]));
        const slice = rawZip.slice(start, end + 1);
        return new Response(slice.buffer, {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${rawZip.byteLength}`,
          },
        });
      }),
    );

    const { handle } = await openZipArchive({
      fileName: "整话图源.zip",
      url: "https://cdn.test/raw.zip",
      knownSize: 120 * 1024 * 1024 > rawZip.byteLength ? rawZip.byteLength : undefined,
      signal: new AbortController().signal,
    });

    expect(requestedRanges.every((r) => r.startsWith("bytes="))).toBe(true);
    expect(handle.entries.map((e) => e.path)).toEqual(["第01话/001.txt", "第01话/工具.exe"]);
    expect(handle.entries[0]?.previewable).toBe(true);
    expect(handle.entries[1]?.previewable).toBe(false);

    const extracted = await handle.extractEntry(
      handle.entries[0]!.id,
      new AbortController().signal,
    );
    expect(extracted.name).toBe("001.txt");
    expect(await extracted.text()).toBe("嵌字说明");
  });

  test("refuses >50MB zip gracefully when storage does not support HTTP Range", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([1]).buffer, { status: 200 })),
    );

    await expect(
      openZipArchive({
        fileName: "无分片大图包.zip",
        url: "https://cdn.test/no-range.zip",
        knownSize: 80 * 1024 * 1024,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow("压缩包超过 50MB，请下载后查看。");
  });
});
