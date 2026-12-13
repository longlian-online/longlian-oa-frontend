# 「白箱」前端设计系统规范

本规范定义 `longlian-oa-frontend` 的统一视觉语言与布局标准，所有新增与重构页面均应遵循。

---

## 1. 视觉基因

- **纯净画廊质感**：日间与夜间模式使用零色偏的纯黑白灰阶，让漫画、小说、动画等彩色作品封面成为页面焦点。
- **通透多主题**：日间（Light）、夜间（Dark）、粉色（Pink）全部由 [src/styles/theme/shadcn.css](../src/styles/theme/shadcn.css) 中的语义 CSS 变量驱动，**禁止在业务组件中硬编码 `in-[[data-color-theme=pink]]:...` 等主题补丁**。
- **舒展现代圆角**：全局圆角基准 `--radius: 0.875rem`（14px）。主卡片使用 `rounded-2xl`，表单与侧栏菜单使用 `rounded-lg` / `rounded-xl`，搜索框、主导航激活项、分页、轻量下拉与胶囊操作按钮使用 `rounded-full`。

---

## 2. 布局与大屏容器

主布局 [AppLayout.tsx](../src/components/layout/AppLayout.tsx) 内置 [PageContainer.tsx](../src/components/layout/PageContainer.tsx)，按页面类型提供三档容器：

| 档位           | 宽度规则                 | 适用场景                               |
| :------------- | :----------------------- | :------------------------------------- |
| `wide`（默认） | `w-full`（自适应铺满）   | 企划广场、工坊、任务大厅、管理后台列表 |
| `content`      | `max-w-[1200px] mx-auto` | 企划详情、发布/编辑表单、设置页        |
| `fluid`        | `w-full`                 | 工作流画布等自由视口页面               |

- **主内容区留白**：中小屏 `px-6 py-6`，大屏 `lg:px-8 lg:py-7`。
- **企划展柜网格**：单卡最小 `20rem`、浏览器足够宽时自动排满最多 **4 列**（`grid-cols-[repeat(auto-fill,minmax(min(100%,max(20rem,calc((100%_-_3rem)_/_4))),1fr))] gap-4`），保留 `aspect-[5/3] min-h-52` 与 `40%` 宽封面比例。
- **容器查询优先原则（防边界挤压）**：
  - [PageContainer.tsx](../src/components/layout/PageContainer.tsx) 与 [AdminLayout](../src/components/AdminLayout/index.tsx) 主内容区已默认启用 `@container`。由于存在左侧固定导航栏（`224px`）及右侧可停靠附件预览栏（`≥ 368px`），视口宽度不等于内容区宽度，**禁止在主内容区内使用 `sm:` / `md:` / `lg:` / `xl:` 视口断点控制两栏分栏或内部多列排版**。
  - **两栏/多栏分栏**：按容器实际最小可用宽度（主栏最小宽 + 侧栏宽 + 间距）使用 `@min-[<width>]` 容器断点（例如 `@min-[44rem]`）切换，并为每个分栏子列单独声明 `@container` 与 `min-w-0`，避免内外层共用同一断点导致子组件溢出。
  - **卡片网格**：优先使用 `grid-cols-[repeat(auto-fill,minmax(min(100%,<min-width>),1fr))]`（例如站点卡 `15.5rem`、任务卡 `18rem`、通用卡片 `19rem~20rem`、工作流模板卡 `21rem`），保证在任意缩放或分屏宽度下卡片都不会被压窄变形。
  - **顶栏/概览卡左右排布**：避免在 `flex-wrap` 容器里直接放无最小宽度的 `flex-1 min-w-0`（会导致浏览器把左区压成极窄竖排而不换行）；统一用容器断点显式切换上下/左右结构（例如 `flex-col @min-[44rem]:flex-row @min-[44rem]:items-center @min-[44rem]:justify-between`），或给 `flex-1` 子项显式设置 `basis-*` 最小宽度。

---

## 3. 字体与排版阶梯

字体栈在 [src/index.css](../src/index.css) 统一定义：英文与数字使用 `Geist Variable`，中文优先系统高清黑体（`PingFang SC` / `Hiragino Sans GB` / `Microsoft YaHei` / `Noto Sans SC`）。

