# WebGIS 海事地图系统 V2 - 技术架构文档

> **版本**: v2.0  
> **更新日期**: 2025-07-12  
> **状态**: Draft  

---

## 1. 系统架构概览

### 1.1 架构图（文字描述）

```
┌─────────────────────────────────────────────────────────────────┐
│                        客户端层 (Browser)                        │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────────┐  │
│  │  地图视图     │  │  通告面板     │  │  管理后台 (Admin)      │  │
│  │  Leaflet +   │  │  列表/详情/   │  │  数据源/审核/用户/监控  │  │
│  │  ESRI Ocean  │  │  筛选/搜索    │  │                        │  │
│  └──────┬──────┘  └──────┬───────┘  └───────────┬────────────┘  │
│         │                │                       │               │
│         └────────────────┴───────────────────────┘               │
│                           │                                      │
│                    Next.js App Router                            │
│                    (Port 3000)                                   │
├───────────────────────────────────────────────────────────────────┤
│                        服务端层 (Server)                          │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                    Next.js API Routes                       │  │
│  │  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐  │  │
│  │  │ /api/    │ │ /api/    │ │ /api/     │ │ /api/       │  │  │
│  │  │ maritime │ │ admin    │ │ auth      │ │ user        │  │  │
│  │  │ notices  │ │ sources  │ │ login     │ │ profile     │  │  │
│  │  │ agents   │ │ stats    │ │ register  │ │ regions     │  │  │
│  │  │ sources  │ │ audit    │ │ session   │ │ export      │  │  │
│  │  └────┬─────┘ └────┬─────┘ └─────┬─────┘ └──────┬──────┘  │  │
│  └───────┼────────────┼─────────────┼───────────────┼─────────┘  │
│          │            │             │               │             │
│  ┌───────┴────────────┴─────────────┴───────────────┴─────────┐  │
│  │                  认证中间件 (Auth Middleware)                │  │
│  │              NextAuth.js CredentialsProvider                │  │
│  │         JWT Strategy + Session Management                   │  │
│  └───────┬────────────────────────────────────────────────────┘  │
│          │                                                        │
│  ┌───────┴────────────────────────────────────────────────────┐  │
│  │                  数据访问层 (Data Access)                    │  │
│  │              Prisma ORM → SQLite (后期可迁移 PostgreSQL)      │  │
│  └───────────────────────────────────────────────────────────┘  │
├───────────────────────────────────────────────────────────────────┤
│                   Agent 采集服务 (Port 3003)                     │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                  Hono Framework (Bun)                     │   │
│  │  ┌──────────────┐  ┌──────────────────────────────────┐  │   │
│  │  │  数据源抽象层  │  │        Parser 实现               │  │   │
│  │  │ BaseSource   │  │  ┌───────────┐  ┌────────────┐  │  │   │
│  │  │ Parser      │──│  │ WebPage   │  │ PDFSource  │  │  │   │
│  │  │ (接口)      │  │  │ Parser    │  │ Parser     │  │  │   │
│  │  └──────────────┘  │  ├───────────┤  ├────────────┤  │  │   │
│  │                    │  │ EchartCn  │  │ NOAAObs    │  │  │   │
│  │                    │  │ Parser    │  │ Parser     │  │  │   │
│  │                    │  ├───────────┤  ├────────────┤  │  │   │
│  │                    │  │ APIRSS    │  │ WebSearch  │  │  │   │
│  │                    │  │ Parser    │  │ Parser     │  │  │   │
│  │                    │  └───────────┘  └────────────┘  │  │   │
│  │                    └──────────────────────────────────┘  │   │
│  │  ┌──────────────────────────────────────────────────────┐│   │
│  │  │              AI 能力层 (z-ai-web-dev-sdk)             ││   │
│  │  │  Web Search │ Page Reader │ VLM (PDF/Image) │ LLM    ││   │
│  │  └──────────────────────────────────────────────────────┘│   │
│  └──────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────────┘
```

### 1.2 技术栈

