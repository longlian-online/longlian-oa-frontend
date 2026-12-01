---
title: 订阅组织 Webhook
icon: Webhook
---

组织级 Webhook 会在任务流转、企划与项目变更、组织治理等事件发生时，向你配置的 HTTPS 地址异步推送 JSON 事件，避免机器人或自动化脚本高频轮询 `/open/v1` 接口。

## 配置端点

只有组织所有者或组织管理员可以管理 Webhook：

1. 打开组织管理下的 [Webhook](/dashboard/org-admin/webhooks)，点击「新建端点」。
2. 填写端点名称、投递地址，并勾选需要订阅的事件（或勾选「全部事件 (`*`)」）。
3. 创建后完整签名密钥（`whsec_` 前缀）**只展示这一次**，立即复制保存。

> 每个组织最多配置 10 个 Webhook 端点。

### 地址与安全限制

- 仅支持 `https://` 协议与默认 `443` 端口，不允许携带 `user:pass@` 用户信息。
- 投递时不跟随 HTTP 重定向，且会在投递前解析域名全部 IP，拒绝本地、内网（RFC 1918）、链路本地（云元数据）、CGNAT 等保留地址。

## 订阅事件目录

| 分类       | 事件类型              | 说明                               |
| ---------- | --------------------- | ---------------------------------- |
| 全部       | `*`                   | 订阅以下全部业务事件               |
| 连通性测试 | `webhook.ping`        | 点击「测试」按钮时同步触发         |
| 任务流转   | `task.claimed`        | 任务被接取                         |
| 任务流转   | `task.unlocked`       | 前置并行组完成，后续节点解锁       |
| 任务流转   | `task.submitted`      | 产生有效提交（含普通提交与代提交） |
| 任务流转   | `task.rejected`       | 任务被打回                         |
| 任务流转   | `task.abandoned`      | 接取人放弃任务                     |
| 企划与项目 | `project.created`     | 新建企划                           |
| 企划与项目 | `item.created`        | 新建项目                           |
| 企划与项目 | `item.completed`      | 项目完成                           |
| 组织治理   | `member.join_applied` | 提交入组申请                       |
| 组织治理   | `deletion.requested`  | 提交企划/项目删除申请              |

## 投递协议与签名验证

系统以 `POST` 发起请求，`Content-Type` 为 `application/json; charset=utf-8`，`User-Agent` 为 `Longlian-OA-Webhook/1.0`，并携带以下请求头：

| 请求头                 | 说明                                                                   |
| ---------------------- | ---------------------------------------------------------------------- |
| `X-Longlian-Event`     | 事件类型，如 `task.submitted`、`webhook.ping`                          |
| `X-Longlian-Delivery`  | 投递记录 ID（或 Ping 标识），可用于接收端幂等去重                      |
| `X-Longlian-Timestamp` | Unix 秒级时间戳                                                        |
| `X-Longlian-Signature` | `sha256=` + `HMAC-SHA256(secret, "{timestamp}.{rawJsonBody}")`（小写） |

验证签名时必须使用**原始请求体字符串/字节流**拼接 `{timestamp}.{rawJsonBody}` 计算 HMAC，不要先反序列化 JSON 再重新序列化；建议同时校验 `X-Longlian-Timestamp` 与当前时间的偏差以防重放。

### 事件信封示例

```json
{
  "eventId": "evt_1894321098765432100",
  "eventType": "task.submitted",
  "occurredAt": "2026-12-01 20:15:00",
  "orgId": "10001",
  "actor": {
    "userId": "20005",
    "nickname": "小王"
  },
  "data": {
    "project": {
      "id": "30001",
      "title": "某漫画汉化",
      "coverUrl": "https://cos.example.com/...?sign=...",
      "coverUrlExpireAt": "2026-12-08 20:15:00"
    },
    "item": { "id": "40002", "title": "第 12 话" },
    "taskInstanceId": "50008",
    "nodeName": "翻译",
    "revision": 3,
    "submissionId": "60012",
    "versionNo": 2,
    "isProxySubmit": false
  }
}
```

- 所有 ID 字段统一以字符串返回，避免前端或脚本解析 64 位整数时丢失精度。
- 企划 `coverUrl` 为投递时实时签发的 **7 天**有效期预签名链接（无封面时为 `null`）。
- 如需进一步拉取任务提交表单详情或附件链接，可配合 [接入开放接口](/docs/openapi) 回查 `/open/v1/**`。

## 失败重试、熔断与日志重放

- **成功判定**：接收端返回 HTTP `2xx` 视为投递成功。
- **退避重试**：遇到网络超时或 HTTP `408` / `429` / `5xx`，系统按 `1 分钟 → 5 分钟 → 15 分钟 → 60 分钟 → 3 小时 → 6 小时...` 退避重试，最长持续 7 天；其他 `4xx` 响应或 SSRF 拦截会直接停止重试并标记为失败。
- **自动熔断**：端点连续失败超过 7 天且期间无成功记录时，状态会变为「连续失败熔断」并暂停新事件入队；排查恢复后在列表中重新启用即可。
- **轮换密钥与重放**：轮换密钥会立即使旧密钥失效；在端点的「日志」中可按状态或事件类型筛选投递记录，展开查看请求 Payload 与响应摘要，并对失败或跳过的记录点击「重放」。
