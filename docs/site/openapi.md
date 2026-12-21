---
title: 接入开放接口
icon: KeyRound
---

白箱开放接口让外部工具、自动化脚本与协作机器人以你的成员身份读写组织业务数据：发现组织目录、创建与编辑企划、编排项目与任务流、接取和提交任务、传输大文件附件、巡检阻塞节点以及消费站内通知。所有开放接口统一挂载在 `/open/v1` 前缀下，使用个人 OpenAPI 密钥认证。

## 创建密钥

1. 登录白箱后打开[个人设置](/dashboard/settings)，在左侧「组织设置」选择目标组织，找到「OpenAPI 密钥」。
2. 输入密钥名称，点击创建。
3. 完整密钥明文仅在创建成功时展示一次，请立即复制并妥善保管。

密钥与所选组织严格绑定，每位成员在每个组织最多创建 2 个有效密钥。

修改或重置登录密码后，账号名下所有密钥立即失效，需要重新创建。退出组织或成员资格被停用期间，该组织的密钥不可用；重新恢复成员资格后，未主动吊销的密钥自动恢复可用。

![个人设置的 OpenAPI 密钥区块](/docs/screenshots/openapi-keys.webp)

## 认证与权限边界

每个请求只需携带 `X-Api-Key` 请求头，无需会话登录凭证，也不允许携带 `Authorization: Bearer` 头：

```http
X-Api-Key: oa_xxxxxxxxxxxxxxxxxxxxxxxx
```

开放接口在权限与数据隔离上遵循三条核心边界：

- **单密钥绑定单组织**：组织上下文完全由服务端从密钥解析，忽略任何外部传入的组织标识；跨组织资源与不存在的资源统一返回 `code: 6`（数据不存在），不泄露其他组织数据。
- **成员、负责人与「企划代管」权限边界**：开放接口不开放组织后台管理（成员启停、角色配置、删除审批等），但会**实时继承**密钥持有人在当前组织的「企划代管」权限（组织所有者默认拥有该权限，其他成员可通过自定义角色获得）。
  - 企划级与项目级管理操作（编辑企划、删除或申请删除、转移负责人、配置默认流程与固定分工、管理附件、增删改排项目与任务流、分配任务、取消他人接取、代提交、跨阶段打回）允许**企划当前负责人或具备「企划代管」权限的成员**调用；权限授予或收回后实时生效。
  - 拥有「企划代管」权限的成员（含组织所有者）其现有与新建密钥均自动继承跨企划代管能力，请妥善保管并在不再需要时及时吊销。
  - 任务提交、重置与草稿管理仍严格仅限当前执行人本人；工坊阻塞巡检默认仅查本人负责的企划（`scope=MINE`），具备「企划代管」权限时可显式传入 `scope=ORG` 巡检全组织。
  - 调用方可通过 `GET /open/v1/me` 的 `hasPlanningOverride`、企划列表与详情的 `canManage` 以及工坊阻塞的 `canViewOrg` 感知当前密钥的实际代管能力。
- **仅暴露组织通用流程模板**：开放接口只返回并接受组织通用任务模板，不暴露或接受任何个人模板。

## 接口全景（共 63 个）

### 1. 身份与组织目录（8 个）

在创建企划、编排工作流或指派任务前，可通过目录接口动态发现当前组织的可用元数据与成员列表：

| 方法  | 路径                             | 说明                                                                  |
| ----- | -------------------------------- | --------------------------------------------------------------------- |
| `GET` | `/open/v1/me`                    | 查询当前密钥对应的用户、组织身份及 `hasPlanningOverride` 代管权限标识 |
| `GET` | `/open/v1/members`               | 查询当前组织启用中的成员列表（用于指派执行人、配置预设或转移负责人）  |
| `GET` | `/open/v1/projects/types`        | 查询启用中的企划类型及各类型绑定的自定义字段规则（字段名、是否必填）  |
| `GET` | `/open/v1/preset-fields`         | 查询组织预设自定义字段字典                                            |
| `GET` | `/open/v1/preset-tags`           | 查询组织预设标签字典（名称、颜色、优先级）                            |
| `GET` | `/open/v1/base-tasks`            | 查询启用中的基础任务定义及动态提交表单字段结构（`submitFields`）      |
| `GET` | `/open/v1/task-templates`        | 查询启用中的组织通用流程模板列表（含模板说明与阶段节点）              |
| `GET` | `/open/v1/task-plaza/task-types` | 查询任务大厅当前有可接取任务的任务类型筛选项                          |