| 层级 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 前端框架 | Next.js | 16 | App Router, SSR, API Routes |
| UI组件 | shadcn/ui + Tailwind CSS | 4 | 组件库 + 样式系统 |
| 地图引擎 | Leaflet | latest | 交互式地图 |
| 地图瓦片 | ESRI Ocean + OpenSeaMap | - | 航海图底图 + 海图标注 |
| 状态管理 | React Hooks + Context | - | 轻量级状态管理 |
| 后端框架 | Next.js API Routes + Hono | - | 主服务 + Agent服务 |
| 运行时 | Node.js + Bun | - | Next.js(Node) + Agent(Bun) |
| ORM | Prisma | latest | 数据库访问 |
| 数据库 | SQLite | - | 当前使用（可迁移PostgreSQL） |
| 认证 | NextAuth.js | v4 | CredentialsProvider + JWT |
| AI SDK | z-ai-web-dev-sdk | ^0.0.17 | 搜索/抓取/VLM/LLM |
| 地图 | Leaflet | ^1.9.4 | 交互式地图 |
| UI | shadcn/ui + Tailwind CSS | 4 | 组件库 + 样式系统 |
| 语言 | TypeScript | 5 | 全栈类型安全 |

### 1.3 端口规划

| 服务 | 端口 | 说明 |
|------|------|------|
| Next.js 主服务 | 3000 | 前端 + API Routes |
| Agent 采集服务 | 3003 | Hono + Bun, 数据采集 |
| 数据库 | SQLite文件 | db/custom.db |

---

## 2. 数据源抽象层设计

### 2.1 BaseSourceParser 接口

数据源抽象层是 V2 的核心设计，将所有数据源统一为一个 Parser 接口：

```typescript
// mini-services/maritime-agent/parsers/types.ts

/**
 * 解析结果中的单条通告数据
 */
interface ParsedNotice {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  noticeType: string;
  region: string;
  country: string;
  seaArea: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: object | null;
  keywords: string[];
  confidence: number;
}

/**
 * 数据源配置
 */
interface SourceConfig {
  id: string;
  name: string;
  country: string;
  organization: string;
  description: string;
  sourceType: 'web_page' | 'pdf_list' | 'api_rss' | 'echart_cn' | 'noaa' | 'web_search';
  baseUrl: string;
  crawlConfig: Record<string, any>;
  enabled: boolean;
}

/**
 * 解析器运行结果
 */
interface ParseResult {
  success: boolean;
  sourceId: string;
  sourceName: string;
  noticeCount: number;
  elapsedMs: number;
  notices: ParsedNotice[];
  errors: string[];
  metadata: Record<string, any>;
}

/**
 * BaseSourceParser 抽象接口
 * 所有数据源 Parser 必须实现此接口
 */
interface BaseSourceParser {
  /** 解析器类型标识 */
  readonly type: string;

  /** 支持的数据源类型列表 */
  readonly supportedTypes: string[];

  /**
   * 执行数据采集和解析
   * @param config 数据源配置
   * @returns 解析结果
   */
  parse(config: SourceConfig): Promise<ParseResult>;

  /**
   * 测试数据源连通性
   * @param config 数据源配置
   * @returns 连通性测试结果
   */
  testConnection(config: SourceConfig): Promise<{
    success: boolean;
    message: string;
    responseTimeMs: number;
  }>;

  /**
   * 预览采集结果（不写入数据库）
   * @param config 数据源配置
   * @param limit 预览条数限制
   * @returns 预览结果
   */
  preview(config: SourceConfig, limit?: number): Promise<ParseResult>;
}
```

### 2.2 Parser 实现类

#### 2.2.1 WebPageSourceParser（通用网页抓取）

