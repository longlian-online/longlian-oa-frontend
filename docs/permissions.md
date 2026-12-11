# 前端权限架构与开发规范

本文件说明 `longlian-oa-frontend`（白箱前端）的权限模型、单一事实源、路由守卫、Route Loader 预取、组件/按钮显隐原语以及新增受保护页面或功能的标准接入方式。后端完整 RBAC 设计见后端仓库 `docs/org-rbac.md`。

---

## 一、三层权限模型与边界

前端所有权限控制清晰划分为三层，**严禁混用或自建第二套规则**：

| 层级 | 适用范围 | 数据来源 | 前端消费方式 |
| --- | --- | --- | --- |
| **1. 组织能力权限（RBAC）** | `/dashboard/org-admin/**`、`/dashboard/workshop/tasks`、侧边栏菜单、顶栏入口、组织级功能按钮（如阻塞追踪全组织视角、站点管理入口、本地存储设置） | `GET /app/user/organizations` 返回当前组织的 `role`（仅 `ORG_OWNER` / `ORG_USER`）与 `permissions: string[]` | 统一通过 `src/lib/permissions.ts`、`src/lib/routeAccess.ts`、`usePermission()` 与 `<PermissionGate>` 判定 |
| **2. 资源动作权限（ABAC / Capabilities）** | 企划编辑/建单/删除/转移负责人；工作流任务实例的接取、提交、暂存、放弃、重置、打回、取消接取、分配、代提交 | 后端详情/列表接口直接下发：<br>- `ProjectDetailInfoVO.canManage` / `isLeader`<br>- `ItemTaskInstanceVO.capabilities`（9 项布尔能力） | 前端只读后端下发的布尔字段控制按钮显隐与提交前预校验，**禁止在前端复制状态机权限规则** |
| **3. 平台管理权限（System Admin）** | `/admin/**` 管理端页面与高危操作按钮（新增/删除管理员、生成建组邀请码、启停组织） | 管理员登录返回的 `adminRole`（`root` / `normal`） | 通过 `useAdminPermission().isRootAdmin` 控制 `root` 专属按钮显隐 |

> 历史遗留的 `ORG_ADMIN` 角色值、`isOrganizationAdmin()`、`isOrganizationManagerRole()`、老角色调整接口 `PATCH /orgadmin/members/{memberId}/role` 以及前端双写的 `WorkflowInstance/taskPermissions.ts` 均已彻底移除。前端仅做展示控制与预校验，最终授权一律以服务端为准。

---

## 二、核心模块与职责

| 文件 | 职责 |
| --- | --- |
| `src/lib/permissions.ts` | **权限码单一事实源**：定义 `ORG_PERMISSIONS`（全部 16 个 `org:*` 常量，与后端 `OrgPermission` 枚举一一对应）、`PermissionRequirement` 规则类型与纯判定函数 `evaluateOrgPermission()`、`isOrgOwnerRole()`、`isRootAdminRole()` |
| `src/lib/routeAccess.ts` | **统一路由权限表**：集中声明全部 `/dashboard/org-admin/*` 与 `/dashboard/workshop/tasks` 的路径前缀与 `PermissionRequirement`，导出 `matchRoutePermissionRequirement()`、`firstAccessibleOrgAdminPath()` 与供 Loader 使用的 `canAccessInRouteLoader()` |
| `src/components/RoutePermissionGuard.tsx` | **布局级细粒度页面守卫**：挂载在 `AppLayout.tsx` 的 `<Outlet />` 外层，自动按当前 `pathname` 查 `routeAccess.ts` 拦截无权访问并统一重定向到首个有权限的管理页或默认业务页；各子页面无需再手动包裹 Guard |
| `src/hooks/usePermission.ts` | 提供 `usePermission()`（唯一从 `useCurrentUser()` 读取最新组织 `role` 与 `permissions`，暴露 `can(req)`、`isOwner`、`hasAnyAdminAccess`）与 `useAdminPermission()`（暴露 `isRootAdmin`） |
| `src/components/PermissionGate.tsx` | 声明式组件权限容器：`<PermissionGate require={...} fallback={...}>{children}</PermissionGate>`，用于控制页面内按钮、操作区与设置区块的显隐 |
| `src/components/ForbiddenState.tsx` | 资源级页面（如企划编辑、创建项目、编辑工作流）无权访问时的统一展示组件 |

