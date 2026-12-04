import { BUILTIN_DEFAULT_STAFF_TEMPLATE, renderStaffRoster } from "@/lib/staffRoster";
import type { ItemTaskInstanceVO } from "@/types/workflowInstance";

/**
 * 按任务聚合当前项目的参与人，生成可直接粘贴的参与名单。
 * 兼容旧入口，底层委托给通用渲染纯函数与内置默认模板。
 */
export function buildParticipantRoster(instances: ItemTaskInstanceVO[]): string {
  return renderStaffRoster(BUILTIN_DEFAULT_STAFF_TEMPLATE, { instances });
}
