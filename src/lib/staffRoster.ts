import type {
  StaffTemplateFormatFields,
  StaffTemplateGroupMode,
  StaffTemplateIncludeScope,
  StaffTemplateNameSource,
  StaffTemplateVO,
} from "@/types/staffTemplate";
import type { ItemTaskInstanceVO } from "@/types/workflowInstance";

export interface StaffRosterContext {
  instances: ItemTaskInstanceVO[];
  orgName?: string | null;
  projectTitle?: string | null;
  projectAlias?: string | null;
  itemTitle?: string | null;
  flowName?: string | null;
  completedAt?: string | null;
}

export interface StaffTemplatePreset {
  key: string;
  label: string;
  name: string;
  fields: StaffTemplateFormatFields;
}

export interface StaffTemplateVariableItem {
  token: string;
  label: string;
}

export const BUILTIN_DEFAULT_STAFF_TEMPLATE: StaffTemplateVO = {
  id: "__builtin_default__",
  name: "默认格式",
  description: null,
  groupMode: "BY_TASK_NAME",
  nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
  includeScope: "ALL_CLAIMED",
  headerTemplate: "",
  itemTemplate: "{{taskName}}：{{members}}",
  footerTemplate: "",
  memberSeparator: "、",
  itemSeparator: "\n\n",
  isDefault: true,
  priority: 0,
};

export const STAFF_GROUP_MODE_LABELS: Record<StaffTemplateGroupMode, string> = {
  BY_TASK_NAME: "按任务名分组",
  BY_STAGE: "按阶段分组",
  BY_MEMBER: "按成员分组",
};

export const STAFF_NAME_SOURCE_LABELS: Record<StaffTemplateNameSource, string> = {
  STAFF_NAME_FALLBACK_NICKNAME: "优先 Staff 署名",
  NICKNAME_ONLY: "仅系统昵称",
};

export const STAFF_INCLUDE_SCOPE_LABELS: Record<StaffTemplateIncludeScope, string> = {
  ALL_CLAIMED: "已接取及已完成",
  COMPLETED_ONLY: "仅已完成",
};

export const STAFF_GLOBAL_VARIABLES: readonly StaffTemplateVariableItem[] = [
  { token: "{{orgName}}", label: "组织名" },
  { token: "{{projectTitle}}", label: "企划标题" },
  { token: "{{projectAlias}}", label: "企划别名" },
  { token: "{{itemTitle}}", label: "项目标题" },
  { token: "{{flowName}}", label: "流程名称" },
  { token: "{{completedDate}}", label: "完成日期" },
];

export const STAFF_TASK_ITEM_VARIABLES: readonly StaffTemplateVariableItem[] = [
  { token: "{{taskName}}", label: "任务名" },
  { token: "{{members}}", label: "成员列表" },
  { token: "{{memberCount}}", label: "成员数" },
];

export const STAFF_MEMBER_ITEM_VARIABLES: readonly StaffTemplateVariableItem[] = [
  { token: "{{memberName}}", label: "成员名" },
  { token: "{{tasks}}", label: "任务列表" },
  { token: "{{taskCount}}", label: "任务数" },
];

export const STAFF_TEMPLATE_PRESETS: readonly StaffTemplatePreset[] = [
  {
    key: "standard",
    label: "标准分组",
    name: "标准分组",
    fields: {
      groupMode: "BY_TASK_NAME",
      nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
      includeScope: "ALL_CLAIMED",
      headerTemplate: "",
      itemTemplate: "{{taskName}}：{{members}}",
      footerTemplate: "",
      memberSeparator: "、",
      itemSeparator: "\n\n",
    },
  },
  {
    key: "bilibili",
    label: "B站简介",
    name: "B站简介",
    fields: {
      groupMode: "BY_TASK_NAME",
      nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
      includeScope: "ALL_CLAIMED",
      headerTemplate: "【{{projectTitle}}】{{itemTitle}}\n制作：{{orgName}}",
      itemTemplate: "{{taskName}}：{{members}}",
      footerTemplate: "完成日期：{{completedDate}}",
      memberSeparator: " / ",
      itemSeparator: "\n",
    },
  },
  {
    key: "credits",
    label: "片尾字幕",
    name: "片尾字幕",
    fields: {
      groupMode: "BY_MEMBER",
      nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
      includeScope: "COMPLETED_ONLY",
      headerTemplate: "— STAFF —",
      itemTemplate: "{{memberName}} · {{tasks}}",
      footerTemplate: "{{orgName}}",
      memberSeparator: " / ",
      itemSeparator: "\n",
    },
  },
];

