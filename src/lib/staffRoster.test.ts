import { describe, expect, test } from "vite-plus/test";

import type { StaffTemplateFormatFields } from "@/types/staffTemplate";
import type { ItemTaskInstanceVO } from "@/types/workflowInstance";

import {
  BUILTIN_DEFAULT_STAFF_TEMPLATE,
  hasRosterParticipants,
  renderStaffRoster,
  unescapeSeparator,
} from "./staffRoster";

function instance(
  overrides: Partial<ItemTaskInstanceVO> & Pick<ItemTaskInstanceVO, "id">,
): ItemTaskInstanceVO {
  return {
    revision: "0",
    name: "翻译",
    status: "CLAIMED",
    sort: 1,
    parallelSort: 1,
    createdAt: "2026-12-04 10:00:00",
    ...overrides,
  };
}

function formatTemplate(
  overrides: Partial<StaffTemplateFormatFields> = {},
): StaffTemplateFormatFields {
  return {
    groupMode: "BY_TASK_NAME",
    nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
    includeScope: "ALL_CLAIMED",
    headerTemplate: "",
    itemTemplate: "{{taskName}}：{{members}}",
    footerTemplate: "",
    memberSeparator: "、",
    itemSeparator: "\n\n",
    ...overrides,
  };
}

describe("renderStaffRoster", () => {
  test("内置默认模板按任务名分组，保持顺序并去重", () => {
    const instances = [
      instance({ id: "3", name: "嵌字", sort: 3, assigneeNickname: "阿岚" }),
      instance({ id: "2", name: "翻译", sort: 1, parallelSort: 2, assigneeNickname: "小K" }),
      instance({ id: "1", name: "翻译", sort: 1, parallelSort: 1, assigneeNickname: "阿岚" }),
      instance({ id: "4", name: "翻译", sort: 1, parallelSort: 3, assigneeNickname: " 阿岚 " }),
    ];

    expect(renderStaffRoster(BUILTIN_DEFAULT_STAFF_TEMPLATE, { instances })).toBe(
      ["翻译：阿岚、小K", "嵌字：阿岚"].join("\n\n"),
    );
  });

  test("署名来源：STAFF_NAME_FALLBACK_NICKNAME 优先署名回退昵称，NICKNAME_ONLY 仅昵称", () => {
    const instances = [
      instance({
        id: "1",
        name: "翻译",
        parallelSort: 1,
        assigneeNickname: "小K",
        assigneeStaffName: "K君",
      }),
      instance({
        id: "2",
        name: "翻译",
        parallelSort: 2,
        assigneeNickname: "阿岚",
        assigneeStaffName: "   ",
      }),
      instance({
        id: "3",
        name: "翻译",
        parallelSort: 3,
        assigneeNickname: "林夏",
        assigneeStaffName: null,
      }),
    ];

    expect(
      renderStaffRoster(formatTemplate({ nameSource: "STAFF_NAME_FALLBACK_NICKNAME" }), {
        instances,
      }),
    ).toBe("翻译：K君、阿岚、林夏");

    expect(renderStaffRoster(formatTemplate({ nameSource: "NICKNAME_ONLY" }), { instances })).toBe(
      "翻译：小K、阿岚、林夏",
    );
  });

  test("统计范围：COMPLETED_ONLY 仅统计已完成任务，ALL_CLAIMED 排除未接取", () => {
    const instances = [
      instance({ id: "1", name: "图源", sort: 1, status: "PENDING", assigneeNickname: "幽灵" }),
      instance({ id: "2", name: "翻译", sort: 2, status: "COMPLETED", assigneeNickname: "小K" }),
      instance({ id: "3", name: "嵌字", sort: 3, status: "CLAIMED", assigneeNickname: "阿岚" }),
    ];

    expect(renderStaffRoster(formatTemplate({ includeScope: "ALL_CLAIMED" }), { instances })).toBe(
      ["翻译：小K", "嵌字：阿岚"].join("\n\n"),
    );

    expect(
      renderStaffRoster(formatTemplate({ includeScope: "COMPLETED_ONLY" }), { instances }),
    ).toBe("翻译：小K");
  });

  test("按阶段分组（BY_STAGE）合并同阶段并行任务与成员并去重", () => {
    const instances = [
      instance({ id: "1", name: "翻译", sort: 1, parallelSort: 1, assigneeNickname: "小K" }),
      instance({ id: "2", name: "听译", sort: 1, parallelSort: 2, assigneeNickname: "阿岚" }),
      instance({ id: "3", name: "翻译", sort: 1, parallelSort: 3, assigneeNickname: "小K" }),
      instance({ id: "4", name: "嵌字", sort: 2, parallelSort: 1, assigneeNickname: "林夏" }),
    ];

    expect(
      renderStaffRoster(
        formatTemplate({
          groupMode: "BY_STAGE",
          itemTemplate: "{{taskName}}({{memberCount}})：{{members}}",
          itemSeparator: "\n",
        }),
        { instances },
      ),
    ).toBe(["翻译、听译(2)：小K、阿岚", "嵌字(1)：林夏"].join("\n"));
  });

  test("按成员分组（BY_MEMBER）聚合任务名并去重，支持 memberName/tasks/taskCount", () => {
    const instances = [
      instance({
        id: "1",
        name: "翻译",
        sort: 1,
        assigneeStaffName: "K君",
        assigneeNickname: "小K",
      }),
      instance({
        id: "2",
        name: "校对",
        sort: 2,
        assigneeStaffName: "K君",
        assigneeNickname: "小K",
      }),
      instance({
        id: "3",
        name: "翻译",
        sort: 3,
        assigneeStaffName: "K君",
        assigneeNickname: "小K",
      }),
      instance({ id: "4", name: "嵌字", sort: 4, assigneeNickname: "阿岚" }),
    ];

    expect(
      renderStaffRoster(
        formatTemplate({
          groupMode: "BY_MEMBER",
          itemTemplate: "{{memberName}}（{{taskCount}}项）：{{tasks}}",
          memberSeparator: " / ",
          itemSeparator: "\n",
        }),
        { instances },
      ),
    ).toBe(["K君（2项）：翻译 / 校对", "阿岚（1项）：嵌字"].join("\n"));
  });

  test("替换全部全局变量并支持转义换行与空段自动折叠", () => {
    const instances = [
      instance({
        id: "1",
        name: "翻译",
        sort: 1,
        assigneeStaffName: "K君",
        assigneeNickname: "小K",
      }),
      instance({ id: "2", name: "校对", sort: 2, assigneeNickname: "阿岚" }),
    ];

    expect(
      renderStaffRoster(
        formatTemplate({
          headerTemplate: "【{{projectTitle}} / {{projectAlias}}】{{itemTitle}}（{{flowName}}）",
          itemTemplate: "{{taskName}}：{{members}}",
          footerTemplate: "{{orgName}} · {{completedDate}}",
          memberSeparator: " / ",
          itemSeparator: "\\n\\n",
        }),
        {
          instances,
          orgName: "白箱字幕组",
          projectTitle: "星海奇旅",
          projectAlias: "Star Voyage",
          itemTitle: "第01话",
          flowName: "常规流程",
          completedAt: "2026-12-04 19:30:00",
        },
      ),
    ).toBe(
      [
        "【星海奇旅 / Star Voyage】第01话（常规流程）",
        "翻译：K君\n\n校对：阿岚",
        "白箱字幕组 · 2026-12-04",
      ].join("\n"),
    );
  });

  test("无有效参与人时即使存在头尾模板也返回空字符串", () => {
    expect(
      renderStaffRoster(
        formatTemplate({
          headerTemplate: "【Staff】",
          footerTemplate: "感谢观看",
          includeScope: "COMPLETED_ONLY",
        }),
        {
          instances: [instance({ id: "1", status: "CLAIMED", assigneeNickname: "小K" })],
        },
      ),
    ).toBe("");
  });

  test("unescapeSeparator 支持转义换行与实际换行", () => {
    expect(unescapeSeparator("\\n\\n", "\n")).toBe("\n\n");
    expect(unescapeSeparator("\n\n", "\n")).toBe("\n\n");
    expect(unescapeSeparator("\\t", "、")).toBe("\t");
    expect(unescapeSeparator(null, "、")).toBe("、");
  });

  test("hasRosterParticipants 准确判断是否存在有效参与人", () => {
    expect(hasRosterParticipants([])).toBe(false);
    expect(
      hasRosterParticipants([instance({ id: "1", status: "PENDING", assigneeNickname: "小K" })]),
    ).toBe(false);
    expect(
      hasRosterParticipants([
        instance({ id: "1", status: "CLAIMED", assigneeNickname: "  ", assigneeStaffName: "K君" }),
      ]),
    ).toBe(true);
  });
});
