// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { clearSession, saveSession } from "@/lib/session";
import { getStoredWorkshopTodoLayout, saveWorkshopTodoLayout } from "@/lib/workshopTodoLayout";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  clearSession();
  localStorage.clear();
  vi.restoreAllMocks();
});

test("默认返回单栏布局，非法存储值自动回退单栏", () => {
  saveSession({ token: "t-1", userId: "101", defaultOrgId: "11" });
  expect(getStoredWorkshopTodoLayout()).toBe("single");

  localStorage.setItem("workshop-todo-layout:101", "invalid");
  expect(getStoredWorkshopTodoLayout()).toBe("single");
});

test("按登录用户隔离保存与读取单双栏偏好", () => {
  saveSession({ token: "t-1", userId: "101", defaultOrgId: "11" });
  saveWorkshopTodoLayout("split");
  expect(getStoredWorkshopTodoLayout()).toBe("split");
  expect(localStorage.getItem("workshop-todo-layout:101")).toBe("split");

  saveSession({ token: "t-2", userId: "202", defaultOrgId: "11" });
  expect(getStoredWorkshopTodoLayout()).toBe("single");

  saveWorkshopTodoLayout("split");
  saveWorkshopTodoLayout("single", "101");
  expect(getStoredWorkshopTodoLayout("101")).toBe("single");
  expect(getStoredWorkshopTodoLayout("202")).toBe("split");
});

test("本地存储抛错时仍可在当前内存中切换而不中断", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("QuotaExceededError");
  });
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("SecurityError");
  });

  saveWorkshopTodoLayout("split", "101");
  expect(getStoredWorkshopTodoLayout("101")).toBe("split");

  saveWorkshopTodoLayout("single", "101");
  expect(getStoredWorkshopTodoLayout("101")).toBe("single");
});