```typescript
/**
 * WebPageSourceParser
 * 通用网页数据源：抓取指定URL的页面内容，提取通告信息
 * 
 * 适用场景：
 * - 公开的海事通告网页
 * - 带有结构化列表的通告页面
 * - 需要 JS 渲染的 SPA 页面
 */
class WebPageSourceParser implements BaseSourceParser {
  readonly type = 'web_page';
  readonly supportedTypes = ['web_page'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 通过 z-ai-web-dev-sdk 的 page_reader 抓取页面
    // 2. 根据 crawlConfig.listSelector 提取通告列表
    // 3. 逐个访问通告详情页
    // 4. 使用 LLM 提取结构化数据
    // 5. 使用 extractGeoInfo 提取GIS坐标
    // 6. 返回 ParseResult
  }

  async testConnection(config: SourceConfig) {
    // 尝试访问 baseUrl，检查HTTP状态码和响应时间
  }

  async preview(config: SourceConfig, limit = 3) {
    // 同 parse，但限制结果数量
  }
}
```

**crawlConfig 配置示例:**
```json
{
  "listUrl": "https://example.com/notices",
  "listSelector": ".notice-list-item",
  "detailSelector": ".notice-content",
  "pagination": {
    "type": "next_page_link",
    "selector": ".next-page"
  },
  "maxPages": 3
}
```

#### 2.2.2 PDFSourceParser（PDF文件解析）

```typescript
/**
 * PDFSourceParser
 * PDF 文件数据源：从PDF列表页发现PDF文件，通过VLM提取结构化数据
 * 
 * 适用场景：
 * - 政府机构发布的PDF格式改正通告
 * - PDF格式的航行警告或安全通报
 * 
 * 流程：列表页抓取 → PDF链接提取 → VLM内容识别 → 结构化数据
 */
class PDFSourceParser implements BaseSourceParser {
  readonly type = 'pdf_list';
  readonly supportedTypes = ['pdf_list'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 抓取PDF列表页 (scrapePdfListPage)
    //    - 5种 regex 模式匹配PDF链接
    //    - 支持相对URL解析
    // 2. 下载并分析每个PDF (extractPdfContent)
    //    - 通过 VLM (createVision) 识别PDF内容
    //    - 中英文双语提示词
    //    - 提取：标题、编号、日期、海图编号、坐标、内容
    // 3. 地理坐标提取 (extractGeoInfo)
    // 4. 返回 ParseResult
  }
}
```

**crawlConfig 配置示例:**
```json
{
  "pdfUrlPatterns": [
    "href=[\"']([^\"']*\\.pdf[^\"']*)[\"']",
    "/CorrectionPdf/Download/([a-f0-9\\-]{8,})"
  ],
  "maxPdfs": 5,
  "language": "zh",
  "pdfExtractionPrompt": "custom_prompt_override"
}
```

#### 2.2.3 APIRSSSourceParser（API/RSS接口）

```typescript
/**
 * APIRSSSourceParser
 * API/RSS 数据源：直接调用API接口或解析RSS Feed
 * 
 * 适用场景：
 * - 提供 REST API 的海事机构
 * - RSS/Atom 格式的通告订阅
 * - 标准化的海事安全信息接口 (如 IHO S-100)
 */
class APIRSSSourceParser implements BaseSourceParser {
  readonly type = 'api_rss';
  readonly supportedTypes = ['api_rss', 'api', 'rss'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 根据 crawlConfig.protocol 调用 API 或解析 RSS
    // 2. 解析响应数据：
    //    - JSON API: 按 crawlConfig.responsePath 提取数据
    //    - RSS/Atom: 解析 XML，提取 entry/item
    // 3. 字段映射：
    //    - crawlConfig.fieldMapping: {
    //        title: "$.title",
    //        content: "$.description",
    //        publishedAt: "$.pubDate",
    //        url: "$.link"
    //      }
    // 4. 地理坐标提取
    // 5. 返回 ParseResult
  }
}
```

**crawlConfig 配置示例（JSON API）:**
```json
{
  "protocol": "json_api",
  "endpoint": "https://api.example.com/v1/notices",
  "method": "GET",
  "headers": { "Authorization": "Bearer xxx" },
  "responsePath": "$.data.notices",
  "fieldMapping": {
    "title": "$.title",
    "content": "$.body",
    "publishedAt": "$.issued_at",
    "url": "$.source_url"
  },
  "pagination": {
    "type": "page_param",
    "paramName": "page",
    "pageSize": 50,
    "maxPages": 3
  }
}
```

