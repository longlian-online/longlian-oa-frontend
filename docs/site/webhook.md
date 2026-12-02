---
title: 订阅组织 Webhook
icon: Webhook
---

组织级 Webhook 会在任务流转、企划与项目变更、组织治理等事件发生时，向你配置的接收地址（默认 HTTPS，支持按端点开启 HTTP）异步推送 JSON 事件，避免机器人或自动化脚本高频轮询 `/open/v1` 接口。

## 使用说明与联调流程

只有组织所有者或组织管理员可以管理 Webhook，推荐按以下步骤完成配置与联调：

1. **创建端点并保存密钥**：打开组织管理下的 [Webhook](/dashboard/org-admin/webhooks)，点击「新建端点」，填写名称、投递地址（默认要求 HTTPS `443` 端口；如需使用 HTTP 或自定义端口，请勾选「允许 HTTP 协议（含非 443 端口）」）并勾选订阅事件（或勾选 `全部事件 (*)`）。创建成功后，完整签名密钥（`whsec_` 前缀）**只展示这一次**，请立即复制并配置到你的接收服务中。
2. **先用 Ping 验证连通性**：先不要直接跑业务流程，在端点列表点击「测试」发送一条 `webhook.ping` 事件，确认接收端能正常收到 `POST` 请求、返回 HTTP `2xx`，且 `X-Longlian-Signature` 验签逻辑通过。
3. **触发真实业务事件**：连通性通过后，再在系统中执行新建企划、接取或提交任务等操作，观察对应业务事件是否按预期到达并处理。
4. **反复调试与重放**：
   - **失败/跳过记录重放**：打开该端点的「日志」，对于状态为「投递失败」或「已跳过」的记录，修复接收端后可直接点击「重放」，系统会重新将其加入投递队列。
   - **复制请求体手动调试**：如果需要对某条事件反复测试（包括已经投递成功的记录），可在「日志」中点击「详情」展开并复制完整的 `Payload` JSON，自行构造 `POST` 请求（按下方协议计算 `X-Longlian-Timestamp` 与 `X-Longlian-Signature`）向本地或测试接收端重复发送。

> 每个组织最多配置 10 个 Webhook 端点。

### 地址与安全限制

- 默认仅支持 `https://` 协议与 `443` 端口；如需接入自建 HTTP 服务或自定义端口，可在创建或编辑端点时勾选「允许 HTTP 协议（含非 443 端口）」。
- 无论是否允许 HTTP，均不允许携带 `user:pass@` 用户信息，投递时不跟随 HTTP 重定向，且会在投递前解析域名全部 IP，拒绝本地、内网（RFC 1918）、链路本地（云元数据）、CGNAT 等保留地址。

## 投递协议与签名验证

系统以 `POST` 发起请求，`Content-Type` 为 `application/json; charset=utf-8`，`User-Agent` 为 `Longlian-OA-Webhook/1.0`，并携带以下请求头：

| 请求头                 | 说明                                                                   |
| ---------------------- | ---------------------------------------------------------------------- |
| `X-Longlian-Event`     | 事件类型，如 `task.submitted`、`webhook.ping`                          |
| `X-Longlian-Delivery`  | 投递记录 ID（或 Ping 标识），可用于接收端幂等去重                      |
| `X-Longlian-Timestamp` | Unix 秒级时间戳                                                        |
| `X-Longlian-Signature` | `sha256=` + `HMAC-SHA256(secret, "{timestamp}.{rawJsonBody}")`（小写） |

验证签名时必须使用**原始请求体字符串/字节流**拼接 `{timestamp}.{rawJsonBody}` 计算 HMAC，不要先反序列化 JSON 再重新序列化；建议同时校验 `X-Longlian-Timestamp` 与当前时间的偏差以防重放。

## 通用事件信封与公共对象

所有 Webhook 请求体均采用统一信封结构：

```json
{
  "eventId": "evt_2127762292711837697",
  "eventType": "task.submitted",
  "occurredAt": "2026-12-01 21:50:37",
  "orgId": "2127762278124048386",
  "actor": {
    "userId": "2127762278082105345",
    "nickname": "小王"
  },
  "data": {}
}
```

- **外层字段**：
  - `eventId`：事件唯一标识（`evt_` 前缀；Ping 测试为 `evt_ping_` 前缀）。
  - `eventType`：事件类型标识。
  - `occurredAt`：事件发生时间（`yyyy-MM-dd HH:mm:ss`）。
  - `orgId`：所属组织 ID（字符串）。
  - `actor`：触发人 `{ userId, nickname }`；系统触发或外部匿名注册（如 `member.join_applied`）时为 `null`，Ping 事件仅含 `userId`。
  - `data`：各事件的业务载荷（见下文）。
- **公共摘要对象**：
  - `project`：`{ id, title, coverUrl, coverUrlExpireAt }`。`coverUrl` 为投递时实时签发的 **7 天**有效期预签名链接（无封面时为 `null`），`coverUrlExpireAt` 为过期时间（`yyyy-MM-dd HH:mm:ss`）。
  - `item`：`{ id, title }`。
  - 所有 ID 字段统一以字符串返回，避免 64 位整数在 JS/TS 等环境中丢失精度。如需进一步读取表单字段或附件链接，可配合 [接入开放接口](/docs/openapi) 回查 `/open/v1/**`。

