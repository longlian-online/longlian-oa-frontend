import type { UploadBizType } from "@/types/file";
import type { AppTheme } from "./theme";
import { getSessionSnapshot, subscribeSession } from "./session";

export type AttachmentPreviewSource =
  | "project_attachment"
  | "workflow_task"
  | "file_upload"
  | "org_files"
  | "workshop_submission";

export type FileSizeBucket = "<1MB" | "1-10MB" | "10-50MB" | ">50MB" | "unknown";

export type StageCountBucket = "1-2" | "3-5" | "6+";

export type BatchCountBucket = "1-10" | "11-50" | "50+";

export type AttachmentPreviewOrigin = "remote" | "local";

export type PreviewFailStage = "precheck" | "load" | "render";

export type PreviewFailReason =
  | "unsupported"
  | "archive_too_large"
  | "resolve_url_failed"
  | "network_error"
  | "http_error"
  | "render_error"
  | "unknown";

export type AuthLoginMethod = "password" | "email_code";

export type AuthLoginResult = "success" | "captcha_fail" | "auth_fail";

export type AuthRegisterMode = "create_org" | "join_org";

export type EmailNotificationLandResult =
  | "success"
  | "need_login"
  | "invalid_link"
  | "switch_failed";

export type FileUploadMode = "single" | "multipart";

export type FileUploadFailStage = "validate" | "init" | "upload" | "complete";

export type AttachmentPreviewActionType =
  | "dock_right"
  | "maximize"
  | "open_archive_entry"
  | "switch_encoding"
  | "fallback_download";

export type OrgFilesBatchDownloadFailReason =
  | "no_directory"
  | "permission_denied"
  | "empty"
  | "partial_fail"
  | "error";

export type WorkshopBlockerAnalyticsType =
  | "unclaimed"
  | "claimed_stale"
  | "ready_to_complete"
  | "mixed";

export interface AnalyticsTenantContext {
  org_id: string;
  role: string;
}

export interface AttachmentPreviewBasePayload {
  source: AttachmentPreviewSource;
  file_ext: string;
  size_bucket: FileSizeBucket;
  origin: AttachmentPreviewOrigin;
}

export interface AttachmentPreviewFailPayload extends AttachmentPreviewBasePayload {
  stage: PreviewFailStage;
  reason: PreviewFailReason;
}

/**
 * 所有允许上报的用户端事件字典（唯一真相源）。
 * 新增埋点时先在此声明事件名与低基数属性，公共租户字段（org_id / role）由封装层自动附加。
 */