**crawlConfig 配置示例（RSS）:**
```json
{
  "protocol": "rss",
  "feedUrl": "https://example.com/notices/rss.xml",
  "fieldMapping": {
    "title": "$.title",
    "content": "$.content",
    "publishedAt": "$.pubDate",
    "url": "$.link"
  }
}
```

#### 2.2.4 EchartCnParser（notice.echart.cn 专用）

```typescript
/**
 * EchartCnParser
 * 中国电子海图改正通告专用解析器
 * 
 * 数据源：https://notice.echart.cn/web/
 * 
 * 特点：
 * - 通告列表以文字形式展示
 * - 通告详情页包含海图改正示意图（图片）
 * - 需要VLM识别图片中的地理信息
 * - 数据格式为中国海事局标准格式
 */
class EchartCnParser implements BaseSourceParser {
  readonly type = 'echart_cn';
  readonly supportedTypes = ['echart_cn'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 抓取列表页 notice.echart.cn/web/
    //    - 提取通告列表：编号、标题、发布日期
    // 2. 逐个访问通告详情页
    //    - 提取文字内容（改正描述）
    //    - 提取页面中的图片URL（海图改正示意图）
    // 3. VLM 图片识别：
    //    - 分析海图改正示意图
    //    - 提取经纬度坐标
    //    - 提取受影响的海图编号
    //    - 识别改正类型（新增、删除、修改）
    // 4. 合并文字+图片信息为完整通告
    // 5. 地理坐标精化：
    //    - 优先使用VLM从图片提取的坐标
    //    - 辅以LLM从文字内容推断坐标
    // 6. 返回 ParseResult
  }
}
```

**crawlConfig 配置示例:**
```json
{
  "baseUrl": "https://notice.echart.cn/web/",
  "listPageUrl": "https://notice.echart.cn/web/",
  "detailUrlPattern": "https://notice.echart.cn/web/detail/{id}",
  "imageSelector": ".notice-image img, .chart-correction img",
  "maxNotices": 20,
  "imageRecognition": true,
  "language": "zh"
}
```

#### 2.2.5 NOAAObservationsParser（NOAA 专用）

```typescript
/**
 * NOAAObservationsParser
 * NOAA 航行警告专用解析器
 * 
 * 数据源：https://navcenter.noaa.gov/
 * 
 * 特点：
 * - 按 NAVAREA 区域分类
 * - 提供 NTM (Notice to Mariners) 和 Navigation Warning
 * - 数据格式相对标准化
 */
class NOAAObservationsParser implements BaseSourceParser {
  readonly type = 'noaa';
  readonly supportedTypes = ['noaa'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 访问 navcenter.noaa.gov
    // 2. 按 NAVAREA 区域获取航行警告列表
    // 3. 获取 NTM (Notice to Mariners)
    // 4. 解析通告文本：
    //    - 标准化的报文格式
    //    - 包含坐标信息（NMEA格式、度分秒格式等）
    // 5. 坐标解析：
    //    - 解析各种坐标格式 (DD.DDDD, DD°MM'SS", DD°MM.MMM')
    //    - 转换为 WGS84 十进制度
    // 6. 返回 ParseResult
  }
}
```

**crawlConfig 配置示例:**
```json
{
  "baseUrl": "https://navcenter.noaa.gov/",
  "navareas": ["I", "II", "IV", "XII"],
  "noticeTypes": ["navigation_warning", "ntm"],
  "maxNotices": 30,
  "recencyDays": 30,
  "coordinateFormats": ["dd", "dms", "dm"]
}
```

### 2.3 Parser 注册和调度

```typescript
// mini-services/maritime-agent/parsers/registry.ts

/**
 * Parser 注册中心
 */
class ParserRegistry {
  private parsers: Map<string, BaseSourceParser> = new Map();

  register(parser: BaseSourceParser) {
    for (const type of parser.supportedTypes) {
      this.parsers.set(type, parser);
    }
  }

  getParser(sourceType: string): BaseSourceParser {
    const parser = this.parsers.get(sourceType);
    if (!parser) {
      throw new Error(`No parser registered for source type: ${sourceType}`);
    }
    return parser;
  }

  listParsers(): Array<{ type: string; supportedTypes: string[] }> {
    return Array.from(this.parsers.values()).map(p => ({
      type: p.type,
      supportedTypes: p.supportedTypes
    }));
  }
}

// 初始化注册
const registry = new ParserRegistry();
registry.register(new WebPageSourceParser());
registry.register(new PDFSourceParser());
registry.register(new APIRSSSourceParser());
registry.register(new EchartCnParser());
registry.register(new NOAAObservationsParser());

export default registry;
```

