<p align="center">
  <img src="public/logo.svg" alt="Maritime GIS Logo" width="120" />
</p>

<h1 align="center">Maritime GIS</h1>

<p align="center">
  <strong>WebGIS 海事地图系统 — Maritime Information Collection & GIS Visualization System</strong>
</p>

<p align="center">
  基于 Next.js 16 + Leaflet + Prisma + z-ai-web-dev-sdk 构建的<br/>
  海事信息采集、GIS 可视化与溯源系统<br/>
  <br/>
  <a href="#快速开始">快速开始</a> ·
  <a href="#主要功能">主要功能</a> ·
  <a href="#api-端点">API 端点</a> ·
  <a href="#项目结构">项目结构</a> ·
  <a href="#文档">文档</a>
</p>

---

## 简介 | About

Maritime GIS 是一个面向航海安全与海事信息管理的 WebGIS 平台。系统通过 AI Agent 自动采集全球海事通告数据（覆盖 echart.cn、NOAA、NGA 等权威数据源），经统一数据管道解析、标准化后，在交互式航海图上进行 GIS 可视化展示。管理后台提供数据源管理、采集调度、通告审核、用户权限等全套运维能力。

> Maritime GIS is a WebGIS platform for navigational safety and maritime information management. It uses AI Agents to automatically collect global maritime notice data from authoritative sources (echart.cn, NOAA, NGA, etc.), processes them through a unified data pipeline, and visualizes them on an interactive nautical chart. The admin dashboard provides full operational capabilities including data source management, crawl scheduling, notice review, and user access control.

## 技术栈 | Tech Stack

| 层级 | 技术 | 版本 |
|------|------|------|
| **框架** | Next.js (App Router) | 16.x |
| **语言** | TypeScript | 5.x |
| **地图引擎** | Leaflet + ESRI Ocean / OpenSeaMap | 1.9.x |
| **UI 组件** | shadcn/ui (New York) + Tailwind CSS 4 | — |
| **ORM / 数据库** | Prisma + SQLite | 6.x |
| **状态管理** | Zustand + TanStack Query | — |
| **认证** | NextAuth.js v4 (Credentials + JWT) | 4.x |
| **AI SDK** | z-ai-web-dev-sdk (LLM / VLM / Web Search) | 0.0.17 |
| **Agent 微服务** | Bun + Hono | — |
| **测试** | Vitest + Testing Library | 4.x |
| **图标** | Lucide React | — |

## 快速开始 | Quick Start

### 前置要求 | Prerequisites

| 工具 | 版本 | 说明 |
|------|------|------|
| Node.js | >= 18 | Next.js 运行时 |
| Bun | >= 1.0 | Agent 微服务运行时 |
| Git | — | 版本管理 |

### 安装与启动 | Install & Run

```bash
# 1. 克隆项目
git clone <repo-url> && cd my-project

# 2. 安装依赖（主项目）
npm install

# 3. 安装依赖（Agent 微服务）
cd mini-services/maritime-agent && bun install && cd ../..

# 4. 配置环境变量
cp .env.example .env
# 编辑 .env，设置 DATABASE_URL、NEXTAUTH_SECRET、NEXTAUTH_URL

# 5. 初始化数据库
npx prisma db push
npx prisma generate
bun run src/lib/seed.ts

# 6. 启动主服务（端口 3000）
npm run dev

# 7. 启动 Agent 微服务（端口 3003，新终端）
cd mini-services/maritime-agent && bun run dev
```

### 默认账号 | Default Account

| 角色 | 邮箱 | 密码 |
|------|------|------|
| 系统管理员 | `admin@maritime.com` | `admin123` |

### 常用脚本 | Scripts

```bash
npm run dev          # 启动开发服务器 (端口 3000)
npm run lint         # ESLint 代码检查
npm run test         # 运行 Vitest 测试 (63 tests)
npm run test:watch   # 测试 watch 模式
npm run test:coverage # 测试覆盖率报告
npm run db:push      # 推送 Prisma Schema 到数据库
npm run db:generate  # 生成 Prisma Client
npm run db:migrate   # 运行数据库迁移
npm run db:reset     # 重置数据库
```