### 2. 企划全生命周期（17 个）

企划查询统一返回结构化的标签 `tags`（`[{key, value, color}]`）与自定义字段 `customFields`（`[{name, value}]`），并提供 `PUT` 全量覆盖与 `PATCH` 局部合并两种编辑方式：

| 方法     | 路径                                                          | 说明                                                                                       |
| -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET`    | `/open/v1/projects`                                           | 游标分页查询企划列表（支持 `keyword`、`status`、`typeId`、`updatedSince`，含 `canManage`） |
| `POST`   | `/open/v1/projects`                                           | 创建企划（支持结构化 `tags` 与 `customFields`，校验企划类型必填自定义字段）                |
| `GET`    | `/open/v1/projects/{projectId}`                               | 查询企划详情（含结构化标签、自定义字段、当前负责人、`leader` 与 `canManage` 标识）         |
| `PUT`    | `/open/v1/projects/{projectId}`                               | 全量编辑企划（负责人或企划代管；全量替换核心字段、标签与自定义字段）                       |
| `PATCH`  | `/open/v1/projects/{projectId}`                               | 局部编辑企划（负责人或企划代管；仅修改传入的非空字段，未传字段原样保留）                   |
| `DELETE` | `/open/v1/projects/{projectId}`                               | 直接删除无项目的空企划（负责人或企划代管）                                                 |
| `POST`   | `/open/v1/projects/{projectId}/deletion-requests`             | 为已有项目的企划提交删除审核申请（负责人或企划代管）                                       |
| `PUT`    | `/open/v1/projects/{projectId}/leader`                        | 将企划负责人转移给本组织其他启用成员（负责人或企划代管）                                   |
| `POST`   | `/open/v1/projects/{projectId}/workshop`                      | 将企划加入个人工坊                                                                         |
| `DELETE` | `/open/v1/projects/{projectId}/workshop`                      | 将企划移出个人工坊（企划当前负责人不可退出）                                               |
| `GET`    | `/open/v1/projects/{projectId}/members`                       | 游标分页查询企划参与成员                                                                   |
| `GET`    | `/open/v1/projects/{projectId}/workflow-preset`               | 查询企划工作流预设（负责人或企划代管；默认组织模板与按任务类型的默认执行人）               |
| `PUT`    | `/open/v1/projects/{projectId}/workflow-preset`               | 更新企划工作流预设（负责人或企划代管；仅允许绑定组织通用模板）                             |
| `GET`    | `/open/v1/projects/{projectId}/attachments`                   | 查询企划参考资料附件列表                                                                   |
| `POST`   | `/open/v1/projects/{projectId}/attachments`                   | 挂载已上传文件为企划附件（负责人或企划代管，单企划上限 20 个）                             |
| `DELETE` | `/open/v1/projects/{projectId}/attachments/{attachmentId}`    | 删除指定企划附件（负责人或企划代管）                                                       |
| `GET`    | `/open/v1/projects/{projectId}/attachments/{fileId}/read-url` | 获取企划附件临时下载链接                                                                   |

### 3. 项目与任务流编排（10 个）

| 方法     | 路径                                                             | 说明                                                                       |
| -------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET`    | `/open/v1/projects/{projectId}/items`                            | 游标分页查询企划下的项目列表（支持 `keyword`、`status`、`updatedSince`）   |
| `POST`   | `/open/v1/projects/{projectId}/items`                            | 创建项目并初始化任务流（负责人或企划代管；支持组织通用模板或自定义节点）   |
| `PUT`    | `/open/v1/projects/{projectId}/items/{itemId}`                   | 修改项目标题（负责人或企划代管；自动同步待审核删除申请上的标题快照）       |
| `DELETE` | `/open/v1/projects/{projectId}/items/{itemId}`                   | 直接删除无任何历史提交记录的项目（负责人或企划代管）                       |
| `POST`   | `/open/v1/projects/{projectId}/items/{itemId}/deletion-requests` | 为已有提交记录的项目提交删除审核申请（负责人或企划代管）                   |
| `POST`   | `/open/v1/projects/{projectId}/items/{itemId}/complete`          | 在所有节点完成后将项目标记为已完成（负责人或企划代管）                     |
| `GET`    | `/open/v1/projects/{projectId}/items/order`                      | 查询企划下全部项目的当前手动排序序列（负责人或企划代管）                   |
| `PUT`    | `/open/v1/projects/{projectId}/items/order`                      | 基于 `expectedItemIds` 乐观并发基线重排项目顺序（负责人或企划代管）        |
| `GET`    | `/open/v1/items/{itemId}/flow`                                   | 查询项目完整任务流拓扑、各槽位状态、动态表单结构与版本乐观锁 `revision`    |
| `PUT`    | `/open/v1/items/{itemId}/flow`                                   | 在线增删改排项目任务流节点（负责人或企划代管；已完成节点锁死保护历史产物） |

