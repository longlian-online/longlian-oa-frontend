import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, test, vi } from "vite-plus/test";

import { resolveBuildCommandEnv } from "./tools/build.mjs";
import {
  extractFirstAssetScriptPath,
  hasCacheDirective,
  parseCliArgs,
  verifyStaticServer,
} from "./tools/verify-static-image.mjs";
import { appEnvironment, isAdminApiPath } from "./vite.config";

const runFile = promisify(execFile);

function hasCommand(cmd: string): boolean {
  const checker = process.platform === "win32" ? "where" : "which";
  return spawnSync(checker, [cmd], { stdio: "ignore" }).status === 0;
}

// CI（ubuntu-latest）必须始终执行真实 zip/unzip 打包验收；本地缺少系统命令时仅跳过该项。
const canRunZipTests = Boolean(process.env.CI) || (hasCommand("zip") && hasCommand("unzip"));

describe("admin dev-server proxy matching", () => {
  test("keeps admin page URLs in the SPA", () => {
    expect(isAdminApiPath("/admin/scheduled-tasks")).toBe(false);
    expect(isAdminApiPath("/admin/organizations")).toBe(false);
    expect(isAdminApiPath("/admin/storage-stats")).toBe(false);
    expect(isAdminApiPath("/admin/captcha")).toBe(false);
  });

  test("proxies admin API URLs", () => {
    expect(isAdminApiPath("/admin/scheduled-tasks/")).toBe(true);
    expect(isAdminApiPath("/admin/scheduled-tasks/cleanup/trigger")).toBe(true);
    expect(isAdminApiPath("/admin/session")).toBe(true);
    expect(isAdminApiPath("/admin/storage-stats/")).toBe(true);
    expect(isAdminApiPath("/admin/captcha/config")).toBe(true);
  });
});

describe("tools/build.mjs environment resolution and CLI guards", () => {
  test("resolveBuildCommandEnv accepts valid targets and rejects missing, invalid, or conflicting inputs", () => {
    expect(resolveBuildCommandEnv("prod", undefined)).toBe("prod");
    expect(resolveBuildCommandEnv("test", undefined)).toBe("test");
    expect(resolveBuildCommandEnv("prod", "prod")).toBe("prod");
    expect(resolveBuildCommandEnv("test", "test")).toBe("test");
    expect(resolveBuildCommandEnv(undefined, "prod")).toBe("prod");
    expect(resolveBuildCommandEnv("", "test")).toBe("test");

    expect(() => resolveBuildCommandEnv(undefined, undefined)).toThrow(
      "构建缺少环境变量 VITE_APP_ENV",
    );
    expect(() => resolveBuildCommandEnv("staging", undefined)).toThrow(
      '非法构建环境参数 "staging"',
    );
    expect(() => resolveBuildCommandEnv(undefined, "staging")).toThrow(
      '非法环境变量 VITE_APP_ENV="staging"',
    );
    expect(() => resolveBuildCommandEnv("prod", "test")).toThrow(
      '环境变量 VITE_APP_ENV="test" 与构建命令目标 "prod" 冲突',
    );
    expect(() => resolveBuildCommandEnv("test", "prod")).toThrow(
      '环境变量 VITE_APP_ENV="prod" 与构建命令目标 "test" 冲突',
    );
  });

  test("CLI aborts before running tsc when VITE_APP_ENV is missing, invalid, or conflicting", async () => {
    const buildScript = join(process.cwd(), "tools/build.mjs");
    const cleanEnv = { ...process.env };
    delete cleanEnv.VITE_APP_ENV;

    await expect(runFile(process.execPath, [buildScript], { env: cleanEnv })).rejects.toThrow(
      "构建缺少环境变量 VITE_APP_ENV",
    );
    await expect(
      runFile(process.execPath, [buildScript, "staging"], { env: cleanEnv }),
    ).rejects.toThrow('非法构建环境参数 "staging"');
    await expect(
      runFile(process.execPath, [buildScript], {
        env: { ...cleanEnv, VITE_APP_ENV: "staging" },
      }),
    ).rejects.toThrow('非法环境变量 VITE_APP_ENV="staging"');
    await expect(
      runFile(process.execPath, [buildScript, "prod"], {
        env: { ...cleanEnv, VITE_APP_ENV: "test" },
      }),
    ).rejects.toThrow('环境变量 VITE_APP_ENV="test" 与构建命令目标 "prod" 冲突');
  });
});

