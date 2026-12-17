# 「白箱」Umami 埋点体系与事件字典规范

本文档定义白箱业务前端（`longlian-oa-frontend`）的 Umami 统计架构、构建期脚本注入配置、多租户会话标识策略、隐私与低基数脱敏红线、全量自定义事件字典（38 项）以及核心业务漏斗分析口径。

所有新增与变更的埋点均须以 [src/lib/analytics.ts](../src/lib/analytics.ts) 中的 `AnalyticsEventMap` 与本文档为唯一真相源保持同步。

---

## 一、总体架构与跨端全景

白箱的数据统计按访问人群与技术边界拆分为**三个相互配合且数据隔离的采集面**：

1. **业务前端（`longlian-oa-frontend`，本仓库）**：面向已入驻社团组员与组织管理者，覆盖页面浏览（SPA 自动路由 PV）、多租户身份上下文同步（`umami.identify`）以及 38 项低基数业务动作埋点（`trackEvent`）。
2. **后端通知邮件开信像素（`longlian-oa-backend`）**：服务端通过配置项 `longlian.inbox-notification-pixel-url` 在站内协作通知邮件与入组申请通过邮件尾部嵌入 `1×1` Umami Pixel，统计邮件打开量，并与本仓库 `/go` 落地事件 `email_notification_land` 组成完整的「发信 → 开信 → 点击回流落地」转化漏斗。
3. **独立产品官网（`shirohako-site`）**：使用独立的 Umami Website ID 采集公网访客浏览、互动接力体验板试玩及「复制 QQ 号 / 联系接入 / GitHub」获客转化，避免公网匿名流量稀释业务端协作留存指标。

```mermaid
flowchart LR
  subgraph Site["独立官网 (shirohako-site)"]
    S1["构建期注入 script.js"] --> S2["官网独立 Website ID"]
    S3["trackSiteEvent (4 项获客/试玩事件)"] --> S2
  end

  subgraph Backend["后端邮件服务 (longlian-oa-backend)"]
    B1["协作通知 / 入组通过邮件"] --> B2["1x1 Umami Pixel (开信统计)"]
    B1 -->|点击邮件内 /go 链接| F4
  end

  subgraph Frontend["业务前端 (longlian-oa-frontend)"]
    F1["Vite 构建期注入 script.js\n(data-exclude-search=true)"] --> U["Umami 服务\n(umami.longlian.online)"]
    F2["startAnalyticsSessionSync()\numami.identify({ 组织ID, 角色 })"] --> U
    F3["trackEvent(AnalyticsEventMap)\n中文出口转译 + 组织ID / 角色 + 管理员豁免"] --> U
    F4["/go 外部回流页\n邮件通知回流 (email_notification_land)"] --> F3
  end

  S2 --> U
  B2 --> U
```

---

## 二、构建注入与环境隔离配置

统计脚本不在 [index.html](../index.html) 中硬编码，而是由 [vite.config.ts](../vite.config.ts) 中的 `umamiAnalytics()` 插件调用 [src/lib/umami.ts](../src/lib/umami.ts) 在构建期按环境变量动态注入至 `</head>` 前。

### 2.1 构建环境变量

| 环境变量                | 是否必填 | 校验规则                                                                  | 行为说明                                                                       |
| :---------------------- | :------: | :------------------------------------------------------------------------ | :----------------------------------------------------------------------------- |
| `VITE_UMAMI_WEBSITE_ID` |    否    | 标准 UUID 正则（`8-4-4-4-12` 十六进制），不合法时直接中断构建防注入       | 为空或未配置时**不注入** `<script>` 标签，业务运行期 `trackEvent` 自动静默空转 |
| `VITE_UMAMI_DOMAINS`    |    否    | 逗号分隔的合法域名白名单，自动转小写并去重空白；含引号/脚本字符时中断构建 | 配置后生成 `data-domains="..."`，限制仅在指定正式/测试域名下触发上报           |

### 2.2 注入标签形态与查询参数脱敏

注入后的标准脚本标签如下：

```html
<script
  defer
  src="https://umami.longlian.online/script.js"
  data-website-id="<UUID>"
  data-exclude-search="true"
  data-domains="oa.longlian.online"
></script>
```

