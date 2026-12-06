export type ResolvedTextEncoding =
  | "utf-8"
  | "gb18030"
  | "shift_jis"
  | "big5"
  | "utf-16le"
  | "utf-16be";

export type TextEncodingChoice = "auto" | ResolvedTextEncoding;

export interface TextEncodingOption {
  value: TextEncodingChoice;
  label: string;
}

export const TEXT_ENCODING_OPTIONS: readonly TextEncodingOption[] = [
  { value: "auto", label: "自动识别" },
  { value: "utf-8", label: "UTF-8" },
  { value: "gb18030", label: "GB18030 / GBK" },
  { value: "shift_jis", label: "Shift_JIS（日文）" },
  { value: "big5", label: "Big5（繁体）" },
  { value: "utf-16le", label: "UTF-16LE" },
  { value: "utf-16be", label: "UTF-16BE" },
];

export const ENCODING_LABELS: Record<ResolvedTextEncoding, string> = {
  "utf-8": "UTF-8",
  gb18030: "GB18030",
  shift_jis: "Shift_JIS",
  big5: "Big5",
  "utf-16le": "UTF-16LE",
  "utf-16be": "UTF-16BE",
};

const CJK_OR_KANA_PATTERN =
  /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff01-\uff60]/g;
const KANA_PATTERN = /[\u3040-\u30ff]/g;

function tryDecode(
  bytes: Uint8Array,
  encoding: ResolvedTextEncoding,
  fatal: boolean,
): string | null {
  try {
    return new TextDecoder(encoding, { fatal }).decode(bytes);
  } catch {
    return null;
  }
}

function detectBom(bytes: Uint8Array): { encoding: ResolvedTextEncoding; offset: number } | null {
  if (bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { encoding: "utf-8", offset: 3 };
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { encoding: "utf-16le", offset: 2 };
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { encoding: "utf-16be", offset: 2 };
  }
  return null;
}

function detectBomlessUtf16(bytes: Uint8Array): ResolvedTextEncoding | null {
  const sampleLength = Math.min(bytes.byteLength, 4096);
  if (sampleLength < 8 || sampleLength % 2 !== 0) return null;
  let evenZero = 0;
  let oddZero = 0;
  const pairs = sampleLength / 2;
  for (let i = 0; i < sampleLength; i += 2) {
    if (bytes[i] === 0) evenZero += 1;
    if (bytes[i + 1] === 0) oddZero += 1;
  }
  if (oddZero / pairs > 0.35 && evenZero / pairs < 0.05) return "utf-16le";
  if (evenZero / pairs > 0.35 && oddZero / pairs < 0.05) return "utf-16be";
  return null;
}

function scoreLegacyText(text: string, preferKana: boolean): number {
  const sample = text.slice(0, 8192);
  if (sample.length === 0) return 0;
  let replacementCount = 0;
  for (let i = 0; i < sample.length; i += 1) {
    const code = sample.charCodeAt(i);
    if (code === 0xfffd || (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d)) {
      replacementCount += 1;
    }
  }
  const cjkMatches = sample.match(CJK_OR_KANA_PATTERN)?.length ?? 0;
  const kanaMatches = preferKana ? (sample.match(KANA_PATTERN)?.length ?? 0) : 0;
  return cjkMatches + kanaMatches * 0.5 - replacementCount * 8;
}

export function detectTextEncoding(bytes: Uint8Array): ResolvedTextEncoding {
  if (bytes.byteLength === 0) return "utf-8";
  const bom = detectBom(bytes);
  if (bom) return bom.encoding;

  const utf16 = detectBomlessUtf16(bytes);
  if (utf16) return utf16;

  const strictUtf8 = tryDecode(bytes, "utf-8", true);
  if (strictUtf8 !== null) return "utf-8";

  const sample = bytes.subarray(0, Math.min(bytes.byteLength, 16384));
  const gbText = tryDecode(sample, "gb18030", true) ?? tryDecode(sample, "gb18030", false);
  const sjisText = tryDecode(sample, "shift_jis", true);

  if (gbText !== null && sjisText !== null) {
    return scoreLegacyText(sjisText, true) > scoreLegacyText(gbText, false) * 1.15
      ? "shift_jis"
      : "gb18030";
  }
  if (sjisText !== null) return "shift_jis";
  if (gbText !== null) return "gb18030";
  return "utf-8";
}

export function isLikelyBinaryBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return false;
  if (detectBom(bytes) || detectBomlessUtf16(bytes)) return false;
  const sampleLength = Math.min(bytes.byteLength, 8192);
  let zeroBytes = 0;
  for (let i = 0; i < sampleLength; i += 1) {
    if (bytes[i] === 0) zeroBytes += 1;
  }
  return zeroBytes > 0;
}

export function decodeTextBytes(
  bytes: Uint8Array,
  choice: TextEncodingChoice = "auto",
): { text: string; resolvedEncoding: ResolvedTextEncoding } {
  const bom = detectBom(bytes);
  const resolvedEncoding = choice === "auto" ? detectTextEncoding(bytes) : choice;
  const payload = bom && bom.encoding === resolvedEncoding ? bytes.subarray(bom.offset) : bytes;
  const decoded =
    tryDecode(payload, resolvedEncoding, false) ?? new TextDecoder("utf-8").decode(payload);
  return {
    text: decoded.replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
    resolvedEncoding,
  };
}