---

## 3. 认证架构

### 3.1 NextAuth.js CredentialsProvider

```typescript
// src/app/api/auth/[...nextauth]/route.ts

import NextAuth from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30天
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: '邮箱', type: 'email' },
        password: { label: '密码', type: 'password' },
      },
      async authorize(credentials) {
        // 1. 验证输入
        // 2. 查找用户 (prisma.user.findUnique)
        // 3. 检查账号是否启用
        // 4. 验证密码 (bcrypt.compare)
        // 5. 返回 user 对象
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
});
```

### 3.2 认证中间件

```typescript
// src/middleware.ts

export { default } from 'next-auth/middleware';

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/user/:path*',
    // 公开路由不需要认证：
    // /, /login, /register, /api/maritime/*, /api/auth/*
  ],
};
```

### 3.3 角色权限矩阵

| 功能 | 匿名 | 航海员 | 船舶管理员 | 数据管理员 | 系统管理员 |
|------|------|--------|-----------|-----------|-----------|
| 查看通告地图 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 搜索通告 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 导出数据 | ❌ | ✅ | ✅ | ✅ | ✅ |
| 关注区域管理 | ❌ | ❌ | ✅ | ❌ | ✅ |
| 数据源管理 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 触发采集 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 审核通告 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 溯源验证 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 用户管理 | ❌ | ❌ | ❌ | ❌ | ✅ |
| 系统配置 | ❌ | ❌ | ❌ | ❌ | ✅ |
| Agent管理 | ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 4. 数据库扩展设计

### 4.1 新增模型

```prisma
// prisma/schema.prisma - V2 新增模型

// ============ 用户模型 ============
model User {
  id            String    @id @default(cuid())
  name          String
  email         String    @unique
  emailVerified DateTime?
  password      String?                       // bcrypt hashed
  image         String?
  role          String    @default("navigator") // navigator, fleet_manager, data_admin, sysadmin
  status        String    @default("active")     // active, disabled
  
  // 船舶管理员：关注区域
  watchAreas    WatchArea[]
  
  // 通用：订阅配置
  subscriptions Subscription[]
  
  // 审计日志
  auditLogs     UserAuditLog[]
  
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  
  @@index([email])
  @@index([role])
}

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String  // credentials
  provider          String  // credentials
  providerAccountId String
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?
  
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime
  
  @@unique([identifier, token])
}

// ============ 关注区域模型 ============
model WatchArea {
  id            String   @id @default(cuid())
  userId        String
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name          String
  description   String   @default("")
  
  // 地理区域（GeoJSON Polygon）
  geojson       String   // GeoJSON Polygon geometry
  
  // 筛选配置
  noticeTypes   String   @default("[]")  // JSON array: 订阅的通告类型
  severityMin   String   @default("info") // 最低严重级别
  
  // 通知配置
  notifyMethod  String   @default("none") // none, email, webhook
  notifyUrl     String   @default("")      // webhook URL
  
  enabled       Boolean  @default(true)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// ============ 订阅模型 ============
model Subscription {
  id            String   @id @default(cuid())
  userId        String
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name          String
  
  // 订阅条件
  countries     String   @default("[]")  // JSON array
  regions       String   @default("[]")  // JSON array
  noticeTypes   String   @default("[]")  // JSON array
  severities    String   @default("[]")  // JSON array
  keywords      String   @default("")    // 逗号分隔
  
  // 通知配置
  notifyMethod  String   @default("none")
  notifyUrl     String   @default("")
  frequency     String   @default("immediate") // immediate, daily, weekly
  
  enabled       Boolean  @default(true)
  lastNotifiedAt DateTime?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// ============ 用户审计日志 ============
model UserAuditLog {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  action    String   // login, logout, view_notice, export_data, manage_source, etc.
  resource  String   @default("") // resource type
  resourceId String  @default("") // resource ID
  details   String   @default("{}")
  ipAddress String   @default("")
  userAgent String   @default("")
  
  createdAt DateTime @default(now())
  
  @@index([userId, createdAt])
}
```