export interface AnalyticsEventMap {
  attachment_preview_click: AttachmentPreviewBasePayload;
  attachment_preview_fail: AttachmentPreviewFailPayload;
  attachment_preview_action: {
    action: AttachmentPreviewActionType;
    file_ext: string;
  };
  attachment_download: {
    source: AttachmentPreviewSource;
    file_ext: string;
    size_bucket: FileSizeBucket;
  };
  file_upload_complete: {
    biz_type: UploadBizType;
    mode: FileUploadMode;
    file_ext: string;
    size_bucket: FileSizeBucket;
    webp_converted: boolean;
    retried: boolean;
  };
  file_upload_fail: {
    biz_type: UploadBizType;
    mode: FileUploadMode | "unknown";
    file_ext: string;
    size_bucket: FileSizeBucket;
    stage: FileUploadFailStage;
  };
  org_files_batch_download: {
    status: "start" | "complete" | "fail";
    view_mode: "item" | "task";
    count_bucket: BatchCountBucket | "unknown";
    fail_reason?: OrgFilesBatchDownloadFailReason;
  };
  org_files_remote_delete: {
    count_bucket: BatchCountBucket;
  };
  auth_login: {
    method: AuthLoginMethod;
    result: AuthLoginResult;
  };
  auth_register: {
    mode: AuthRegisterMode;
    result: "success" | "fail";
  };
  org_switch: {
    action: "switch" | "join_by_invite";
  };
  email_notification_land: {
    result: EmailNotificationLandResult;
    switched_org: boolean;
  };
  inbox_notification_action: {
    action: "open_item" | "mark_all_read";
  };
  task_claim: {
    source: "task_plaza" | "item_flow";
    stage_unlocked: boolean;
  };
  task_draft_save: {
    has_file: boolean;
    has_handover_note: boolean;
  };
  task_submit: {
    source: "workshop" | "item_flow";
    from_draft: boolean;
    has_file: boolean;
    has_handover_note: boolean;
  };
  task_abandon: {
    stage_unlocked: boolean;
  };
  task_reject: {
    actor: "next_assignee" | "manager";
  };
  task_manage_action: {
    action: "assign" | "proxy_submit" | "owner_cancel" | "reset";
  };
  planning_create: {
    has_cover: boolean;
    custom_thumb: boolean;
    has_tags: boolean;
  };
  planning_preset_save: {
    has_default_template: boolean;
    has_fixed_members: boolean;
  };
  project_item_create: {
    used_preset_template: boolean;
    has_preassigned: boolean;
    stage_count_bucket: StageCountBucket;
    has_parallel: boolean;
  };
  project_item_workflow_edit: {
    stage_count_bucket: StageCountBucket;
    has_parallel: boolean;
  };
  project_item_complete: {
    stage_count_bucket: StageCountBucket;
  };
  participant_roster_copy: {
    stage_count_bucket: StageCountBucket;
  };
  deletion_request_trigger: {
    target: "planning" | "item";
    mode: "direct_delete" | "request_review";
  };
  workshop_blocker_drilldown: {
    scope: "mine" | "org";
    blocker_type: WorkshopBlockerAnalyticsType;
    target: "planning" | "item" | "slot";
  };
  workshop_history_action: {
    action: "expand_versions" | "jump_to_task";
  };
  workflow_template_save: {
    scope: "org" | "personal";
    mode: "create" | "update";
    has_parallel: boolean;
    stage_count_bucket: StageCountBucket;
  };
  base_task_save: {
    mode: "create" | "update";
    has_file_field: boolean;
  };
  openapi_key_action: {
    action: "create" | "revoke";
  };
  org_webhook_action: {
    action: "create" | "update" | "delete" | "rotate_secret" | "test" | "replay_delivery";
  };
  site_nav_action: {
    action: "open_site" | "copy_url";
  };
  org_overview_action: {
    action: "change_range" | "filter_type" | "jump_stale_members";
  };
  org_admin_review: {
    action: "create_invite" | "approve_join" | "reject_join" | "approve_delete" | "reject_delete";
  };
  theme_change: {
    theme: AppTheme;
  };
  docs_search_select: {
    has_query: boolean;
  };
  product_release_action: {
    action: "ack" | "view_history";
  };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

type AnalyticsPayloadKey =
  | keyof AnalyticsTenantContext
  | { [K in AnalyticsEventName]: keyof AnalyticsEventMap[K] }[AnalyticsEventName];

type AnalyticsEnumValue<K extends AnalyticsPayloadKey> = {
  [E in AnalyticsEventName]: K extends keyof AnalyticsEventMap[E]
    ? Exclude<AnalyticsEventMap[E][K], undefined>
    : never;
}[AnalyticsEventName];

export const ANALYTICS_EVENT_LABELS: Readonly<Record<AnalyticsEventName, string>> = {
  attachment_preview_click: "在线预览附件",
  attachment_preview_fail: "附件预览失败",
  attachment_preview_action: "附件预览器操作",
  attachment_download: "下载附件",
  file_upload_complete: "文件上传成功",
  file_upload_fail: "文件上传失败",
  org_files_batch_download: "批量下载组织文件",
  org_files_remote_delete: "弃置远程提交文件",
  auth_login: "登录",
  auth_register: "注册",
  org_switch: "切换或加入组织",
  email_notification_land: "邮件通知回流",
  inbox_notification_action: "操作站内通知",
  task_claim: "接取任务",
  task_draft_save: "暂存任务草稿",
  task_submit: "提交任务",
  task_abandon: "放弃任务",
  task_reject: "打回任务",
  task_manage_action: "任务管理操作",
  planning_create: "新建企划",
  planning_preset_save: "保存企划默认分工",
  project_item_create: "新建项目",
  project_item_workflow_edit: "编辑项目工作流",
  project_item_complete: "标记项目完成",
  participant_roster_copy: "复制参与名单",
  deletion_request_trigger: "删除企划或项目",
  workshop_blocker_drilldown: "阻塞追踪穿透",
  workshop_history_action: "查看历史任务",
  workflow_template_save: "保存工作流模板",
  base_task_save: "保存原子任务",
  openapi_key_action: "管理 OpenAPI 密钥",
  org_webhook_action: "管理 Webhook",
  site_nav_action: "使用站点导航",
  org_overview_action: "查看协作概况",
  org_admin_review: "组织管理审批",
  theme_change: "切换界面主题",
  docs_search_select: "搜索帮助文档",
  product_release_action: "查看版本更新",
};

export const ANALYTICS_PROPERTY_LABELS: Readonly<Record<AnalyticsPayloadKey, string>> = {
  org_id: "组织ID",
  role: "角色",
  source: "来源",
  file_ext: "文件格式",
  size_bucket: "文件大小",
  origin: "文件来源",
  stage: "阶段",
  reason: "原因",
  action: "操作",
  biz_type: "业务类型",
  mode: "模式",
  webp_converted: "已转WebP",
  retried: "经过重试",
  status: "状态",
  view_mode: "视图模式",
  count_bucket: "数量区间",
  fail_reason: "失败原因",
  method: "方式",
  result: "结果",
  switched_org: "自动切组",
  stage_unlocked: "阶段已解锁",
  has_file: "包含附件",
  has_handover_note: "包含交接备注",
  from_draft: "来自暂存",
  actor: "操作身份",
  has_cover: "包含封面",
  custom_thumb: "自定义缩略图",
  has_tags: "包含标签",
  has_default_template: "包含默认模板",
  has_fixed_members: "包含固定分工",
  used_preset_template: "使用默认模板",
  has_preassigned: "包含预设指派",
  stage_count_bucket: "阶段数区间",
  has_parallel: "包含并行组",
  target: "目标",
  scope: "范围",
  blocker_type: "阻塞类型",
  has_file_field: "包含文件字段",
  theme: "主题",
  has_query: "输入关键词",
};

const ROLE_VALUE_LABELS: Readonly<Record<string, string>> = {
  ORG_OWNER: "组织所有者",
  OWNER: "组织所有者",
  ORG_ADMIN: "组织管理员",
  ADMIN: "组织管理员",
  ORG_USER: "组织成员",
  MEMBER: "组织成员",
  UNKNOWN: "未知",
};

const ENUM_VALUE_LABELS: {
  readonly source: Readonly<Record<AnalyticsEnumValue<"source">, string>>;
  readonly origin: Readonly<Record<AnalyticsEnumValue<"origin">, string>>;
  readonly stage: Readonly<Record<AnalyticsEnumValue<"stage">, string>>;
  readonly reason: Readonly<Record<AnalyticsEnumValue<"reason">, string>>;
  readonly action: Readonly<Record<AnalyticsEnumValue<"action">, string>>;
  readonly biz_type: Readonly<Record<AnalyticsEnumValue<"biz_type">, string>>;
  readonly mode: Readonly<Record<AnalyticsEnumValue<"mode">, string>>;
  readonly status: Readonly<Record<AnalyticsEnumValue<"status">, string>>;
  readonly view_mode: Readonly<Record<AnalyticsEnumValue<"view_mode">, string>>;
  readonly fail_reason: Readonly<Record<AnalyticsEnumValue<"fail_reason">, string>>;
  readonly method: Readonly<Record<AnalyticsEnumValue<"method">, string>>;
  readonly result: Readonly<Record<AnalyticsEnumValue<"result">, string>>;
  readonly actor: Readonly<Record<AnalyticsEnumValue<"actor">, string>>;
  readonly target: Readonly<Record<AnalyticsEnumValue<"target">, string>>;
  readonly scope: Readonly<Record<AnalyticsEnumValue<"scope">, string>>;
  readonly blocker_type: Readonly<Record<AnalyticsEnumValue<"blocker_type">, string>>;
  readonly theme: Readonly<Record<AnalyticsEnumValue<"theme">, string>>;
} = {
  source: {
    project_attachment: "企划附件",
    workflow_task: "项目任务",
    file_upload: "文件上传",
    org_files: "组织文件库",
    workshop_submission: "历史提交",
    task_plaza: "任务大厅",
    item_flow: "项目任务流",
    workshop: "工坊",
  },
  origin: {
    remote: "远程文件",
    local: "本地文件",
  },
  stage: {
    precheck: "预检",
    load: "加载",
    render: "渲染",
    validate: "校验",
    init: "初始化",
    upload: "传输",
    complete: "合并完成",
  },
  reason: {
    unsupported: "格式不支持",
    archive_too_large: "压缩包过大",
    resolve_url_failed: "获取地址失败",
    network_error: "网络错误",
    http_error: "接口异常",
    render_error: "渲染失败",
    unknown: "未知",
  },
  action: {
    dock_right: "右侧停靠",
    maximize: "最大化",
    open_archive_entry: "打开压缩包内文件",
    switch_encoding: "切换文本编码",
    fallback_download: "降级下载",
    switch: "切换组织",
    join_by_invite: "邀请码加入",
    open_item: "打开单条通知",
    mark_all_read: "全部已读",
    assign: "指派任务",
    proxy_submit: "代为提交",
    owner_cancel: "取消接取",
    reset: "重置任务",
    expand_versions: "展开历史版本",
    jump_to_task: "跳转原任务",
    create: "创建",
    revoke: "吊销",
    update: "更新",
    delete: "删除",
    rotate_secret: "轮换密钥",
    test: "测试连通性",
    replay_delivery: "重放投递",
    open_site: "打开站点",
    copy_url: "复制地址",
    change_range: "切换时间范围",
    filter_type: "筛选企划类型",
    jump_stale_members: "跳转滞留成员",
    create_invite: "生成邀请码",
    approve_join: "通过入组申请",
    reject_join: "拒绝入组申请",
    approve_delete: "通过删除申请",
    reject_delete: "拒绝删除申请",
    ack: "确认已知晓",
    view_history: "查看以往更新",
  },
  biz_type: {
    avatar: "头像",
    cover: "企划封面",
    thumbnail: "企划缩略图",
    site_icon: "站点图标",
    task_submit: "任务提交",
    project_attachment: "企划附件",
  },
  mode: {
    single: "单文件直传",
    multipart: "分片上传",
    unknown: "未知",
    create_org: "创建组织",
    join_org: "加入组织",
    direct_delete: "直接删除",
    request_review: "提交删除审核",
    create: "新建",
    update: "更新",
  },
  status: {
    start: "开始",
    complete: "完成",
    fail: "失败",
  },
  view_mode: {
    item: "按项目",
    task: "按任务",
  },
  fail_reason: {
    no_directory: "未配置目录",
    permission_denied: "无写入权限",
    empty: "无可下载文件",
    partial_fail: "部分失败",
    error: "其他异常",
  },
  method: {
    password: "密码登录",
    email_code: "邮箱验证码",
  },
  result: {
    success: "成功",
    fail: "失败",
    captcha_fail: "验证码失败",
    auth_fail: "认证失败",
    need_login: "需先登录",
    invalid_link: "链接无效",
    switch_failed: "切组失败",
  },
  actor: {
    next_assignee: "下一阶段执行人",
    manager: "管理者",
  },
  target: {
    planning: "企划",
    item: "项目",
    slot: "阻塞槽位",
  },
  scope: {
    mine: "与我相关",
    org: "组织",
    personal: "个人",
  },
  blocker_type: {
    unclaimed: "无人接取",
    claimed_stale: "认领滞留",
    ready_to_complete: "待标记完成",
    mixed: "混合阻塞",
  },
  theme: {
    light: "浅色",
    dark: "深色",
    pink: "粉色",
  },
};

type EnumValueLabelKey = keyof typeof ENUM_VALUE_LABELS;

function isEnumValueLabelKey(key: string): key is EnumValueLabelKey {
  return Object.hasOwn(ENUM_VALUE_LABELS, key);
}

function isAnalyticsPayloadKey(key: string): key is AnalyticsPayloadKey {
  return Object.hasOwn(ANALYTICS_PROPERTY_LABELS, key);
}

function formatAnalyticsPropertyValue(
  key: string,
  value: string | number | boolean,
): string | number | boolean {
  if (typeof value === "boolean") {
    return value ? "是" : "否";
  }
  if (typeof value !== "string") {
    return value;
  }
  if (key === "org_id") {
    return value === "none" ? "无组织" : value;
  }
  if (key === "role") {
    return ROLE_VALUE_LABELS[value.trim().toUpperCase()] ?? value;
  }
  if (key === "file_ext") {
    return value === "none" ? "无扩展名" : value;
  }
  if (key === "size_bucket" || key === "count_bucket") {
    return value === "unknown" ? "未知" : value;
  }
  if (isEnumValueLabelKey(key)) {
    const dictionary: Readonly<Record<string, string>> = ENUM_VALUE_LABELS[key];
    return dictionary[value] ?? value;
  }
  return value;
}

export function formatAnalyticsEventName(event: AnalyticsEventName): string {
  return ANALYTICS_EVENT_LABELS[event];
}

export function formatAnalyticsEventData(record: Record<string, unknown>): UmamiEventData {
  const formatted: UmamiEventData = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      const label = isAnalyticsPayloadKey(key) ? ANALYTICS_PROPERTY_LABELS[key] : key;
      formatted[label] = formatAnalyticsPropertyValue(key, value);
    }
  }
  return formatted;
}

