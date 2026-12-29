import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [, , baseUrl, env] = process.argv;
assert(
  baseUrl && ["prod", "test"].includes(env),
  "用法: verify-static-image.mjs <baseUrl> <prod|test>",
);

async function request(path, status = 200, method = "GET") {
  const response = await fetch(new URL(path, baseUrl), { method, redirect: "manual" });
  assert.equal(response.status, status, path);
  return response;
}

function cache(response) {
  return response.headers.get("cache-control") ?? "";
}

const health = await request("/healthz");
assert.equal((await health.text()).trim(), "ok");
assert.match(cache(health), /\bno-store\b/i);

const version = await request("/version.json");
assert.match(cache(version), /\bno-cache\b/i);
const manifest = await version.json();
assert.equal(manifest.environment, env);
assert.deepEqual(manifest, JSON.parse(await readFile("dist/version.json", "utf8")));

const viewer = await request("/flyfish-viewer-assets.json");
assert.match(cache(viewer), /\bno-cache\b/i);
await viewer.json();

const index = await readFile("dist/index.html");
for (const path of ["/", "/index.html", "/dashboard/task-plaza", "/docs", "/docs/"]) {
  const page = await request(path);
  assert.match(page.headers.get("content-type") ?? "", /^text\/html/i, path);
  assert.match(cache(page), /\bno-cache\b/i, path);
  assert.deepEqual(Buffer.from(await page.arrayBuffer()), index, path);
}

const script = index.toString().match(/<script\b[^>]*\bsrc=["'](\/assets\/[^"']+\.js)["']/i)?.[1];
assert(script, "首页缺少 /assets/*.js 脚本");
const asset = await request(script, 200, "HEAD");
assert.match(asset.headers.get("content-type") ?? "", /javascript/i);
assert.match(cache(asset), /\bimmutable\b/i);
assert.match(cache(asset), /\bmax-age=31536000\b/i);

const missing = await request("/assets/__missing_smoke_check__.js", 404);
assert.doesNotMatch(cache(missing), /\bimmutable\b/i);
await request("/vendor/__missing_smoke_check__.js", 404);

for (const [path, mime] of [
  ["/vendor/pdf/pdf.worker.mjs", /javascript/i],
  ["/vendor/libarchive/libarchive.wasm", /^application\/wasm/i],
]) {
  const response = await request(path, 200, "HEAD");
  assert.match(response.headers.get("content-type") ?? "", mime, path);
  assert.match(cache(response), /\bno-cache\b/i, path);
}

for (const path of [
  env === "test" ? "/logo-test.webp" : "/logo.webp",
  "/docs/screenshots/base-tasks.webp",
]) {
  const response = await request(path, 200, "HEAD");
  assert.match(response.headers.get("content-type") ?? "", /^image\/webp/i, path);
}

console.log(`静态镜像冒烟校验通过：${env} ${manifest.version}`);
