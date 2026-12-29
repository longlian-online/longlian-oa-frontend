# AGENTS.md

本文件为 AI Agent 提供项目上下文，帮助其准确理解项目结构、规范和工作流。

---

## 项目概述

**longlian-oa-frontend** 是一个 OA 系统前端项目，采用现代化技术栈。

---

## 技术栈

| 类别      | 技术                             | 说明                                 |
| --------- | -------------------------------- | ------------------------------------ |
| 构建工具  | Vite Plus (`vp`)                 | 统一工具链，禁止直接使用 pnpm/npm    |
| 前端框架  | React 19 + TypeScript 5.9        | 函数组件 + Hooks                     |
| 样式      | Tailwind CSS v4                  | 纯 utility class，不写独立 CSS 文件  |
| UI 组件库 | shadcn/ui                        | 组件安装到 `src/components/ui/`      |
| 路由      | react-router + vite-plugin-pages | 文件系统自动路由，无需手动注册       |
| Lint      | oxlint（内置于 vp）              | 替代 ESLint，禁止单独安装 ESLint     |
| Format    | oxfmt（内置于 vp）               | 替代 Prettier，禁止单独安装 Prettier |
| UI 设计   | Impeccable skill                 | 界面设计、视觉优化时使用             |

---

## 目录结构

```
src/
├── main.tsx              # 入口，BrowserRouter + useRoutes
├── index.css             # 全局样式（Tailwind + 主题变量）
├── pages/                # 页面（自动路由）
│   ├── index.tsx         # → /
│   ├── about.tsx         # → /about
│   └── [page]/
│       └── index.tsx     # → /[page]
├── components/
│   ├── ui/               # shadcn/ui 原始组件（不直接修改）
│   └── [Name]/
│       └── index.tsx     # 业务组件封装
├── hooks/                # 自定义 Hook（use 前缀）
├── lib/
│   └── utils.ts          # cn() 等工具函数
└── types/                # 全局类型定义
```

---

## 路由规范

`vite-plugin-pages` 自动扫描 `src/pages/`，**新增页面只需创建文件**：

| 文件                            | 路由         |
| ------------------------------- | ------------ |
| `src/pages/index.tsx`           | `/`          |
| `src/pages/login.tsx`           | `/login`     |
| `src/pages/dashboard/index.tsx` | `/dashboard` |
| `src/pages/user/[id].tsx`       | `/user/:id`  |

禁止在 `main.tsx` 手动注册 `<Route>`。

---

## 开发命令

| 命令                 | 说明                                                      |
| -------------------- | --------------------------------------------------------- |
| `vp dev`             | 启动开发服务器                                            |
| `vp run build:prod`  | 正式环境构建（`VITE_APP_ENV=prod`，交付前必跑）           |
| `vp run build:test`  | 测试环境构建（`VITE_APP_ENV=test`，用于测试环境/EdgeOne） |
| `vp run build`       | 按显式 `VITE_APP_ENV` 构建，缺少或非法时直接报错中止      |
| `vp check`           | 格式 + lint + 类型检查（三合一）                          |
| `vp test --run`      | 运行全量单元测试与组件/页面集成测试                       |
| `vp run test:e2e`    | 运行 Playwright PC 浏览器（1440×900）黑盒黄金链路         |
| `vp lint src`        | 仅 lint                                                   |
| `vp fmt src --write` | 仅格式化并写入                                            |
| `vp install <pkg>`   | 安装依赖（替代 pnpm add）                                 |

**重要：** 禁止直接使用 `pnpm`/`npm`/`npx`，统一用 `vp`。  
禁止单独安装 `vitest`、`oxlint`、`oxfmt`，它们已内置于 vp。

---

## Git 分支与提交规范

### 分支规范

- 新建功能分支前，必须以最新的 `main` 分支为基准：

  ```bash
  git checkout main
  git pull --ff-only origin main
  git checkout -b <type>/<feature>_<YYYY-MM-DD>
  ```

- 分支名必须与对应的 commit 类型保持一致，格式为：

  ```text
  <type>/<feature>_<YYYY-MM-DD>
  ```