| 层级       | Tailwind 类名建议                             | 用途                   |
| :--------- | :-------------------------------------------- | :--------------------- |
| 页面标题   | `text-xl font-semibold tracking-tight`        | 顶层页面标题           |
| 区块标题   | `text-base font-semibold`                     | 模块/分组标题          |
| 卡片标题   | `text-base font-semibold leading-6`           | 展柜卡片主标题         |
| 正文与导航 | `text-sm`                                     | 常规文本、按钮、导航项 |
| 辅助描述   | `text-[13px] leading-5 text-muted-foreground` | 简介、次要说明         |
| 徽章与微注 | `text-xs` / `text-[11px]`                     | 标签、时间戳、统计数   |

> 所有计数、百分比、分页页码、日期时间必须添加 `tabular-nums`。

---

## 4. 语义色彩 Token

优先使用语义类而非手写色值：

- **三层表面**：`bg-background`（画布） → `bg-sidebar` / `bg-card`（容器） → `bg-popover` / `bg-surface-elevated`（浮层）。
- **柔和强调态**：`bg-accent-soft`、`text-accent-soft-foreground`、`border-accent-soft-border`（用于导航激活态、胶囊切换、轻强调按钮）。
- **统一状态色**：`status-success` / `status-warning` / `status-info` / `status-danger` 及其 `-soft` 柔底变体（用于任务状态点、等待态标签、状态徽章）。

---

## 5. 常用组件模式

- **发丝级半透边框原则**：全局 `--border` 统一使用极低透明度中性色（浅色 `7%` 黑、深色 `8%` 白、粉色 `8.5%` 玫瑰灰），依靠表面明度差与柔阴影建立层级，避免生硬实色粗线或双层嵌套边框。
- **轻盈筛选栏**：搜索框使用 [FilterToolbar](../src/components/FilterToolbar/index.tsx) 的半透胶囊输入；排序与类型下拉保持无边框透明底 + `rounded-full hover:bg-secondary/70`，避免传统后台的厚重边框感。
- **作品封面处理**：封面容器添加 `after:ring-1 after:ring-inset after:ring-foreground/8` 内描边以柔化深色模式下的白底插图；缺图兜底使用 `bg-gradient-to-br from-muted via-muted/80 to-secondary`。
- **卡片表面质感**：`rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none`。
- **工作流卡片节点图**：节点组整体居中、紧凑排布（固定节点宽度 + 柔和短连线，并行数量收拢为节点右下角标），避免节点被拉散。
- **文档流表单规范**：全站所有录入/编辑表单（整页表单、设置页、弹窗表单、认证表单）统一对齐「创建企划」文档流风格，优先复用 [src/lib/formStyles.ts](../src/lib/formStyles.ts) 样式常量与 [DocForm](../src/components/DocForm/index.tsx)（`DocTitleField` / `DocFieldRow`），避免回归传统四边框后台表单：
  - **主标题输入**：仅用于具备「主体名称 + 多属性/正文」结构的表单（顶部轻标签 `text-xs font-medium text-muted-foreground` + 透明底单底线大字号输入，整页用 `DOC_TITLE_INPUT_CLASS`，多字段弹窗/工具栏用 `DOC_COMPACT_TITLE_INPUT_CLASS`）；单字段小弹窗使用标准 `DocFieldRow compact`（`text-sm`），避免输入框字号大于弹窗标题。
  - **属性行（`DocFieldRow`）**：置于 `@container` 内，左列轻图标与字段名、右列透明底单底线输入/下拉/触发按钮（`DOC_INPUT_CLASS` / `DOC_SELECT_TRIGGER_CLASS` / `DOC_TRIGGER_BUTTON_CLASS`），整行悬停与聚焦呈现 `hover:bg-muted/40 focus-within:bg-muted/50` 柔和底色；弹窗窄容器传入 `compact`。
  - **多行文本、柔底输入与次级控件**：多行输入使用无硬边框柔底填色（`DOC_TEXTAREA_CLASS`）；认证页等密集凭证表单使用同源的无硬边框柔底圆角输入（`DOC_SOFT_INPUT_CLASS`）；内嵌分组/新建面板使用 `DOC_SUB_PANEL_CLASS`；动态可编辑字段名使用虚线底线（`DOC_DASHED_INPUT_CLASS`）；布尔必填开关统一使用 `Switch`，轻量行内颜色下拉使用 `DOC_PILL_SELECT_TRIGGER_CLASS`。
  - **边界**：列表页顶部搜索与筛选栏继续遵循「轻盈筛选栏」，不混用文档流表单底线样式。