### 4. 任务发现、执行与上下游协作（17 个）

| 方法   | 路径                                                        | 说明                                                                                             |
| ------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET`  | `/open/v1/task-plaza`                                       | 游标分页查询任务大厅可接取任务（支持 `stageScope`、`typeId`、`baseTaskId`、`keyword`）           |
| `GET`  | `/open/v1/my-tasks`                                         | 游标分页查询我的待办任务（返回是否被打回 `rejected` 等信号）                                     |
| `GET`  | `/open/v1/my-submissions`                                   | 游标分页查询我的历史提交记录（支持 `keyword`、`updatedSince`）                                   |
| `GET`  | `/open/v1/tasks/{instanceId}/detail`                        | 查询任务实例详情、动态提交字段定义（`submitFields`）、生效提交与本人草稿                         |
| `GET`  | `/open/v1/tasks/{instanceId}/submissions`                   | 查询任务全部历史提交版本（含版本状态、打回原因、打回人与交接备注）                               |
| `GET`  | `/open/v1/tasks/{instanceId}/handover-notes`                | 查询上一阶段各已完成并行槽位留给当前阶段的交接备注                                               |
| `POST` | `/open/v1/tasks/{instanceId}/claim`                         | 接取待接取任务（不在企划工坊时自动加入企划）                                                     |
| `POST` | `/open/v1/tasks/{instanceId}/abandon`                       | 放弃任务或撤销指派（当前执行人本人、企划当前负责人或企划代管，校验 `expectedRevision`）          |
| `POST` | `/open/v1/tasks/{instanceId}/assign`                        | 将待接取任务指派给组织启用成员（负责人或企划代管，校验 `expectedRevision`）                      |
| `POST` | `/open/v1/tasks/{instanceId}/submit`                        | 正式提交已解锁任务（仅当前执行人本人；支持携带给下一阶段的 `handoverNote`）                      |
| `POST` | `/open/v1/tasks/{instanceId}/proxy-submit`                  | 企划负责人或企划代管代理成员提交已解锁任务（支持补录历史时间 `submittedAt`）                     |
| `POST` | `/open/v1/tasks/{instanceId}/reset`                         | 执行人主动撤回本人已完成任务（下游阶段尚未完成时可用）                                           |
| `POST` | `/open/v1/tasks/{instanceId}/reject`                        | 紧邻下一阶段执行人、企划当前负责人或企划代管打回已完成任务（校验 `expectedRevision` 并必填原因） |
| `GET`  | `/open/v1/tasks/{instanceId}/draft`                         | 读取当前执行人本人的暂存草稿与交接备注草稿                                                       |
| `PUT`  | `/open/v1/tasks/{instanceId}/draft`                         | 保存或更新已解锁任务的暂存草稿（不触发必填项完整度拦截）                                         |
| `POST` | `/open/v1/tasks/{instanceId}/draft/submit`                  | 将当前暂存草稿一键校验并转为正式提交版本                                                         |
| `GET`  | `/open/v1/tasks/{instanceId}/attachments/{fileId}/read-url` | 获取任务生效提交、历史版本或本人草稿中的附件临时下载链接                                         |

### 5. 文件直传与大文件分块上传（5 个）

开放接口支持单次预签名直传与大文件 S3 兼容分块直传，`bizType` 支持 `task_submit`（任务提交附件）、`project_attachment`（企划参考附件）、`cover`（企划封面）与 `thumbnail`（企划缩略图）：

| 方法   | 路径                                 | 说明                                                                         |
| ------ | ------------------------------------ | ---------------------------------------------------------------------------- |
| `POST` | `/open/v1/files`                     | 申请单文件预签名上传地址，返回 `fileId` 与 `uploadUrl`                       |
| `POST` | `/open/v1/files/multipart/init`      | 初始化分块上传（对象存储返回 `MULTIPART` 参数；本地存储自动回退为 `SINGLE`） |
| `POST` | `/open/v1/files/multipart/part-urls` | 批量签发指定分片编号（`1..10000`，单次最多 100 个）的预签名 `PUT` 地址       |
| `POST` | `/open/v1/files/multipart/complete`  | 提交各分片 `partNumber` 与 `etag` 完成合并，激活 `fileId`                    |
| `POST` | `/open/v1/files/multipart/abort`     | 中止未完成的分块上传并释放对象存储碎片                                       |

### 6. 个人工坊、阻塞巡检与站内通知（6 个）

| 方法  | 路径                               | 说明                                                                                                                                   |
| ----- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET` | `/open/v1/workshop/projects`       | 游标分页查询当前用户已加入个人工坊的企划列表（含结构化标签、自定义字段与 `canManage`）                                                 |
| `GET` | `/open/v1/workshop/blockers`       | 分页巡检阻塞项目与卡点槽位（默认 `scope=MINE` 查本人负责企划，具备企划代管权限可传 `scope=ORG` 查全组织；返回 `canViewOrg` 与 `mine`） |
| `GET` | `/open/v1/notifications/status`    | 轻量轮询当前组织下是否存在未读站内通知（`hasUnread`）                                                                                  |
| `GET` | `/open/v1/notifications`           | 游标分页查询站内通知列表（支持 `unreadOnly` 筛选，附带当前总未读数 `unreadCount`）                                                     |
| `PUT` | `/open/v1/notifications/{id}/read` | 标记单条站内通知为已读                                                                                                                 |
| `PUT` | `/open/v1/notifications/read-all`  | 一键将当前组织下的未读通知全部标记为已读                                                                                               |

