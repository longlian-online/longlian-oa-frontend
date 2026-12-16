// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { toApiDateTime } from "@/components/DateTimeField/value";
import { clearAdminSession, saveAdminSession } from "@/lib/session";

import ScheduledTasksPage from "./scheduled-tasks";

const { getScheduledTasks, triggerScheduledTask, tip } = vi.hoisted(() => ({
  getScheduledTasks: vi.fn(),
  triggerScheduledTask: vi.fn(),
  tip: vi.fn(),
}));

vi.mock("@/api/admin", () => ({
  getScheduledTasks,
  triggerScheduledTask,
}));

vi.mock("@/components/tip", () => ({ $tip: tip }));

vi.mock("@/components/DateTimeField", () => ({
  default: ({
    id,
    value,
    onChange,
    ariaLabel,
  }: {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    ariaLabel?: string;
  }): ReactElement => (
    <input
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  saveAdminSession({ adminId: "1", username: "root", role: "ADMIN", token: "admin-token" });
  getScheduledTasks.mockReset();
  triggerScheduledTask.mockReset();
  tip.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  clearAdminSession();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function mountPage(): Promise<void> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/admin/scheduled-tasks"]}>
          <ScheduledTasksPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

describe("ScheduledTasksPage executeTime formatting", () => {
  test("toApiDateTime keeps local wall-clock time in yyyy-MM-dd HH:mm:ss format", () => {
    expect(toApiDateTime("2026-12-17T08:30")).toBe("2026-12-17 08:30:00");
    expect(toApiDateTime("2026-02-30T10:00")).toBeNull();
    expect(toApiDateTime("invalid")).toBeNull();
  });

  test("submits local yyyy-MM-dd HH:mm:ss without UTC conversion when triggering manually", async () => {
    getScheduledTasks.mockResolvedValue([
      {
        taskName: "heartbeat",
        description: "心跳检测",
        cronExpression: "0 0/5 * * * ?",
        enabled: true,
      },
    ]);
    triggerScheduledTask.mockResolvedValue(undefined);

    await mountPage();
    await vi.waitFor(() => expect(container.textContent).toContain("heartbeat"));

    const triggerButton = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent?.trim() === "手动触发",
    );
    if (!triggerButton) throw new Error("缺少手动触发按钮");
    await act(async () => {
      triggerButton.click();
    });

    const input = document.querySelector<HTMLInputElement>("#scheduled-task-time");
    if (!input) throw new Error("缺少执行时间输入框");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.bind(
      input,
    );
    await act(async () => {
      setter?.("2026-12-17T09:15");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const confirmButton = [...document.querySelectorAll("button")].find(
      (btn) => btn.textContent?.trim() === "确认触发",
    );
    if (!confirmButton) throw new Error("缺少确认触发按钮");
    await act(async () => {
      confirmButton.click();
    });

    await vi.waitFor(() => expect(triggerScheduledTask).toHaveBeenCalledTimes(1));
    expect(triggerScheduledTask).toHaveBeenCalledWith("heartbeat", {
      executeTime: "2026-12-17 09:15:00",
    });
  });
});
