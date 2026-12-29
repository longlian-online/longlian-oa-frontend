<p align="center">
  <img src="./public/logo-full.webp" alt="白箱 ShiroHako" width="96" />
</p>

<h1 align="center">白箱 ShiroHako · Web 前端</h1>

<p align="center">
  面向汉化组、字幕组与多阶段创作社团的开源在线协作工作台。
</p>

<p align="center">
  <a href="./LICENSE">
    <img alt="License: Apache-2.0" src="https://img.shields.io/badge/License-Apache_2.0-blue.svg" />
  </a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb.svg" />
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178c6.svg" />
  <img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8.svg" />
</p>

---

## 简介

**白箱（ShiroHako）** 是一款面向汉化组、字幕组与多阶段创作社团的开源多租户协作平台。组织可按自身习惯自由编排「串行阶段 + 并行节点」的工作流模板，将每一部作品（企划）拆解为清晰可接力的分集（项目）与工序小格；交稿后还可配合 **Webhook** 与 **OpenAPI** 自动执行任意后续步骤。

本仓库是白箱的 Web 前端应用，涵盖**用户协作工作台**、**组织管理端**、**平台管理端**以及内置的**在线使用手册与开放文档站点**。

## 界面预览

<p align="center">
  <img src="./public/docs/screenshots/planning-plaza.webp" alt="白箱企划广场" width="100%" />
</p>

<p align="center">
  <img src="./public/docs/screenshots/workflow-editor.webp" alt="白箱可视化工作流编辑器" width="100%" />
</p>

## 核心功能

- **企划广场与项目进度**：按作品组织企划资料、封面、自定义字段与标签，直观查看每话（项目）的阶段进度与任务槽位状态。
- **任务大厅与个人工坊**：一键浏览缺人工序并认领任务，在个人工坊完成交稿、保存草稿、查看打回说明与历史提交留痕。
- **可视化工作流编排**：基于 React Flow（`@xyflow/react`）自由搭建原子任务与「串行 + 并行」流程模板；调整模板不影响已创建项目的流程快照。
- **多格式稿件在线预览**：内置文档、Office、音视频及压缩包（ZIP / RAR / 7z 等）浏览器端预览，无需频繁下载即可审稿核对。
- **多组织切换与组织管理**：一个账号可在多个社团空间间无缝切换；组织管理端支持成员与角色管理、邀请码与入组审核、组织文件树浏览与批量下载、Webhook 端点配置及预设标签/字段维护。
- **双通道提醒与个性化设置**：站内信未读汇总直达对应工序，支持邮件通知开关、个人 OpenAPI Key 管理、亮/暗色模式与多配色主题切换。
- **内置使用手册与开放文档**：基于 Fumadocs MDX 内嵌完整用户手册、OpenAPI 接入说明与 Webhook 指南（`/docs`）。

## 技术栈