### 4.2 现有模型扩展

```prisma
// DataSource 模型扩展 - V2
model DataSource {
  // ... 现有字段保持不变 ...
  
  // V2 新增字段
  sourceType    String    @default("web_search") 
    // 扩展类型: web_search, web_page, pdf_list, api_rss, echart_cn, noaa
  
  crawlConfig   String    @default("{}")
    // V2 扩展 crawlConfig 结构：
    // web_page: { listUrl, listSelector, detailSelector, pagination }
    // pdf_list: { pdfUrlPatterns, maxPdfs, language }
    // api_rss:  { protocol, endpoint, responsePath, fieldMapping }
    // echart_cn:{ baseUrl, detailUrlPattern, imageSelector, imageRecognition }
    // noaa:     { navareas, noticeTypes, recencyDays }
  
  lastCrawlStatus String  @default("")   // success, error, partial
  lastCrawlError  String  @default("")   // 错误详情
  crawlCount       Int    @default(0)    // 累计采集次数
  
  // V2: 关联到创建用户
  createdById  String?
  createdBy    User?  @relation("SourceCreator", fields: [createdById], references: [id])
}

// MaritimeNotice 模型扩展 - V2
model MaritimeNotice {
  // ... 现有字段保持不变 ...
  
  // V2 新增字段
  verifiedById  String?                  // 审核人
  verifiedBy    User?  @relation("NoticeVerifier", fields: [verifiedById], references: [id])
  verifiedAt    DateTime?                // 审核时间
  verifyNote    String   @default("")    // 审核备注
  
  // V2: 关联的数据源
  sourceId      String?                  // 关联 DataSource
  source        DataSource? @relation(fields: [sourceId], references: [id])
  
  // V2: 去重字段
  dedupHash     String   @default("")    // 内容哈希，用于去重
  
  // V2: 图片URL
  imageUrls     String   @default("[]")  // JSON array: 通告相关图片URL
}
```

### 4.3 完整 ER 关系图

```
User ──┬── Account (1:N, NextAuth)
       ├── Session (1:N, NextAuth)
       ├── WatchArea (1:N, 关注区域)
       ├── Subscription (1:N, 订阅配置)
       ├── UserAuditLog (1:N, 审计日志)
       ├── DataSource (1:N, 作为创建者)
       └── MaritimeNotice (1:N, 作为审核者)

DataSource ─── MaritimeNotice (1:N, 作为数据源)

MaritimeAgent ─── MaritimeNotice (1:N, 现有关系)

MaritimeNotice ─── AuditLog (1:N, 现有关系)
```

---

## 5. Agent 增强设计

### 5.1 多格式支持流程

