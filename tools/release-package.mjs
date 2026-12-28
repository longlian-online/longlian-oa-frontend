#!/usr/bin/env node

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";

import { join } from "node:path";
import process from "node:process";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

const DIST_DIR = "dist";
const OUTPUT_DIR = "release";
const execFileAsync = promisify(execFile);
const ARCHIVE_PREFIX = "longlian-oa-frontend";
const { version } = JSON.parse(await readFile("package.json", "utf8"));
if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)) {
  throw new Error("package.json version 必须是稳定语义版本，例如 1.2.3。");
}
const tag = `v${version}`;
const actualTag = process.env.GITHUB_REF_NAME || process.env.TAG;
if (actualTag && actualTag !== tag) {
  throw new Error(`标签 ${actualTag} 与 package.json version ${version} 不一致。`);
}

const archiveName = `${ARCHIVE_PREFIX}-${tag}.zip`;
const checksumName = `${archiveName}.sha256`;
const archivePath = join(OUTPUT_DIR, archiveName);
const checksumPath = join(OUTPUT_DIR, checksumName);

const entry = await lstat(join(DIST_DIR, "index.html")).catch((error) => {
  if (error.code === "ENOENT") return undefined;
  throw error;
});
if (!entry?.isFile()) {
  throw new Error("dist 根目录缺少 index.html。");
}

const manifestPath = join(DIST_DIR, "version.json");
const manifestEntry = await lstat(manifestPath).catch((error) => {
  if (error.code === "ENOENT") return undefined;
  throw error;
});
if (!manifestEntry?.isFile()) {
  throw new Error("dist 根目录缺少 version.json。");
}
let manifest;
try {
  manifest = JSON.parse(await readFile(manifestPath, "utf8"));
} catch {
  throw new Error("dist/version.json 不是合法的 JSON。");
}
if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
  throw new Error("dist/version.json 格式无效。");
}
if (manifest.environment !== "prod") {
  const actualEnv =
    typeof manifest.environment === "string" && manifest.environment.trim() !== ""
      ? manifest.environment
      : "未声明";
  throw new Error(
    `禁止将非正式环境构建产物作为正式包发布：dist/version.json environment 为 ${actualEnv}，要求为 prod。`,
  );
}
if (manifest.version !== version) {
  throw new Error(
    `dist/version.json version (${String(manifest.version ?? "未声明")}) 与 package.json version (${version}) 不一致。`,
  );
}
if (typeof manifest.buildTime !== "string" || manifest.buildTime.trim() === "") {
  throw new Error("dist/version.json 缺少有效的 buildTime。");
}

await rm(OUTPUT_DIR, { recursive: true, force: true });
await mkdir(OUTPUT_DIR);
await execFileAsync("zip", ["-X", "-q", "-r", join("..", archivePath), "."], {
  cwd: DIST_DIR,
});

const digest = await sha256(archivePath);
await writeFile(checksumPath, `${digest}  ${archiveName}\n`, "utf8");
console.log(`发布包：${archivePath}`);
console.log(`校验文件：${checksumPath}`);
console.log(`SHA256：${digest}`);

async function sha256(path) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  if ((await stat(path)).size === 0) throw new Error("发布压缩包为空。");
  return hash.digest("hex");
}