| 类别       | 技术选型                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------- |
| 工具链     | [Vite Plus](https://viteplus.dev/)（`vp`，内置构建、测试、oxlint 与 oxfmt）                     |
| 前端框架   | React 19、TypeScript 5.9                                                                        |
| 样式与组件 | Tailwind CSS v4、shadcn/ui（`@base-ui/react`）、Lucide Icons                                    |
| 路由与数据 | React Router 7（文件路由）、TanStack Query v5                                                   |
| 表单与校验 | React Hook Form、Zod                                                                            |
| 专业视图   | `@xyflow/react`（工作流画布）、`@file-viewer/react`（多格式文件预览）、Fumadocs MDX（内置文档） |

## 目录结构

```text
longlian-oa-frontend/
├── src/
│   ├── pages/              # 文件系统自动路由页面
│   │   ├── dashboard/      # 协作工作台（planning / task-plaza / workshop / settings / org-admin）
│   │   ├── admin/          # 平台管理端（组织、管理员、存储统计、定时任务、版本发布）
│   │   └── docs/           # 内置使用手册与开放文档页面
│   ├── api/                # 按端别隔离的接口请求封装（/app、/orgadmin、/admin、/common）
│   ├── components/         # shadcn/ui 基础组件（ui/）与业务组件
│   ├── queries/            # TanStack Query 查询与缓存定义
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具函数与领域辅助逻辑
│   └── types/              # TypeScript 类型定义
├── docs/
│   ├── site/               # 内置 Fumadocs 文档源文件（MD / MDX）
│   └── design-system.md    # 设计系统与视觉规范
├── public/                 # 静态资源与文档截图
└── tools/                  # 路由生成、API 缓存与发布打包脚本
```

## 本地开发

日常开发、检查、测试与构建统一使用 `vp`（Vite Plus），仅首次安装依赖与激活 Git Hooks 使用 `pnpm install`。

```bash
git clone https://github.com/longlian-online/longlian-oa-frontend.git
cd longlian-oa-frontend

# 安装依赖并激活 Git Hooks
pnpm install

# 启动开发服务器（默认 http://localhost:5173）
vp dev
```

### 后端代理配置

开发服务器默认将 `/app`、`/orgadmin`、`/admin/*`、`/common` 接口代理到 `http://127.0.0.1:10003`（对应本地后端服务）。如需指向其他后端地址，可通过环境变量指定：

```bash
VITE_API_PROXY_TARGET=http://127.0.0.1:10003 vp dev
```

### 构建环境配置（正式 / 测试）

构建阶段通过 `VITE_APP_ENV` 显式区分环境，**未传入或值非法时直接终止构建**，避免误发到错误环境：

| 环境 | 环境标识 (`VITE_APP_ENV`) | 命令                | 发布与部署渠道                 | API 与 Umami 配置                                                                                                                               | 页面标题 / 图标                                                                |
| ---- | ------------------------- | ------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 正式 | `prod`                    | `vp run build:prod` | GitHub Actions（`v*.*.*` tag） | 在 `prod` Environment Variables 配置正式服 `VITE_API_BASE_URL`（必填）与正式服专用 `VITE_UMAMI_WEBSITE_ID`（及可选 `VITE_UMAMI_DOMAINS`）       | `白箱` / 白色方块（`/logo.webp`）                                              |
| 测试 | `test`                    | `vp run build:test` | GitHub Actions（`sit` 分支）   | 在 `sit` Environment Variables 单独配置测试服 `VITE_API_BASE_URL`（必填）与测试服专用 `VITE_UMAMI_WEBSITE_ID`（严禁与正式服共用或回落仓库变量） | `【测试】白箱` / 橙色方块（`/logo-test.webp`），使用手册同步带 `【测试】` 前缀 |
| 本地 | 默认 `dev`                | `vp dev`            | 本地开发                       | 默认不配置 `VITE_API_BASE_URL`（同源请求由 `VITE_API_PROXY_TARGET` 代理），默认不配置 `VITE_UMAMI_WEBSITE_ID`（不注入统计脚本）                 | `白箱` / 白色方块（如需本地预览测试态可传 `VITE_APP_ENV=test`）                |

> **环境隔离说明**：
>
> - `build:prod` 与 `build:test` 只负责注入和校验 `VITE_APP_ENV`，仍会继承当前执行环境中的 `VITE_API_BASE_URL`、`VITE_UMAMI_WEBSITE_ID` 与 `VITE_UMAMI_DOMAINS`。配置 GitHub Environments 时，务必将 `VITE_*` 独立配置在 `prod` / `sit` Environment 下并移除仓库级 `VITE_*` 变量，避免静默回落导致测试版请求正式服或埋点混用。
> - 未配置 `VITE_API_BASE_URL`（或为空）时，前端接口请求使用空前缀（同源相对路径，如 `/app/...`、`/common/...`），仅适用于与后端同域反代部署或本地 `vp dev` / `vp preview` 代理场景；正式与测试 CI 发布均强制要求非空 `VITE_API_BASE_URL`。

构建产物会在根目录生成 `version.json`（含 `version`、`buildTime`、`environment` 字段），便于部署核验与排查。正式发布打包（`vp run release:package`）会强制校验 `dist/version.json` 的 `environment` 为 `prod`，禁止将测试包作为正式包发布。

### 生产静态容器镜像与自动发布

仓库提供基于 Caddy（`caddy:2-alpine`）的非 root 生产静态镜像（[Dockerfile](./Dockerfile)、[Caddyfile](./Caddyfile)），监听 `:8080` 并提供 `/healthz` 探针、SPA 路由回退及分路径缓存策略：

```bash
# 1. 先构建静态产物（正式环境 build:prod，测试环境 build:test）
VITE_API_BASE_URL=https://api.example.com vp run build:prod

# 2. 构建并启动生产静态镜像
docker build -t longlian-oa-frontend:local .
docker run -d --rm --name shirohako-web -p 127.0.0.1:8080:8080 longlian-oa-frontend:local

# 3. 执行静态镜像冒烟校验（/healthz、/version.json、缓存头、SPA 回退、MIME）
node tools/verify-static-image.mjs http://127.0.0.1:8080 prod
```

[发布流水线](./.github/workflows/publish-frontend.yml) 使用与后端相同的 Docker Actions 构建镜像并推送至 GHCR 和 CNB。PR CI 会用正式构建产物启动真实容器，执行上面的冒烟校验。

- **正式发布**（稳定版本标签 `vX.Y.Z`）：GitHub 和 CNB Release 发布同一份 ZIP 及校验文件，镜像从该 ZIP 解压构建，标签为 `X.Y.Z`、`X.Y`、`latest`。
- **测试发布**（推送 `sit` 分支）：直接打包 `build:test` 的 `dist/`，仅推送 `sit-<7位SHA>`。
- 两个 Environment 分别配置 `CNB_REGISTRY_TOKEN`（`registry-package:rw`）。任一镜像仓库已存在固定版本标签时停止推送，避免覆盖。

过渡期保持仓库变量 `ENABLE_AUTO_DEPLOY` 未设置或为 `false`。镜像发布后在 `longlian-deploy` 手动更新 `<sit|prod>/shirohako-frontend/version.env` 中的 `IMAGE_TAG` 并同步 CNB。部署仓库接入后，在两个 Environment 配置 `DEPLOY_TRIGGER_TOKEN`（仅授权部署仓库的 Actions 读写），再将开关设为 `true`。双库推送成功后，流水线会通知部署仓库更新 `shirohako-frontend`。

### 常用命令

| 命令                | 说明                                                                |
| ------------------- | ------------------------------------------------------------------- |
| `vp dev`            | 启动本地开发服务器                                                  |
| `vp check`          | 一键执行格式检查、oxlint 与 TypeScript 类型检查                     |
| `vp test --run`     | 运行单元测试与组件测试                                              |
| `vp run build:prod` | 执行 `tsc` 类型校验并构建正式环境产物（`VITE_APP_ENV=prod`）        |
| `vp run build:test` | 执行 `tsc` 类型校验并构建测试环境产物（`VITE_APP_ENV=test`）        |
| `vp run build`      | 按当前 `VITE_APP_ENV`（`prod` 或 `test`）构建，缺少或非法时报错中止 |
| `vp run preview`    | 本地预览构建产物                                                    |

## 白箱生态仓库

| 仓库 / 站点                                                                     | 说明                                               |
| ------------------------------------------------------------------------------- | -------------------------------------------------- |
| [longlian-oa-frontend](https://github.com/longlian-online/longlian-oa-frontend) | 白箱 Web 前端应用与在线使用手册（本仓库）          |
| [longlian-oa-backend](https://github.com/longlian-online/longlian-oa-backend)   | 白箱后端服务（Spring Boot 3 + Java 21）            |
| [shirohako-site](https://github.com/longlian-online/shirohako-site)             | 白箱产品官网                                       |
| [ShiroHakoWebHook](https://github.com/longlian-online/ShiroHakoWebHook)         | 组织级 Webhook 接收示例（Go Gin + EdgeOne Makers） |
| [OpenAPI 在线文档](https://app.shirohako.cn/docs/openapi)                       | 开放接口与自动化接入文档                           |

## 联系与接入

如需领取公有实例建组邀请码或交流自托管部署，可联系 QQ：`3474790137`（添加时备注「白箱 + 社团或汉化组名称」）。

## 许可证

本项目以 [Apache License 2.0](./LICENSE) 协议开源。

Copyright 2025-2026 longlian-online
