# 09 工坊模块

## 目标

承担个人工坊的企划浏览、待办协作与相关入口（个人任务模板入口已下线，流程模板管理统一归口至组织管理端 `/dashboard/org-admin/workflows`）。

## 范围

必须实现：

- 工坊企划列表。
- 按关键词、企划类型、是否我创建筛选。
- 顶部筛选栏在同一行展示：左侧为所有类型及横向类型按钮，随后为“我创建的”和企划搜索；不再展示类型下拉选择器或顶部说明文案。
- 类型按钮遵循 `GET /app/projects/types` 的返回顺序（优先级降序，同值按 ID 升序），前端不额外排序；类型过多时仅类型区域水平滚动，按钮不折行。
- 组织管理端企划类型支持显示和编辑整数优先级，新增默认 `0`；优先级仅改变用户端类型接口顺序，不影响管理列表、企划或工坊企划列表排序。
- 进入企划详情。

暂不实现：

- 个人任务模板（已下线，统一使用组织通用模板）。
- 安利社区。
- 点赞、评论、收藏。

## 页面

```txt
src/pages/dashboard/workshop/index.tsx
```

## 建议文件

```txt
src/
├── api/
│   └── workshop.ts
├── types/
│   └── workshop.ts
└── components/
    └── Workshop/
```

## 接口

| 方法   | 路径                 | 用途                 |
| ------ | -------------------- | -------------------- |
| `POST` | `/app/workshop/list` | 分页查询工坊企划列表 |

## 数据结构

```ts
interface WorkshopListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  projectType?: string;
  isMyCreated?: boolean;
}

interface WorkshopProjectInfoVO {
  id: number;
  title: string;
  coverUrl: string;
  creatorAvatarUrl?: string;
  lastSubmitterUsername?: string;
  lastSubmitterAt?: string;
}
```

## 验收标准

- 工坊页能展示企划卡片。
- 窄屏下类型区域可水平滚动，“我创建的”和搜索仍可操作；类型按钮支持键盘操作并展示选中状态。
- 工坊不再暴露已下线的个人任务模板入口。
- 工坊不出现安利、点赞、评论等非范围功能。

## 依赖

- 依赖企划模块进入详情。
- 依赖公共 UI 与反馈模块处理列表状态。
