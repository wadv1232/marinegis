# WebGIS 海事地图系统 V2 - 技术架构文档

> **版本**: v2.1  
> **更新日期**: 2025-07-13  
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
│  │  │ maritime │ │ admin    │ │ auth      │ │ maritime    │  │  │
│  │  │ notices  │ │ sources  │ │ register  │ │ pipeline    │  │  │
│  │  │ agents   │ │ config   │ │ me        │ │ parse-chart │  │  │
│  │  │ stats    │ │ users    │ │ nextauth  │ │   -cor      │  │  │
│  │  │ sources  │ │ crawl-   │ │           │ │             │  │  │
│  │  │ geojson  │ │   logs   │ │           │ │             │  │  │
│  │  └────┬─────┘ └────┬─────┘ └─────┬─────┘ └──────┬──────┘  │  │
│  └───────┼────────────┼─────────────┼───────────────┼─────────┘  │
│          │            │             │               │             │
│  ┌───────┴────────────┴─────────────┴───────────────┴─────────┐  │
│  │                  认证 (Auth)                                │  │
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
│  │                    │  │ WebSearch │  │ NGA Chart  │  │  │   │
│  │                    │  │ Parser    │  │ Cor Parser │  │  │   │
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
| 前端框架 | Next.js | 15 | App Router, SSR, API Routes |
| UI组件 | shadcn/ui + Tailwind CSS | 4 | 组件库 + 样式系统 |
| 地图引擎 | Leaflet | ^1.9.4 | 交互式地图 |
| 地图瓦片 | ESRI Ocean + OpenSeaMap | - | 航海图底图 + 海图标注 |
| 状态管理 | React Hooks + Context | - | 轻量级状态管理 |
| 后端框架 | Next.js API Routes + Hono | - | 主服务 + Agent服务 |
| 运行时 | Node.js + Bun | - | Next.js(Node) + Agent(Bun) |
| ORM | Prisma | latest | 数据库访问 |
| 数据库 | SQLite | - | 当前使用（可迁移PostgreSQL） |
| 认证 | NextAuth.js | v4 | CredentialsProvider + JWT |
| AI SDK | z-ai-web-dev-sdk | ^0.0.17 | 搜索/抓取/VLM/LLM |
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
// src/lib/parsers/types.ts (主项目 Parser 接口定义)
// modules/data-crawler/src/types.ts (独立模块 Parser 接口定义)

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
  sourceType: 'web_page' | 'pdf_list' | 'api_rss' | 'echart_cn' | 'noaa' | 'web_search' | 'nga_chart_cor';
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
 * 
 * 实际文件位置:
 *   - src/lib/parsers/webpage-parser.ts (主项目)
 *   - modules/data-crawler/src/parsers/webpage-parser.ts (独立模块)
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
 * PDF 文件数据源：从PDF列表页发现PDF文件，通过混合策略提取结构化数据
 * 
 * 适用场景：
 * - 政府机构发布的PDF格式改正通告
 * - PDF格式的航行警告或安全通报
 * 
 * 流程：列表页抓取 → PDF链接提取 → 混合文本/VLM提取 → 结构化数据
 * 
 * 实际文件位置:
 *   - src/lib/parsers/pdf-parser.ts (主项目)
 *   - modules/data-crawler/src/parsers/pdf-parser.ts (独立模块)
 *   - modules/data-crawler/src/utils/pdf.ts (pdfjs-dist 文本提取)
 *   - modules/data-crawler/src/utils/hybrid-pdf-extractor.ts (混合提取策略)
 */