完整请求参数与响应 Schema 可在开启接口文档的环境访问 `/swagger-ui.html` 并选择「开放接口」分组（或直接拉取 `/v3/api-docs/开放接口`）。响应中的所有 64 位资源 ID（如 `id`、`projectId`、`itemId`、`taskInstanceId`、`fileId`、`userId`）统一序列化为字符串，避免 JavaScript 等客户端发生大整数精度丢失。

## 企划结构化字段与 `PUT` / `PATCH` 选择

创建企划（`POST /open/v1/projects`）与编辑企划均直接读写结构化 `tags` 和 `customFields`，无需手动拼接底层 JSON 字符串：

- **`PUT /open/v1/projects/{projectId}`（全量更新）**：适合客户端本地持有完整企划表单时调用。`title`、`alias`、`description`、`tags` 为必填项，`customFields` 未传时按空数组覆盖。
- **`PATCH /open/v1/projects/{projectId}`（局部更新）**：适合只更新单个或少数字段（例如自动化脚本仅回写某个自定义字段或修改简介）。所有字段均为可选（至少传入一个非空字段）：
  - 未传入的字段严格保留数据库现有值，不会被默认值清空；
  - 只传 `customFields` 时自动保留原有 `tags`，只传 `tags` 时自动保留原有 `customFields`；显式传入空数组 `[]` 则清空对应列表；
  - 合并后的结果仍会校验目标企划类型的必填自定义字段约束。

```http
PATCH /open/v1/projects/2133250093586812929
X-Api-Key: oa_xxx
X-Idempotency-Key: patch-proj-001
Content-Type: application/json

{
  "customFields": [
    { "name": "原作", "value": "山田太郎" },
    { "name": "连载媒体", "value": "月刊漫画" }
  ]
}
```

## 列表翻页与增量同步

列表接口默认采用不透明游标翻页（`cursor` + `limit`），避免深分页偏移量抖动。首次请求不传 `cursor`，后续请求将上一页响应中的 `nextCursor` 原样传回，直到 `hasMore` 为 `false`：

```http
GET /open/v1/projects?limit=50
→ { "list": [...], "nextCursor": "djE6MTIz...", "hasMore": true }

GET /open/v1/projects?limit=50&cursor=djE6MTIz...
```

`limit` 默认 `50`，最大 `200`（其中工坊阻塞巡检 `/open/v1/workshop/blockers` 因需要在服务端聚合整企划阶段阻塞快照，采用页码分页 `pageNum` + `pageSize`）。

定时增量同步时，企划列表、工坊企划列表、项目列表与我的提交历史均支持 `updatedSince` 参数（时间格式统一为 `yyyy-MM-dd HH:mm:ss`）：

```http
GET /open/v1/projects?updatedSince=2026-11-01 00:00:00&status=IN_PROGRESS
```

## 限流与响应头

每个密钥默认享有每分钟 60 次请求配额。每次通过认证的响应均携带标准限流头：

