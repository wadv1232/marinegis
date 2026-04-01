# WebGIS 海事地图系统 — 文档中心

> **项目名称**: Maritime GIS (海事信息采集与GIS可视化系统)  
> **技术栈**: Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui + Leaflet + Prisma + SQLite  
> **Agent 服务**: Bun + Hono + z-ai-web-dev-sdk  
> **版本**: v2.0  
> **最后更新**: 2025-07-12  

---

## 项目概述

基于 Next.js 16 + Leaflet + Prisma + z-ai-web-dev-sdk 构建的**海事信息采集、GIS可视化与溯源系统**。系统通过 AI Agent 自动采集全球海事通告数据，解析结构化 GIS 信息，并在交互式航海图上可视化展示。

### 核心能力

- 🗺️ **航海图地图展示**: ESRI Ocean 航海图底图 + OpenSeaMap 海图标注叠加
- 🤖 **AI 数据采集**: 15个预定义数据源，4种Parser（echart_cn、noaa、pdf_list、web_search）
- 📄 **多格式解析**: 网页抓取 + PDF提取 + API对接 + VLM图片识别
- 🔐 **认证与权限**: NextAuth.js 登录注册，4种角色权限控制
- 📊 **管理后台**: 数据源管理、国家/地区、系统状态、用户管理、采集任务、通告审核 6个Tab
- 🔍 **搜索筛选**: 全文搜索、类型/严重级别/区域多维度筛选

---

## 快速开始

### 前置要求

| 工具 | 版本 | 用途 |
|------|------|------|
| Node.js | ≥ 18 | Next.js 运行时 |
| Bun | ≥ 1.0 | Agent 服务运行时 |
| SQLite | 内置 | 数据库（Prisma 管理） |

### 环境配置

```bash
# 1. 克隆项目
git clone <repo-url> && cd my-project

# 2. 安装依赖（主项目）
npm install

# 3. 安装依赖（Agent 服务）
cd mini-services/maritime-agent && bun install && cd ../..

# 4. 配置环境变量
cp .env.example .env
# 编辑 .env，设置 DATABASE_URL、NEXTAUTH_SECRET、NEXTAUTH_URL

# 5. 初始化数据库
npx prisma db push
npx prisma generate
bun run src/lib/seed.ts

# 6. 启动服务
# 终端1: Next.js 主服务 (端口 3000)
npm run dev

# 终端2: Agent 采集服务 (端口 3003)
cd mini-services/maritime-agent && bun run dev
```

### 默认账号

- **管理员**: admin@maritime.com / admin123

详见 [部署指南](./05-deployment.md)

---