- **`data-exclude-search="true"`（强制开启）**：自动剥离所有 Pageview URL 中的 `?search` 查询字符串。
  - **隐私保护**：防止 `/go?orgId=...&notificationId=...` 邮件跳转参数以及任务大厅、阻塞追踪、文件库等列表页的 `?keyword=...` 搜索词被原样写入统计库。
  - **报表聚合**：确保带筛选/分页参数的同一路由在 Umami Pages 报表中聚合为同一页面路径。
- **分环境隔离**：
  - **本地开发**：默认不配置 `VITE_UMAMI_WEBSITE_ID`，零网络请求。
  - **测试服（SIT）**：在 EdgeOne Pages 构建环境变量中配置测试服专用站点 ID。
  - **正式服（Prod）**：在 GitHub Actions 仓库级 Variable 中配置正式服专用 `VITE_UMAMI_WEBSITE_ID`（见 [.github/workflows/publish-frontend.yml](../.github/workflows/publish-frontend.yml)），严禁与测试服混用。

---

## 三、多租户会话标识与隐私脱敏红线

### 3.1 多租户上下文自动附加

白箱是面向多汉化组的多租户系统，所有自定义埋点统一经由 [src/lib/analytics.ts](../src/lib/analytics.ts) 处理多租户上下文：

1. **会话级标识同步（`startAnalyticsSessionSync`）**：
   - 在 [src/main.tsx](../src/main.tsx) 启动时挂载，订阅 `session.ts` 状态变更及 `window.load` 事件。
   - 当用户已登录（存在 `token`）且 `{ org_id, role }` 组合发生变化（首次登录、切换当前组织、角色变更）时，自动经中文字典转译后调用 `window.umami.identify({ 组织ID, 角色 })`，相同上下文不重复发送。
2. **事件级公共属性自动合并与中文转译（`trackEvent`）**：
   - 业务代码与 TypeScript 类型字典 `AnalyticsEventMap` 仍保持英文 `snake_case` 标识，保证代码可读性与静态类型约束；
   - 每次调用 `trackEvent(event, payload)` 时，封装层自动合并当前会话快照的公共租户字段，并在发送至 Umami 前统一查表（`ANALYTICS_EVENT_LABELS`、`ANALYTICS_PROPERTY_LABELS` 及枚举值映射）转译为简洁中文展示名：
     - `org_id` → `组织ID`：当前选中的组织 ID；未登录态（如登录/注册页）或无组织时上报为 `"无组织"`。
     - `role` → `角色`：当前组织内的角色中文名（`ORG_OWNER` → `"组织所有者"`、`ORG_ADMIN` → `"组织管理员"`、`ORG_USER` → `"组织成员"`）；未登录或未知时上报为 `"未知"`。
     - 布尔属性统一转译为 `"是"` / `"否"`；扩展名、体积与数量分桶保持紧凑原值（`none` / `unknown` 分别转译为 `"无扩展名"` / `"未知"`）。
   - 各业务调用点只需传入 `AnalyticsEventMap[K]` 声明的英文业务属性，**无需重复传 `org_id` 与 `role`，也无需在业务组件里硬编码中文埋点文案**。
3. **纯平台管理端会话豁免**：
   - 当会话为纯系统管理员登录（`!snapshot.token && Boolean(snapshot.adminToken)`，即 `/admin/*` 平台运维端）时，`trackEvent` 直接丢弃不上报，避免平台运维操作污染社团用户行为数据。
4. **异常静默降级**：
   - 浏览器启用广告拦截插件（屏蔽 `script.js`）或脚本尚未加载完成时，`trackEvent` 与 `identifyAnalyticsSession` 均安全返回且内置 `try / catch`，绝不阻塞任何业务交互。

### 3.2 隐私保护与低基数红线

为保障社团作品隐私并维持 Umami 属性聚合查询性能，所有事件属性必须遵守**低基数（Low-Cardinality）原则**：

- **严禁放入事件属性的字段**：
  - 高基数业务实体 ID（`userId`、`projectId`、`itemId`、`taskInstanceId`、`fileId`、`webhookId` 等，除自动注入的租户标识 `org_id` 外一律禁止作为事件属性上报）；
  - 业务文本与作品隐私（企划标题/别名、分集项目名称、任务名称、原文件名、提交表单填写内容、交接备注原文、打回审核意见）；
  - 个人身份与凭据信息（用户名、昵称、邮箱、邀请码明文、OpenAPI 密钥名称、Webhook 投递地址、站点导航外链目标 URL、搜索关键词原文）。