describe("vite appEnvironment plugin", () => {
  const html =
    '<head><link rel="icon" type="image/webp" href="/logo.webp" /><title>白箱</title></head>';

  test("resolves environment once on build and reuses it across define, HTML, and version.json", () => {
    const getRawEnv = vi.fn<() => string | undefined>(() => "test");
    const plugin = appEnvironment("0.4.6", "2026-12-28T00:00:00.000Z", getRawEnv);
    const configHook = plugin.config as (
      config: Record<string, unknown>,
      env: { command: "build" | "serve"; mode: string },
    ) => { define?: Record<string, string> };
    const buildStartHook = plugin.buildStart as () => void;
    const htmlHook = plugin.transformIndexHtml as (input: string) => string;
    const bundleHook = plugin.generateBundle as (this: {
      emitFile: (asset: unknown) => void;
    }) => void;

    expect(configHook({}, { command: "build", mode: "production" })).toEqual({
      define: { __APP_ENV__: '"test"' },
    });
    expect(() => buildStartHook()).not.toThrow();

    const transformed = htmlHook(html);
    expect(transformed).toContain('href="/logo-test.webp"');
    expect(transformed).toContain("<title>【测试】白箱</title>");

    const emitted: unknown[] = [];
    bundleHook.call({ emitFile: (asset) => emitted.push(asset) });
    expect(emitted).toEqual([
      {
        type: "asset",
        fileName: "version.json",
        source: '{"version":"0.4.6","buildTime":"2026-12-28T00:00:00.000Z","environment":"test"}\n',
      },
    ]);
    expect(getRawEnv).toHaveBeenCalledTimes(1);
  });

  test("defers missing or invalid build env error until buildStart so non-build config resolution still works", () => {
    const missingPlugin = appEnvironment("0.4.6", "2026-12-28T00:00:00.000Z", () => undefined);
    const configHook = missingPlugin.config as (
      config: Record<string, unknown>,
      env: { command: "build" | "serve"; mode: string },
    ) => { define?: Record<string, string> };
    const buildStartHook = missingPlugin.buildStart as () => void;

    expect(configHook({}, { command: "build", mode: "production" })).toEqual({
      define: { __APP_ENV__: '"dev"' },
    });
    expect(() => buildStartHook()).toThrow("构建缺少环境变量 VITE_APP_ENV");

    const invalidPlugin = appEnvironment("0.4.6", "2026-12-28T00:00:00.000Z", () => "staging");
    (
      invalidPlugin.config as (
        config: Record<string, unknown>,
        env: { command: "build" | "serve"; mode: string },
      ) => unknown
    )({}, { command: "build", mode: "production" });
    expect(() => (invalidPlugin.buildStart as () => void)()).toThrow(
      '非法环境变量 VITE_APP_ENV="staging"',
    );
  });

  test("defaults to dev on serve and supports explicit test override", () => {
    const defaultServe = appEnvironment("0.4.6", "2026-12-28T00:00:00.000Z", () => undefined);
    const configHook = defaultServe.config as (
      config: Record<string, unknown>,
      env: { command: "build" | "serve"; mode: string },
    ) => { define?: Record<string, string> };
    const buildStartHook = defaultServe.buildStart as () => void;
    const htmlHook = defaultServe.transformIndexHtml as (input: string) => string;

    expect(configHook({}, { command: "serve", mode: "development" })).toEqual({
      define: { __APP_ENV__: '"dev"' },
    });
    expect(() => buildStartHook()).not.toThrow();
    expect(htmlHook(html)).toContain('href="/logo.webp"');
    expect(htmlHook(html)).toContain("<title>白箱</title>");

    const testServe = appEnvironment("0.4.6", "2026-12-28T00:00:00.000Z", () => "test");
    expect(
      (
        testServe.config as (
          config: Record<string, unknown>,
          env: { command: "build" | "serve"; mode: string },
        ) => { define?: Record<string, string> }
      )({}, { command: "serve", mode: "development" }),
    ).toEqual({
      define: { __APP_ENV__: '"test"' },
    });
    expect((testServe.transformIndexHtml as (input: string) => string)(html)).toContain(
      "<title>【测试】白箱</title>",
    );
  });
});