### 端口规划 | Port Mapping

| 服务 | 端口 | 技术栈 | 说明 |
|------|------|--------|------|
| Next.js 主服务 | 3000 | Node.js | 前端 + API Routes |
| Agent 微服务 | 3003 | Bun + Hono | AI 数据采集 + 解析 |
| 数据库 | SQLite | 文件存储 | `db/custom.db` |
| Caddy 网关 | 81 | Caddy | 反向代理（生产环境） |

## 主要功能 | Key Features

### 1. 交互式海事地图 | Interactive Maritime Map

- **ESRI Ocean 航海图底图** — 专业航海图风格底图，含深海测深、航线标注
- **OpenSeaMap 海图叠加层** — 端口、浮标、灯塔等航海标注
- **GeoJSON 标注层** — 通告点位按类型/严重级别着色展示
- **地图工具栏** — 缩放、全屏、鼠标坐标实时显示
- **图层面板** — 左侧 300px 树状面板，按通告类型、严重级别、数据源筛选
- **地图图例** — 颜色与图标说明

### 2. 多源数据采集 | Multi-Source Data Collection

系统支持 15 个预定义数据源，覆盖中国、美国、英国等主要航海国家：

| 数据源类型 | 数量 | 说明 |
|-----------|------|------|
| `echart_cn` | 1 | 中国海事航海通告 (notice.echart.cn)，VLM 图片识别 |
| `noaa` | 2 | 美国 NOAA 航海通告，site: 限定搜索 |
| `web_search` | 10 | 全球海事通告 Web 搜索 |
| `pdf_list` | 2 | PDF 格式航海通告，VLM 内容提取 |
| `nga_chart_cor` | — | NGA Chart Corrections 航图改正 |

### 3. 5 种解析器 | 5 Parsers

解析器采用插件化注册机制（`ParserRegistry`），支持自动注册和按名称调用：

| Parser | 类名 | 数据源 | 处理方式 |
|--------|------|--------|----------|
| `echart_cn` | `EchartCnParser` | notice.echart.cn | VLM 图片识别 |
| `noaa` | `NoaaParser` | NOAA | site: 限定搜索 + LLM 解析 |
| `pdf_list` | `PdfParser` | PDF 通告 | VLM PDF 提取 |
| `web_search` | `SearchParser` | Web 搜索 | z-ai-web-dev-sdk 搜索 |
| `nga_chart_cor` | `NgaChartCorParser` | NGA | 结构化数据解析 |

### 4. 统一数据管道 | Unified Pipeline

数据管道引擎（`src/lib/pipeline/engine.ts`）实现 6 阶段处理流程：

```
acquire → store_raw → parse → normalize → store → done
```

每个阶段记录状态、耗时和错误信息，支持 `PipelineRun` 全链路追溯。

### 5. 管理后台 | Admin Dashboard

6 个管理标签页，提供完整的后台运维能力：

| Tab | 功能 |
|-----|------|
| 数据源管理 | CRUD 操作、启用/禁用、一键采集、调度配置 |
| 国家/地区 | 数据源按国家/海域分组统计 |
| 系统状态 | 通告总数、分类统计、Agent 健康、审计日志 |
| 用户管理 | 用户列表、角色分配（4 种角色）、启用/禁用 |
| 采集任务 | CrawlLog 采集日志、调度器状态、手动重载 |
| 通告审核 | 待审列表、单条审核/驳回、批量审核 |

### 6. 认证与权限 | Authentication & Authorization

- **NextAuth.js v4** — Credentials Provider + JWT 会话
- **4 种用户角色**：
  - `navigator` — 航海员（查看地图与通告）
  - `fleet_manager` — 舰队管理员（管理通告和 Agent）
  - `data_admin` — 数据管理员（管理数据源和采集）
  - `sysadmin` — 系统管理员（全部权限）

### 7. 数据导出 | Data Export