- **内置脱敏与标准分桶函数**（统一从 `@/lib/analytics` 导入复用，禁止在组件内手写其他分桶口径）：

| 工具函数                             | 输入                         | 输出枚举 / 规则                                                             | 用途                                             |
| :----------------------------------- | :--------------------------- | :-------------------------------------------------------------------------- | :----------------------------------------------- |
| `normalizeFileExtension(fileName)`   | 原始文件名或路径             | 小写扩展名（最长 16 字符）；无扩展名或 `.gitignore` 类隐藏文件返回 `"none"` | 剥离原文件名与查询串，仅保留安全格式后缀         |
| `formatFileSizeBucket(fileSize)`     | 字节数 `number \| undefined` | `"<1MB"` \| `"1-10MB"` \| `"10-50MB"`（含 50MB）\| `">50MB"` \| `"unknown"` | 文件上传、预览、单文件下载体积分布               |
| `formatStageCountBucket(stageCount)` | 去重后的流程阶段数           | `"1-2"` \| `"3-5"` \| `"6+"`                                                | 衡量流程模板与项目实例的工序复杂度               |
| `formatBatchCountBucket(count)`      | 批量操作条目数               | `"1-10"` \| `"11-50"` \| `"50+"`                                            | 组织文件库批量归档下载与远程文件弃置规模         |
| `summarizeWorkflowStages(nodes)`     | `{ sort: number }[]`         | `{ stage_count_bucket, has_parallel: boolean }`                             | 自动归纳节点列表的阶段分桶与是否包含同阶段并行组 |
| `hasSubmittedFileValue(values)`      | 任务提交 `values` 字典       | `boolean`                                                                   | 检测动态提交表单中是否包含非空 `fileId` 附件     |

---

## 四、业务端全量事件字典（38 项）

> 说明：以下所有事件在实际发往 Umami 时，均由 `trackEvent` **自动转译为中文展示名、中文属性名与中文枚举值，并附带 `组织ID` 与 `角色` 两个公共属性**；下表同时列出代码事件键、Umami 展示名以及对应业务属性。

### 4.1 认证、组织切换与通知回流（5 项）