describe("release package", () => {
  test.skipIf(!canRunZipTests)(
    "packages the package.json version with a matching checksum",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "frontend-release-"));

      try {
        await writeDist(root);
        const firstResult = await packageRelease(root);
        expect(firstResult.checksum).toBe(
          `${firstResult.digest}  longlian-oa-frontend-v1.2.3.zip\n`,
        );

        const listing = await runFile("unzip", ["-Z1", firstResult.archivePath]);
        const entries = listing.stdout.trim().split("\n").sort();
        expect(entries).toEqual(["assets/", "assets/app.js", "index.html", "version.json"]);
        const extracted = join(root, "extracted");
        await runFile("unzip", ["-q", firstResult.archivePath, "-d", extracted]);
        expect(await readFile(join(extracted, "index.html"), "utf8")).toContain("1.2.3");
        expect(JSON.parse(await readFile(join(extracted, "version.json"), "utf8"))).toMatchObject({
          version: "1.2.3",
          environment: "prod",
        });
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );

  test("rejects a tag that differs from package.json", async () => {
    const root = await mkdtemp(join(tmpdir(), "frontend-release-"));
    try {
      await writeDist(root);
      await expect(
        runFile(process.execPath, [join(process.cwd(), "tools/release-package.mjs")], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v9.9.9" },
        }),
      ).rejects.toThrow("标签 v9.9.9 与 package.json version 1.2.3 不一致。");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("rejects a test-environment build artifact", async () => {
    const root = await mkdtemp(join(tmpdir(), "frontend-release-"));
    try {
      await writeDist(root, "test");
      await expect(
        runFile(process.execPath, [join(process.cwd(), "tools/release-package.mjs")], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow(
        "禁止将非正式环境构建产物作为正式包发布：dist/version.json environment 为 test，要求为 prod。",
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("rejects missing, malformed, undeclared-env, mismatched-version, or empty-buildTime version.json", async () => {
    const releaseScript = join(process.cwd(), "tools/release-package.mjs");
    const root = await mkdtemp(join(tmpdir(), "frontend-release-"));
    try {
      await mkdir(join(root, "dist"), { recursive: true });
      await writeFile(join(root, "package.json"), JSON.stringify({ version: "1.2.3" }));
      await writeFile(join(root, "dist", "index.html"), "<html>1.2.3</html>");

      await expect(
        runFile(process.execPath, [releaseScript], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow("dist 根目录缺少 version.json。");

      await writeFile(join(root, "dist", "version.json"), "{invalid json");
      await expect(
        runFile(process.execPath, [releaseScript], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow("dist/version.json 不是合法的 JSON。");

      await writeFile(
        join(root, "dist", "version.json"),
        JSON.stringify({ version: "1.2.3", buildTime: "2026-12-28T00:00:00.000Z" }),
      );
      await expect(
        runFile(process.execPath, [releaseScript], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow("environment 为 未声明，要求为 prod");

      await writeFile(
        join(root, "dist", "version.json"),
        JSON.stringify({
          version: "0.0.1",
          buildTime: "2026-12-28T00:00:00.000Z",
          environment: "prod",
        }),
      );
      await expect(
        runFile(process.execPath, [releaseScript], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow("dist/version.json version (0.0.1) 与 package.json version (1.2.3) 不一致");

      await writeFile(
        join(root, "dist", "version.json"),
        JSON.stringify({ version: "1.2.3", buildTime: "   ", environment: "prod" }),
      );
      await expect(
        runFile(process.execPath, [releaseScript], {
          cwd: root,
          env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
        }),
      ).rejects.toThrow("dist/version.json 缺少有效的 buildTime。");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function writeDist(root: string, environment = "prod") {
  await mkdir(join(root, "dist", "assets"), { recursive: true });
  await writeFile(join(root, "package.json"), JSON.stringify({ version: "1.2.3" }));
  await writeFile(join(root, "dist", "index.html"), "<html>1.2.3</html>");
  await writeFile(
    join(root, "dist", "version.json"),
    JSON.stringify({
      version: "1.2.3",
      buildTime: "2026-12-28T00:00:00.000Z",
      environment,
    }),
  );
  await writeFile(join(root, "dist", "assets", "app.js"), "console.log(1)\n");
}

async function packageRelease(root: string) {
  await runFile(process.execPath, [join(process.cwd(), "tools/release-package.mjs")], {
    cwd: root,
    env: { ...process.env, GITHUB_REF_NAME: "v1.2.3" },
  });
  const archivePath = join(root, "release", "longlian-oa-frontend-v1.2.3.zip");
  const archive = await readFile(archivePath);
  return {
    archivePath,
    checksum: await readFile(`${archivePath}.sha256`, "utf8"),
    digest: createHash("sha256").update(archive).digest("hex"),
  };
}

describe("tools/verify-static-image.mjs", () => {
  test("parses CLI arguments and rejects invalid inputs", () => {
    expect(parseCliArgs(["http://127.0.0.1:18080/", "prod"])).toEqual({
      baseUrl: "http://127.0.0.1:18080",
      expectedEnv: "prod",
      expectedVersionJsonPath: null,
      readyTimeoutMs: 10_000,
    });
    expect(
      parseCliArgs([
        "http://127.0.0.1:18080",
        "test",
        "--expected-version-json",
        "dist/version.json",
        "--ready-timeout-ms",
        "500",
      ]),
    ).toEqual({
      baseUrl: "http://127.0.0.1:18080",
      expectedEnv: "test",
      expectedVersionJsonPath: "dist/version.json",
      readyTimeoutMs: 500,
    });

    expect(() => parseCliArgs(["http://127.0.0.1:18080"])).toThrow("用法：");
    expect(() => parseCliArgs(["ftp://127.0.0.1:18080", "prod"])).toThrow("仅支持 http/https");
    expect(() => parseCliArgs(["not-a-url", "prod"])).toThrow("无效的服务地址");
    expect(() => parseCliArgs(["http://127.0.0.1:18080", "staging"])).toThrow(
      '非法期望环境 "staging"',
    );
    expect(() =>
      parseCliArgs(["http://127.0.0.1:18080", "prod", "--expected-version-json"]),
    ).toThrow("--expected-version-json 缺少文件路径参数");
    expect(() =>
      parseCliArgs(["http://127.0.0.1:18080", "prod", "--ready-timeout-ms", "-1"]),
    ).toThrow("--ready-timeout-ms 参数非法");
    expect(() => parseCliArgs(["http://127.0.0.1:18080", "prod", "--unknown"])).toThrow(
      '未知参数："--unknown"',
    );
  });

  test("extractFirstAssetScriptPath and hasCacheDirective handle edge cases", () => {
    expect(
      extractFirstAssetScriptPath(
        '<script type="module" crossorigin src="/assets/index-abc123.js"></script>',
      ),
    ).toBe("/assets/index-abc123.js");
    expect(() => extractFirstAssetScriptPath("<html><body>no scripts</body></html>")).toThrow(
      "未找到 /assets/*.js",
    );

    expect(hasCacheDirective("public, max-age=31536000, immutable", "immutable")).toBe(true);
    expect(hasCacheDirective("public, max-age=31536000, immutable", "no-cache")).toBe(false);
    expect(hasCacheDirective(null, "no-cache")).toBe(false);
  });

  test("passes full smoke verification for prod and test static servers including CLI manifest matching", async () => {
    const prodManifest = {
      version: "0.4.7",
      buildTime: "2026-12-29T10:00:00.000Z",
      environment: "prod" as const,
    };
    await withMockStaticServer(createMockStaticHandler(prodManifest), async (baseUrl) => {
      const result = await verifyStaticServer({
        baseUrl,
        expectedEnv: "prod",
        expectedManifest: prodManifest,
        readyTimeoutMs: 500,
      });
      expect(result.manifest).toEqual(prodManifest);
      expect(result.assetPath).toBe("/assets/index-hash123.js");

      // 端到端校验 CLI 与 --expected-version-json 参数
      const root = await mkdtemp(join(tmpdir(), "static-image-cli-"));
      try {
        const manifestFile = join(root, "version.json");
        await writeFile(manifestFile, JSON.stringify(prodManifest));
        const cli = await runFile(process.execPath, [
          join(process.cwd(), "tools/verify-static-image.mjs"),
          baseUrl,
          "prod",
          "--expected-version-json",
          manifestFile,
          "--ready-timeout-ms",
          "500",
        ]);
        expect(cli.stdout).toContain("静态镜像冒烟校验通过：env=prod version=0.4.7");
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });

    const testManifest = {
      version: "0.4.6",
      buildTime: "2026-12-29T10:05:00.000Z",
      environment: "test" as const,
    };
    await withMockStaticServer(createMockStaticHandler(testManifest), async (baseUrl) => {
      const result = await verifyStaticServer({
        baseUrl,
        expectedEnv: "test",
        readyTimeoutMs: 500,
      });
      expect(result.manifest).toEqual(testManifest);
    });
  });

  test("rejects mismatched environment, manifest buildTime drift, or test markers leaking into prod HTML", async () => {
    const testManifest = {
      version: "0.4.6",
      buildTime: "2026-12-29T10:05:00.000Z",
      environment: "test" as const,
    };
    await withMockStaticServer(createMockStaticHandler(testManifest), async (baseUrl) => {
      await expect(
        verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
      ).rejects.toThrow('/version.json environment 校验失败：期望 "prod"，实际 "test"');
    });

    const prodManifest = {
      version: "0.4.7",
      buildTime: "2026-12-29T10:00:00.000Z",
      environment: "prod" as const,
    };
    await withMockStaticServer(createMockStaticHandler(prodManifest), async (baseUrl) => {
      await expect(
        verifyStaticServer({
          baseUrl,
          expectedEnv: "prod",
          expectedManifest: { ...prodManifest, buildTime: "2026-12-29T09:00:00.000Z" },
          readyTimeoutMs: 200,
        }),
      ).rejects.toThrow("/version.json 与预期构建清单不一致");
    });

    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/": {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
          body: '<head><link rel="icon" href="/logo.webp" /><title>【测试】白箱</title></head>',
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow('包含测试环境标识 "【测试】"');
      },
    );
  });

  test("rejects broken caching, SPA redirect on /docs, missing asset fallback, or wrong vendor MIME types", async () => {
    const prodManifest = {
      version: "0.4.7",
      buildTime: "2026-12-29T10:00:00.000Z",
      environment: "prod" as const,
    };

    // 1. /docs 返回 301 重定向必须被拦截
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/docs": { status: 301, headers: { location: "/docs/" }, body: "" },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("SPA 路由 /docs 返回 HTTP 301，期望 200");
      },
    );

    // 2. 缺失的 /assets/* 误回退 200 index.html 必须失败
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/assets/__missing_smoke_check__.js": {
          status: 200,
          headers: { "content-type": "text/html" },
          body: "<html>fallback</html>",
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("期望 404（禁止回退 index.html）");
      },
    );

    // 3. 缺失的 /assets/* 返回 404 但错加 immutable 必须失败
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/assets/__missing_smoke_check__.js": {
          status: 404,
          headers: { "cache-control": "public, max-age=31536000, immutable" },
          body: "not found",
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("不应包含 immutable 缓存头");
      },
    );

    // 4. .mjs Worker 返回错误 MIME 类型必须失败
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/vendor/pdf/pdf.worker.mjs": {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
          body: "export {};",
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("/vendor/pdf/pdf.worker.mjs Content-Type 异常");
      },
    );

    // 5. .wasm 返回错误 MIME 类型必须失败
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/vendor/libarchive/libarchive.wasm": {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
          body: "wasm",
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("/vendor/libarchive/libarchive.wasm Content-Type 异常");
      },
    );

    // 6. /healthz 缺少 no-store 必须失败
    await withMockStaticServer(
      createMockStaticHandler(prodManifest, {
        "/healthz": {
          status: 200,
          headers: { "content-type": "text/plain" },
          body: "ok",
        },
      }),
      async (baseUrl) => {
        await expect(
          verifyStaticServer({ baseUrl, expectedEnv: "prod", readyTimeoutMs: 200 }),
        ).rejects.toThrow("/healthz 缺少 Cache-Control: no-store");
      },
    );
  });
});

interface MockRouteResponse {
  status: number;
  headers?: Record<string, string>;
  body: string;
}

function createMockStaticHandler(
  manifest: { version: string; buildTime: string; environment: "prod" | "test" },
  overrides: Record<string, MockRouteResponse> = {},
) {
  const spaHtml =
    manifest.environment === "test"
      ? '<!doctype html><html><head><link rel="icon" type="image/webp" href="/logo-test.webp" /><title>【测试】白箱</title><script type="module" src="/assets/index-hash123.js"></script></head><body><div id="app"></div></body></html>'
      : '<!doctype html><html><head><link rel="icon" type="image/webp" href="/logo.webp" /><title>白箱</title><script type="module" src="/assets/index-hash123.js"></script></head><body><div id="app"></div></body></html>';

  const routes: Record<string, MockRouteResponse> = {
    "/healthz": {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      body: "ok",
    },
    "/version.json": {
      status: 200,
      headers: { "content-type": "application/json", "cache-control": "no-cache" },
      body: `${JSON.stringify(manifest)}\n`,
    },
    "/flyfish-viewer-assets.json": {
      status: 200,
      headers: { "content-type": "application/json", "cache-control": "no-cache" },
      body: "{}",
    },
    "/": {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      body: spaHtml,
    },
    "/dashboard/task-plaza": {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      body: spaHtml,
    },
    "/docs": {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      body: spaHtml,
    },
    "/docs/": {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      body: spaHtml,
    },
    "/assets/index-hash123.js": {
      status: 200,
      headers: {
        "content-type": "text/javascript; charset=utf-8",
        "cache-control": "public, max-age=31536000, immutable",
      },
      body: "console.log('ok');",
    },
    "/assets/__missing_smoke_check__.js": {
      status: 404,
      headers: { "content-type": "text/plain" },
      body: "Not Found",
    },
    "/docs/screenshots/planning-plaza.webp": {
      status: 200,
      headers: { "content-type": "image/webp" },
      body: "webp",
    },
    "/vendor/pdf/pdf.worker.mjs": {
      status: 200,
      headers: { "content-type": "text/javascript; charset=utf-8" },
      body: "export {};",
    },
    "/vendor/libarchive/libarchive.wasm": {
      status: 200,
      headers: { "content-type": "application/wasm" },
      body: "wasm",
    },
    "/vendor/__missing_smoke_check__.js": {
      status: 404,
      headers: { "content-type": "text/plain" },
      body: "Not Found",
    },
    ...overrides,
  };

  return (req: IncomingMessage, res: ServerResponse) => {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    const match = routes[pathname] ?? { status: 404, body: "Not Found" };
    res.writeHead(match.status, match.headers);
    res.end(match.body);
  };
}

async function withMockStaticServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  fn: (baseUrl: string) => Promise<void>,
) {
  const server = createServer(handler);
  await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Mock server failed to bind TCP port.");
  }
  try {
    await fn(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolveClose, rejectClose) =>
      server.close((err) => (err ? rejectClose(err) : resolveClose())),
    );
  }
}
