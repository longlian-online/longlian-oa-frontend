import { describe, expect, test } from "vite-plus/test";

import {
  APP_TITLE,
  FAVICON_TYPE,
  PROD_FAVICON_HREF,
  TEST_FAVICON_HREF,
  appEnvHtmlMeta,
  formatDocumentTitle,
  injectAppEnvHtml,
  isBuildAppEnv,
  resolveBuildAppEnv,
  resolveViteAppEnv,
} from "./appEnv";

const BASE_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/webp" href="/logo.webp" />
    <title>白箱</title>
  </head>
  <body></body>
</html>
`;

describe("isBuildAppEnv & resolveBuildAppEnv", () => {
  test("accepts prod and test with surrounding whitespace trimmed", () => {
    expect(isBuildAppEnv("prod")).toBe(true);
    expect(isBuildAppEnv("test")).toBe(true);
    expect(isBuildAppEnv("dev")).toBe(false);
    expect(isBuildAppEnv("PROD")).toBe(false);
    expect(isBuildAppEnv(null)).toBe(false);

    expect(resolveBuildAppEnv("prod")).toBe("prod");
    expect(resolveBuildAppEnv("  test  ")).toBe("test");
  });

  test.each([undefined, "", "   "])("rejects missing build environment: %j", (raw) => {
    expect(() => resolveBuildAppEnv(raw)).toThrow("构建缺少环境变量 VITE_APP_ENV");
  });

  test.each(["dev", "PROD", "Test", "staging", "production"])(
    "rejects invalid build environment: %j",
    (raw) => {
      expect(() => resolveBuildAppEnv(raw)).toThrow(`非法环境变量 VITE_APP_ENV="${raw}"`);
    },
  );
});

describe("resolveViteAppEnv", () => {
  test("requires prod or test on build", () => {
    expect(resolveViteAppEnv("build", "prod")).toBe("prod");
    expect(resolveViteAppEnv("build", "test")).toBe("test");
    expect(() => resolveViteAppEnv("build", undefined)).toThrow("构建缺少环境变量 VITE_APP_ENV");
    expect(() => resolveViteAppEnv("build", "staging")).toThrow(
      '非法环境变量 VITE_APP_ENV="staging"',
    );
  });

  test("defaults to dev on serve when unset and validates explicit values", () => {
    expect(resolveViteAppEnv("serve", undefined)).toBe("dev");
    expect(resolveViteAppEnv("serve", "  ")).toBe("dev");
    expect(resolveViteAppEnv("serve", "prod")).toBe("prod");
    expect(resolveViteAppEnv("serve", "test")).toBe("test");
    expect(() => resolveViteAppEnv("serve", "staging")).toThrow(
      '非法环境变量 VITE_APP_ENV="staging"',
    );
  });
});

describe("formatDocumentTitle & appEnvHtmlMeta", () => {
  test("adds 【测试】 prefix only in test environment and avoids duplicating it", () => {
    expect(formatDocumentTitle("白箱", "prod")).toBe("白箱");
    expect(formatDocumentTitle("白箱", "dev")).toBe("白箱");
    expect(formatDocumentTitle("白箱", "test")).toBe("【测试】白箱");
    expect(formatDocumentTitle("【测试】白箱", "test")).toBe("【测试】白箱");

    expect(formatDocumentTitle("快速开始 | 白箱使用手册", "prod")).toBe("快速开始 | 白箱使用手册");
    expect(formatDocumentTitle("快速开始 | 白箱使用手册", "test")).toBe(
      "【测试】快速开始 | 白箱使用手册",
    );
  });

  test("maps favicon and title per environment", () => {
    expect(appEnvHtmlMeta("prod")).toEqual({
      title: APP_TITLE,
      faviconHref: PROD_FAVICON_HREF,
      faviconType: FAVICON_TYPE,
    });
    expect(appEnvHtmlMeta("dev")).toEqual({
      title: APP_TITLE,
      faviconHref: PROD_FAVICON_HREF,
      faviconType: FAVICON_TYPE,
    });
    expect(appEnvHtmlMeta("test")).toEqual({
      title: "【测试】白箱",
      faviconHref: TEST_FAVICON_HREF,
      faviconType: FAVICON_TYPE,
    });
  });
});

describe("injectAppEnvHtml", () => {
  test("injects prod title and white logo favicon", () => {
    const html = injectAppEnvHtml(BASE_HTML, "prod");
    expect(html).toContain('<link rel="icon" type="image/webp" href="/logo.webp" />');
    expect(html).toContain("<title>白箱</title>");
  });

  test("injects test title and orange logo favicon", () => {
    const html = injectAppEnvHtml(BASE_HTML, "test");
    expect(html).toContain('<link rel="icon" type="image/webp" href="/logo-test.webp" />');
    expect(html).toContain("<title>【测试】白箱</title>");
  });

  test("throws when title or icon link is missing", () => {
    expect(() => injectAppEnvHtml('<link rel="icon" href="/logo.webp" />', "test")).toThrow(
      "index.html 缺少 <title> 标签",
    );
    expect(() => injectAppEnvHtml("<title>白箱</title>", "test")).toThrow(
      'index.html 缺少 <link rel="icon"> 标签',
    );
  });
});