```
┌──────────────────────────────────────────────────┐
│                 Agent 调度器                       │
│         (mini-service 主路由)                      │
└──────────────────┬───────────────────────────────┘
                   │
          ┌────────┴────────┐
          │  查询 sourceType │
          └────────┬────────┘
                   │
    ┌──────────────┼──────────────────┬──────────────┐
    │              │                  │              │
┌───┴───┐   ┌─────┴─────┐    ┌──────┴──────┐  ┌───┴────┐
│ web_  │   │  pdf_list │    │  api_rss    │  │ echart │
│ page  │   │           │    │             │  │ _cn    │
│ search│   │           │    │             │  │  noaa  │
└───┬───┘   └─────┬─────┘    └──────┬──────┘  └───┬────┘
    │             │                 │             │
    ▼             ▼                 ▼             ▼
┌────────┐  ┌──────────┐  ┌──────────────┐  ┌──────────┐
│ WebPage│  │ PDF      │  │ API/RSS      │  │专用Parser│
│ Parser │  │ Parser   │  │ Parser       │  │          │
│        │  │          │  │              │  │          │
│ page_  │  │ page_    │  │ fetch() API  │  │ 定制逻辑 │
│ reader │  │ reader   │  │ parse XML/   │  │ +        │
│  +     │  │  +       │  │ JSON        │  │ VLM图片  │
│ LLM    │  │ VLM      │  │  +          │  │ 识别     │
│ extract│  │ extract  │  │ fieldMapping │  │          │
└───┬────┘  └────┬─────┘  └──────┬──────┘  └────┬─────┘
    │             │               │               │
    └─────────────┴───────────────┴───────────────┘
                          │
                          ▼
              ┌───────────────────┐
              │  通用后处理流水线    │
              │                    │
              │ 1. Geo提取 (LLM)   │
              │ 2. 类型分类         │
              │ 3. 严重级别判断     │
              │ 4. 关键字提取       │
              │ 5. 去重检查         │
              │ 6. 写入数据库       │
              │ 7. 记录审计日志     │
              └───────────────────┘
```

### 5.2 VLM 图片识别增强

```typescript
// mini-services/maritime-agent/parsers/image-recognizer.ts

/**
 * 图片识别模块
 * 用于解析海图改正示意图、卫星图像等
 */
async function recognizeMaritimeImage(imageUrl: string, context: string): Promise<{
  description: string;
  chartNumbers: string[];
  coordinates: Array<{ lat: number; lng: number }>;
  affectedArea: string;
  correctionType: string; // add, delete, modify
  confidence: number;
}> {
  const zai = await getZAI();
  
  const prompt = `你是一个海事海图分析专家。请分析这张海图改正示意图。

上下文信息：${context}

请返回以下JSON格式（不要markdown）：
{
  "description": "图片内容的详细描述",
  "chartNumbers": ["受影响的海图编号"],
  "coordinates": [{"lat": 纬度, "lng": 经度}],
  "affectedArea": "受影响海域名称",
  "correctionType": "add/delete/modify",
  "confidence": 0.0-1.0的置信度
}

注意：
1. 如果图片中包含经纬度坐标，请精确提取
2. 海图编号通常为4-5位数字（如1234, CN12345）
3. correctionType: add=新增, delete=删除, modify=修改`;

  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageUrl } }
        ]
      }
    ],
    thinking: { type: 'disabled' }
  });

  // 解析并返回结果
}
```

### 5.3 去重机制

```typescript
// mini-services/maritime-agent/utils/dedup.ts

/**
 * 通告去重
 * 基于 referenceId + sourceName + publishedAt 生成去重哈希
 */
function generateDedupHash(notice: ParsedNotice): string {
  const content = [
    notice.referenceId,
    notice.sourceName,
    notice.publishedAt,
    notice.title.substring(0, 100)
  ].join('|');
  
  return createHash('sha256').update(content).digest('hex').substring(0, 32);
}
```

---

## 6. 目录结构规划