| 代码事件键                  | Umami 展示名     | 触发时机                                                    | 业务属性与取值类型（上报时自动转译中文）                                                                                    | 触发源码位置                                                                                                                                                     |
| :-------------------------- | :--------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth_login`                | `登录`           | 用户提交登录（含成功与失败）                                | `method`（方式）: `"password" \| "email_code"`<br>`result`（结果）: `"success" \| "captcha_fail" \| "auth_fail"`            | [src/pages/login.tsx](../src/pages/login.tsx)                                                                                                                    |
| `auth_register`             | `注册`           | 提交注册（创建组织或申请加入组织）                          | `mode`（模式）: `"create_org" \| "join_org"`<br>`result`（结果）: `"success" \| "fail"`                                     | [src/pages/register.tsx](../src/pages/register.tsx)                                                                                                              |
| `org_switch`                | `切换或加入组织` | 顶栏切换当前组织或通过邀请码加入新组织成功                  | `action`（操作）: `"switch" \| "join_by_invite"`                                                                            | [src/hooks/useOrganizationSwitcher.ts](../src/hooks/useOrganizationSwitcher.ts)<br>[src/components/layout/AppHeader.tsx](../src/components/layout/AppHeader.tsx) |
| `email_notification_land`   | `邮件通知回流`   | 访问邮件通知回流路由 `/go` 完成解析或跳转（同一查询串去重） | `result`（结果）: `"success" \| "need_login" \| "invalid_link" \| "switch_failed"`<br>`switched_org`（自动切组）: `boolean` | [src/pages/go.tsx](../src/pages/go.tsx)                                                                                                                          |
| `inbox_notification_action` | `操作站内通知`   | 站内通知面板点击单条通知或点击「全部已读」成功              | `action`（操作）: `"open_item" \| "mark_all_read"`                                                                          | [src/components/NotificationCenter/index.tsx](../src/components/NotificationCenter/index.tsx)                                                                    |

### 4.2 核心生产协作链路：企划、项目与任务流（13 项）

| 代码事件键                   | Umami 展示名       | 触发时机                                                               | 业务属性与取值类型（上报时自动转译中文）                                                                                                                                                                     | 触发源码位置                                                                                                                                                                                                                                         |
| :--------------------------- | :----------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task_claim`                 | `接取任务`         | 接取待接取任务成功                                                     | `source`（来源）: `"task_plaza" \| "item_flow"`<br>`stage_unlocked`（阶段已解锁）: `boolean`（`true` 为当前已解锁阶段，`false` 为后续阶段提前认领）                                                          | [src/pages/dashboard/task-plaza.tsx](../src/pages/dashboard/task-plaza.tsx)<br>[src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                             |
| `task_draft_save`            | `暂存任务草稿`     | 任务暂存面板点击「暂存」保存草稿成功                                   | `has_file`（包含附件）: `boolean`<br>`has_handover_note`（包含交接备注）: `boolean`                                                                                                                          | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `task_submit`                | `提交任务`         | 任务提交成功（含无字段直交、表单提交、以及从暂存面板「提交这份暂存」） | `source`（来源）: `"workshop" \| "item_flow"`<br>`from_draft`（来自暂存）: `boolean`<br>`has_file`（包含附件）: `boolean`<br>`has_handover_note`（包含交接备注）: `boolean`                                  | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `task_abandon`               | `放弃任务`         | 组员确认放弃自己已接取的任务成功                                       | `stage_unlocked`（阶段已解锁）: `boolean`                                                                                                                                                                    | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `task_reject`                | `打回任务`         | 打回已完成任务成功                                                     | `actor`（操作身份）: `"next_assignee" \| "manager"`（具备下一阶段执行人打回资格时记为 `next_assignee`，否则记为 `manager`）                                                                                  | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `task_manage_action`         | `任务管理操作`     | 企划负责人/组织管理员执行管理干预动作成功                              | `action`（操作）: `"assign" \| "proxy_submit" \| "owner_cancel" \| "reset"`                                                                                                                                  | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `planning_create`            | `新建企划`         | 新建企划发布成功（编辑已有企划不触发）                                 | `has_cover`（包含封面）: `boolean`<br>`custom_thumb`（自定义缩略图）: `boolean`（是否手动上传自定义缩略图）<br>`has_tags`（包含标签）: `boolean`                                                             | [src/pages/dashboard/planning/create.tsx](../src/pages/dashboard/planning/create.tsx)                                                                                                                                                                |
| `planning_preset_save`       | `保存企划默认分工` | 企划详情保存「默认分工」配置成功                                       | `has_default_template`（包含默认模板）: `boolean`<br>`has_fixed_members`（包含固定分工）: `boolean`                                                                                                          | [src/components/ProjectWorkflowPreset/ProjectWorkflowPresetDialog.tsx](../src/components/ProjectWorkflowPreset/ProjectWorkflowPresetDialog.tsx)                                                                                                      |
| `project_item_create`        | `新建项目`         | 在企划下新建项目（分集/话/卷）成功                                     | `used_preset_template`（使用默认模板）: `boolean`<br>`has_preassigned`（包含预设指派）: `boolean`<br>`stage_count_bucket`（阶段数区间）: `"1-2" \| "3-5" \| "6+"`<br>`has_parallel`（包含并行组）: `boolean` | [src/pages/dashboard/planning/[projectId]/items/new.tsx](../src/pages/dashboard/planning/%5BprojectId%5D/items/new.tsx)                                                                                                                              |
| `project_item_workflow_edit` | `编辑项目工作流`   | 编辑单个已创建项目的工作流结构并保存成功                               | `stage_count_bucket`（阶段数区间）: `"1-2" \| "3-5" \| "6+"`<br>`has_parallel`（包含并行组）: `boolean`                                                                                                      | [src/pages/dashboard/planning/[projectId]/items/[itemId]/workflow.tsx](../src/pages/dashboard/planning/%5BprojectId%5D/items/%5BitemId%5D/workflow.tsx)                                                                                              |
| `project_item_complete`      | `标记项目完成`     | 将全部节点已完成的项目标记为「完成」成功                               | `stage_count_bucket`（阶段数区间）: `"1-2" \| "3-5" \| "6+"`                                                                                                                                                 | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `participant_roster_copy`    | `复制参与名单`     | 项目任务流页点击「复制参与名单」写入剪贴板成功                         | `stage_count_bucket`（阶段数区间）: `"1-2" \| "3-5" \| "6+"`                                                                                                                                                 | [src/components/WorkflowInstance/index.tsx](../src/components/WorkflowInstance/index.tsx)                                                                                                                                                            |
| `deletion_request_trigger`   | `删除企划或项目`   | 企划或项目直接软删除成功，或提交删除审核申请成功                       | `target`（目标）: `"planning" \| "item"`<br>`mode`（模式）: `"direct_delete" \| "request_review"`                                                                                                            | [src/pages/dashboard/planning/[projectId]/index.tsx](../src/pages/dashboard/planning/%5BprojectId%5D/index.tsx)<br>[src/components/WorkflowInstance/ItemDeletionRequestButton.tsx](../src/components/WorkflowInstance/ItemDeletionRequestButton.tsx) |

### 4.3 文件上传、在线预览与组织文件库（8 项）

| 代码事件键                  | Umami 展示名       | 触发时机                                                                                                | 业务属性与取值类型（上报时自动转译中文）                                                                                                                                                                                                                                                                                                                                     | 触发源码位置                                                                                                                                                                                                                                                                                                                                                                                                     |
| :-------------------------- | :----------------- | :------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file_upload_complete`      | `文件上传成功`     | 统一文件上传成功（覆盖单文件直传与大文件分片上传）                                                      | `biz_type`（业务类型）: `"avatar" \| "cover" \| "thumbnail" \| "site_icon" \| "task_submit" \| "project_attachment"`<br>`mode`（模式）: `"single" \| "multipart"`<br>`file_ext`（文件格式）: `string`<br>`size_bucket`（文件大小）: `FileSizeBucket`<br>`webp_converted`（已转WebP）: `boolean`<br>`retried`（经过重试）: `boolean`（分片自动重试或断点手动续传时为 `true`） | [src/hooks/useUploadFile.ts](../src/hooks/useUploadFile.ts)                                                                                                                                                                                                                                                                                                                                                      |
| `file_upload_fail`          | `文件上传失败`     | 统一文件上传失败（自动排除用户关闭图片裁剪窗、`AbortError` 主动取消及登录态过期）                       | `biz_type`（业务类型）: `UploadBizType`<br>`mode`（模式）: `"single" \| "multipart" \| "unknown"`<br>`file_ext`（文件格式）: `string`<br>`size_bucket`（文件大小）: `FileSizeBucket`<br>`stage`（阶段）: `"validate" \| "init" \| "upload" \| "complete"`                                                                                                                    | [src/hooks/useUploadFile.ts](../src/hooks/useUploadFile.ts)                                                                                                                                                                                                                                                                                                                                                      |
| `attachment_preview_click`  | `在线预览附件`     | 打开附件预览器或切换预览同组上/下一个文件                                                               | `source`（来源）: `"project_attachment" \| "workflow_task" \| "file_upload" \| "org_files" \| "workshop_submission"`<br>`file_ext`（文件格式）: `string`<br>`size_bucket`（文件大小）: `FileSizeBucket`<br>`origin`（文件来源）: `"remote" \| "local"`                                                                                                                       | [src/components/AttachmentPreview/index.tsx](../src/components/AttachmentPreview/index.tsx)                                                                                                                                                                                                                                                                                                                      |
| `attachment_preview_fail`   | `附件预览失败`     | 附件预览在预检、签名读取或渲染阶段失败（同一文件打开周期最多上报一次，排除主动关闭导致的 `AbortError`） | 同 `attachment_preview_click` 基础字段，外加：<br>`stage`（阶段）: `"precheck" \| "load" \| "render"`<br>`reason`（原因）: `"unsupported" \| "archive_too_large" \| "resolve_url_failed" \| "network_error" \| "http_error" \| "render_error" \| "unknown"`                                                                                                                  | [src/components/AttachmentPreview/index.tsx](../src/components/AttachmentPreview/index.tsx)                                                                                                                                                                                                                                                                                                                      |
| `attachment_preview_action` | `附件预览器操作`   | 预览器内触发高阶能力或从失败提示页点击降级下载                                                          | `action`（操作）: `"dock_right" \| "maximize" \| "open_archive_entry" \| "switch_encoding" \| "fallback_download"`<br>`file_ext`（文件格式）: `string`（压缩包内点开条目时取该子条目扩展名）                                                                                                                                                                                 | [src/components/AttachmentPreview/index.tsx](../src/components/AttachmentPreview/index.tsx)<br>[src/components/AttachmentPreview/ArchivePreviewRenderer.tsx](../src/components/AttachmentPreview/ArchivePreviewRenderer.tsx)<br>[src/components/AttachmentPreview/NonArchivePreviewStage.tsx](../src/components/AttachmentPreview/NonArchivePreviewStage.tsx)                                                    |
| `attachment_download`       | `下载附件`         | 单文件下载成功获取读取地址并拉起下载（全入口去重）                                                      | `source`（来源）: `AttachmentPreviewSource`<br>`file_ext`（文件格式）: `string`<br>`size_bucket`（文件大小）: `FileSizeBucket`                                                                                                                                                                                                                                               | [src/components/AttachmentPreview/index.tsx](../src/components/AttachmentPreview/index.tsx)<br>[src/components/ProjectAttachments/index.tsx](../src/components/ProjectAttachments/index.tsx)<br>[src/components/WorkflowInstance/TaskDetailPanel.tsx](../src/components/WorkflowInstance/TaskDetailPanel.tsx)<br>[src/pages/dashboard/workshop/submissions.tsx](../src/pages/dashboard/workshop/submissions.tsx) |
| `org_files_batch_download`  | `批量下载组织文件` | 组织文件库发起、完成本地目录批量归档下载或中途失败                                                      | `status`（状态）: `"start" \| "complete" \| "fail"`<br>`view_mode`（视图模式）: `"item" \| "task"`<br>`count_bucket`（数量区间）: `"1-10" \| "11-50" \| "50+" \| "unknown"`<br>`fail_reason`（失败原因，仅 `fail` 时携带）: `"no_directory" \| "permission_denied" \| "empty" \| "partial_fail" \| "error"`                                                                  | [src/pages/dashboard/org-admin/files.tsx](../src/pages/dashboard/org-admin/files.tsx)                                                                                                                                                                                                                                                                                                                            |
| `org_files_remote_delete`   | `弃置远程提交文件` | 组织文件库确认弃置远程提交文件完成                                                                      | `count_bucket`（数量区间）: `"1-10" \| "11-50" \| "50+"`                                                                                                                                                                                                                                                                                                                     | [src/pages/dashboard/org-admin/files.tsx](../src/pages/dashboard/org-admin/files.tsx)                                                                                                                                                                                                                                                                                                                            |

### 4.4 工坊督办、流程编排、组织治理与自动化（9 项）

| 代码事件键                   | Umami 展示名        | 触发时机                                                          | 业务属性与取值类型（上报时自动转译中文）                                                                                                                                                    | 触发源码位置                                                                                                                                                                                                                                                                                                                  |
| :--------------------------- | :------------------ | :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workshop_blocker_drilldown` | `阻塞追踪穿透`      | 在工坊「阻塞追踪」点击企划、项目或具体阻塞槽位穿透跳转            | `scope`（范围）: `"mine" \| "org"`<br>`blocker_type`（阻塞类型）: `"unclaimed" \| "claimed_stale" \| "ready_to_complete" \| "mixed"`<br>`target`（目标）: `"planning" \| "item" \| "slot"`  | [src/pages/dashboard/workshop/blockers.tsx](../src/pages/dashboard/workshop/blockers.tsx)                                                                                                                                                                                                                                     |
| `workshop_history_action`    | `查看历史任务`      | 在工坊「历史任务」展开单条任务历史版本或点击跳转原任务            | `action`（操作）: `"expand_versions" \| "jump_to_task"`                                                                                                                                     | [src/pages/dashboard/workshop/submissions.tsx](../src/pages/dashboard/workshop/submissions.tsx)                                                                                                                                                                                                                               |
| `workflow_template_save`     | `保存工作流模板`    | 新建或更新个人/组织工作流模板保存成功                             | `scope`（范围）: `"org" \| "personal"`<br>`mode`（模式）: `"create" \| "update"`<br>`has_parallel`（包含并行组）: `boolean`<br>`stage_count_bucket`（阶段数区间）: `"1-2" \| "3-5" \| "6+"` | [src/pages/dashboard/workshop/create.tsx](../src/pages/dashboard/workshop/create.tsx)<br>[src/pages/dashboard/org-admin/create.tsx](../src/pages/dashboard/org-admin/create.tsx)                                                                                                                                              |
| `base_task_save`             | `保存原子任务`      | 组织管理新建或更新原子任务保存成功                                | `mode`（模式）: `"create" \| "update"`<br>`has_file_field`（包含文件字段）: `boolean`                                                                                                       | [src/pages/dashboard/workshop/tasks.tsx](../src/pages/dashboard/workshop/tasks.tsx)                                                                                                                                                                                                                                           |
| `openapi_key_action`         | `管理 OpenAPI 密钥` | 个人组织设置中创建或吊销 OpenAPI 密钥成功                         | `action`（操作）: `"create" \| "revoke"`                                                                                                                                                    | [src/components/settings/OpenApiKeySettings.tsx](../src/components/settings/OpenApiKeySettings.tsx)                                                                                                                                                                                                                           |
| `org_webhook_action`         | `管理 Webhook`      | 组织管理配置 Webhook 端点、轮换密钥、连通性测试或重放投递记录成功 | `action`（操作）: `"create" \| "update" \| "delete" \| "rotate_secret" \| "test" \| "replay_delivery"`                                                                                      | [src/pages/dashboard/org-admin/webhooks.tsx](../src/pages/dashboard/org-admin/webhooks.tsx)<br>[src/components/org-webhook/WebhookFormDialog.tsx](../src/components/org-webhook/WebhookFormDialog.tsx)<br>[src/components/org-webhook/WebhookDeliveriesDialog.tsx](../src/components/org-webhook/WebhookDeliveriesDialog.tsx) |
| `site_nav_action`            | `使用站点导航`      | 广场「站点导航」点击打开外部站点或一键复制站点地址                | `action`（操作）: `"open_site" \| "copy_url"`                                                                                                                                               | [src/pages/dashboard/sites.tsx](../src/pages/dashboard/sites.tsx)                                                                                                                                                                                                                                                             |
| `org_overview_action`        | `查看协作概况`      | 组织管理「协作概况」切换统计区间、筛选企划类型或点击跳至滞留成员  | `action`（操作）: `"change_range" \| "filter_type" \| "jump_stale_members"`                                                                                                                 | [src/pages/dashboard/org-admin/overview.tsx](../src/pages/dashboard/org-admin/overview.tsx)                                                                                                                                                                                                                                   |
| `org_admin_review`           | `组织管理审批`      | 组织管理员生成入组邀请码、审批入组申请或审批企划/项目删除申请成功 | `action`（操作）: `"create_invite" \| "approve_join" \| "reject_join" \| "approve_delete" \| "reject_delete"`                                                                               | [src/pages/dashboard/org-admin/invites.tsx](../src/pages/dashboard/org-admin/invites.tsx)<br>[src/pages/dashboard/org-admin/applications.tsx](../src/pages/dashboard/org-admin/applications.tsx)<br>[src/pages/dashboard/org-admin/deletion-requests.tsx](../src/pages/dashboard/org-admin/deletion-requests.tsx)             |

### 4.5 公共体验、帮助文档与版本公告（3 项）

| 代码事件键               | Umami 展示名   | 触发时机                                                       | 业务属性与取值类型（上报时自动转译中文）       | 触发源码位置                                                                                      |
| :----------------------- | :------------- | :------------------------------------------------------------- | :--------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| `theme_change`           | `切换界面主题` | 用户实际切换亮色、暗色或品牌粉主题（相同主题重复点击不触发）   | `theme`（主题）: `"light" \| "dark" \| "pink"` | [src/hooks/useTheme.ts](../src/hooks/useTheme.ts)                                                 |
| `docs_search_select`     | `搜索帮助文档` | 在内置帮助文档全文搜索弹窗中点击选中词条跳转                   | `has_query`（输入关键词）: `boolean`           | [src/components/Docs/DocsSearchDialog.tsx](../src/components/Docs/DocsSearchDialog.tsx)           |
| `product_release_action` | `查看版本更新` | 新版本产品更新弹窗点击「知道了」关闭或点击「以往更新」查看历史 | `action`（操作）: `"ack" \| "view_history"`    | [src/components/ProductReleaseNotice/index.tsx](../src/components/ProductReleaseNotice/index.tsx) |

---

## 五、核心业务漏斗与 Umami 看板配置指南

在 Umami 控制台中配置 Insights / Funnel 报表时，推荐按以下口径建立核心业务观测视图：

1. **通知邮件召回漏斗（跨前后端）**
   - **步骤**：Umami Pixel 开信量 → `邮件通知回流`（过滤 `结果 = 成功`） → `接取任务` 或 `提交任务`。
   - **关注指标**：邮件打开后点击回到白箱的召回率、跨组织成员通过邮件自动切组（`自动切组 = 是`）的占比，以及 `需先登录`（登录凭证过期需重登）的折损比例。
2. **核心任务协作交付漏斗**
   - **步骤**：`接取任务` → `暂存任务草稿`（可选辅助步骤） → `提交任务` → `标记项目完成` / `复制参与名单`。
   - **核心切片**：
     - **任务大厅撮合贡献率**：`接取任务` 中 `来源 = 任务大厅` 占总接取量的比例；
     - **提前占坑比例与弃坑率**：对比 `接取任务 (阶段已解锁 = 否)` 与 `放弃任务 (阶段已解锁 = 否)`；
     - **返工打回分布**：`打回任务` 按 `操作身份`（下游工序 `下一阶段执行人` vs 管理者 `管理者`）拆分。
3. **提效特性与自动化采纳度**
   - **企划默认分工命中率**：`新建项目` 中 `使用默认模板 = 是` 与 `包含预设指派 = 是` 的占比；
   - **并行流程使用深度**：`保存工作流模板` 与 `新建项目` 中 `包含并行组 = 是` 的组织占比；
   - **在线审稿替代下载比**：对比 `在线预览附件`、`附件预览器操作 (右侧停靠 / 打开压缩包内文件)` 与 `下载附件`。
4. **文件传输与预览可用性监控（SLI）**
   - **上传成功率**：`文件上传成功 / (文件上传成功 + 文件上传失败)`，重点关注 `模式 = 分片上传` 与 `文件大小 = >50MB` 在各 `阶段` 的失败分布；
   - **在线预览成功率**：`1 - (附件预览失败 / 在线预览附件)`，按 `文件格式` + `原因` 定位高频预览受阻格式，并结合 `附件预览器操作 (降级下载)` 评估用户兜底恢复率；
   - **本地批量归档健康度**：`批量下载组织文件` 的 `完成 / 开始` 完成率及 `失败原因`（如 `未配置目录` 或 `无写入权限`）。

---

## 六、研发扩展与维护守则

后续迭代新增功能需要补充 Umami 埋点时，必须遵循以下四步流程：

1. **先定字典，再写调用**：先在 [src/lib/analytics.ts](../src/lib/analytics.ts) 的 `AnalyticsEventMap` 中声明英文事件键（统一采用小写 `snake_case`，按 `<领域>_<对象>_<动作>` 命名）与属性接口，并同步补全 `ANALYTICS_EVENT_LABELS`、`ANALYTICS_PROPERTY_LABELS` 与枚举值中文映射（TypeScript 编译期会强制校验完整性）；禁止在业务代码中直接访问 `window.umami`。
2. **严守低基数与非取消边界**：
   - 属性值仅允许有限枚举字符串、布尔值或分桶结果；
   - 写操作埋点必须在 `mutateAsync` **成功后**触发；失败埋点必须排除用户主动取消（如关闭弹窗、`UploadCancelledError`、`DOMException("AbortError")`）以及全局会话过期（`AuthExpiredError`），避免把正常取消误记为系统故障。
3. **覆盖同类入口**：同一业务动作存在多个触发入口时（例如任务大厅与任务流都能接取任务、四个模块都能下载附件、顶栏按钮与头像菜单都能切主题），必须在共享 Hook 中统一收口或覆盖全部入口，并用 `source` 属性区分来源。
4. **补齐测试与文档**：在单元测试中通过 `window.umami = { track }` 断言成功、失败及取消边界的上报载荷，并同步更新本文档第四节的事件字典表。