- `X-RateLimit-Limit`：当前时间窗口内的配额上限
- `X-RateLimit-Remaining`：当前窗口剩余可用次数
- `Retry-After`：触发限流（`code: 12`）时返回建议等待的秒数

## 写请求的幂等键

所有写请求（`POST`、`PUT`、`PATCH`、`DELETE`）都必须携带调用方生成的幂等键请求头 `X-Idempotency-Key`（长度 1～128 字符，推荐使用 UUID）：

```http
POST /open/v1/tasks/88/submit
X-Api-Key: oa_xxx
X-Idempotency-Key: 6f1c8b2a-1c3e-4f0a-9d2b-5e7f8a9b0c1d
```

- **原样重放**：24 小时内使用相同幂等键重发完全一致的请求（方法、路径、请求体均一致），服务端直接返回首次成功响应，不会重复执行写操作。
- **冲突保护**：同一幂等键更换接口路径或更换请求体，或并发请求尚未执行完毕时，返回 `code: 13`（幂等键冲突）。网络超时重试时请务必复用原幂等键。

## 响应信封与错误码

开放接口与站内保持统一的响应约定：业务处理结果（含认证失败、参数校验失败、权限不足、状态冲突、限流与幂等冲突）均返回 HTTP 200，由响应体中的 `code` 区分结果；排查链路问题时可记录响应头 `X-Trace-Id`。

```json
{
  "code": 6,
  "msg": "数据不存在",
  "data": null
}
```

| `code` | 含义                                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------- |
| `0`    | 成功                                                                                                                    |
| `1`    | 密钥无效、已吊销、密码已变更或组织成员资格失效                                                                          |
| `2`    | 参数错误、写请求缺少 `X-Idempotency-Key`、企划必填自定义字段缺失或传入了个人模板                                        |
| `3`    | 无操作权限（如非企划负责人且无企划代管权限调用管理接口、无代管权限传 `scope=ORG`，或携带了 `Authorization: Bearer` 头） |
| `4`    | 请求路径不存在                                                                                                          |
| `5`    | 业务状态冲突（如任务已被他人接取、前置阶段未解锁、`expectedRevision` 乐观锁过期）                                       |
| `6`    | 资源不存在或不属于当前密钥所在组织                                                                                      |
| `8`    | 服务内部错误                                                                                                            |
| `12`   | 请求过于频繁，请按 `Retry-After` 等待限流窗口重置后重试                                                                 |
| `13`   | 幂等键冲突（同一幂等键复用于不同请求或前序请求仍在执行中）                                                              |

## 典型串联示例：接取、读取交接备注、上传附件并提交任务

1. **从任务大厅筛选当前阶段可接取的任务**：

```http
GET /open/v1/task-plaza?stageScope=CURRENT&limit=20
```

2. **接取任务**（带幂等键；若尚未加入该企划，服务端会自动加入并在 `autoJoinedProject` 返回 `true`）：

```http
POST /open/v1/tasks/88/claim
X-Api-Key: oa_xxx
X-Idempotency-Key: claim-88-001
```

3. **查询任务详情与上一阶段交接备注**：从 `GET /open/v1/tasks/88/detail` 获取当前节点的 `submitFields` 表单定义，并从 `GET /open/v1/tasks/88/handover-notes` 读取上游阶段留下的注意事项。

4. **上传交付文件**：小文件调用 `POST /open/v1/files` 获取 `uploadUrl` 与 `fileId` 后直接向 `uploadUrl` 发起二进制 `PUT`（需携带与声明一致的 `Content-Type` 请求头，以及响应返回的 `Content-Disposition` 如有要求）；超大文件依次调用 `/open/v1/files/multipart/init`、`part-urls` 与 `complete` 完成分块直传。

5. **正式提交并附带给下一阶段的交接备注**：

```http
POST /open/v1/tasks/88/submit
X-Api-Key: oa_xxx
X-Idempotency-Key: submit-88-001
Content-Type: application/json

{
  "values": {
    "译文说明": "已完成初译与术语统一",
    "译稿文件": { "fileId": "123" }
  },
  "handoverNote": "第 14 页双关语保留了原注，请校对重点核对"
}
```

提交后可通过 `GET /open/v1/tasks/88/submissions` 核对新生成的版本号 `versionNo`；若后续被下游打回，可在 `GET /open/v1/notifications` 或 `GET /open/v1/my-tasks`（`rejected: true`）收到提醒并重新提交。