class PDFSourceParser implements BaseSourceParser {
  readonly type = 'pdf_list';
  readonly supportedTypes = ['pdf_list'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 抓取PDF列表页 (scrapePdfListPage)
    //    - 5种 regex 模式匹配PDF链接
    //    - 支持相对URL解析
    // 2. 下载并分析每个PDF (extractPdfContent)
    //    - 优先使用 pdfjs-dist 文本层提取（快速、免费）
    //    - 文本质量低时通过 VLM (createVision) 识别PDF内容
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

#### 2.2.3 WebSearchParser（网络搜索）

```typescript
/**
 * WebSearchParser
 * 通过 z-ai-web-dev-sdk 的 web_search 功能搜索海事信息
 * 
 * 适用场景：
 * - 无固定数据源的海事信息发现
 * - 多源聚合搜索
 * 
 * 实际文件位置:
 *   - src/lib/parsers/search-parser.ts (主项目)
 *   - modules/data-crawler/src/parsers/search-parser.ts (独立模块)
 */
class WebSearchParser implements BaseSourceParser {
  readonly type = 'web_search';
  readonly supportedTypes = ['web_search'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 使用 web_search 搜索相关海事信息
    // 2. 逐个读取搜索结果页面
    // 3. 使用 LLM 提取结构化数据
    // 4. 地理坐标提取
    // 5. 返回 ParseResult
  }
}
```

#### 2.2.4 NGA Chart Cor Parser（NGA 海图改正专用）✅ 已实现

```typescript
/**
 * NgaChartCorParser
 * NGA (National Geospatial-Intelligence Agency) 海图改正数据专用解析器
 * 
 * 数据源：NGA 海图改正通告 (Chart Corrections)
 * 
 * 特点：
 * - 解析标准化的海图改正文本格式
 * - 提取海图编号、改正内容、坐标信息
 * - 支持批量解析多个改正条目
 * 
 * 实际文件位置:
 *   - src/lib/parsers/nga-chart-cor-parser.ts
 *   - src/lib/parsers/nga-sample-data.ts (示例数据)
 *   - src/app/api/maritime/parse-chart-cor/route.ts (对应 API 端点)
 */
class NgaChartCorParser implements BaseSourceParser {
  readonly type = 'nga_chart_cor';
  readonly supportedTypes = ['nga_chart_cor'];

  async parse(config: SourceConfig): Promise<ParseResult> {
    // 1. 解析 NGA 海图改正文本
    // 2. 提取海图编号
    // 3. 提取改正内容描述
    // 4. 坐标信息提取
    // 5. 返回 ParseResult
  }
}
```

#### 2.2.5 EchartCnParser（notice.echart.cn 专用）📋 规划中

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

#### 2.2.6 NOAAObservationsParser（NOAA 专用）📋 规划中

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

#### 2.2.7 APIRSSSourceParser（API/RSS接口）📋 规划中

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
    //    - crawlConfig.fieldMapping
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

### 2.3 Parser 注册和调度

```typescript
// src/lib/parsers/registry.ts (主项目 Parser 注册中心)
// modules/data-crawler/src/registry.ts (独立模块 Parser 注册中心)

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
registry.register(new WebPageSourceParser());  // ✅ 已实现
registry.register(new PDFSourceParser());       // ✅ 已实现 (含 pdfjs-dist 混合策略)
registry.register(new WebSearchParser());      // ✅ 已实现
registry.register(new NgaChartCorParser());    // ✅ 已实现
registry.register(new EchartCnParser());       // 📋 规划中
registry.register(new NOAAObservationsParser());// 📋 规划中
registry.register(new APIRSSSourceParser());   // 📋 规划中

export default registry;
```

---

## 3. 认证架构

### 3.1 NextAuth.js CredentialsProvider

```typescript
// src/lib/auth.ts (实际配置文件)
// src/app/api/auth/[...nextauth]/route.ts (NextAuth 路由入口)

import NextAuth from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { compare } from 'bcryptjs';
import { db } from '@/lib/db';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        // 1. 验证输入（email + password）
        // 2. 查找用户 (db.user.findUnique)
        // 3. 检查 isActive 状态
        // 4. 验证密码 (bcryptjs.compare)
        // 5. 更新 lastLoginAt
        // 6. 返回 user 对象 (id, email, name, role, avatar)
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30天
  },
  pages: {
    signIn: '/', // 使用首页 LoginDialog 弹窗
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.avatar = user.avatar;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.avatar = token.avatar;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
```

### 3.2 认证路由

实际认证相关 API 端点：

| 方法 | 路径 | 说明 | 状态 |
|------|------|------|------|
| POST | /api/auth/register | 用户注册 | ✅ 已实现 |
| GET | /api/auth/me | 获取当前用户信息 | ✅ 已实现 |
| * | /api/auth/[...nextauth]/* | NextAuth 标准路由 (login, session, logout) | ✅ 已实现 |

> **注意**：项目未使用 `src/middleware.ts` 进行路由级别的认证拦截。当前认证由各 API 路由内部检查 session 完成，前端通过 `SessionProvider` + `LoginDialog` 组件处理登录/登出。

### 3.3 角色权限矩阵

| 功能 | 匿名 | 航海员 | 船舶管理员 | 数据管理员 | 系统管理员 |
|------|------|--------|-----------|-----------|-----------|
| 查看通告地图 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 搜索通告 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 导出数据 | ❌ | ✅ | ✅ | ✅ | ✅ |
| 关注区域管理 | ❌ | ❌ | ✅ | ❌ | ✅ | 📋 规划中 |
| 数据源管理 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 触发采集 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 审核通告 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 溯源验证 | ❌ | ❌ | ❌ | ✅ | ✅ | 📋 规划中 |
| 用户管理 | ❌ | ❌ | ❌ | ❌ | ✅ |
| 系统配置 | ❌ | ❌ | ❌ | ❌ | ✅ |
| Agent管理 | ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 4. 数据库设计

### 4.1 实际数据模型

以下为 `prisma/schema.prisma` 中实际定义的模型：

```prisma
// prisma/schema.prisma

// ============ 用户模型 ============
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  name          String
  password      String                       // bcrypt hashed
  role          String    @default("navigator") // navigator, fleet_manager, data_admin, sysadmin
  avatar        String    @default("")
  isActive      Boolean   @default(true)       // 使用 isActive 替代 status 字段
  lastLoginAt   DateTime?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  notices       MaritimeNotice[]
  auditLogs     AuditLog[]
}

// ============ Agent 模型 ============
model MaritimeAgent {
  id            String    @id @default(cuid())
  name          String
  country       String    @default("")
  organization  String    @default("")
  description   String    @default("")
  sourceType    String    @default("web_search") // web_search, rss, api
  searchConfig  String    @default("{}")         // JSON: search keywords, regions, etc.
  status        String    @default("active")     // active, paused, error
  schedule      String    @default("")           // cron expression or interval
  lastRunAt     DateTime?
  lastRunStatus String    @default("")
  lastRunError  String    @default("")
  noticeCount   Int       @default(0)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  notices       MaritimeNotice[]
  auditLogs     AuditLog[]
}

// ============ 通告模型 ============
model MaritimeNotice {
  id            String    @id @default(cuid())
  agentId       String
  agent         MaritimeAgent @relation(fields: [agentId], references: [id])
  userId        String?
  user          User?     @relation(fields: [userId], references: [id])

  // Notice Classification
  noticeType    String    @default("navigational_warning")
  // Types: navigational_warning, correction_notice, maritime_advisory,
  //       weather_warning, restricted_area, chart_correction, piracy_warning,
  //       search_and_rescue, military_exercise, environmental

  title         String
  summary       String    @default("")
  content       String    @default("")

  // Source & Traceability
  sourceUrl     String    @default("")
  sourceName    String    @default("")
  referenceId   String    @default("")
  publishedAt   DateTime?
  fetchedAt     DateTime  @default(now())

  // Geographic Data (GIS)
  latitude      Float?
  longitude     Float?
  geoType       String    @default("point") // point, polygon, line, area
  geojson       String    @default("{}")    // Full GeoJSON geometry

  // Region & Classification
  region        String    @default("")
  subRegion     String    @default("")
  seaArea       String    @default("")
  country       String    @default("")

  // Severity & Status
  severity      String    @default("advisory") // emergency, warning, advisory, info
  status        String    @default("active")   // active, expired, superseded, cancelled
  validFrom     DateTime?
  validTo       DateTime?

  // Additional Metadata
  keywords      String    @default("[]")     // JSON array
  confidence    Float     @default(0.5)      // AI confidence score 0-1
  isVerified    Boolean   @default(false)    // Manual verification flag

  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  auditLogs     AuditLog[]
}

// ============ 数据源模型 ============
model DataSource {
  id            String    @id @default(cuid())
  name          String
  country       String    @default("")
  region        String    @default("")
  organization  String    @default("")
  sourceType    String    @default("web_search") // web_search, pdf_list, api, rss
  baseUrl       String    @default("")
  crawlConfig   String    @default("{}")    // JSON: { urls[], keywords[], pdfPattern, listSelector, etc }
  enabled       Boolean   @default(true)
  lastCrawlAt   DateTime?
  noticeCount   Int       @default(0)
  // Scheduling & crawl execution fields
  schedule      String    @default("")      // cron expression
  crawlInterval String    @default("")      // fallback: simple interval like "6h", "30m", "1d"
  timeoutMs     Int       @default(120000)  // crawl timeout in ms
  maxItems      Int       @default(50)      // max notices per crawl
  retryCount    Int       @default(2)       // retry on failure
  retryDelayMs  Int       @default(30000)   // delay between retries
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
}

// ============ 采集日志模型 ============
model CrawlLog {
  id            String    @id @default(cuid())
  sourceId      String?                          // DataSource ID if from DB source
  sourceName    String    @default("")           // Source display name
  sourceType    String    @default("")           // Parser type used
  status        String    @default("running")     // running, success, failed, timeout
  noticeCount   Int       @default(0)            // Notices saved in this crawl
  skippedCount  Int       @default(0)            // Duplicates skipped
  errorCount    Int       @default(0)            // Errors during crawl
  errors        String    @default("[]")         // JSON array of error messages
  parserUsed    String    @default("")           // Parser name (e.g. "EchartCnParser")
  elapsedMs     Int       @default(0)            // Total time in ms
  triggeredBy   String    @default("manual")     // manual, scheduled, api
  startedAt     DateTime  @default(now())
  finishedAt    DateTime?
  createdAt     DateTime  @default(now())
}

// ============ 原始数据源模型 ============
model RawDataSource {
  id              String       @id @default(cuid())
  sourceUrl       String       @default("")           // Original download URL
  sourceName      String       @default("")           // Display name
  format          String       @default("text")        // pdf, html, text, json
  rawContent      String       @default("")           // Raw downloaded content
  parsedData      String       @default("{}")          // Parsed intermediate data (JSON)
  normalizedData  String       @default("{}")         // Schema-validated GeoJSON output
  status          String       @default("pending")     // pending, parsed, normalized, stored, error
  parserType      String       @default("")           // nga_chart_cor, web_search, pdf_list, etc.
  fileSize        Int          @default(0)
  itemCount       Int          @default(0)
  noticeCount     Int          @default(0)
  error           String       @default("")
  pipelineRunId   String?
  pipelineRun     PipelineRun? @relation(fields: [pipelineRunId], references: [id])
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt
}

// ============ 管道运行模型 ============
model PipelineRun {
  id            String    @id @default(cuid())
  sourceName    String    @default("")
  parserType    String    @default("")
  status        String    @default("pending")     // pending, acquiring, storing, parsing, normalizing, saving, done, error
  stage         String    @default("")           // Current pipeline stage name
  progress      Int       @default(0)             // 0-100 percentage
  rawCount      Int       @default(0)
  parsedCount   Int       @default(0)
  savedCount    Int       @default(0)
  skippedCount  Int       @default(0)
  errorCount    Int       @default(0)
  errors        String    @default("[]")
  config        String    @default("{}")
  elapsedMs     Int       @default(0)
  triggeredBy   String    @default("manual")      // manual, scheduled, api
  createdAt     DateTime  @default(now())
  finishedAt    DateTime?

  rawSources    RawDataSource[]
}

// ============ 审计日志模型 ============
model AuditLog {
  id            String   @id @default(cuid())
  agentId       String?
  noticeId      String?
  userId        String?
  agent         MaritimeAgent? @relation(fields: [agentId], references: [id])
  notice        MaritimeNotice? @relation(fields: [noticeId], references: [id])
  user          User? @relation(fields: [userId], references: [id])

  action        String   // created, updated, deleted, fetched, verified, geo_extracted
  level         String   @default("info") // info, warn, error
  details       String   @default("{}")
  metadata      String   @default("{}")

  createdAt     DateTime @default(now())
}
```

### 4.2 规划中的模型

以下模型在 V2 设计文档中规划，但**尚未实现**：

```prisma
// 📋 规划中 — 关注区域模型
// model WatchArea { ... }

// 📋 规划中 — 订阅模型
// model Subscription { ... }
```

> **注意**：V2 文档原设计中包含 `Account`、`Session`、`VerificationToken` 等 NextAuth Prisma Adapter 模型。实际项目中 NextAuth 采用 **JWT 策略**，不使用 Prisma Adapter，因此这些模型不存在于 schema 中。

### 4.3 完整 ER 关系图（实际）

```
User ──┬── MaritimeNotice (1:N, 作为创建者 userId)
       └── AuditLog (1:N, 用户操作记录)

MaritimeAgent ─── MaritimeNotice (1:N, agent 关联)
MaritimeAgent ─── AuditLog (1:N, agent 操作记录)

MaritimeNotice ─── AuditLog (1:N, 通告操作记录)

DataSource        (独立, 不与 MaritimeNotice 直接关联)

CrawlLog         (独立, 通过 sourceId 关联 DataSource)

PipelineRun ─── RawDataSource (1:N, 管道运行包含多个原始数据源)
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
│ web_  │   │  pdf_list │    │  web_search │  │  nga   │
│ page  │   │           │    │             │  │ chart  │
│       │   │           │    │             │  │  _cor  │
└───┬───┘   └─────┬─────┘    └──────┬──────┘  └───┬────┘
    │             │                 │             │
    ▼             ▼                 ▼             ▼
┌────────┐  ┌──────────┐  ┌──────────────┐  ┌──────────┐
│ WebPage│  │ PDF      │  │ WebSearch    │  │ NGA Chart│
│ Parser │  │ Parser   │  │ Parser      │  │ Cor      │
│ ✅     │  │ ✅ 混合   │  │ ✅          │  │ Parser   │
│        │  │ 策略     │  │             │  │ ✅       │
│ page_  │  │ page_    │  │ web_search  │  │ 文本解析 │
│ reader │  │ reader   │  │ SDK         │  │         │
│  +     │  │  +       │  │  +          │  │         │
│ LLM    │  │ pdfjs +  │  │ LLM        │  │         │
│ extract│  │ VLM回退  │  │ extract     │  │         │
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

### 5.2 Pipeline Engine ✅ 已实现

数据管道引擎是一个独立模块，提供端到端的数据采集、解析、标准化和存储能力。

```typescript
// src/lib/pipeline/engine.ts — 主项目管道引擎
// modules/geo-pipeline/src/pipeline/engine.ts — 独立模块管道引擎

/**
 * Pipeline Engine
 * 多阶段数据处理管道
 * 
 * 阶段：
 * 1. acquiring  — 原始数据获取 (下载/抓取)
 * 2. storing    — 原始数据存储 (RawDataSource)
 * 3. parsing    — 数据解析 (Parser)
 * 4. normalizing — 数据标准化 (GeoJSON schema)
 * 5. saving     — 结果保存 (MaritimeNotice)
 * 
 * 相关文件：
 *   - src/lib/pipeline/engine.ts       — 管道执行引擎
 *   - src/lib/pipeline/adapter.ts      — Prisma 数据适配器
 *   - src/lib/pipeline/geojson-schema.ts — GeoJSON 标准化 schema
 *   - modules/geo-pipeline/src/pipeline/types.ts     — 类型定义
 *   - modules/geo-pipeline/src/pipeline/stages.ts     — 阶段定义
 *   - modules/geo-pipeline/src/pipeline/adapters/     — 适配器
 *   - modules/geo-pipeline/src/geojson/               — GeoJSON 工具集
 */
```

### 5.3 VLM 图片识别增强

```typescript
// VLM 图片识别能力通过 z-ai-web-dev-sdk 集成
// 在 PDFSourceParser 和 EchartCnParser 中使用

/**
 * 图片识别模块
 * 用于解析海图改正示意图、卫星图像等
 * 
 * 注意：实际实现中，PDF 解析采用混合策略：
 * 1. 优先使用 pdfjs-dist 文本层提取（快速、免费）
 * 2. 文本质量低时渲染首页为图片 → 调用 VLM 回退
 * 
 * 混合提取工具位置：
 *   - modules/data-crawler/src/utils/pdf.ts
 *   - modules/data-crawler/src/utils/hybrid-pdf-extractor.ts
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
  
  // 使用 VLM 分析图片内容...
}
```

### 5.4 去重机制

```typescript
// 去重逻辑在管道引擎和各 Parser 中实现
// 基于 referenceId + sourceName + publishedAt + title 生成去重哈希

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

## 6. 目录结构（实际）

```
src/
├── app/
│   ├── page.tsx                    # 🗺️ 地图首页 (Leaflet + 通告面板)
│   ├── collect/page.tsx            # 📥 采集页面 (数据采集管理)
│   ├── admin/page.tsx              # ⚙️ 管理后台 (数据源/审核/用户/配置)
│   ├── layout.tsx                  # 根布局
│   ├── globals.css                 # 全局样式
│   └── api/
│       ├── route.ts                # API 健康检查
│       ├── auth/
│       │   ├── [...nextauth]/route.ts  # NextAuth 标准路由
│       │   ├── register/route.ts       # 用户注册
│       │   └── me/route.ts             # 当前用户信息
│       ├── maritime/
│       │   ├── notices/
│       │   │   ├── route.ts            # 通告列表
│       │   │   ├── [id]/route.ts       # 通告详情/编辑/删除
│       │   │   ├── [id]/verify/route.ts # 通告审核
│       │   │   ├── batch/route.ts      # 批量操作
│       │   │   ├── geojson/route.ts    # GeoJSON 数据
│       │   │   └── export/
│       │   │       ├── csv/route.ts    # CSV 导出
│       │   │       └── geojson/route.ts # GeoJSON 导出
│       │   ├── agents/
│       │   │   ├── route.ts            # Agent 列表/创建
│       │   │   ├── [id]/route.ts       # Agent 详情/删除
│       │   │   └── [id]/run/route.ts   # 运行 Agent
│       │   ├── sources/route.ts        # 数据源列表
│       │   ├── stats/route.ts          # 统计数据
│       │   ├── parse-chart-cor/route.ts # NGA 海图改正解析
│       │   ├── pipeline/
│       │   │   ├── route.ts            # 管道列表/创建
│       │   │   └── [id]/route.ts       # 管道详情
│       │   └── run-predefined/route.ts # 预定义采集任务
│       └── admin/
│           ├── stats/route.ts          # 管理统计
│           ├── config/route.ts         # 系统配置 (GET/PUT)
│           ├── sources/
│           │   ├── route.ts            # 数据源 CRUD
│           │   └── [id]/route.ts       # 单个数据源 CRUD
│           ├── users/
│           │   ├── route.ts            # 用户列表
│           │   └── [id]/route.ts       # 用户详情/更新
│           ├── crawl-logs/
│           │   ├── route.ts            # 采集日志列表/清空
│           │   └── [id]/route.ts       # 日志详情
│           ├── notices/
│           │   ├── review/route.ts     # 审核列表
│           │   ├── [id]/verify/route.ts # 单个审核
│           │   └── review/batch/route.ts # 批量审核
│           ├── parse/route.ts          # 数据解析 (GET/POST)
│           ├── run/[id]/route.ts       # 触发采集
│           ├── countries/route.ts      # 国家列表
│           ├── regions/route.ts        # 区域列表
│           └── scheduler/
│               ├── status/route.ts     # 调度器状态
│               └── reload/route.ts     # 重新加载调度器
├── components/
│   ├── ui/                          # shadcn/ui 基础组件
│   ├── maritime/                    # 海事业务组件
│   │   ├── MaritimeMap.tsx          # 地图容器
│   │   ├── NoticeListPanel.tsx      # 通告列表面板
│   │   ├── NoticeDetailPanel.tsx    # 通告详情面板
│   │   ├── NoticeFilters.tsx        # 通告筛选器
│   │   ├── AgentPanel.tsx           # Agent 管理面板
│   │   ├── AdminPanel.tsx           # 管理后台面板
│   │   ├── PipelinePanel.tsx        # 管道监控面板
│   │   ├── CollectSidebar.tsx       # 采集页面侧边栏
│   │   ├── AppHeader.tsx            # 顶部导航
│   │   ├── LayerPanel.tsx           # 地图图层控制
│   │   ├── MapToolbar.tsx           # 地图工具栏
│   │   ├── MapLegend.tsx            # 地图图例
│   │   ├── StatsBar.tsx             # 统计信息栏
│   │   ├── ParsePreview.tsx         # 解析预览
│   │   ├── StageDetailPanel.tsx     # 管道阶段详情
│   │   ├── AddAgentDialog.tsx       # 添加 Agent 对话框
│   │   ├── AgentStatusBadge.tsx     # Agent 状态徽章
│   │   └── types.ts                 # 组件类型
│   └── auth/                        # 认证组件
│       ├── LoginDialog.tsx          # 登录弹窗
│       └── SessionProvider.tsx      # Session 上下文
├── lib/
│   ├── db.ts                        # Prisma 数据库客户端
│   ├── auth.ts                      # NextAuth 配置
│   ├── seed.ts                      # 数据库种子脚本
│   ├── utils.ts                     # 通用工具函数
│   ├── maritime/                    # 海事共享模块
│   │   ├── constants.ts             # 常量定义
│   │   ├── api-client.ts            # API 客户端
│   │   ├── utils.ts                 # 海事工具
│   │   └── index.ts
│   ├── parsers/                     # 📦 Parser 实现 (主项目)
│   │   ├── types.ts                 # 接口定义
│   │   ├── base-parser.ts           # 基础 Parser 抽象类
│   │   ├── registry.ts              # Parser 注册中心
│   │   ├── webpage-parser.ts        # 通用网页 Parser
│   │   ├── pdf-parser.ts            # PDF Parser
│   │   ├── search-parser.ts         # 网络搜索 Parser
│   │   ├── nga-chart-cor-parser.ts  # NGA 海图改正 Parser
│   │   ├── nga-sample-data.ts       # NGA 示例数据
│   │   └── index.ts
│   └── pipeline/                    # 📦 Pipeline 引擎 (主项目)
│       ├── engine.ts                # 管道执行引擎
│       ├── adapter.ts               # Prisma 数据适配器
│       └── geojson-schema.ts        # GeoJSON 标准化 schema

modules/
├── geo-map/                         # 🗺️ 独立地图模块
│   ├── src/
│   │   ├── components/
│   │   │   ├── GeoMap.tsx           # Leaflet 地图组件
│   │   │   ├── MapToolbar.tsx       # 地图工具栏
│   │   │   ├── TileLayerPresets.tsx # 瓦片图层预设
│   │   │   └── MapLegend.tsx        # 图例组件
│   │   ├── hooks/
│   │   │   └── useMapResize.ts      # 地图自适应 Hook
│   │   ├── utils/
│   │   │   ├── cn.ts                # 样式工具
│   │   │   ├── center.ts            # 地图中心计算
│   │   │   ├── clustering.ts        # 点聚合算法
│   │   │   └── geo.ts               # 地理计算工具
│   │   ├── types.ts
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
├── data-crawler/                    # 🕷️ 独立数据采集模块
│   ├── src/
│   │   ├── parsers/
│   │   │   ├── webpage-parser.ts    # 通用网页 Parser
│   │   │   ├── pdf-parser.ts        # PDF Parser
│   │   │   ├── search-parser.ts     # 网络搜索 Parser
│   │   │   └── index.ts
│   │   ├── utils/
│   │   │   ├── pdf.ts               # pdfjs-dist 文本提取
│   │   │   ├── hybrid-pdf-extractor.ts # 混合 PDF 提取策略
│   │   │   ├── http.ts              # HTTP 请求工具
│   │   │   ├── html.ts              # HTML 解析工具
│   │   │   ├── geo.ts               # 地理坐标提取
│   │   │   └── canvas.d.ts          # @napi-rs/canvas 类型声明
│   │   ├── base-parser.ts           # 基础 Parser 抽象类
│   │   ├── registry.ts              # Parser 注册中心
│   │   ├── types.ts                 # 接口定义
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
└── geo-pipeline/                    # ⚙️ 独立管道模块
    ├── src/
    │   ├── pipeline/
    │   │   ├── engine.ts            # 管道执行引擎
    │   │   ├── types.ts             # 类型定义
    │   │   ├── stages.ts            # 阶段定义
    │   │   ├── index.ts
    │   │   └── adapters/
    │   │       └── prisma-adapter.ts # Prisma 数据适配器
    │   ├── geojson/
    │   │   ├── types.ts             # GeoJSON 类型
    │   │   ├── builders.ts          # GeoJSON 构建器
    │   │   ├── validators.ts        # GeoJSON 验证器
    │   │   └── index.ts
    │   └── index.ts
    ├── package.json
    └── tsconfig.json

mini-services/
└── maritime-agent/                  # 🤖 Agent 微服务 (Hono + Bun)
    ├── index.ts                     # 服务入口
    ├── prisma.ts                    # Prisma 客户端
    ├── test-server.ts               # 测试服务器
    ├── start.sh                     # 启动脚本
    ├── package.json
    └── bun.lock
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

### 8.2 API Rate Limiting 📋 规划中

| 接口类别 | 限制 | 说明 |
|---------|------|------|
| 认证接口 | 5次/分钟/IP | 登录/注册 |
| 查询接口 | 60次/分钟/用户 | 通告查询/统计 |
| 写入接口 | 20次/分钟/用户 | 创建/更新数据 |
| 采集接口 | 3次/小时/用户 | 触发Agent采集 |
| 导出接口 | 10次/小时/用户 | 数据导出 |
