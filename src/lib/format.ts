export function formatDate(value?: string, includeTime = true): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return includeTime ? date.toLocaleString("zh-CN") : date.toLocaleDateString("zh-CN");
}

const buildTimeFormatter = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatBuildTime(value?: string | null): string {
  if (!value?.trim()) return "未知";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知";
  return buildTimeFormatter.format(date);
}

const integerFormatter = new Intl.NumberFormat("zh-CN");

export function formatNumber(value: number | null | undefined, fallback = "0"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return integerFormatter.format(value);
}

export function clampPercent(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function formatPercent(
  value: number | null | undefined,
  maxFractionDigits = 1,
  fallback = "—",
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(100, Math.max(0, value));
  const formatted = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(clamped);
  return `${formatted}%`;
}

export function formatDurationMs(ms: number | null | undefined, fallback = "—"): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return fallback;
  const safeMs = Math.max(0, Math.round(ms));
  if (safeMs < 1000) return `${formatNumber(safeMs)} ms`;
  if (safeMs < 60_000) {
    const seconds = Math.round((safeMs / 1000) * 10) / 10;
    const text = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);
    return `${text} s`;
  }
  const totalSeconds = Math.round(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return minutes > 0 ? `${formatNumber(hours)}h ${minutes}m` : `${formatNumber(hours)}h`;
  }
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

export function firstGraphemes(text: string | null | undefined, count = 1, fallback = "?"): string {
  const trimmed = text?.trim() ?? "";
  if (!trimmed || count <= 0) return fallback;
  if (graphemeSegmenter) {
    const out: string[] = [];
    for (const { segment } of graphemeSegmenter.segment(trimmed)) {
      out.push(segment);
      if (out.length >= count) break;
    }
    return out.length > 0 ? out.join("") : fallback;
  }
  const chars = Array.from(trimmed).slice(0, count);
  return chars.length > 0 ? chars.join("") : fallback;
}

export function middleTruncate(text: string, maxLength = 32, tailLength = 10): string {
  const value = text.trim();
  const chars = Array.from(value);
  if (chars.length <= maxLength) return value;
  const safeTail = Math.min(Math.max(4, tailLength), Math.max(4, maxLength - 4));
  const headLength = Math.max(3, maxLength - safeTail - 1);
  return `${chars.slice(0, headLength).join("")}…${chars.slice(-safeTail).join("")}`;
}

export function middleTruncateFileName(fileName: string, maxLength = 36): string {
  const value = fileName.trim();
  const chars = Array.from(value);
  if (chars.length <= maxLength) return value;
  const lastDot = value.lastIndexOf(".");
  if (lastDot > 0 && lastDot < value.length - 1) {
    const ext = value.slice(lastDot);
    const extChars = Array.from(ext);
    if (extChars.length <= 10) {
      const stemChars = Array.from(value.slice(0, lastDot));
      const tailStemCount = Math.min(
        8,
        Math.max(4, Math.floor((maxLength - extChars.length - 1) / 3)),
      );
      const headCount = Math.max(4, maxLength - extChars.length - tailStemCount - 1);
      if (headCount + tailStemCount < stemChars.length) {
        return `${stemChars.slice(0, headCount).join("")}…${stemChars.slice(-tailStemCount).join("")}${ext}`;
      }
    }
  }
  return middleTruncate(value, maxLength, 10);
}

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB", "EB"] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  if (unit === 0) return `${Math.round(value)} B`;
  let rounded = Math.round(value * 10) / 10;
  if (rounded >= 1024 && unit < BYTE_UNITS.length - 1) {
    rounded = Math.round((rounded / 1024) * 10) / 10;
    unit += 1;
  }
  const text = Number.isInteger(rounded) ? formatNumber(rounded) : rounded.toFixed(1);
  return `${text} ${BYTE_UNITS[unit]}`;
}

export function formatStorageUsage(count: number, bytes: number): string {
  const files = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (files === 0 && (!Number.isFinite(bytes) || bytes <= 0)) return "0";
  return `${formatNumber(files)} · ${formatBytes(bytes)}`;
}
