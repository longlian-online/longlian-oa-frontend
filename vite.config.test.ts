import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, test, vi } from "vite-plus/test";

import { resolveBuildCommandEnv } from "./tools/build.mjs";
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