export const STAFF_TEMPLATE_SAMPLE_CONTEXT: StaffRosterContext = {
  orgName: "白箱字幕组",
  projectTitle: "星海奇旅",
  projectAlias: "Star Voyage",
  itemTitle: "第 01 话",
  flowName: "常规汉化流程",
  completedAt: "2026-12-04 18:00:00",
  instances: [
    {
      id: "sample-1",
      revision: "1",
      name: "翻译",
      status: "COMPLETED",
      sort: 1,
      parallelSort: 1,
      assigneeId: "u1",
      assigneeNickname: "小K",
      assigneeStaffName: "K君",
      createdAt: "2026-12-01 10:00:00",
    },
    {
      id: "sample-2",
      revision: "1",
      name: "翻译",
      status: "COMPLETED",
      sort: 1,
      parallelSort: 2,
      assigneeId: "u2",
      assigneeNickname: "阿岚",
      assigneeStaffName: null,
      createdAt: "2026-12-01 10:05:00",
    },
    {
      id: "sample-3",
      revision: "1",
      name: "校对",
      status: "COMPLETED",
      sort: 2,
      parallelSort: 1,
      assigneeId: "u1",
      assigneeNickname: "小K",
      assigneeStaffName: "K君",
      createdAt: "2026-12-02 10:00:00",
    },
    {
      id: "sample-4",
      revision: "1",
      name: "嵌字",
      status: "CLAIMED",
      sort: 3,
      parallelSort: 1,
      assigneeId: "u3",
      assigneeNickname: "林夏",
      assigneeStaffName: "夏目",
      createdAt: "2026-12-03 10:00:00",
    },
  ],
};

function compareInstances(left: ItemTaskInstanceVO, right: ItemTaskInstanceVO): number {
  if (left.sort !== right.sort) return left.sort - right.sort;
  return left.parallelSort - right.parallelSort;
}

function dedupeOrdered(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function unescapeSeparator(value: string | null | undefined, fallback: string): string {
  if (value === null || value === undefined) return fallback;
  return value
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t");
}

function formatCompletedDate(completedAt: string | null | undefined): string {
  const raw = completedAt?.trim();
  if (!raw) return "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (match) return match[1];
  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return "";
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolveMemberDisplayName(
  instance: ItemTaskInstanceVO,
  nameSource: StaffTemplateNameSource,
): string {
  if (nameSource === "STAFF_NAME_FALLBACK_NICKNAME") {
    return instance.assigneeStaffName?.trim() || instance.assigneeNickname?.trim() || "";
  }
  return instance.assigneeNickname?.trim() || "";
}

function matchesIncludeScope(
  instance: ItemTaskInstanceVO,
  includeScope: StaffTemplateIncludeScope,
): boolean {
  if (includeScope === "COMPLETED_ONLY") {
    return instance.status === "COMPLETED";
  }
  return instance.status === "CLAIMED" || instance.status === "COMPLETED";
}

function interpolateTemplate(
  template: string | null | undefined,
  variables: Record<string, string>,
): string {
  if (!template) return "";
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return key in variables ? variables[key] : "";
  });
}

export function hasRosterParticipants(instances: ItemTaskInstanceVO[]): boolean {
  return instances.some(
    (instance) =>
      (instance.status === "CLAIMED" || instance.status === "COMPLETED") &&
      Boolean(instance.assigneeStaffName?.trim() || instance.assigneeNickname?.trim()),
  );
}

