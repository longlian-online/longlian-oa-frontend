import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const VALID_ENVS = new Set(["prod", "test"]);
const DEFAULT_READY_TIMEOUT_MS = 10_000;
const READY_POLL_INTERVAL_MS = 250;

/**
 * @param {string | null} headerValue
 * @param {string} directive
 * @returns {boolean}
 */
export function hasCacheDirective(headerValue, directive) {
  if (!headerValue) return false;
  const target = directive.toLowerCase();
  return headerValue
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .some((part) => part === target);
}

/**
 * @param {string} html
 * @returns {string}
 */
export function extractFirstAssetScriptPath(html) {
  const match = html.match(/<script\b[^>]*\bsrc=["'](\/assets\/[^"']+\.js)["'][^>]*>/i);
  if (!match?.[1]) {
    throw new Error("首页 HTML 中未找到 /assets/*.js 脚本引用，无法校验静态资源缓存策略。");
  }
  return match[1];
}

/**
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const positional = [];
  let expectedVersionJsonPath = null;
  let readyTimeoutMs = DEFAULT_READY_TIMEOUT_MS;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--expected-version-json") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--expected-version-json 缺少文件路径参数。");
      }
      expectedVersionJsonPath = value;
      i += 1;
      continue;
    }
    if (arg === "--ready-timeout-ms") {
      const value = argv[i + 1];
      const parsed = Number(value);
      if (!value || !Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`--ready-timeout-ms 参数非法："${String(value ?? "")}"。`);
      }
      readyTimeoutMs = parsed;
      i += 1;
      continue;
    }
    if (arg.startsWith("--")) {
      throw new Error(`未知参数："${arg}"。`);
    }
    positional.push(arg);
  }

  if (positional.length !== 2) {
    throw new Error(
      "用法：node tools/verify-static-image.mjs <baseUrl> <prod|test> [--expected-version-json <path>]",
    );
  }

  const [rawBaseUrl, rawEnv] = positional;
  let parsedUrl;
  try {
    parsedUrl = new URL(rawBaseUrl);
  } catch {
    throw new Error(`无效的服务地址："${rawBaseUrl}"。`);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`仅支持 http/https 服务地址："${rawBaseUrl}"。`);
  }

  const expectedEnv = rawEnv.trim();
  if (!VALID_ENVS.has(expectedEnv)) {
    throw new Error(`非法期望环境 "${expectedEnv}"，仅支持 prod 或 test。`);
  }

  return {
    baseUrl: rawBaseUrl.replace(/\/+$/, ""),
    expectedEnv: /** @type {"prod" | "test"} */ (expectedEnv),
    expectedVersionJsonPath,
    readyTimeoutMs,
  };
}

/**
 * @param {unknown} payload
 * @param {string} sourceLabel
 */
function parseManifestObject(payload, sourceLabel) {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error(`${sourceLabel} 格式无效：不是 JSON 对象。`);
  }
  const record = /** @type {Record<string, unknown>} */ (payload);
  if (typeof record.version !== "string" || record.version.trim() === "") {
    throw new Error(`${sourceLabel} 缺少有效的 version 字段。`);
  }
  if (typeof record.buildTime !== "string" || record.buildTime.trim() === "") {
    throw new Error(`${sourceLabel} 缺少有效的 buildTime 字段。`);
  }
  if (typeof record.environment !== "string" || !VALID_ENVS.has(record.environment)) {
    throw new Error(`${sourceLabel} 的 environment 字段非法：${String(record.environment)}。`);
  }
  return {
    version: record.version,
    buildTime: record.buildTime,
    environment: /** @type {"prod" | "test"} */ (record.environment),
  };
}

/**
 * @param {string} baseUrl
 * @param {string} path
 * @param {typeof fetch} fetchImpl
 */
async function requestPath(baseUrl, path, fetchImpl) {
  return fetchImpl(`${baseUrl}${path}`, { redirect: "manual" });
}

/**
 * @param {string} baseUrl
 * @param {typeof fetch} fetchImpl
 * @param {number} readyTimeoutMs
 */
