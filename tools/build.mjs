#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const VALID_ENVS = new Set(["prod", "test"]);

/**
 * @param {string | undefined} cliArg
 * @param {string | undefined} rawEnv
 * @returns {"prod" | "test"}
 */
export function resolveBuildCommandEnv(cliArg, rawEnv) {
  const arg = cliArg?.trim() ?? "";
  const env = rawEnv?.trim() ?? "";

  if (arg !== "" && !VALID_ENVS.has(arg)) {
    throw new Error(`非法构建环境参数 "${arg}"，仅支持 prod 或 test。`);
  }
  if (env !== "" && !VALID_ENVS.has(env)) {
    throw new Error(`非法环境变量 VITE_APP_ENV="${env}"，仅支持 prod 或 test。`);
  }
  if (arg !== "" && env !== "" && arg !== env) {
    throw new Error(`环境变量 VITE_APP_ENV="${env}" 与构建命令目标 "${arg}" 冲突，已中止构建。`);
  }

  const target = arg || env;
  if (target === "") {
    throw new Error(
      "构建缺少环境变量 VITE_APP_ENV，仅支持 prod 或 test（请使用 vp run build:prod 或 vp run build:test）。",
    );
  }
  return target;
}

function runNodeBin(binPath, args, env) {
  const result = spawnSync(process.execPath, [binPath, ...args], {
    stdio: "inherit",
    env,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function main() {
  const args = process.argv.slice(2);
  let cliArg = "";
  let extraArgs = args;
  if (args.length > 0 && !args[0].startsWith("-")) {
    cliArg = args[0];
    extraArgs = args.slice(1);
  }

  const targetEnv = resolveBuildCommandEnv(cliArg, process.env.VITE_APP_ENV);
  const env = { ...process.env, VITE_APP_ENV: targetEnv };
  const tscBin = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));
  const vpBin = fileURLToPath(new URL("../node_modules/vite-plus/bin/vp", import.meta.url));

  runNodeBin(tscBin, ["--noEmit"], env);
  runNodeBin(tscBin, ["--noEmit", "-p", "tsconfig.e2e.json"], env);
  runNodeBin(vpBin, ["build", ...extraArgs], env);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
