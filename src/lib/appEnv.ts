export type BuildAppEnv = "prod" | "test";
export type AppEnv = BuildAppEnv | "dev";

export const APP_TITLE = "白箱";
export const TEST_TITLE_PREFIX = "【测试】";
export const PROD_FAVICON_HREF = "/logo.webp";
export const TEST_FAVICON_HREF = "/logo-test.webp";
export const FAVICON_TYPE = "image/webp";

export interface AppEnvHtmlMeta {
  title: string;
  faviconHref: string;
  faviconType: string;
}

const TITLE_TAG_PATTERN = /<title>[^<]*<\/title>/;
const ICON_LINK_PATTERN = /<link\b[^>]*\brel=["']icon["'][^>]*>/;

export function isBuildAppEnv(value: unknown): value is BuildAppEnv {
  return value === "prod" || value === "test";
}

export function resolveBuildAppEnv(raw: string | undefined): BuildAppEnv {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") {
    throw new Error(
      "构建缺少环境变量 VITE_APP_ENV，仅支持 prod 或 test（请使用 vp run build:prod 或 vp run build:test）。",
    );
  }
  if (!isBuildAppEnv(trimmed)) {
    throw new Error(`非法环境变量 VITE_APP_ENV="${trimmed}"，仅支持 prod 或 test。`);
  }
  return trimmed;
}

export function resolveViteAppEnv(command: "build" | "serve", raw: string | undefined): AppEnv {
  if (command === "build") {
    return resolveBuildAppEnv(raw);
  }
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") {
    return "dev";
  }
  return resolveBuildAppEnv(trimmed);
}

export function formatDocumentTitle(title: string, appEnv: AppEnv): string {
  if (appEnv === "test") {
    return title.startsWith(TEST_TITLE_PREFIX) ? title : `${TEST_TITLE_PREFIX}${title}`;
  }
  return title;
}

export function appEnvHtmlMeta(appEnv: AppEnv): AppEnvHtmlMeta {
  if (appEnv === "test") {
    return {
      title: formatDocumentTitle(APP_TITLE, appEnv),
      faviconHref: TEST_FAVICON_HREF,
      faviconType: FAVICON_TYPE,
    };
  }
  return {
    title: APP_TITLE,
    faviconHref: PROD_FAVICON_HREF,
    faviconType: FAVICON_TYPE,
  };
}

export function injectAppEnvHtml(html: string, appEnv: AppEnv): string {
  if (!TITLE_TAG_PATTERN.test(html)) {
    throw new Error("index.html 缺少 <title> 标签，无法注入环境标题");
  }
  if (!ICON_LINK_PATTERN.test(html)) {
    throw new Error('index.html 缺少 <link rel="icon"> 标签，无法注入环境图标');
  }
  const meta = appEnvHtmlMeta(appEnv);
  return html
    .replace(
      ICON_LINK_PATTERN,
      () => `<link rel="icon" type="${meta.faviconType}" href="${meta.faviconHref}" />`,
    )
    .replace(TITLE_TAG_PATTERN, () => `<title>${meta.title}</title>`);
}
