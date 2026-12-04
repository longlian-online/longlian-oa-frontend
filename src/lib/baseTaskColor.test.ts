import { expect, test } from "vite-plus/test";

import {
  BASE_TASK_COLORS,
  BASE_TASK_COLOR_BADGE_CLASSES,
  BASE_TASK_DEFAULT_BADGE_CLASS,
  getBaseTaskBadgeClass,
  normalizeBaseTaskColor,
  pickRandomBaseTaskColor,
} from "./baseTaskColor";

test("normalizeBaseTaskColor 只接受预定义主题色并忽略大小写和空白", () => {
  expect(normalizeBaseTaskColor(" Blue ")).toBe("blue");
  expect(normalizeBaseTaskColor("CYAN")).toBe("cyan");
  expect(normalizeBaseTaskColor("")).toBeUndefined();
  expect(normalizeBaseTaskColor(null)).toBeUndefined();
  expect(normalizeBaseTaskColor("magenta")).toBeUndefined();
});

test("getBaseTaskBadgeClass 无色或非法值回退为适配当前主题的默认样式", () => {
  expect(getBaseTaskBadgeClass("violet")).toBe(BASE_TASK_COLOR_BADGE_CLASSES.violet);
  expect(getBaseTaskBadgeClass(null)).toBe(BASE_TASK_DEFAULT_BADGE_CLASS);
  expect(getBaseTaskBadgeClass(undefined)).toBe(BASE_TASK_DEFAULT_BADGE_CLASS);
  expect(getBaseTaskBadgeClass("unknown")).toBe(BASE_TASK_DEFAULT_BADGE_CLASS);
});

test("pickRandomBaseTaskColor 避开当前颜色并始终返回预定义颜色", () => {
  for (const current of BASE_TASK_COLORS) {
    const picked = pickRandomBaseTaskColor(current, () => 0);
    expect(BASE_TASK_COLORS).toContain(picked);
    expect(picked).not.toBe(current);
  }
  expect(pickRandomBaseTaskColor(undefined, () => 0)).toBe(BASE_TASK_COLORS[0]);
});
