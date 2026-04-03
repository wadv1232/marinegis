# WebGIS 海事地图 - 项目文档总览

> 本文件已迁移至 [docs/index.md](./index.md)，请查阅最新版本。

## 快速链接

| 文档 | 说明 |
|------|------|
| [文档中心](./index.md) | **完整文档目录 + 快速开始 + 架构概览** |
| [交付报告](./DELIVERY.md) | 全功能交付清单（v2.0） |
| [部署指南](./05-deployment.md) | 环境配置 + 服务启动 + 生产部署 |
| [验收标准](./06-acceptance.md) | 62项验收标准（60 PASS / 2 PARTIAL） |
| [集成测试报告](./test-report.md) | 15项端到端测试（100% PASS） |

## 项目概述

基于 Next.js 16 + Leaflet + Prisma + z-ai-web-dev-sdk 的海事信息采集、GIS可视化和溯源系统。

- **技术栈**: Next.js 16 / TypeScript / Tailwind CSS 4 / shadcn/ui / Leaflet / Prisma / SQLite / Bun / Hono
- **Agent 服务**: 15个预定义数据源，4个Parser（echart_cn/noaa/pdf_list/web_search）
- **认证**: NextAuth.js + 4种角色
- **地图**: ESRI Ocean Basemap + OpenSeaMap 海图标注