---

## 6. 列表页布局与分页底栏规范

所有整页列表（企划广场、任务大厅、工坊列表、组织管理列表、平台管理列表、更新记录）统一遵循以下骨架，避免在大屏或高可视区下底部悬空：

- **高度链与三段骨架**：主布局（`AppLayout` / `AdminLayout`）的 `PageContainer` 与 `PageTransition` 透传 `min-h-full` 弹性列高度；列表页使用 [ListPageLayout](../src/components/ListPageLayout/index.tsx) 组织「顶部筛选栏 → 中部列表区 → 底部底栏」。加载态与空状态在剩余可视区内自然居中。
- **贴底列表底栏**：整页列表调用 [PaginationBar](../src/components/PaginationBar/index.tsx) 时显式传入 `variant="page"` 与对应 `unit`（如 `个企划`、`位成员`、`个模板`）。底栏带发丝级顶边框并自动沉底（内容超出一屏时随页面正常滚动，不遮挡内容）：
  - **多页**：左侧展示 `共 N <unit> · 第 X / Y 页`（`tabular-nums`），右侧展示药丸分页导航。
  - **单页（`total > 0`）**：保留底栏并在左侧展示 `共 N <unit> · 已显示全部`，避免页面底部无收尾。
  - **局部内嵌列表**（如企划详情的成员/项目分页、工坊我的任务列）保持默认 `variant="inline"`，不拉伸占满视口。
- **按页面形态设定默认分页条数**：
  - **管理表格类**：默认 `20` 条（`ORGANIZATION_ADMIN_PAGE_SIZE` / `ADMIN_PAGE_SIZE`）；表格外框保持自然高度，不拉伸空白表体。
  - **4 列卡片网格**（企划列表）：默认 `16` 条（4×4，首页含创建卡保持齐行）。
  - **3 列卡片网格**（工作流模板、原子任务、工坊企划）：默认 `12` 条（3×4）。
  - **折叠分组列表**（任务大厅）：默认 `15` 条，且默认展开首个企划分组以直接呈现可接取任务。
- **真实数据少时的克制原则**：当组织或筛选结果本身条目很少时，依靠贴底底栏与总数收尾稳定视觉重心，不绘制假空白行或无业务意义的填充装饰。
- **固定列宽表格防挤压（`table-fixed` 必配 `min-w-*`）**：列表表格使用 `table-fixed` 搭配百分比列宽以消除翻页/加载时的列宽跳动时，**必须同时为 `<Table>` / `<table>` 设置与列数及最窄列内容相匹配的 `min-w-[...rem]`**（参考基准：3 列 `min-w-[30rem]`、4～5 列 `min-w-[38rem]`～`min-w-[46rem]`、6～7 列 `min-w-[48rem]`～`min-w-[54rem]`、8 列及以上 `min-w-[60rem]`）。`<Table>` 默认 `w-full` 且单元格默认 `whitespace-nowrap`，若只写 `table-fixed` 而不设最小宽度，在窄视口或分屏下表格会被锁死在容器宽度内、无法触发外层 `overflow-x-auto` 横向滚动，导致多列被压扁且文字重叠挤压；补齐 `min-w-*` 后，宽屏维持固定列宽不跳动，窄屏自动恢复横向滚动。

---

## 7. 动效交互规范（轻跃灵动 Lively）

全站统一使用在 [src/index.css](../src/index.css) 定义的动效 Token 与底层原语，业务页面不再零散手写互相冲突的 `duration-100` / `transition-all`：

### 7.1 分层曲线与时长 Token

