// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { Camera } from "lucide-react";
import { expect, test } from "vite-plus/test";

import ProjectItemNodeList from "./ProjectItemNodeList";
import type { ProjectItemNodeVO } from "@/types/projectItem";

function renderNodes(nodes: ProjectItemNodeVO[]): HTMLDivElement {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<ProjectItemNodeList nodes={nodes} />);
  return container;
}

test("后续阶段均为 IN_PROGRESS 时，只有最早未完成阶段标为当前", () => {
  const nodes = ["翻译", "校对", "嵌字", "审核"].map<ProjectItemNodeVO>((name, index) => ({
    name,
    sort: index + 1,
    parallelSort: 0,
    parallelCount: 1,
    state: "IN_PROGRESS",
  }));
  const view = renderNodes(nodes);
  expect([...view.querySelectorAll("li")].map((node) => node.getAttribute("aria-label"))).toEqual([
    "翻译：当前阶段",
    "校对：未完成",
    "嵌字：未完成",
    "审核：未完成",
  ]);
  expect(view.textContent).not.toContain("当前");
});

test("按阶段顺序定位当前并行组，不把后续同名节点当成当前", () => {
  const view = renderNodes([
    { name: "校对", sort: 3, parallelSort: 0, parallelCount: 1, state: "IN_PROGRESS" },
    { name: "校对", sort: 2, parallelSort: 1, parallelCount: 2, state: "IN_PROGRESS" },
    { name: "图源", sort: 1, parallelSort: 0, parallelCount: 1, state: "COMPLETED" },
    { name: "翻译", sort: 2, parallelSort: 0, parallelCount: 2, state: "IN_PROGRESS" },
  ]);
  expect([...view.querySelectorAll("li")].map((node) => node.getAttribute("aria-label"))).toEqual([
    "图源：已完成",
    "翻译：当前阶段",
    "校对：当前阶段",
    "校对：未完成",
  ]);
});

test.each(["COMPLETED", "LOCKED"] as const)("所有节点为 %s 时不产生虚假的当前阶段", (state) => {
  const view = renderNodes([
    { name: "翻译", sort: 1, parallelSort: 0, parallelCount: 1, state },
    { name: "校对", sort: 2, parallelSort: 0, parallelCount: 1, state },
  ]);
  expect(view.querySelector('[aria-label$="当前阶段"]')).toBeNull();
});

test("未完成节点优先使用接口返回的原子任务图标", () => {
  const expectedSvg = renderToStaticMarkup(
    <Camera className="size-3 shrink-0" aria-hidden="true" />,
  );
  const view = renderNodes([
    {
      name: "翻译",
      baseTaskIcon: "Camera",
      sort: 1,
      parallelSort: 0,
      parallelCount: 1,
      state: "IN_PROGRESS",
    },
  ]);
  expect(view.querySelector("li svg")?.outerHTML).toBe(expectedSvg);
});

test("按 taskStatus 区分当前与后续阶段的待接取和已接取样式及文案", () => {
  const view = renderNodes([
    {
      name: "图源",
      sort: 1,
      parallelSort: 0,
      parallelCount: 1,
      state: "COMPLETED",
      taskStatus: "COMPLETED",
    },
    {
      name: "翻译",
      sort: 2,
      parallelSort: 0,
      parallelCount: 2,
      state: "IN_PROGRESS",
      taskStatus: "CLAIMED",
    },
    {
      name: "翻译",
      sort: 2,
      parallelSort: 1,
      parallelCount: 2,
      state: "IN_PROGRESS",
      taskStatus: "PENDING",
    },
    {
      name: "校对",
      sort: 3,
      parallelSort: 0,
      parallelCount: 1,
      state: "IN_PROGRESS",
      taskStatus: "CLAIMED",
    },
    {
      name: "嵌字",
      sort: 4,
      parallelSort: 0,
      parallelCount: 1,
      state: "IN_PROGRESS",
      taskStatus: "PENDING",
    },
  ]);

  const items = [...view.querySelectorAll("li")];
  expect(items.map((item) => item.getAttribute("aria-label"))).toEqual([
    "图源：已完成",
    "翻译：当前阶段 · 已接取",
    "翻译：当前阶段 · 待接取",
    "校对：已接取",
    "嵌字：待接取",
  ]);
  expect(items.map((item) => item.getAttribute("title"))).toEqual([
    "图源：已完成",
    "翻译 · 1/2：当前阶段 · 已接取",
    "翻译 · 2/2：当前阶段 · 待接取",
    "校对：已接取",
    "嵌字：待接取",
  ]);

  const badges = items.map((item) => item.querySelector("span")?.className ?? "");
  // 当前阶段已接取：实心主色胶囊
  expect(badges[1]).toContain("bg-primary");
  expect(badges[1]).toContain("text-primary-foreground");
  expect(badges[1]).not.toContain("border-dashed");
  // 当前阶段待接取：中性虚线边框
  expect(badges[2]).toContain("border-dashed");
  expect(badges[2]).toContain("bg-card");
  // 后续阶段已接取：白底实线边框 + 深色文字
  expect(badges[3]).toContain("bg-card");
  expect(badges[3]).toContain("text-foreground");
  expect(badges[3]).toContain("border-foreground/20");
  expect(badges[3]).not.toContain("border-dashed");
  // 后续阶段待接取：弱虚线
  expect(badges[4]).toContain("border-dashed");
  expect(badges[4]).toContain("text-muted-foreground");
});