```
src/
├── app/
│   ├── (auth)/                    # 认证相关页面
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (main)/                    # 主要页面
│   │   ├── page.tsx               # 地图主页面
│   │   └── layout.tsx
│   ├── admin/                     # 管理后台
│   │   ├── page.tsx               # 管理仪表盘
│   │   ├── sources/page.tsx       # 数据源管理
│   │   ├── notices/page.tsx       # 通告审核
│   │   ├── users/page.tsx         # 用户管理
│   │   └── settings/page.tsx      # 系统设置
│   ├── api/
│   │   ├── auth/[...nextauth]/    # NextAuth 路由
│   │   ├── maritime/              # 现有海事API
│   │   ├── admin/                 # 现有管理API (扩展)
│   │   ├── user/                  # 新增用户API
│   │   └── sources/               # 新增数据源API
│   └── globals.css
├── components/
│   ├── maritime/                  # 现有海事组件
│   ├── auth/                      # 认证组件
│   │   ├── LoginForm.tsx
│   │   └── RegisterForm.tsx
│   └── admin/                     # 管理后台组件
│       ├── DataSourceManager.tsx
│       ├── NoticeReviewer.tsx
│       ├── UserManager.tsx
│       └── SystemMonitor.tsx
├── lib/
│   ├── maritime/                  # 现有共享模块
│   ├── auth.ts                    # NextAuth 配置
│   └── permissions.ts             # 权限检查工具
├── middleware.ts                  # 认证中间件
└── types/

mini-services/maritime-agent/
├── index.ts                       # 现有入口
├── parsers/                       # 新增：数据源解析器
│   ├── types.ts                   # 接口定义
│   ├── registry.ts                # Parser注册中心
│   ├── web-page-parser.ts         # 通用网页Parser
│   ├── pdf-source-parser.ts       # PDF Parser (从index.ts提取)
│   ├── api-rss-parser.ts          # API/RSS Parser
│   ├── echart-cn-parser.ts        # notice.echart.cn 专用
│   ├── noaa-parser.ts             # NOAA 专用
│   └── web-search-parser.ts       # Web Search Parser (现有逻辑)
├── utils/
│   ├── dedup.ts                   # 去重工具
│   ├── geo-extractor.ts           # GIS坐标提取 (从index.ts提取)
│   ├── classifier.ts              # 通告分类器 (从index.ts提取)
│   └── image-recognizer.ts        # VLM图片识别
└── package.json
```

---

## 7. 部署架构

### 7.1 开发环境

```
┌─────────────────────────────────┐
│         开发机 / Docker          │
│                                  │
│  ┌──────────┐  ┌──────────────┐ │
│  │ Next.js  │  │ Agent Service│ │
│  │ :3000    │  │ :3003        │ │
│  └────┬─────┘  └──────┬───────┘ │
│       │               │          │
│       └───────┬───────┘          │
│               │                  │
│        ┌──────┴──────┐           │
│        │   SQLite    │           │
│        │  (文件数据库) │           │
│        └─────────────┘           │
└─────────────────────────────────┘
```

### 7.2 生产环境（推荐）

```
┌─────────────────────────────────────────────────┐
│                    CDN                           │
│            静态资源 + Leaflet瓦片                  │
└───────────────────────┬─────────────────────────┘
                        │
┌───────────────────────┴─────────────────────────┐
│              Nginx / Caddy                       │
│         反向代理 + SSL + 静态文件                 │
└───────────┬───────────────────┬─────────────────┘
            │                   │
┌───────────┴──────┐  ┌────────┴────────────────┐
│   Next.js App     │  │  Agent Service          │
│   (PM2/Docker)    │  │  (PM2/Docker)          │
│   :3000           │  │  :3003                 │
└───────┬───────────┘  └───────────┬────────────┘
        │                          │
        └──────────┬───────────────┘
                   │
        ┌──────────┴──────────┐
        │    PostgreSQL       │
        │   (生产数据库)       │
        └─────────────────────┘
```

---

## 8. 安全设计

### 8.1 安全措施

| 层级 | 措施 | 说明 |
|------|------|------|
| 传输层 | HTTPS | 全站 HTTPS，TLS 1.2+ |
| 认证层 | JWT + bcrypt | JWT Token 认证，密码 bcrypt 加密 |
| 防护层 | Rate Limiting | API 限流，防止滥用 |
| 输入层 | Input Validation | Zod schema 验证所有输入 |
| 输出层 | Output Sanitization | XSS 防护，HTML转义 |
| 数据层 | Prisma Parameterized | SQL注入防护 |
| 会话层 | CSRF Protection | NextAuth 内置 CSRF 防护 |
| 日志层 | Audit Trail | 关键操作审计日志 |

### 8.2 API Rate Limiting

| 接口类别 | 限制 | 说明 |
|---------|------|------|
| 认证接口 | 5次/分钟/IP | 登录/注册 |
| 查询接口 | 60次/分钟/用户 | 通告查询/统计 |
| 写入接口 | 20次/分钟/用户 | 创建/更新数据 |
| 采集接口 | 3次/小时/用户 | 触发Agent采集 |
| 导出接口 | 10次/小时/用户 | 数据导出 |
