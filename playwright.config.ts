import { existsSync } from "node:fs";
import { chromium, defineConfig } from "@playwright/test";

const externalBaseUrl = process.env.E2E_BASE_URL?.trim();
const baseURL = externalBaseUrl || "http://127.0.0.1:4173";

function resolveLocalBrowserChannel(): "chrome" | undefined {
  if (process.env.CI) return undefined;
  if (process.env.PLAYWRIGHT_CHANNEL === "chrome") return "chrome";
  try {
    const bundledExecutable = chromium.executablePath();
    if (bundledExecutable && existsSync(bundledExecutable)) {
      return undefined;
    }
  } catch {
    // ignore and fallback to system Chrome when available
  }
  if (existsSync("/Applications/Google Chrome.app")) {
    return "chrome";
  }
  return undefined;
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    channel: resolveLocalBrowserChannel(),
  },
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "./node_modules/.bin/vp preview --host 127.0.0.1 --port 4173 --strictPort",
        url: "http://127.0.0.1:4173/login",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
