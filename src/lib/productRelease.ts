import type {
  ProductReleaseFormValues,
  ProductReleaseSaveDTO,
  ProductReleaseStatus,
} from "@/types/productRelease";

const VERSION = /^(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/;

const releaseTimeFormatter = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatProductVersion(value?: string | null): string {
  const version = value?.trim() ?? "";
  if (!version) return "";
  return version.startsWith("v") || version.startsWith("V")
    ? `v${version.slice(1)}`
    : `v${version}`;
}

export function formatReleaseTime(value?: string | null): string {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(raw)) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) {
      return releaseTimeFormatter.format(date);
    }
  }
  const matched = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(raw);
  return matched ? `${matched[1]} ${matched[2]}` : raw;
}

export function normalizeVersionInput(value: string): string {
  return value.trim().replace(/^[vV]/, "");
}

/**
 * 构建版本可能带预发布后缀（如 1.0.53-SNAPSHOT），产品版本只接受 x.y.z。
 */
export function componentVersionFromBuild(value?: string | null): string {
  const matched = /^v?(\d+\.\d+\.\d+)/.exec(value?.trim() ?? "");
  return matched ? matched[1] : "";
}

export function statusLabel(status: ProductReleaseStatus): string {
  if (status === "PUBLISHED") return "已发布";
  if (status === "WITHDRAWN") return "已撤回";
  return "草稿";
}

export function validateProductRelease(
  values: ProductReleaseFormValues,
  publish: boolean,
): string | null {
  const versions = [
    ["产品版本", values.version],
    ["前端版本", values.frontendVersion],
    ["后端版本", values.backendVersion],
  ] as const;
  for (const [label, value] of versions) {
    const normalized = normalizeVersionInput(value);
    if (!normalized) return `${label}不能为空`;
    if (!VERSION.test(normalized)) return "版本格式不正确";
  }
  if (values.publisher.trim().length > 50) return "发版人最多 50 字";
  if (values.title.trim().length > 40) return "标题最多 40 字";
  if (values.summary.trim().length > 120) return "摘要最多 120 字";
  if (values.content.trim().length > 4000) return "更新说明最多 4000 字";
  if (!publish) return null;
  if (!values.title.trim()) return "标题不能为空";
  if (!values.summary.trim()) return "摘要不能为空";
  if (!values.content.trim()) return "更新说明不能为空";
  return null;
}

export function toProductReleasePayload(
  values: ProductReleaseFormValues,
  publish = false,
): ProductReleaseSaveDTO {
  return {
    version: normalizeVersionInput(values.version),
    frontendVersion: normalizeVersionInput(values.frontendVersion),
    backendVersion: normalizeVersionInput(values.backendVersion),
    publisher: values.publisher.trim(),
    title: values.title.trim(),
    summary: values.summary.trim(),
    content: values.content.trim(),
    publish,
  };
}