/**
 * 按模板配置和项目上下文渲染参与名单（Staff 名单）。
 * 无有效参与人时返回空字符串。
 */
export function renderStaffRoster(
  template: StaffTemplateFormatFields,
  context: StaffRosterContext,
): string {
  const memberSeparator = unescapeSeparator(template.memberSeparator, "、");
  const itemSeparator = unescapeSeparator(template.itemSeparator, "\n");
  const globalVars: Record<string, string> = {
    orgName: context.orgName?.trim() ?? "",
    projectTitle: context.projectTitle?.trim() ?? "",
    projectAlias: context.projectAlias?.trim() ?? "",
    itemTitle: context.itemTitle?.trim() ?? "",
    flowName: context.flowName?.trim() ?? "",
    completedDate: formatCompletedDate(context.completedAt),
  };

  const entries: Array<{ instance: ItemTaskInstanceVO; memberName: string }> = [];
  for (const instance of [...context.instances].sort(compareInstances)) {
    if (!matchesIncludeScope(instance, template.includeScope)) continue;
    const memberName = resolveMemberDisplayName(instance, template.nameSource);
    if (!memberName) continue;
    entries.push({ instance, memberName });
  }

  if (entries.length === 0) return "";

  const renderedItems: string[] = [];

  if (template.groupMode === "BY_TASK_NAME") {
    const groups = new Map<string, string[]>();
    for (const { instance, memberName } of entries) {
      const list = groups.get(instance.name);
      if (list) list.push(memberName);
      else groups.set(instance.name, [memberName]);
    }
    for (const [taskName, rawMembers] of groups.entries()) {
      const members = dedupeOrdered(rawMembers);
      const rendered = interpolateTemplate(template.itemTemplate, {
        ...globalVars,
        taskName,
        members: members.join(memberSeparator),
        memberCount: String(members.length),
        memberName: "",
        tasks: "",
        taskCount: "0",
      }).trim();
      if (rendered) renderedItems.push(rendered);
    }
  } else if (template.groupMode === "BY_STAGE") {
    const groups = new Map<number, { taskNames: string[]; members: string[] }>();
    for (const { instance, memberName } of entries) {
      const group = groups.get(instance.sort);
      if (group) {
        group.taskNames.push(instance.name);
        group.members.push(memberName);
      } else {
        groups.set(instance.sort, { taskNames: [instance.name], members: [memberName] });
      }
    }
    for (const group of groups.values()) {
      const taskNames = dedupeOrdered(group.taskNames);
      const members = dedupeOrdered(group.members);
      const rendered = interpolateTemplate(template.itemTemplate, {
        ...globalVars,
        taskName: taskNames.join("、"),
        members: members.join(memberSeparator),
        memberCount: String(members.length),
        memberName: "",
        tasks: "",
        taskCount: "0",
      }).trim();
      if (rendered) renderedItems.push(rendered);
    }
  } else {
    const groups = new Map<string, string[]>();
    for (const { instance, memberName } of entries) {
      const list = groups.get(memberName);
      if (list) list.push(instance.name);
      else groups.set(memberName, [instance.name]);
    }
    for (const [memberName, rawTasks] of groups.entries()) {
      const tasks = dedupeOrdered(rawTasks);
      const rendered = interpolateTemplate(template.itemTemplate, {
        ...globalVars,
        taskName: "",
        members: "",
        memberCount: "0",
        memberName,
        tasks: tasks.join(memberSeparator),
        taskCount: String(tasks.length),
      }).trim();
      if (rendered) renderedItems.push(rendered);
    }
  }

  if (renderedItems.length === 0) return "";

  const header = interpolateTemplate(template.headerTemplate, globalVars).trim();
  const body = renderedItems.join(itemSeparator).trim();
  const footer = interpolateTemplate(template.footerTemplate, globalVars).trim();

  return [header, body, footer].filter(Boolean).join("\n");
}