## 各事件 `data` 结构详解

### 1. 连通性测试：`webhook.ping`

点击端点「测试」按钮时同步触发。

```json
{
  "endpointId": "2127762279164235778",
  "message": "pong"
}
```

### 2. 新建企划：`project.created`

```json
{
  "projectId": "2127762282834251777",
  "title": "某漫画汉化",
  "coverUrl": "https://cos.example.com/...?sign=...",
  "coverUrlExpireAt": "2026-12-08 21:50:40",
  "projectType": { "id": "2127762280141508609", "name": "漫画" },
  "creator": { "userId": "2127762278082105345", "nickname": "小王" }
}
```

### 3. 新建项目：`item.created`

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "itemId": "2127762284465836034",
  "title": "第 1 话",
  "taskTemplate": { "id": "2127762280816791553", "name": "漫画标准流程" },
  "creator": { "userId": "2127762278082105345", "nickname": "小王" }
}
```

### 4. 项目完成：`item.completed`

当项目内全部任务完成或项目被标记为完成时触发。

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "completedAt": "2026-12-01 21:50:37"
}
```

### 5. 任务接取：`task.claimed`

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "taskInstanceId": "2127762284889460738",
  "nodeName": "翻译",
  "revision": 1,
  "assignee": { "userId": "2127762278082105345", "nickname": "小王" }
}
```

### 6. 任务放弃：`task.abandoned`

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "taskInstanceId": "2127762284889460738",
  "nodeName": "翻译",
  "revision": 2,
  "previousAssignee": { "userId": "2127762278082105345", "nickname": "小王" }
}
```

### 7. 任务提交：`task.submitted`

普通提交与代提交都会触发，通过 `isProxySubmit` 区分；`fields` 按节点表单顺序携带本次提交的字段内容，附件字段（`type: "file"`）在投递时会实时签发 **7 天**有效期的 `readUrl` 与 `readUrlExpireAt`（未上传时 `file` 为 `null`）。

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "taskInstanceId": "2127762284889460738",
  "nodeName": "翻译",
  "revision": 4,
  "submissionId": "2127762289192816641",
  "isProxySubmit": false,
  "fields": [
    {
      "key": "note",
      "label": "备注",
      "type": "text",
      "value": "已核对人名译法"
    },
    {
      "key": "script",
      "label": "译文文件",
      "type": "file",
      "file": {
        "fileId": "2127762289192816649",
        "fileName": "第1话_翻译.docx",
        "readUrl": "https://cos.example.com/...?sign=...",
        "readUrlExpireAt": "2026-12-08 21:50:40"
      }
    }
  ]
}
```

### 8. 任务解锁：`task.unlocked`

当前置并行组全部完成、后续阶段的节点解锁时触发，`tasks` 为本次解锁的任务列表（未指派固定负责人时 `assignee` 为 `null`）。

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "tasks": [
    {
      "taskInstanceId": "2127762284964958210",
      "nodeName": "校对",
      "assignee": null
    }
  ],
  "unlockedAt": "2026-12-01 21:50:36"
}
```

### 9. 任务打回：`task.rejected`

```json
{
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "item": { "id": "2127762284465836034", "title": "第 1 话" },
  "taskInstanceId": "2127762284889460738",
  "nodeName": "翻译",
  "revision": 5,
  "assignee": { "userId": "2127762278082105345", "nickname": "小王" },
  "submissionId": "2127762289192816641",
  "reviewComment": "请核对第 3 页人名译法"
}
```

### 10. 入组申请：`member.join_applied`

通过组织邀请码提交注册入组或已登录用户申请加入组织时触发；`applicationType` 为 `"register"` 或 `"join"`。

```json
{
  "applicationId": "2127762302371319810",
  "applicationType": "register",
  "username": "new_member",
  "nickname": "新成员"
}
```

### 11. 删除申请：`deletion.requested`

提交企划或项目删除申请时触发；`targetType` 为 `"project"` 或 `"item"`。

```json
{
  "requestId": "2127762296524460034",
  "targetType": "item",
  "targetId": "2127762284465836034",
  "project": {
    "id": "2127762282834251777",
    "title": "某漫画汉化",
    "coverUrl": "https://cos.example.com/...?sign=...",
    "coverUrlExpireAt": "2026-12-08 21:50:40"
  },
  "targetTitle": "第 1 话",
  "reason": "重复创建",
  "requester": { "userId": "2127762278082105345", "nickname": "小王" }
}
```

## 失败重试、熔断与轮换密钥

- **成功判定**：接收端返回 HTTP `2xx` 视为投递成功。
- **退避重试**：遇到网络超时或 HTTP `408` / `429` / `5xx`，系统按 `1 分钟 → 5 分钟 → 15 分钟 → 60 分钟 → 3 小时 → 6 小时...` 退避重试，最长持续 7 天；其他 `4xx` 响应或 SSRF 拦截会直接停止重试并标记为失败。
- **自动熔断**：端点连续失败超过 7 天且期间无成功记录时，状态会变为「连续失败熔断」并暂停新事件入队；排查恢复后在列表中重新启用即可。
- **轮换密钥**：轮换密钥会立即使旧密钥失效，请同步更新接收端配置。