## 系统架构概览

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
│  User │ MaritimeAgent │ MaritimeNotice │ DataSource │ CrawlLog │
├─────────────────────────────────────────────────────────┤
│  Agent 采集服务 (Hono + Bun, Port 3003)                 │
│  ┌──────────────────────────────────────────────────┐   │
│  │  Parser 抽象层                                    │   │
│  │  EchartCnParser │ NoaaParser │ PdfParser │ Search  │   │
│  └──────────────────────────────────────────────────┘   │
│  AI 能力层: Web Search │ Page Reader │ VLM │ LLM       │
│  15个预定义数据源 | 4个注册 Parser                     │
└─────────────────────────────────────────────────────────┘
```

### 端口规划

| 服务 | 端口 | 技术栈 | 说明 |
|------|------|--------|------|
| Next.js 主服务 | 3000 | Node.js | 前端 + API Routes |
| Agent 采集服务 | 3003 | Bun | 数据采集 + AI 解析 |
| 数据库 | SQLite | 文件 | db/custom.db |
| Caddy 网关 | 81 | Caddy | 反向代理（生产环境） |

---

## 文档目录

### 核心文档

| 编号 | 文档 | 说明 |
|------|------|------|
| 01 | [用户故事](./01-user-stories.md) | 4个角色定义、19个用户故事（P0/P1/P2）、验收标准、差距分析 |
| 02 | [技术架构](./02-architecture-v2.md) | 分层架构、数据源抽象层（5种Parser）、认证设计、数据库扩展、安全设计 |
| 03 | [API 设计](./03-api-design-v2.md) | 40+ API端点、请求/响应格式、认证权限标注 |
| 04 | [数据源调研](./04-data-sources.md) | 10个数据源分析、优先级矩阵、采集调度建议 |
| 05 | [部署指南](./05-deployment.md) | 环境配置、数据库初始化、服务启动、生产部署、Caddy 配置 |
| 06 | [验收标准](./06-acceptance.md) | 功能验收清单（PASS/FAIL 状态标注） |

### 报告文档

| 文档 | 说明 |
|------|------|
| [交付报告](./DELIVERY.md) | 全功能交付报告（含所有已完成功能清单） |
| [集成测试报告](./test-report.md) | 15项端到端集成测试结果（15/15 PASS） |
| [工作日志](./worklog.md) | 文档组织工作日志 |

### 研究资料

[research/](./research/) 目录包含各数据源的原始调研数据（9个JSON文件）。

详见 [research/README.md](./research/README.md)

---

## 当前系统状态

### 已完成功能

| 模块 | 功能 | 状态 |
|------|------|------|
| **地图显示** | ESRI Ocean 航海图底图 + OpenSeaMap 海图标注 | ✅ |
| **地图交互** | 缩放/拖拽/弹窗/全屏/鼠标坐标 | ✅ |
| **图层面板** | 左侧300px树状图层面板（通告类型/严重级别/数据源） | ✅ |
| **通告展示** | 右侧滑出列表面板 + 详情面板 | ✅ |
| **搜索过滤** | 全文搜索（title/summary/seaArea/country/sourceName） | ✅ |
| **Agent 管理** | 预定义来源列表 + 自定义Agent创建/运行 | ✅ |
| **数据源管理** | CRUD 操作 + 启用/禁用 + 一键采集 | ✅ |
| **管理后台** | 6个Tab: 数据源 / 国家地区 / 系统状态 / 用户管理 / 采集任务 / 通告审核 | ✅ |
| **认证系统** | NextAuth.js 登录/注册 + 4种角色 + JWT | ✅ |
| **Parser 层** | 4种Parser: echart_cn / noaa / pdf_list / web_search | ✅ |
| **真实数据** | notice.echart.cn 采集测试（5条中国海事通告） | ✅ |
| **UI 主题** | 深海蓝海军色调（#0a1929）+ 统一风格 | ✅ |
| **移动端适配** | 响应式布局 + 底部抽屉 | ✅ |
| **代码质量** | ESLint 0 errors, 0 warnings | ✅ |

### API 端点统计

| 类别 | 数量 | 端点 |
|------|------|------|
| Maritime API | 11 | notices, notices/[id], notices/batch, geojson, agents, agents/[id], agents/[id]/run, sources, stats, run-predefined, notices/[id]/verify |
| Admin API | 16 | stats, sources, sources/[id], countries, regions, users, users/[id], parse, run/[id], notices/[id]/verify, notices/review, notices/review/batch, crawl-logs, crawl-logs/[id], scheduler/status, scheduler/reload |
| Auth API | 3 | register, me, [...nextauth] |
| Agent 服务 API | 5 | sources, sources/[id], run/[id], run-pdf, run-custom, health |
| **总计** | **35+** | |

### 数据源状态

| 数据源类型 | 数量 | 已实现Parser |
|-----------|------|-------------|
| echart_cn | 1 | ✅ EchartCnParser（VLM图片识别） |
| noaa | 2 | ✅ NoaaParser（site:限定搜索） |
| web_search | 10 | ✅ SearchParser |
| pdf_list | 2 | ✅ PdfParser（VLM PDF提取） |
| **总计** | **15** | **4个Parser** |

---

## 更新日志

### v2.0 (2025-07-12)

- **UI 重构**: ESRI Ocean 航海图 + OpenSeaMap 叠加层 + 深海蓝主题
- **认证系统**: NextAuth.js CredentialsProvider + JWT + 4角色
- **Parser 抽象层**: src/lib/parsers/ + mini-service PARSER_REGISTRY
- **中国数据源**: echart_cn 专用 Parser（VLM 图片识别）+ 真实采集验证
- **NOAA 数据源**: noaa 专用 Parser（site:限定搜索）
- **代码模块化**: constants.ts / api-client.ts / utils.ts
- **管理后台增强**: 6 Tab（数据源/国家地区/系统状态/用户管理/采集任务/通告审核）
- **采集调度**: 自动定时采集 + CrawlLog 采集日志 + 调度器管理
- **通告审核**: 审核列表 + 单条审核/驳回 + 批量审核
- **搜索修复**: searchFilteredNotices 统一搜索逻辑
- **文档规范化**: 4份设计文档 + 研究资料整理

### v1.0 — Phase 2

- 管理后台（数据源/国家地区/系统状态 3 Tab）
- PDF 抓取支持（VLM 内容提取）
- 代码模块化重构
- 12个预定义数据源（含2个PDF源）

### v1.0 — Phase 1

- Leaflet 地图 + CartoDB 暗色底图
- AI Agent 采集（web_search）
- 通告列表 + 详情展示
- 筛选 + 统计
- GeoJSON 输出