async function waitForHealthz(baseUrl, fetchImpl, readyTimeoutMs) {
  const deadline = Date.now() + readyTimeoutMs;
  /** @type {unknown} */
  let lastError = null;

  while (true) {
    try {
      const response = await requestPath(baseUrl, "/healthz", fetchImpl);
      if (response.status === 200) {
        return response;
      }
      lastError = new Error(`/healthz 返回异常状态码 HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    if (Date.now() >= deadline) {
      const detail = lastError instanceof Error ? lastError.message : String(lastError);
      throw new Error(`等待静态服务 /healthz 就绪超时（${readyTimeoutMs}ms）：${detail}`);
    }
    await new Promise((resolveTimer) => setTimeout(resolveTimer, READY_POLL_INTERVAL_MS));
  }
}

/**
 * @param {string} html
 * @param {"prod" | "test"} expectedEnv
 * @param {string} routePath
 */
function assertSpaHtmlForEnv(html, expectedEnv, routePath) {
  if (expectedEnv === "test") {
    if (!html.includes("<title>【测试】白箱</title>")) {
      throw new Error(`${routePath} 缺少测试环境标题 <title>【测试】白箱</title>。`);
    }
    if (!html.includes('href="/logo-test.webp"')) {
      throw new Error(`${routePath} 缺少测试环境图标 href="/logo-test.webp"。`);
    }
    return;
  }

  if (html.includes("【测试】")) {
    throw new Error(`${routePath} 为正式环境响应，但包含测试环境标识 "【测试】"。`);
  }
  if (!html.includes("<title>白箱</title>")) {
    throw new Error(`${routePath} 缺少正式环境标题 <title>白箱</title>。`);
  }
  if (!html.includes('href="/logo.webp"')) {
    throw new Error(`${routePath} 缺少正式环境图标 href="/logo.webp"。`);
  }
}

/**
 * @param {{
 *   baseUrl: string;
 *   expectedEnv: "prod" | "test";
 *   expectedManifest?: { version: string; buildTime: string; environment: "prod" | "test" } | null;
 *   fetchImpl?: typeof fetch;
 *   readyTimeoutMs?: number;
 * }} options
 */
export async function verifyStaticServer({
  baseUrl,
  expectedEnv,
  expectedManifest = null,
  fetchImpl = globalThis.fetch,
  readyTimeoutMs = DEFAULT_READY_TIMEOUT_MS,
}) {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  // 1. /healthz
  const healthRes = await waitForHealthz(normalizedBaseUrl, fetchImpl, readyTimeoutMs);
  const healthBody = (await healthRes.text()).trim();
  if (healthBody !== "ok") {
    throw new Error(`/healthz 响应体异常：期望 "ok"，实际 "${healthBody}"。`);
  }
  const healthCache = healthRes.headers.get("cache-control");
  if (!hasCacheDirective(healthCache, "no-store")) {
    throw new Error(`/healthz 缺少 Cache-Control: no-store，实际 "${String(healthCache)}"。`);
  }

  // 2. /version.json
  const versionRes = await requestPath(normalizedBaseUrl, "/version.json", fetchImpl);
  if (versionRes.status !== 200) {
    throw new Error(`/version.json 返回 HTTP ${versionRes.status}，期望 200。`);
  }
  const versionContentType = versionRes.headers.get("content-type") ?? "";
  if (!versionContentType.toLowerCase().includes("application/json")) {
    throw new Error(`/version.json Content-Type 异常："${versionContentType}"。`);
  }
  const versionCache = versionRes.headers.get("cache-control");
  if (!hasCacheDirective(versionCache, "no-cache")) {
    throw new Error(`/version.json 缺少 Cache-Control: no-cache，实际 "${String(versionCache)}"。`);
  }
  let rawManifest;
  try {
    rawManifest = JSON.parse(await versionRes.text());
  } catch {
    throw new Error("/version.json 不是合法的 JSON。");
  }
  const manifest = parseManifestObject(rawManifest, "/version.json");
  if (manifest.environment !== expectedEnv) {
    throw new Error(
      `/version.json environment 校验失败：期望 "${expectedEnv}"，实际 "${manifest.environment}"。`,
    );
  }
  if (expectedManifest) {
    if (
      manifest.version !== expectedManifest.version ||
      manifest.buildTime !== expectedManifest.buildTime ||
      manifest.environment !== expectedManifest.environment
    ) {
      throw new Error(
        `/version.json 与预期构建清单不一致：容器为 ${JSON.stringify(manifest)}，预期为 ${JSON.stringify(expectedManifest)}。`,
      );
    }
  }

  // 3. /flyfish-viewer-assets.json
  const viewerAssetsRes = await requestPath(
    normalizedBaseUrl,
    "/flyfish-viewer-assets.json",
    fetchImpl,
  );
  if (viewerAssetsRes.status !== 200) {
    throw new Error(`/flyfish-viewer-assets.json 返回 HTTP ${viewerAssetsRes.status}，期望 200。`);
  }
  const viewerAssetsType = viewerAssetsRes.headers.get("content-type") ?? "";
  if (!viewerAssetsType.toLowerCase().includes("application/json")) {
    throw new Error(`/flyfish-viewer-assets.json Content-Type 异常："${viewerAssetsType}"。`);
  }
  const viewerAssetsCache = viewerAssetsRes.headers.get("cache-control");
  if (!hasCacheDirective(viewerAssetsCache, "no-cache")) {
    throw new Error(
      `/flyfish-viewer-assets.json 缺少 Cache-Control: no-cache，实际 "${String(viewerAssetsCache)}"。`,
    );
  }

  // 4. / 与 SPA 深链（含与 public/docs 同名的 /docs、/docs/，确保不触发 301 重定向）
  const rootRes = await requestPath(normalizedBaseUrl, "/", fetchImpl);
  if (rootRes.status !== 200) {
    throw new Error(`/ 返回 HTTP ${rootRes.status}，期望 200。`);
  }
  const rootContentType = rootRes.headers.get("content-type") ?? "";
  if (!rootContentType.toLowerCase().includes("text/html")) {
    throw new Error(`/ Content-Type 异常："${rootContentType}"。`);
  }
  const rootCache = rootRes.headers.get("cache-control");
  if (!hasCacheDirective(rootCache, "no-cache")) {
    throw new Error(`/ 缺少 Cache-Control: no-cache，实际 "${String(rootCache)}"。`);
  }
  const rootHtml = await rootRes.text();
  assertSpaHtmlForEnv(rootHtml, expectedEnv, "/");

  for (const spaPath of ["/dashboard/task-plaza", "/docs", "/docs/"]) {
    const spaRes = await requestPath(normalizedBaseUrl, spaPath, fetchImpl);
    if (spaRes.status !== 200) {
      throw new Error(`SPA 路由 ${spaPath} 返回 HTTP ${spaRes.status}，期望 200（禁止重定向）。`);
    }
    const spaContentType = spaRes.headers.get("content-type") ?? "";
    if (!spaContentType.toLowerCase().includes("text/html")) {
      throw new Error(`SPA 路由 ${spaPath} Content-Type 异常："${spaContentType}"。`);
    }
    const spaCache = spaRes.headers.get("cache-control");
    if (!hasCacheDirective(spaCache, "no-cache")) {
      throw new Error(
        `SPA 路由 ${spaPath} 缺少 Cache-Control: no-cache，实际 "${String(spaCache)}"。`,
      );
    }
    const spaHtml = await spaRes.text();
    assertSpaHtmlForEnv(spaHtml, expectedEnv, spaPath);
  }

  // 5. 已存在的哈希静态资源应长缓存 immutable
  const assetPath = extractFirstAssetScriptPath(rootHtml);
  const assetRes = await requestPath(normalizedBaseUrl, assetPath, fetchImpl);
  if (assetRes.status !== 200) {
    throw new Error(`哈希资源 ${assetPath} 返回 HTTP ${assetRes.status}，期望 200。`);
  }
  const assetType = assetRes.headers.get("content-type") ?? "";
  if (!assetType.toLowerCase().includes("javascript")) {
    throw new Error(`哈希资源 ${assetPath} Content-Type 异常："${assetType}"。`);
  }
  const assetCache = assetRes.headers.get("cache-control");
  if (
    !hasCacheDirective(assetCache, "immutable") ||
    !hasCacheDirective(assetCache, "max-age=31536000")
  ) {
    throw new Error(
      `哈希资源 ${assetPath} 缺少长缓存头（max-age=31536000, immutable），实际 "${String(assetCache)}"。`,
    );
  }

  // 6. 不存在的哈希资源必须返回 404 且不可带 immutable（禁止误回退 index.html）
  const missingAssetRes = await requestPath(
    normalizedBaseUrl,
    "/assets/__missing_smoke_check__.js",
    fetchImpl,
  );
  if (missingAssetRes.status !== 404) {
    throw new Error(
      `缺失资源 /assets/__missing_smoke_check__.js 返回 HTTP ${missingAssetRes.status}，期望 404（禁止回退 index.html）。`,
    );
  }
  const missingAssetCache = missingAssetRes.headers.get("cache-control");
  if (hasCacheDirective(missingAssetCache, "immutable")) {
    throw new Error(
      `缺失资源 /assets/__missing_smoke_check__.js 不应包含 immutable 缓存头，实际 "${String(missingAssetCache)}"。`,
    );
  }

  // 7. /docs 下真实图片文件与 /vendor 下的 .mjs / .wasm MIME 校验
  const screenshotRes = await requestPath(
    normalizedBaseUrl,
    "/docs/screenshots/planning-plaza.webp",
    fetchImpl,
  );
  if (screenshotRes.status !== 200) {
    throw new Error(
      `静态图片 /docs/screenshots/planning-plaza.webp 返回 HTTP ${screenshotRes.status}，期望 200。`,
    );
  }
  const screenshotType = screenshotRes.headers.get("content-type") ?? "";
  if (!screenshotType.toLowerCase().includes("image/webp")) {
    throw new Error(
      `静态图片 /docs/screenshots/planning-plaza.webp Content-Type 异常："${screenshotType}"。`,
    );
  }

  const mjsRes = await requestPath(normalizedBaseUrl, "/vendor/pdf/pdf.worker.mjs", fetchImpl);
  if (mjsRes.status !== 200) {
    throw new Error(`/vendor/pdf/pdf.worker.mjs 返回 HTTP ${mjsRes.status}，期望 200。`);
  }
  const mjsType = mjsRes.headers.get("content-type") ?? "";
  if (!mjsType.toLowerCase().includes("javascript")) {
    throw new Error(
      `/vendor/pdf/pdf.worker.mjs Content-Type 异常："${mjsType}"，期望 javascript。`,
    );
  }

  const wasmRes = await requestPath(
    normalizedBaseUrl,
    "/vendor/libarchive/libarchive.wasm",
    fetchImpl,
  );
  if (wasmRes.status !== 200) {
    throw new Error(`/vendor/libarchive/libarchive.wasm 返回 HTTP ${wasmRes.status}，期望 200。`);
  }
  const wasmType = wasmRes.headers.get("content-type") ?? "";
  if (!wasmType.toLowerCase().includes("application/wasm")) {
    throw new Error(
      `/vendor/libarchive/libarchive.wasm Content-Type 异常："${wasmType}"，期望 application/wasm。`,
    );
  }

  const missingVendorRes = await requestPath(
    normalizedBaseUrl,
    "/vendor/__missing_smoke_check__.js",
    fetchImpl,
  );
  if (missingVendorRes.status !== 404) {
    throw new Error(
      `缺失文件 /vendor/__missing_smoke_check__.js 返回 HTTP ${missingVendorRes.status}，期望 404（禁止回退 index.html）。`,
    );
  }

  return {
    manifest,
    assetPath,
  };
}

async function main() {
  const { baseUrl, expectedEnv, expectedVersionJsonPath, readyTimeoutMs } = parseCliArgs(
    process.argv.slice(2),
  );

  let expectedManifest = null;
  if (expectedVersionJsonPath) {
    let parsed;
    try {
      parsed = JSON.parse(await readFile(expectedVersionJsonPath, "utf8"));
    } catch {
      throw new Error(`无法读取或解析预期清单文件：${expectedVersionJsonPath}`);
    }
    expectedManifest = parseManifestObject(parsed, expectedVersionJsonPath);
  }

  const result = await verifyStaticServer({
    baseUrl,
    expectedEnv,
    expectedManifest,
    readyTimeoutMs,
  });
  console.log(
    `静态镜像冒烟校验通过：env=${result.manifest.environment} version=${result.manifest.version} buildTime=${result.manifest.buildTime} asset=${result.assetPath}`,
  );
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