type UmamiEventData = Record<string, string | number | boolean>;

interface UmamiTracker {
  track?: (event: string, data?: UmamiEventData) => void;
  identify?: (data: UmamiEventData) => void;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const ONE_MB = 1024 * 1024;
const TEN_MB = 10 * ONE_MB;
const FIFTY_MB = 50 * ONE_MB;
const MAX_EXTENSION_LENGTH = 16;

export function normalizeFileExtension(fileName: string): string {
  const path = fileName.split(/[?#]/)[0] ?? fileName;
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "none";
  const ext = base
    .slice(dot + 1)
    .trim()
    .toLowerCase();
  if (ext === "") return "none";
  return ext.slice(0, MAX_EXTENSION_LENGTH);
}

export function formatFileSizeBucket(fileSize: number | undefined): FileSizeBucket {
  if (typeof fileSize !== "number" || !Number.isFinite(fileSize) || fileSize < 0) {
    return "unknown";
  }
  if (fileSize < ONE_MB) return "<1MB";
  if (fileSize < TEN_MB) return "1-10MB";
  if (fileSize <= FIFTY_MB) return "10-50MB";
  return ">50MB";
}

export function formatStageCountBucket(stageCount: number): StageCountBucket {
  if (stageCount <= 2) return "1-2";
  if (stageCount <= 5) return "3-5";
  return "6+";
}

export function formatBatchCountBucket(count: number): BatchCountBucket {
  if (count <= 10) return "1-10";
  if (count <= 50) return "11-50";
  return "50+";
}

export function summarizeWorkflowStages(nodes: ReadonlyArray<{ sort: number }>): {
  stage_count_bucket: StageCountBucket;
  has_parallel: boolean;
} {
  const stageCounts = new Map<number, number>();
  for (const node of nodes) {
    stageCounts.set(node.sort, (stageCounts.get(node.sort) ?? 0) + 1);
  }
  let hasParallel = false;
  for (const count of stageCounts.values()) {
    if (count > 1) {
      hasParallel = true;
      break;
    }
  }
  return {
    stage_count_bucket: formatStageCountBucket(stageCounts.size),
    has_parallel: hasParallel,
  };
}

export function hasSubmittedFileValue(values: Record<string, unknown>): boolean {
  return Object.values(values).some(
    (val) =>
      typeof val === "object" &&
      val !== null &&
      "fileId" in val &&
      typeof (val as { fileId?: unknown }).fileId === "string" &&
      (val as { fileId: string }).fileId.trim() !== "",
  );
}

export function getAnalyticsTenantContext(): AnalyticsTenantContext {
  const snapshot = getSessionSnapshot();
  return {
    org_id: snapshot.orgId ?? "none",
    role: snapshot.role ?? "unknown",
  };
}

function isPlatformAdminOnlySession(): boolean {
  const snapshot = getSessionSnapshot();
  return !snapshot.token && Boolean(snapshot.adminToken);
}

function getUmamiTracker(): UmamiTracker | null {
  if (typeof window === "undefined") return null;
  return window.umami ?? null;
}

export function trackEvent<K extends keyof AnalyticsEventMap>(
  event: K,
  payload: AnalyticsEventMap[K],
): void {
  if (isPlatformAdminOnlySession()) return;
  const tracker = getUmamiTracker();
  if (!tracker?.track) return;
  const context = getAnalyticsTenantContext();
  const data = formatAnalyticsEventData({
    ...context,
    ...payload,
  });
  try {
    tracker.track(formatAnalyticsEventName(event), data);
  } catch {
    /* 埋点失败静默降级，不影响业务交互。 */
  }
}

let lastIdentifiedKey: string | null = null;

export function identifyAnalyticsSession(force = false): boolean {
  const snapshot = getSessionSnapshot();
  if (!snapshot.token) {
    lastIdentifiedKey = null;
    return false;
  }
  const tracker = getUmamiTracker();
  if (!tracker?.identify) return false;

  const context: AnalyticsTenantContext = {
    org_id: snapshot.orgId ?? "none",
    role: snapshot.role ?? "unknown",
  };
  const key = `${context.org_id}:${context.role}`;
  if (!force && lastIdentifiedKey === key) return false;

  try {
    tracker.identify(formatAnalyticsEventData({ ...context }));
    lastIdentifiedKey = key;
    return true;
  } catch {
    return false;
  }
}

export function resetAnalyticsSessionState(): void {
  lastIdentifiedKey = null;
}

export function startAnalyticsSessionSync(): () => void {
  identifyAnalyticsSession();
  const unsubscribe = subscribeSession(() => {
    identifyAnalyticsSession();
  });

  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return unsubscribe;
  }

  const onLoad = (): void => {
    identifyAnalyticsSession();
  };
  window.addEventListener("load", onLoad, { once: true });

  return (): void => {
    unsubscribe();
    window.removeEventListener("load", onLoad);
  };
}
