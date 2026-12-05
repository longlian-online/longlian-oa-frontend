// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import * as orgWebhookApi from "@/api/orgWebhook";
import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import { clearSession, saveSession } from "@/lib/session";
import type { OrgWebhookDeliveryVO, OrgWebhookEndpointVO } from "@/types/orgWebhook";
import OrgAdminWebhooksPage from "./webhooks";

const { tip } = vi.hoisted(() => ({ tip: vi.fn() }));
vi.mock("@/components/tip", () => ({ $tip: tip }));
vi.mock("@/components/OrganizationAdminGuard", () => ({
  default: ({ children }: { children: ReactNode }): ReactNode => children,
}));

const ENDPOINTS: OrgWebhookEndpointVO[] = [
  {
    id: "101",
    name: "QQ 群播报机器人",
    url: "https://bot.example.com/hook",
    allowHttp: false,
    events: ["task.submitted", "project.created"],
    status: "ENABLED",
    consecutiveFailures: 0,
    firstFailureAt: null,
    lastDeliveredAt: "2026-12-01 12:00:00",
    lastStatusCode: 200,
    createdAt: "2026-12-01 10:00:00",
    updatedAt: "2026-12-01 12:00:00",
  },
];

const DELIVERIES: OrgWebhookDeliveryVO[] = [
  {
    id: "501",
    endpointId: "101",
    eventId: "evt_9001",
    eventType: "task.submitted",
    status: "FAILED",
    attemptCount: 3,
    httpStatus: 502,
    durationMs: 120,
    responseSnippet: "bad gateway",
    lastError: "HTTP 502",
    nextRetryAt: null,
    deliveredAt: null,
    createdAt: "2026-12-01 12:05:00",
    payload: '{"eventType":"task.submitted"}',
  },
];

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "session-token", userId: "1", defaultOrgId: "1" });
  tip.mockReset();
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => {
    root.unmount();
  });
  container.remove();
  clearSession();
  vi.restoreAllMocks();
});

function findButton(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll("button")).find(
    (btn) => btn.textContent?.trim() === label,
  );
  if (!found) {
    throw new Error(`Button not found: ${label}`);
  }
  return found;
}

function setInputValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function renderPage(): void {
  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <ConfirmDialogProvider>
          <OrgAdminWebhooksPage />
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    );
  });
}

test("渲染端点列表并支持新建与一次性展示密钥", async (): Promise<void> => {
  vi.spyOn(orgWebhookApi, "listOrgWebhooks").mockResolvedValue(ENDPOINTS);
  const createSpy = vi
    .spyOn(orgWebhookApi, "createOrgWebhook")
    .mockResolvedValue({ id: "102", secret: "whsec_created_secret_123" });

  renderPage();
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("QQ 群播报机器人");
  });
  expect(document.body.textContent).toContain("https://bot.example.com/hook");

  act(() => {
    findButton("新建端点").click();
  });
  const nameInput = await vi.waitFor(() => {
    const node = document.getElementById("webhook-name");
    if (!(node instanceof HTMLInputElement)) throw new Error("Missing webhook-name input");
    return node;
  });
  const urlInput = document.getElementById("webhook-url") as HTMLInputElement;
  act(() => {
    setInputValue(nameInput, "Discord Bot");
    setInputValue(urlInput, "https://discord.example.com/hook");
  });
  act(() => {
    findButton("创建").click();
  });
  await vi.waitFor(() => {
    expect(createSpy).toHaveBeenCalledWith({
      name: "Discord Bot",
      url: "https://discord.example.com/hook",
      allowHttp: false,
      events: ["*"],
    });
    expect(document.body.textContent).toContain("whsec_created_secret_123");
  });
});

test("支持测试连通性与查看/重放投递日志", async (): Promise<void> => {
  vi.spyOn(orgWebhookApi, "listOrgWebhooks").mockResolvedValue(ENDPOINTS);
  const testSpy = vi.spyOn(orgWebhookApi, "testOrgWebhook").mockResolvedValue({
    success: true,
    httpStatus: 200,
    durationMs: 32,
    responseSnippet: "ok",
    errorMessage: null,
  });
  vi.spyOn(orgWebhookApi, "listOrgWebhookDeliveries").mockResolvedValue({
    list: DELIVERIES,
    total: 1,
  });
  const replaySpy = vi.spyOn(orgWebhookApi, "replayOrgWebhookDelivery").mockResolvedValue();

  renderPage();
  const testButton = await vi.waitFor(() => findButton("测试"));

  act(() => {
    testButton.click();
  });
  await vi.waitFor(() => {
    expect(testSpy).toHaveBeenCalledWith("101");
  });

  const logsButton = await vi.waitFor(() => findButton("日志"));
  act(() => {
    logsButton.click();
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("evt_9001");
  });
  const statusTrigger = document.querySelector<HTMLButtonElement>(
    'button[aria-label="按投递状态筛选"]',
  );
  const eventTrigger = document.querySelector<HTMLButtonElement>(
    'button[aria-label="按事件类型筛选"]',
  );
  expect(statusTrigger?.querySelector('[data-slot="select-value"]')?.textContent?.trim()).toBe(
    "全部状态",
  );
  expect(eventTrigger?.querySelector('[data-slot="select-value"]')?.textContent?.trim()).toBe(
    "全部事件",
  );
  expect(statusTrigger?.textContent).not.toContain("ALL");
  expect(eventTrigger?.textContent).not.toContain("ALL");

  const replayButton = await vi.waitFor(() => findButton("重放"));
  act(() => {
    replayButton.click();
  });
  await vi.waitFor(() => {
    expect(replaySpy).toHaveBeenCalledWith("501");
  });
});