- **GeoJSON 导出** — `GET /api/maritime/notices/export/geojson`（支持 bbox 过滤）
- **CSV 导出** — `GET /api/maritime/notices/export/csv`（支持多条件筛选）
- **GeoJSON API** — `GET /api/maritime/notices/geojson`（地图实时数据源）

## API 端点 | API Endpoints

> 共 35+ 个 API 端点，分为 4 组。以下列出所有已实现的端点。

### Maritime API (`/api/maritime/*`)

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET` | `/api/maritime/notices` | 通告列表（分页、搜索、多维筛选） |
| `GET` | `/api/maritime/notices/[id]` | 通告详情 |
| `PUT` | `/api/maritime/notices/[id]` | 更新通告状态 |
| `DELETE` | `/api/maritime/notices/[id]` | 删除通告 |
| `POST` | `/api/maritime/notices/batch` | 批量保存通告（含去重检测） |
| `GET` | `/api/maritime/notices/geojson` | GeoJSON 数据（地图实时源，支持 bbox） |
| `GET` | `/api/maritime/notices/export/geojson` | 导出 GeoJSON 文件 |
| `GET` | `/api/maritime/notices/export/csv` | 导出 CSV 文件 |
| `GET` | `/api/maritime/notices/[id]/verify` | 验证通告 |
| `GET` | `/api/maritime/stats` | 通告统计 |
| `GET/POST` | `/api/maritime/agents` | Agent 列表 / 创建 Agent |
| `GET/PUT/DELETE` | `/api/maritime/agents/[id]` | Agent 详情 / 更新 / 删除 |
| `POST` | `/api/maritime/agents/[id]/run` | 手动运行 Agent |
| `POST` | `/api/maritime/pipeline` | 执行数据管道 |
| `GET` | `/api/maritime/pipeline` | 管道运行历史 |
| `GET` | `/api/maritime/pipeline/[id]` | 管道运行详情 |
| `POST` | `/api/maritime/run-predefined` | 运行预定义数据源（代理至 Agent 服务） |
| `GET` | `/api/maritime/sources` | 数据源列表 |
| `POST` | `/api/maritime/parse-chart-cor` | 解析航图改正数据 |

### Admin API (`/api/admin/*`)

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET` | `/api/admin/stats` | 系统统计概览 |
| `GET/PUT` | `/api/admin/config` | 系统配置读写 |
| `GET/POST` | `/api/admin/sources` | 数据源列表 / 创建数据源 |
| `GET/PUT/DELETE` | `/api/admin/sources/[id]` | 数据源详情 / 更新 / 删除 |
| `GET` | `/api/admin/countries` | 国家列表 |
| `GET` | `/api/admin/regions` | 区域列表 |
| `GET` | `/api/admin/users` | 用户列表 |
| `PUT` | `/api/admin/users/[id]` | 更新用户角色/状态 |
| `GET` | `/api/admin/crawl-logs` | 采集日志列表 |
| `GET` | `/api/admin/crawl-logs/[id]` | 采集日志详情 |
| `POST` | `/api/admin/run/[id]` | 手动运行数据源采集 |
| `POST` | `/api/admin/parse` | 手动触发解析 |
| `GET` | `/api/admin/scheduler/status` | 调度器状态 |
| `POST` | `/api/admin/scheduler/reload` | 重载调度器 |
| `GET` | `/api/admin/notices/review` | 待审通告列表 |
| `POST` | `/api/admin/notices/review` | 审核单条通告 |
| `POST` | `/api/admin/notices/review/batch` | 批量审核（verify/reject） |
| `POST` | `/api/admin/notices/[id]/verify` | 验证通告 |

### Auth API (`/api/auth/*`)

| 方法 | 端点 | 说明 |
|------|------|------|
| `POST` | `/api/auth/register` | 用户注册 |
| `GET` | `/api/auth/me` | 当前登录用户信息 |
| `*` | `/api/auth/[...nextauth]` | NextAuth.js 认证端点 |

### Agent 微服务 API (`mini-services/maritime-agent`)

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET` | `/api/sources` | 预定义数据源列表 |
| `GET` | `/api/sources/[id]` | 数据源详情 |
| `POST` | `/api/run/[id]` | 运行指定数据源 |
| `POST` | `/api/run-pdf` | 运行 PDF 数据源 |
| `POST` | `/api/run-custom` | 自定义采集任务 |
| `GET` | `/api/health` | 健康检查 |

## 项目结构 | Project Structure

```
my-project/
├── src/                              # 主项目源代码
│   ├── app/                          # Next.js App Router 页面与 API
│   │   ├── layout.tsx                # 根布局（SessionProvider + 主题）
│   │   ├── page.tsx                  # 首页 — 海事地图主界面
│   │   ├── globals.css               # 全局样式（Tailwind CSS 4）
│   │   ├── collect/
│   │   │   └── page.tsx              # 数据采集页面
│   │   ├── admin/
│   │   │   └── page.tsx              # 管理后台页面
│   │   └── api/                      # API 路由
│   │       ├── maritime/             # Maritime API (11 个端点)
│   │       │   ├── notices/          # 通告 CRUD + 导出
│   │       │   │   ├── route.ts
│   │       │   │   ├── [id]/route.ts
│   │       │   │   ├── batch/route.ts
│   │       │   │   ├── geojson/route.ts
│   │       │   │   └── export/
│   │       │   │       ├── csv/route.ts
│   │       │   │       └── geojson/route.ts
│   │       │   ├── agents/           # Agent 管理
│   │       │   │   ├── route.ts
│   │       │   │   └── [id]/
│   │       │   │       ├── route.ts
│   │       │   │       └── run/route.ts
│   │       │   ├── pipeline/         # 数据管道
│   │       │   │   ├── route.ts
│   │       │   │   └── [id]/route.ts
│   │       │   ├── sources/route.ts
│   │       │   ├── stats/route.ts
│   │       │   ├── run-predefined/route.ts
│   │       │   └── parse-chart-cor/route.ts
│   │       ├── admin/                # Admin API (16 个端点)
│   │       │   ├── stats/route.ts
│   │       │   ├── config/route.ts
│   │       │   ├── sources/
│   │       │   │   ├── route.ts
│   │       │   │   └── [id]/route.ts
│   │       │   ├── users/
│   │       │   │   ├── route.ts
│   │       │   │   └── [id]/route.ts
│   │       │   ├── countries/route.ts
│   │       │   ├── regions/route.ts
│   │       │   ├── crawl-logs/
│   │       │   │   ├── route.ts
│   │       │   │   └── [id]/route.ts
│   │       │   ├── run/[id]/route.ts
│   │       │   ├── parse/route.ts
│   │       │   ├── scheduler/
│   │       │   │   ├── status/route.ts
│   │       │   │   └── reload/route.ts
│   │       │   └── notices/
│   │       │       ├── review/
│   │       │       │   ├── route.ts
│   │       │       │   └── batch/route.ts
│   │       │       └── [id]/verify/route.ts
│   │       └── auth/                 # Auth API (3 个端点)
│   │           ├── register/route.ts
│   │           ├── me/route.ts
│   │           └── [...nextauth]/route.ts
│   ├── components/                   # 组件
│   │   ├── maritime/                 # 海事业务组件 (17 个)
│   │   │   ├── MaritimeMap.tsx       # 主地图组件 (Leaflet)
│   │   │   ├── AppHeader.tsx         # 顶部导航栏
│   │   │   ├── MapToolbar.tsx        # 地图工具栏
│   │   │   ├── MapLegend.tsx         # 地图图例
│   │   │   ├── LayerPanel.tsx        # 图层筛选面板
│   │   │   ├── NoticeListPanel.tsx   # 通告列表面板
│   │   │   ├── NoticeDetailPanel.tsx # 通告详情面板
│   │   │   ├── NoticeFilters.tsx     # 通告搜索筛选
│   │   │   ├── AgentPanel.tsx        # Agent 管理面板
│   │   │   ├── AgentStatusBadge.tsx  # Agent 状态徽标
│   │   │   ├── AddAgentDialog.tsx    # 创建 Agent 对话框
│   │   │   ├── AdminPanel.tsx        # 管理后台面板
│   │   │   ├── PipelinePanel.tsx     # 数据管道面板
│   │   │   ├── StageDetailPanel.tsx  # 管道阶段详情
│   │   │   ├── ParsePreview.tsx      # 解析结果预览
│   │   │   ├── StatsBar.tsx          # 统计状态栏
│   │   │   ├── CollectSidebar.tsx    # 采集侧边栏
│   │   │   └── types.ts              # 业务类型定义
│   │   ├── auth/                     # 认证组件
│   │   │   ├── LoginDialog.tsx       # 登录对话框
│   │   │   └── SessionProvider.tsx   # NextAuth Session Provider
│   │   └── ui/                       # shadcn/ui 基础组件 (45+)
│   ├── lib/                          # 工具库
│   │   ├── db.ts                     # Prisma 数据库客户端
│   │   ├── auth.ts                   # NextAuth 配置
│   │   ├── seed.ts                   # 数据库种子数据
│   │   ├── utils.ts                  # 通用工具函数
│   │   ├── maritime/                 # 海事业务工具
│   │   │   ├── constants.ts          # 常量定义（预定义数据源）
│   │   │   ├── api-client.ts         # API 客户端
│   │   │   ├── utils.ts              # 业务工具函数
│   │   │   └── index.ts              # Barrel export
│   │   ├── parsers/                  # 解析器抽象层
│   │   │   ├── types.ts              # Parser 类型定义
│   │   │   ├── base-parser.ts        # BaseSourceParser / BaseDataParser
│   │   │   ├── registry.ts           # ParserRegistry 注册表
│   │   │   ├── pdf-parser.ts         # PDF 解析器
│   │   │   ├── webpage-parser.ts     # 网页解析器
│   │   │   ├── search-parser.ts      # 搜索解析器
│   │   │   ├── nga-chart-cor-parser.ts # NGA 航图改正解析器
│   │   │   ├── nga-sample-data.ts    # NGA 示例数据
│   │   │   └── index.ts              # 自动注册 + Barrel export
│   │   └── pipeline/                 # 数据管道引擎
│   │       ├── engine.ts             # 管道执行引擎
│   │       ├── adapter.ts            # Prisma 适配器
│   │       └── geojson-schema.ts     # GeoJSON Schema 定义
│   ├── hooks/                        # React Hooks
│   │   ├── use-toast.ts
│   │   └── use-mobile.ts
│   └── __tests__/                    # 测试文件
│       ├── api/
│       │   ├── admin-api.test.ts
│       │   ├── maritime-notices.test.ts
│       │   └── p1-features.test.ts
│       └── ...
│
├── modules/                          # 独立子模块
│   ├── geo-map/                      # @marinegis/geo-map — 可复用地图组件
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts              # Barrel export
│   │       ├── types.ts              # 地图类型定义
│   │       ├── components/
│   │       │   ├── GeoMap.tsx        # Leaflet 地图核心组件
│   │       │   ├── MapToolbar.tsx    # 地图工具栏
│   │       │   ├── TileLayerPresets.tsx # 底图预设
│   │       │   └── MapLegend.tsx     # 地图图例
│   │       ├── hooks/
│   │       │   └── useMapResize.ts   # 地图自适应 Hook
│   │       └── utils/
│   │           ├── cn.ts             # 样式工具
│   │           ├── center.ts         # 地图中心点计算
│   │           ├── clustering.ts     # 聚类工具
│   │           └── geo.ts            # 地理计算工具
│   │
│   ├── data-crawler/                 # @marinegis/data-crawler — 数据采集框架
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts              # Barrel export
│   │       ├── types.ts              # 数据类型定义
│   │       ├── base-parser.ts        # 基础解析器
│   │       ├── registry.ts           # 解析器注册表
│   │       ├── parsers/
│   │       │   ├── index.ts
│   │       │   ├── webpage-parser.ts # 网页解析器
│   │       │   ├── pdf-parser.ts     # PDF 解析器
│   │       │   └── search-parser.ts  # 搜索解析器
│   │       └── utils/
│   │           ├── http.ts           # HTTP 工具
│   │           ├── html.ts           # HTML 解析工具
│   │           └── geo.ts            # 地理编码工具
│   │
│   └── geo-pipeline/                 # @marinegis/geo-pipeline — 数据管道引擎
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts              # Barrel export
│           ├── pipeline/
│           │   ├── engine.ts         # 管道引擎
│           │   ├── stages.ts         # 阶段定义
│           │   ├── types.ts          # 管道类型
│           │   ├── adapters/
│           │   │   └── prisma-adapter.ts # Prisma 存储适配器
│           │   └── index.ts
│           └── geojson/
│               ├── types.ts          # GeoJSON 类型
│               ├── builders.ts       # GeoJSON 构建器
│               ├── validators.ts     # GeoJSON 验证器
│               └── index.ts
│
├── mini-services/                    # 微服务
│   └── maritime-agent/               # Agent 采集服务 (Bun + Hono)
│       ├── package.json
│       ├── bun.lock
│       ├── index.ts                  # Hono 服务入口
│       ├── prisma.ts                 # Prisma 客户端
│       ├── test-server.ts            # 测试服务器
│       └── start.sh                  # 启动脚本
│
├── prisma/                           # Prisma ORM
│   └── schema.prisma                 # 数据库 Schema (8 个模型)
│
├── db/                               # 数据库文件
│   ├── custom.db                     # SQLite 数据库文件
│   └── system-config.json            # 系统配置文件
│
├── docs/                             # 项目文档
│   ├── README.md                     # 文档中心
│   ├── index.md                      # 文档索引
│   ├── 01-user-stories.md            # 用户故事 (19 个)
│   ├── 02-architecture-v2.md         # 技术架构设计
│   ├── 03-api-design-v2.md           # API 设计文档 (40+ 端点)
│   ├── 04-data-sources.md            # 数据源调研 (10 个数据源)
│   ├── 05-deployment.md              # 部署指南
│   ├── 06-acceptance.md              # 验收标准
│   ├── DELIVERY.md                   # 交付报告
│   ├── test-report.md                # 集成测试报告 (15/15 PASS)
│   ├── deployment-checklist.md       # 部署检查清单
│   └── research/                     # 数据源调研资料 (9 个 JSON)
│       ├── README.md
│       ├── research_echart.json
│       ├── research_echart_page.json
│       ├── research_noaa.json
│       ├── research_noaa2.json
│       ├── research_noaa_page.json
│       ├── research_nga.json
│       ├── research_nga_swagger.json
│       └── research_msa.json
│
├── scripts/                          # 运维脚本
│   ├── setup.sh                      # 环境初始化
│   ├── dev.sh                        # 开发环境启动
│   ├── prod.sh                       # 生产环境启动
│   ├── stop.sh                       # 停止服务
│   └── healthcheck.sh                # 健康检查
│
├── examples/                         # 示例代码
│   └── websocket/
│       ├── server.ts                 # WebSocket 服务端示例
│       └── frontend.tsx              # WebSocket 前端示例
│
├── public/                           # 静态资源
│   ├── logo.svg                      # 项目 Logo
│   └── robots.txt                    # 搜索引擎爬虫配置
│
├── .env.example                      # 环境变量模板
├── Caddyfile                         # Caddy 反向代理配置
├── components.json                   # shadcn/ui 配置
├── ecosystem.config.cjs              # PM2 进程管理配置
├── next.config.ts                    # Next.js 配置
├── package.json                      # 主项目依赖
├── tailwind.config.ts                # Tailwind CSS 配置
├── tsconfig.json                     # TypeScript 配置
├── vitest.config.ts                  # Vitest 测试配置
├── vitest.setup.ts                   # Vitest 测试环境
├── eslint.config.mjs                 # ESLint 配置
├── postcss.config.mjs                # PostCSS 配置
└── bun.lock                          # Bun 锁文件
```

## 数据模型 | Data Models

系统使用 **8 个 Prisma 数据模型**，定义于 `prisma/schema.prisma`：

| 模型 | 说明 | 主要字段 |
|------|------|----------|
| `User` | 用户 | email, role(4种), isActive |
| `MaritimeAgent` | 采集代理 | name, sourceType, status, schedule, noticeCount |
| `MaritimeNotice` | 海事通告 | title, noticeType, severity, lat/lng, geojson, isVerified |
| `DataSource` | 数据源 | name, sourceType, crawlConfig, crawlInterval, schedule |
| `CrawlLog` | 采集日志 | sourceId, status, noticeCount, parserUsed, elapsedMs |
| `RawDataSource` | 原始数据 | sourceUrl, format, rawContent, parsedData, normalizedData |
| `PipelineRun` | 管道运行 | status, stage, progress, rawCount, savedCount |
| `AuditLog` | 审计日志 | action, level, details |

## 系统架构 | Architecture

```
┌─────────────────────────────────────────────────────────┐
│  客户端层 (Browser)                                      │
│  ┌──────────┬───────────┬──────────┬────────────────┐   │
│  │ MapPanel │AgentPanel │AdminPanel│ NoticeList     │   │
│  │ (Leaflet)│(Agents)   │(6 Tabs)  │ + LoginDialog  │   │
│  └────┬─────┴─────┬─────┴────┬─────┴───────┬────────┘   │
├───────┴───────────┴──────────┴─────────────┴────────────┤
│  Next.js App Router (Port 3000)                         │
│  /api/maritime/* │ /api/admin/* │ /api/auth/*           │
├─────────────────────────────────────────────────────────┤
│  Prisma ORM + SQLite (db/custom.db)                     │
│  User │ MaritimeAgent │ MaritimeNotice │ DataSource │    │
│  CrawlLog │ RawDataSource │ PipelineRun │ AuditLog      │
├─────────────────────────────────────────────────────────┤
│  Agent 采集服务 (Hono + Bun, Port 3003)                 │
│  ┌──────────────────────────────────────────────────┐   │
│  │  Parser 抽象层                                    │   │
│  │  EchartCnParser │ NoaaParser │ PdfParser │       │   │
│  │  SearchParser   │ NgaChartCorParser              │   │
│  └──────────────────────────────────────────────────┘   │
│  AI 能力层: Web Search │ Page Reader │ VLM │ LLM       │
└─────────────────────────────────────────────────────────┘
```

## 测试 | Testing

项目使用 **Vitest** 进行测试，共 **63 个测试用例**，全部通过：

```bash
# 运行所有测试
npm run test

# 监听模式
npm run test:watch

# 覆盖率报告
npm run test:coverage
```

测试文件：

| 文件 | 覆盖范围 |
|------|----------|
| `src/__tests__/api/p1-features.test.ts` | P1 核心功能测试 |
| `src/__tests__/api/maritime-notices.test.ts` | 通告 API 测试 |
| `src/__tests__/api/admin-api.test.ts` | 管理 API 测试 |

## 文档 | Documentation

| 文档 | 路径 | 说明 |
|------|------|------|
| 文档中心 | [`docs/index.md`](docs/index.md) | 文档索引与系统状态总览 |
| 用户故事 | [`docs/01-user-stories.md`](docs/01-user-stories.md) | 4 个角色、19 个用户故事（P0/P1/P2） |
| 技术架构 | [`docs/02-architecture-v2.md`](docs/02-architecture-v2.md) | 分层架构、Parser 设计、认证设计 |
| API 设计 | [`docs/03-api-design-v2.md`](docs/03-api-design-v2.md) | 40+ API 端点详细定义 |
| 数据源调研 | [`docs/04-data-sources.md`](docs/04-data-sources.md) | 10 个数据源分析与优先级矩阵 |
| 部署指南 | [`docs/05-deployment.md`](docs/05-deployment.md) | 环境配置、生产部署、Caddy 配置 |
| 验收标准 | [`docs/06-acceptance.md`](docs/06-acceptance.md) | 功能验收清单（PASS/FAIL） |
| 交付报告 | [`docs/DELIVERY.md`](docs/DELIVERY.md) | 全功能交付报告 |
| 测试报告 | [`docs/test-report.md`](docs/test-report.md) | 15 项端到端集成测试结果 |
| 部署清单 | [`docs/deployment-checklist.md`](docs/deployment-checklist.md) | 生产部署检查清单 |

## 环境变量 | Environment Variables

参见 [`.env.example`](.env.example)：

| 变量 | 必填 | 说明 |
|------|------|------|
| `DATABASE_URL` | 是 | SQLite 数据库路径，如 `file:/home/z/my-project/db/custom.db` |
| `NEXTAUTH_SECRET` | 是 | NextAuth JWT 密钥（`openssl rand -base64 32` 生成） |
| `NEXTAUTH_URL` | 是 | 应用 URL，如 `http://localhost:3000` |
| `AGENT_SERVICE_URL` | 否 | Agent 服务地址，默认 `http://localhost:3003` |
| `AGENT_SERVICE_PORT` | 否 | Agent 服务端口，默认 `3003` |

## 通告类型 | Notice Types

系统支持以下海事通告分类：

| 类型 | 标识 | 说明 |
|------|------|------|
| 航行警告 | `navigational_warning` | 航道障碍、助航设施异常等 |
| 改正通告 | `correction_notice` | 海图改正、出版物更新 |
| 海事公告 | `maritime_advisory` | 一般性海事信息 |
| 天气警告 | `weather_warning` | 热带气旋、大浪等恶劣天气 |
| 禁航区 | `restricted_area` | 军事演习、施工禁航 |
| 海图改正 | `chart_correction` | 数字/纸质海图更新 |
| 海盗警告 | `piracy_warning` | 海盗活动预警 |
| 搜救信息 | `search_and_rescue` | SAR 搜救行动 |
| 军事演习 | `military_exercise` | 射击演习、禁航通告 |
| 环境信息 | `environmental` | 溢油、赤潮等海洋环境 |

## 严重级别 | Severity Levels

| 级别 | 标识 | 颜色 | 说明 |
|------|------|------|------|
| 紧急 | `emergency` | 红色 | 立即威胁航行安全 |
| 警告 | `warning` | 橙色 | 潜在航行风险 |
| 建议 | `advisory` | 黄色 | 一般性建议信息 |
| 信息 | `info` | 蓝色 | 仅供参考 |

## 更新日志 | Changelog

### v2.0 (2025-07-12)

- **UI 重构**: ESRI Ocean 航海图 + OpenSeaMap 叠加层 + 深海蓝主题
- **认证系统**: NextAuth.js CredentialsProvider + JWT + 4 角色
- **Parser 抽象层**: `src/lib/parsers/` + 5 种 Parser 自动注册
- **中国数据源**: echart.cn 专用 Parser（VLM 图片识别）+ 真实采集验证
- **NOAA 数据源**: NOAA 专用 Parser（site: 限定搜索）
- **NGA 数据源**: NGA Chart Corrections Parser + 示例数据
- **管理后台增强**: 6 Tab（数据源/国家地区/系统状态/用户管理/采集任务/通告审核）
- **采集调度**: 自动定时采集 + CrawlLog 采集日志 + 调度器管理
- **通告审核**: 审核列表 + 单条审核/驳回 + 批量审核
- **数据管道**: 6 阶段管道引擎 + 全链路追溯
- **代码质量**: ESLint 0 errors, Vitest 63/63 tests passed

### v1.0 — Phase 2

- 管理后台（数据源/国家地区/系统状态 3 Tab）
- PDF 抓取支持（VLM 内容提取）
- 代码模块化重构
- 12 个预定义数据源（含 2 个 PDF 源）

### v1.0 — Phase 1

- Leaflet 地图 + CartoDB 暗色底图
- AI Agent 采集（web_search）
- 通告列表 + 详情展示
- 筛选 + 统计
- GeoJSON 输出

## 许可证 | License

Private — All rights reserved.

---

<p align="center">
  Built with Next.js 16 · Leaflet · Prisma · Tailwind CSS 4 · shadcn/ui<br/>
  <strong>Maritime GIS — WebGIS 海事地图系统</strong>
</p>