---

## 三、路由守卫、菜单与 Loader 联动机制

```mermaid
flowchart LR
    API["GET /app/user/organizations<br/>(role + permissions[])"] --> CTX["CurrentUserProvider<br/>+ orgMetaCache"]
    MANIFEST["src/lib/permissions.ts<br/>+ src/lib/routeAccess.ts"]
    CTX --> SIDEBAR["AppSidebar / AppHeader<br/>（菜单显隐与默认跳转）"]
    CTX --> GUARD["AppLayout → RoutePermissionGuard<br/>（细粒度页面拦截）"]
    CTX --> LOADER["Route Loaders<br/>（canAccessInRouteLoader 决定是否预取）"]
    CTX --> HOOK["usePermission() / PermissionGate<br/>（按钮与区块显隐）"]
    MANIFEST --> SIDEBAR
    MANIFEST --> GUARD
    MANIFEST --> LOADER
    MANIFEST --> HOOK
```

1. **Route Loader 不踢人、不越权预取**：
   - Loader 调用 `canAccessInRouteLoader(requirement)`，优先读取 TanStack Query 缓存中的组织列表，其次回退 `sessionStorage` 中的 `orgMetaCache`。
   - 无权或缓存尚未就绪时直接 `return null` 跳过预取，避免提前发起 403/无权请求，也避免自定义角色首次进入页面时被误重定向；最终页面拦截由 `RoutePermissionGuard` 在 `useCurrentUser().isLoading === false` 后执行。
2. **禁止直接读 `getSessionSnapshot().role` 做 UI 权限判定**：
   - `localStorage` 中的 `role` 仅用于会话快照与跨标签页同步，组件与页面应一律使用 `usePermission()`（或 `useCurrentUser()`）获取最新权限。

---

## 四、扩展指南：新增受权限保护的页面或按钮

### 1. 新增一个组织管理端页面
1. 在 `src/lib/permissions.ts` 的 `ORG_PERMISSIONS` 中追加新权限码（与后端 `OrgPermission` 一致）。
2. 在 `src/lib/routeAccess.ts` 的 `ORG_ADMIN_DEFAULT_ROUTES` 中登记路由前缀与 `requirement`。
3. 在 `src/components/layout/AppSidebar.tsx` 的对应分组中添加菜单项并声明 `requirement`。
4. 若有对应的 `src/routeLoaders/dashboard/org-admin/*.ts`，使用 `canAccessInRouteLoader({ permission: ORG_PERMISSIONS.YOUR_CODE })`（或 `organizationKeywordListLoader(query, { permission: ... })`）。
5. **无需在页面组件内手动包裹 Guard**，`AppLayout` 中的 `<RoutePermissionGuard>` 会自动生效。

### 2. 新增一个受组织权限控制的按钮或区块
```tsx
import PermissionGate from "@/components/PermissionGate";
import { ORG_PERMISSIONS } from "@/lib/permissions";

<PermissionGate require={{ permission: ORG_PERMISSIONS.SITES }}>
  <Button>管理站点</Button>
</PermissionGate>
```
或在逻辑判断中使用：
```tsx
const { can, isOwner } = usePermission();
const canViewOrgBlockers = can({ permission: ORG_PERMISSIONS.PLANNING_OVERRIDE });
```

### 3. 新增任务或企划资源级操作按钮
- 企划级操作直接读取后端下发的 `project.canManage` / `project.isLeader`。
- 任务实例操作直接读取后端下发的 `instance.capabilities.can*`；若需新增动作能力，应先在后端 `TaskCapabilityEvaluator` 扩展字段并在 `TaskInstanceCapabilitiesVO` 下发，前端仅消费布尔值。