| Token                                        | 默认值                              | 用途边界                                                              |
| :------------------------------------------- | :---------------------------------- | :-------------------------------------------------------------------- |
| `--ease-smooth`                              | `cubic-bezier(0.22, 1, 0.36, 1)`    | 整页路由切换、遮罩渐变与大网格错峰入场（丝滑稳重，无晃动）            |
| `--ease-lively`                              | `cubic-bezier(0.22, 1.68, 0.36, 1)` | 滑动胶囊、`Tabs` 指示器、Dialog/Popover/Select/Tooltip 弹出与卡片悬停 |
| `--ease-spring-pop`                          | `cubic-bezier(0.25, 1.9, 0.4, 1)`   | 按钮松手回弹、开关拨动、下拉/折叠箭头翻转、图标悬停与状态徽章点亮     |
| `--ease-exit`                                | `cubic-bezier(0.4, 0, 0.9, 1)`      | 弹窗、浮层、提示退场（进场轻弹，退场利落）                            |
| `--duration-micro`                           | `320ms`                             | 按钮松手回弹（按下 `35ms` 压至 `0.92`）、开关滑块、箭头翻转           |
| `--duration-panel` / `--duration-panel-exit` | `280ms` / `140ms`                   | Dialog、Popover、Select、Tooltip、通知面板、图标选择器与卡片悬停      |
| `--duration-page`                            | `260ms`                             | 路由页面切换（淡入 + `6px` 微上浮）与卡片网格错峰入场                 |
| `--duration-indicator`                       | `340ms`                             | 顶栏导航、筛选胶囊、`Tabs` 滑动底块指示器与徽章点亮                   |

### 7.2 原语覆盖与共享模式

- **底层原语统一生效**：在 [src/index.css](../src/index.css) 通过 `[data-slot=...]` 统一赋予 `Button`（`35ms` 极速下压至 `0.92` + `320ms` `--ease-spring-pop` 回弹）、`Dialog`（遮罩平滑渐变 + 内容 `scale(0.9) + 12px` 弹性弹出 / `140ms` 退场）、`Popover` / `Select` / `Tooltip`（含默认对齐触发器的 `Select`，统一 `280ms` 弹性入 / `140ms` 退与下拉箭头翻转）、`Switch` 滑块过渡；[Tabs](../src/components/ui/tabs.tsx) 内置 Base UI 原生 `TabsPrimitive.Indicator` 弹性滑动底块。
- **共享语义工具类**：
  - `.motion-page-enter`：页面级与面板内容入场（`260ms` 淡入 + `6px` 上浮，稳重无晃）。
  - `.motion-floating-popup`：手写 `@base-ui/react` `Popover.Popup` / `PreviewCard.Popup` 统一的 `data-starting-style` / `data-ending-style` 弹性进场（`scale(0.9)` `280ms`）与利落退场（`140ms`）。
  - `.motion-panel-enter`：条件挂载浮层（通知面板、图标选择器、全局 `$tip` 提示）的锚点弹性展开。
  - `.motion-card-lift`：展柜与列表卡片统一 `-3px` 弹性轻跃托举，与描边、阴影过渡同步。
  - `.motion-stagger-grid`：网格前 8 项卡片自动 `24ms` 递增错峰入场，第 9 项起延迟封顶 `192ms`，不使用内联 `style`。
  - `.motion-badge-pop`：新状态徽章或未读角标弹性点亮（`scale(0.68)` 起跳）。
- **滑动胶囊指示器**：顶栏主导航、企划类型筛选胶囊、任务大厅阶段范围切换统一使用 [useSlidingPill](../src/hooks/useSlidingPill.ts)，`Tabs` 使用原生 `TabsPrimitive.Indicator`，首帧精准定位、后续切换沿 `--ease-lively` 弹性滑动；在未测得有效尺寸或 `prefers-reduced-motion: reduce` 时自动回退为静态激活底色。
- **无障碍兜底**：所有位移、缩放、错峰与弹性回弹均包裹在 `@media (prefers-reduced-motion: no-preference)` 内，尊重用户系统偏好，并禁止对静态状态点使用脉冲动画。
