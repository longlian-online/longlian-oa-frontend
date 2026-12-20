# 06 工作流模板模块

## 目标

完成组织通用工作流模板的列表、创建、编辑、启停和模板选项能力，为项目创建、企划默认分工和工作流编辑器提供模板数据。（个人任务模板功能已下线，仅保留组织通用模板。）

## 范围

必须实现：

- 在组织管理端分页查询组织通用工作流模板列表。
- 创建、编辑、查看详情及启用/禁用组织通用工作流模板。
- 获取用户可选流程模板（`GET /app/task-template/options`，仅返回启用中的组织通用模板）。
- 展示模板节点、并行数量、任务数。

暂不实现：

- 个人任务流模板（已下线）。

## 页面

```txt
src/pages/dashboard/org-admin/workflows/index.tsx
src/pages/dashboard/org-admin/create.tsx
```

## 建议文件

```txt
src/
├── api/
│   ├── organizationAdmin.ts
│   └── projectItem.ts
├── types/
│   ├── organizationAdmin.ts
│   └── workflowTemplate.ts
└── components/
    └── WorkflowTemplate/
```

## 接口

| 方法    | 路径                                        | 用途                       |
| ------- | ------------------------------------------- | -------------------------- |
| `POST`  | `/orgadmin/task/template/list`              | 分页查询组织通用模板列表   |
| `GET`   | `/orgadmin/task/template/{templateId}`      | 查询组织通用模板详情       |
| `POST`  | `/orgadmin/task/template`                   | 创建组织通用模板           |
| `PUT`   | `/orgadmin/task/template/{templateId}`      | 更新组织通用模板           |
| `PATCH` | `/orgadmin/task/template/{templateId}/status` | 启用/禁用组织通用模板    |
| `GET`   | `/app/task-template/options`                | 获取可选组织通用流程模板   |

## 数据结构

```ts
interface WorkshopTaskTemplateNodeCreateDTO {
  baseTaskId: string;
  customName?: string;
  sort: number;
  parallelSort?: number;
}

interface WorkshopTaskTemplateVO {
  id: string;
  name: string;
  description?: string;
  taskCount: number;
  nodes: WorkshopTaskTemplateNodeVO[];
}
```

## 验收标准

- 工作流模板列表能分页展示组织通用模板。
- `+N` 并行标识只在并行数大于 1 时显示。
- 创建模板后能回到列表并看到新模板。
- 更新、启用/禁用模板后列表数据刷新。
- 不再暴露已下线的个人任务模板入口。

## 依赖

- 依赖登录与会话模块。
- 依赖组织管理权限体系。
- 依赖公共 UI 与反馈模块。
- 依赖工作流编辑器模块输出 `nodes`。