- `<type>` 使用 commit message 中定义的类型，例如 `feat`、`fix`、`upd`、`docs`、`style`、`refactor`、`chore`、`revert`。
- `<feature>` 使用简洁的 kebab-case 描述，日期使用 `YYYY-MM-DD` 格式。

示例：`feat/add-workflow_2026-02-01`

### commit message 格式

### commit message 格式

```
<type>(<scope>): <subject>
```

其中 `<subject>` 必须使用简体中文描述；`<scope>` 可使用中文或项目中的代码标识，OAuth、API、React 等技术专有名词可保留英文。

| type       | 说明                   |
| ---------- | ---------------------- |
| `feat`     | 新功能                 |
| `fix`      | Bug 修复               |
| `upd`      | 更新/优化已有功能      |
| `docs`     | 文档变更               |
| `style`    | 代码格式（不影响逻辑） |
| `refactor` | 重构                   |
| `chore`    | 构建/工具/依赖变更     |
| `revert`   | 回滚                   |

示例：`feat(登录): 新增 OAuth 登录支持`、`fix: 修复失焦事件处理`

Merge commit 自动跳过校验。

### Git Hooks（自动生效）

- **pre-commit**：对暂存的 `.ts/.tsx` 文件自动执行 `vp fmt` 格式化 + `vp lint` 检查，lint 报错则阻断提交
- **commit-msg**：校验 message 格式，不符合则阻断提交

`pnpm install` 后自动激活（postinstall 执行 `git config core.hooksPath .githooks`）。

---

## AI Agent 工作规范

### 测试与交付门禁（强制）

所有业务需求与 Bug 修复必须遵循 [docs/testing.md](docs/testing.md) 的「**规格先行 → 红绿实现 → 独立对抗审计 → 全门禁闭环**」流程，严禁只测成功路径或为凑数只断言样式类名：

1. **按业务契约分层补测**：
   - **纯逻辑单测**（`src/lib`、`src/api`、`src/hooks`）：覆盖 URL 参数解析、ID 反序列化、会话续期、格式化与脱敏边界；
   - **组件与页面集成测试**（`src/components`、`src/pages`）：模拟真实用户操作，校验请求端别/参数，并**成对覆盖成功反馈与接口失败/拒绝提示**（禁止空 `catch` 漏测失败提示）；用户靠可见文字区分状态时，必须同时校验可见文案与可访问名称（`aria-*`）；
   - **PC 浏览器黑盒 E2E**（`e2e/*.e2e.ts`）：守护登录态、路由守卫、端别会话隔离与核心跨页主干道，不在 E2E 中穷举细碎表单分支。
2. **交付前必跑全量门禁**（局部 `vp check <file>` 不能替代全仓检查与生产构建）：

   ```bash
   vp check
   vp test --run
   vp run build:prod
   vp run test:e2e
   ```

   整份测试必须跑绿，本次新增/修改的测试文件必须在 PR 正文单独点名；涉及布局或视觉改动必须在 PC 浏览器实际查看改动区域并按 `.github/pull_request_template.md` 如实记录。

### 列表浏览状态

所有端的页面及内嵌业务列表，只要已有搜索、筛选、排序或分页，都必须遵循以下规则；不因此新增业务控件或接口能力：

- **URL 是已生效状态的唯一来源**：刷新、浏览器前进/后退、页面重挂载都从查询参数恢复。禁止只在 `useState`、组件缓存或全局内存中保存已生效条件，也不要用 localStorage/sessionStorage 在用户或组织间隐式复用条件。
- **输入草稿与查询分开**：未提交搜索词、未应用的复合筛选保留在表单本地；应用后去掉两端空白并写 URL。历史导航改变已生效值时同步草稿，不能在渲染期间先按默认值发请求再由 Effect 恢复。
- **筛选和分页原子更新**：搜索、类型、状态、日期、排序等条件变更与相关页码重置必须在同一次 `setSearchParams` 中完成。禁止先更新筛选再单独调用 `setPage(1)`，否则会丢参数或请求新条件的旧页。翻页不得清掉筛选、其他列表分页或返回来源。
- **参数解析共用**：页面与对应 route loader 使用同一解析函数、默认值及枚举白名单，并将解析结果同时用于控件、查询 key 和请求。页码通过 `readPage` 解析，只接受正的安全整数；枚举不合法时回退默认值，日期按页面现有格式及范围规则校验。默认值和第一页在更新 URL 时省略，不破坏不属于当前列表的参数。
- **多个列表独立命名**：同页多列表、分组内分页不得复用同一个参数。只重置受当前筛选影响的页码；影响全部分组的筛选应同时清理相关分组分页。
- **导航保留来源**：进入详情、创建或编辑页面时记录当前 `pathname + search`，并透传已有上层来源。返回链接、取消和成功后已有的回列表流程使用经过白名单验证的站内来源；拒绝外链、协议相对地址和非列表路由。无来源时使用原有默认目的地。不要把应留在详情的成功流程改成返回列表。
- **保留导航 state**：更新查询参数、详情内翻页和继续进入子页面时，不能清掉已有来源 state。优先使用 `usePageQuery`、`useListQueryState` / `useListSearchDraft`，复杂页面提供专用纯解析器。不要滥用 `navigate(-1)` 代替确定的返回目的地。
- **边界**：弹窗里的候选搜索、未保存表单、业务顺序编辑草稿、流程节点选择、通知面板游标不是页面列表浏览条件，不得为持久化把敏感表单或大对象写入 URL。业务排序结果仍由原接口保存，不与展示排序混淆。
- **验收与测试**：增加或改动列表时，至少覆盖非默认 URL 直达、刷新/重挂载、前进后退、详情/编辑返回、筛选重置分页、非法参数和请求条件一致性；有 loader 的页面还要验证不额外请求默认条件。同页多列表验证互不干扰，多级详情验证返回来源不丢失。

### 新增页面

在 `src/pages/` 下创建文件即可，无需任何注册操作。

### 新增 UI 组件

```bash
vp dlx shadcn@latest add <component>
```

组件自动安装到 `src/components/ui/`，二次封装放 `src/components/`。

### Skills 安装

项目依赖的 Skills 记录在 `skills-lock.json`，新成员克隆项目后执行：

```bash
npx skills install
```

### 样式与设计系统

只用 Tailwind CSS utility class + `cn()` 合并，不写 CSS 文件，不用内联 style。涉及页面布局、配色、圆角、边框、卡片与筛选栏样式时，必须遵循 [docs/design-system.md](docs/design-system.md)。

### 埋点上报

前端统计上报统一通过 [src/lib/analytics.ts](src/lib/analytics.ts) 的 `trackEvent` 强类型封装调用，禁止在业务组件中直接调用 `window.umami`。新增或调整埋点事件时，必须遵循 [docs/umami-analytics.md](docs/umami-analytics.md) 的低基数与隐私脱敏规范，并同步更新事件字典与单元测试。

### 界面文案

没有明确指示时，不要添加不必要的说明文案。不要自行补充页面副标题、字段用法说明、保存或搜索规则提示，以及示例性 placeholder。只保留完成操作所必需的标签、必填标记、尺寸或大小等约束，以及校验和错误提示。

对外产品名称统一使用「**白箱**」，禁止在页面文案、开放文档与提示信息中出现「龙联 OA」相关字眼。

### 接口端别

用户端、组织管理端和平台管理端的接口必须分开调用，不能因为当前用户是组织管理员、组织所有者或企划负责人就跨端调用。

- 用户端页面、路由加载、查询和 API 只能使用 `request`（`/app`）或 `commonRequest`（`/common`）。绝对不能调用 `orgAdminRequest`、`/orgadmin`、`adminRequest` 或 `/admin`。
- 组织管理端只能使用 `orgAdminRequest` 或 `commonRequest`。绝对不能调用 `adminRequest` 或 `/admin`。
- 平台管理端只使用 `adminRequest`（`/admin`）。
- 某一端没有所需接口时，为该端补充接口。不能复用权限更高一端的接口，也不能靠服务端拒绝越权代替端别区分。

### 类型

所有函数参数、返回值、组件 Props 必须有明确类型，禁止使用 `any`。与后端对接的所有资源 ID 字段（`id`、`*Id`、`*Ids`）统一声明为 `string`，禁止使用 `number`。

### 提交前

1. `git add` 暂存文件
2. pre-commit hook 自动 fmt + lint
3. lint 报错则修复，重新 `git add`
4. `git commit -m "type(scope): 中文主题"`
