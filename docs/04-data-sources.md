# WebGIS 海事地图系统 V2 - 数据源调研文档

> **版本**: v2.0  
> **更新日期**: 2025-07-12  
> **状态**: Draft  

---

## 调研概述

本文档调研全球主要海事通告数据源，评估其可采集性、数据格式和接入方案。优先级为中国数据源，其次是国际主要海事机构。

---

## 1. 中国 notice.echart.cn — 电子海图改正通告

### 1.1 基本信息

| 项目 | 内容 |
|------|------|
| **网站名称** | 中国海事电子海图改正通告 |
| **URL** | https://notice.echart.cn/web/ |
| **主管机构** | 交通运输部海事局 |
| **数据类型** | 电子海图改正通告（含图片） |
| **语言** | 中文 |
| **覆盖区域** | 中国沿海（渤海、黄海、东海、南海） |

### 1.2 页面结构分析

**列表页 (`/web/`):**
- 通告以列表形式展示
- 每条包含：通告编号、标题、发布日期
- 可能有分页机制

**详情页:**
- 通告详细描述（文字）
- **关键**: 包含海图改正示意图（图片），这是核心GIS数据的来源
- 图片内容：在电子海图上标注改正位置、类型、范围
- 可能包含受影响海图编号

### 1.3 数据格式

```
通告编号格式: YYYY-NNN (如 2025-015)
标题: "2025年第15号航海通告"
发布日期: YYYY-MM-DD
图片: 海图改正示意图 (JPG/PNG)
```

### 1.4 采集方案

**Parser 类型**: `echart_cn`（专用 Parser）

**采集流程:**
1. **列表页抓取**: 使用 `page_reader` 抓取 `/web/` 页面
2. **通告列表提取**: 提取通告编号、标题、日期、详情页链接
3. **详情页访问**: 逐个访问详情页
4. **文字内容提取**: 提取通告正文描述
5. **图片识别 (VLM)**: 
   - 提取页面中的海图改正示意图 URL
   - 使用 `createVision` 分析图片内容
   - 从图片中识别：
     - 经纬度坐标（图中标注的位置）
     - 改正类型（新增/删除/修改助航标志等）
     - 受影响的海域范围
     - 受影响的海图编号
6. **数据合并**: 文字 + 图片识别结果合并为完整通告

**技术要点:**
- 图片是GIS数据的**核心来源**，VLM 识别精度是关键
- 需要构建专用的海事图片识别 Prompt
- 图片可能需要预处理（裁剪、增强对比度）

**crawlConfig 示例:**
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

### 1.5 更新频率
- **预计**: 每周或不定期
- **建议采集频率**: 每日一次

### 1.6 难度评估
| 维度 | 评估 | 说明 |
|------|------|------|
| 可访问性 | ⭐⭐⭐⭐ | 公开网站，无需认证 |
| 数据结构化 | ⭐⭐ | 核心数据在图片中，需VLM识别 |
| GIS精度 | ⭐⭐⭐ | VLM从图片提取坐标，精度取决于图片质量 |
| 更新频率 | ⭐⭐⭐ | 不定期更新 |
| **总体难度** | **中等偏高** | 图片识别是主要挑战 |

---

## 2. 中国 pnp.chart.msa.gov.cn — PDF改正通告

### 2.1 基本信息

| 项目 | 内容 |
|------|------|
| **网站名称** | 中国海事局航海通告（PDF版） |
| **URL** | https://pnp.chart.msa.gov.cn/CorrectionPdf/index/2025 |
| **主管机构** | 交通运输部海事局 |
| **数据类型** | PDF 格式改正通告 |
| **语言** | 中文 |
| **覆盖区域** | 中国沿海 |

### 2.2 页面结构分析

**PDF列表页:**
- URL 模式: `/CorrectionPdf/index/{YYYY}`
- 页面包含 PDF 文件的下载链接
- PDF 文件通过 GUID 标识，下载 URL: `/CorrectionPdf/Download/{guid}?y={YYYY}`
- 页面可能使用 Kendo Grid 等前端框架动态加载

### 2.3 数据格式

```
PDF内容:
- 通告编号
- 发布日期
- 改正内容描述
- 受影响海图编号列表
- 改正位置描述（文字坐标或示意图）
- 可能包含坐标信息（如：N22°30.5' E114°12.3'）
```

### 2.4 采集方案

**Parser 类型**: `pdf_list`（PDFSourceParser）

**采集流程:** (已在现有系统中部分实现)
1. **列表页抓取**: 访问 `pnp.chart.msa.gov.cn/CorrectionPdf/index/2025`
2. **PDF链接提取**: 使用 5 种 regex 模式匹配 PDF 下载链接
   - `href=["']([^"']*\.pdf[^"']*)["']` — 标准 PDF 链接
   - `/CorrectionPdf/Download/([a-f0-9\-]{8,})` — GUID 下载链接
   - JSON 嵌入数据中的下载 URL
   - 中文"改正/通告/下载" 关联的链接
3. **PDF 内容提取 (VLM)**: 通过 `createVision` 识别 PDF 内容
   - 中英文双语提示词
   - 提取：标题、编号、日期、海图编号、坐标、内容
4. **地理坐标处理**: 
   - 优先使用 PDF 中直接提取的坐标
   - 辅以 LLM 从文字内容推断坐标

**VLM 提取提示词（中文）:**
```
你是一个海事文件分析专家。请从这个PDF中提取航海改正通告的结构化数据。

请返回以下JSON格式：
{
  "title": "通告标题",
  "content": "PDF完整文本内容",
  "referenceId": "通告编号/参考号",
  "publishedAt": "YYYY-MM-DD格式日期",
  "chartNumbers": ["受影响的海图编号列表"],
  "description": "改正内容的简要描述",
  "coordinates": [{"lat": 纬度数字, "lng": 经度数字}]
}
```

### 2.5 更新频率
- **预计**: 每周发布
- **建议采集频率**: 每周一次

### 2.6 难度评估
| 维度 | 评估 | 说明 |
|------|------|------|
| 可访问性 | ⭐⭐⭐ | 公开但可能有反爬措施 |
| 数据结构化 | ⭐⭐⭐ | VLM 可提取，但 PDF 质量参差不齐 |
| GIS精度 | ⭐⭐⭐ | 部分PDF包含坐标，部分仅有文字描述 |
| 更新频率 | ⭐⭐⭐⭐ | 较规律（每周） |
| **总体难度** | **中等** | 现有基础已部分实现 |

### 2.7 现有实现状态
- ✅ PDF 列表页抓取 (`scrapePdfListPage`)
- ✅ PDF 链接提取（5 种 regex 模式）
- ✅ VLM PDF 内容提取 (`extractPdfContent`)
- ✅ 中文双语提示词支持
- ⚠️ 需增强：坐标格式解析（支持度分秒格式）

---

## 3. NOAA navcenter.noaa.gov — 航行警告

### 3.1 基本信息

| 项目 | 内容 |
|------|------|
| **网站名称** | NOAA Navigation Center |
| **URL** | https://navcenter.noaa.gov/ |
| **主管机构** | 美国国家海洋和大气管理局 (NOAA) |
| **数据类型** | Notice to Mariners (NTM), Navigation Warnings |
| **语言** | 英文 |
| **覆盖区域** | 全球（按 NAVAREA 区域划分） |

### 3.2 页面结构分析

**主要页面:**
- NM (Notices to Mariners): 每周发布，海图改正信息
- Navigation Warnings: 实时航行警告
- NAVAREA Warnings: 按 NAVAREA I-XVI 区域分类
  - NAVAREA IV: 西大西洋
  - NAVAREA XII: 太平洋
  - NAVAREA XIV: 新西兰

**数据格式:**
```
航行警告标准格式:
NNNN/25
NAVAREA IV WARNING
NORTH ATLANTIC

1. HAZARD DESCRIPTION
   LAT 35-45.2N LONG 075-12.5W
   ...
   
CANCEL THIS MSG 151200Z JUL 25.
```

### 3.3 数据格式详解

**坐标格式（常见）:**
- `DD-MM.MMM` — 度分格式: `35-45.2N` = 35°45.2'N
- `DD°MM'SS"` — 度分秒格式
- `DD.DDDD` — 十进制度格式
- NMEA 格式: `3545.2N 07512.5W`

**NTM 格式:**
- 按 Agent（区域）分类
- 包含海图编号列表
- 改正类型：Add, Delete, Amend
- 坐标信息通常在改正描述中

### 3.4 采集方案

**Parser 类型**: `noaa`（NOAAObservationsParser，专用）

**采集流程:**
1. **页面抓取**: 使用 `page_reader` 访问 navcenter.noaa.gov
2. **NAVAREA 列表**: 获取各区域的警告列表
3. **NTM 获取**: 获取最新的 Notice to Mariners
4. **文本解析**: 
   - 解析标准化的航行警告格式
   - 提取位置信息（各种坐标格式）
   - 识别通告类型和严重级别
5. **坐标转换**: 将各种坐标格式统一转换为 WGS84 十进制度
6. **GIS 数据生成**: 创建 GeoJSON Point/Polygon

**坐标解析工具函数:**
```typescript
function parseNauticalCoordinate(coord: string): { lat: number; lng: number } | null {
  // 支持：
  // "35-45.2N 075-12.5W" → { lat: 35.7533, lng: -75.2083 }
  // "35°45'12"N 075°12'30"W" → { lat: 35.7533, lng: -75.2083 }
  // "35.7533N 75.2083W" → { lat: 35.7533, lng: -75.2083 }
}
```

### 3.5 更新频率
- **Navigation Warnings**: 实时更新
- **NTM (Notices to Mariners)**: 每周发布（每周六）
- **建议采集频率**: 每日一次（警告），每周一次（NTM）

### 3.6 难度评估
| 维度 | 评估 | 说明 |
|------|------|------|
| 可访问性 | ⭐⭐⭐⭐⭐ | 完全公开，无反爬 |
| 数据结构化 | ⭐⭐⭐⭐ | 标准化格式，解析规则清晰 |
| GIS精度 | ⭐⭐⭐⭐⭐ | 坐标信息通常很精确 |
| 更新频率 | ⭐⭐⭐⭐⭐ | 规律且频繁 |
| **总体难度** | **中低** | 格式标准化，易于解析 |

### 3.7 备选数据源
- **NOAA Nautical Chart API**: `https://chartviewer.noaa.gov/` — 可能提供 API
- **Maritime Safety Information (MSI)**: `https://msi.nga.mil/` — 美国国家地理空间情报局

---

## 4. UKHO ADMIRALTY — 英国海图改正

### 4.1 基本信息

| 项目 | 内容 |
|------|------|
| **网站名称** | UK Hydrographic Office (UKHO) ADMIRALTY |
| **URL** | https://www.admiralty.co.uk/ |
| **数据入口** | https://www.admiralty.co.uk/information-services/notices-to-mariners |
| **主管机构** | 英国水文局 (UKHO) |
| **数据类型** | Notices to Mariners (NM), Weekly NMs |
| **语言** | 英文 |
| **覆盖区域** | 全球 |

### 4.2 数据格式

**ADMIRALTY Notices to Mariners (NM):**
- **Weekly NM**: 每周发布一次的综合改正通告
- **Temporary NMs (T&P)**: 临时和预告性通告
- **Annual Summary**: 年度摘要

**NM 格式:**
```
NOTICE NUMBER: 1234/25
CHART(S) AFFECTED: 1234, 5678, CN12345
AREA: English Channel
TITLE: Buoy - Add/Amend
DATE: 10 Jul 2025

DETAILS:
In position 50°12.3'N, 001°23.4'W. Insert...
```

### 4.3 采集方案

**Parser 类型**: `web_page`（WebPageSourceParser）

**方案 A — 网页抓取:**
1. 抓取 UKHO Notices to Mariners 页面
2. 提取 NM 列表
3. 逐个访问 NM 详情
4. 解析标准格式的通告内容
5. 提取坐标和海图编号

**方案 B — API (推荐):**
- UKHO 提供 ADMIRALTY API 服务
- 需要 API Key 认证
- 返回结构化 JSON 数据
- Parser 类型: `api_rss`

**crawlConfig 示例（API 方案）:**
```json
{
  "protocol": "json_api",
  "endpoint": "https://api.admiralty.co.uk/v1/notices-to-mariners",
  "headers": { "Authorization": "Bearer {API_KEY}" },
  "responsePath": "$.data.notices",
  "fieldMapping": {
    "title": "$.title",
    "content": "$.details",
    "publishedAt": "$.dateOfIssue",
    "url": "$.link"
  }
}
```

### 4.4 更新频率
- **Weekly NM**: 每周四发布
- **T&P NMs**: 每日更新
- **建议采集频率**: 每日一次

### 4.5 难度评估
| 维度 | 评估 | 说明 |
|------|------|------|
| 可访问性 | ⭐⭐⭐ | 公开网页，API需认证 |
| 数据结构化 | ⭐⭐⭐⭐ | 标准化格式 |
| GIS精度 | ⭐⭐⭐⭐⭐ | 坐标精确 |
| 更新频率 | ⭐⭐⭐⭐⭐ | 规律且频繁 |
| **总体难度** | **中低** | 推荐使用 API 方案 |

---

## 5. IMO gisis.imo.org — 国际海事组织

### 5.1 基本信息

| 项目 | 内容 |
|------|------|
| **网站名称** | IMO Global Integrated Shipping Information System (GISIS) |
| **URL** | https://gisis.imo.org/ |
| **主管机构** | 国际海事组织 (IMO) |
| **数据类型** | 全球海事安全信息（MSI）、NAVAREA警告、搜救信息 |
| **语言** | 英文 |
| **覆盖区域** | 全球 |

### 5.2 页面结构分析

**主要模块:**
- **Maritime Safety Information (MSI)**: 全球航行警告汇总
- **NAVAREA Coordinators**: 各 NAVAREA 协调国信息
- **Search and Rescue (SAR)**: 搜救信息
- **Piracy and Armed Robbery**: 海盗和武装抢劫报告

**MSI 数据特点:**
- 按 NAVAREA I-XVI 区域分类
- 汇总各国提交的航行警告
- 数据标准化程度高
- 页面可能有登录要求（部分公开）

### 5.3 数据格式

```
NAVAREA WARNING 格式:
PROMULGATED BY: NAVAREA IV COORDINATOR
MESSAGE TYPE: NAVAREA IV WARNING
REF NR: 0125/25
AREA: NORTH ATLANTIC
...
LATITUDE: 35-45.0N
LONGITUDE: 075-10.0W
```

### 5.4 采集方案

**Parser 类型**: `web_page`（WebPageSourceParser）

**采集流程:**
1. 访问 GISIS MSI 模块
2. 选择目标 NAVAREA 区域
3. 提取警告列表
4. 逐个解析警告内容
5. 提取坐标和分类信息

**备选方案 — 聚合源:**
- IMO 数据可能通过各国 NAVAREA 协调国的网站获取
- 如 NAVAREA IV 通过 US NOAA 获取
- 比直接抓取 GISIS 更稳定

### 5.5 更新频率
- **实时**: 新警告即时发布
- **建议采集频率**: 每日一次（通过聚合源）

### 5.6 难度评估
| 维度 | 评估 | 说明 |
|------|------|------|
| 可访问性 | ⭐⭐ | 部分模块需认证 |
| 数据结构化 | ⭐⭐⭐⭐ | 标准化格式 |
| GIS精度 | ⭐⭐⭐⭐⭐ | 精确坐标 |
| 更新频率 | ⭐⭐⭐⭐⭐ | 实时 |
| **总体难度** | **中等** | 认证是主要障碍，建议使用聚合源 |

---

## 6. 其他有价值的数据源

### 6.1 日本海上保安厅 (JCG)

| 项目 | 内容 |
|------|------|
| **URL** | https://www1.kaiho.mlit.go.jp/JANHP/ |
| **数据类型** | 航行警報、海上交通安全情報 |
| **语言** | 日文、英文 |
| **Parser 类型** | `web_page` |
| **难度** | 中等（需要解析日文页面） |
| **优先级** | P1 |

### 6.2 AMSA 澳大利亚

| 项目 | 内容 |
|------|------|
| **URL** | https://www.amsa.gov.au/marine-notices |
| **数据类型** | Notices to Mariners, Marine Notices |
| **语言** | 英文 |
| **Parser 类型** | `web_page` |
| **难度** | 低（英文，结构化好） |
| **优先级** | P1 |

### 6.3 ReCAAP 海盗报告

| 项目 | 内容 |
|------|------|
| **URL** | https://www.recaap.org/ |
| **数据类型** | 海盗和武装抢劫事件报告 |
| **语言** | 英文 |
| **Parser 类型** | `web_page` / `api_rss` |
| **难度** | 低（有 RSS Feed） |
| **优先级** | P1 |

### 6.4 EMSA 欧洲

| 项目 | 内容 |
|------|------|
| **URL** | https://www.emsa.europa.eu/ |
| **数据类型** | 欧洲海域海事安全信息 |
| **语言** | 英文 |
| **Parser 类型** | `web_page` |
| **难度** | 中等 |
| **优先级** | P2 |

### 6.5 MSI.nga.mil (美国 NGA)

| 项目 | 内容 |
|------|------|
| **URL** | https://msi.nga.mil/ |
| **数据类型** | 全球 Maritime Safety Information |
| **语言** | 英文 |
| **Parser 类型** | `web_page` |
| **难度** | 低（部分提供 API） |
| **优先级** | P1 |

---

## 7. 数据源优先级矩阵

| 数据源 | 国家/地区 | 格式 | GIS精度 | 采集难度 | 优先级 | Parser类型 |
|--------|----------|------|---------|---------|--------|-----------|
| notice.echart.cn | 中国 | 网页+图片 | 中（VLM） | 中高 | **P0** | echart_cn |
| pnp.chart.msa.gov.cn | 中国 | PDF | 中高 | 中 | **P0** | pdf_list |
| navcenter.noaa.gov | 美国 | 网页/API | 高 | 低 | **P0** | noaa |
| admiralty.co.uk | 英国 | API | 高 | 低 | P1 | api_rss |
| msi.nga.mil | 美国 | 网页 | 高 | 低 | P1 | web_page |
| recaap.org | 国际 | RSS | 中 | 低 | P1 | api_rss |
| gisis.imo.org | 国际 | 网页 | 高 | 中 | P1 | web_page |
| kaiho.mlit.go.jp | 日本 | 网页 | 中高 | 中 | P1 | web_page |
| amsa.gov.au | 澳大利亚 | 网页 | 高 | 低 | P1 | web_page |
| emsa.europa.eu | 欧盟 | 网页 | 中 | 中 | P2 | web_page |

---

## 8. 采集调度建议

### 8.1 推荐采集频率

| 数据源 | 频率 | 最佳时段 | 说明 |
|--------|------|---------|------|
| notice.echart.cn | 每日 08:00 UTC+8 | 上午 | 中国时区工作时段 |
| pnp.chart.msa.gov.cn | 每周一 09:00 UTC+8 | 周一上午 | 跟随发布周期 |
| navcenter.noaa.gov | 每 6 小时 | 均匀分布 | 覆盖实时警告 |
| admiralty.co.uk | 每日 06:00 UTC | UTC上午 | 跟随发布周期 |
| msi.nga.mil | 每 6 小时 | 均匀分布 | 覆盖实时信息 |
| gisis.imo.org | 每日 1 次 | 任意 | 汇总性信息 |
| recaap.org | 每日 1 次 | 任意 | 事件报告 |

### 8.2 采集错误处理策略

| 错误类型 | 处理方式 |
|---------|---------|
| 页面不可达 | 重试 3 次（间隔递增），记录错误日志 |
| 数据格式变更 | 通知管理员，暂停采集，保留上次成功结果 |
| PDF 解析失败 | 记录失败 PDF URL，标记为待人工处理 |
| VLM 识别精度低 (< 0.5) | 标记为待审核，优先进入审核队列 |
| 重复数据 | 基于 dedupHash 自动去重，不重复入库 |
| 数据源下线 | 通知管理员，自动禁用数据源 |

### 8.3 去重策略

```
去重哈希 = SHA256(
  referenceId + "|" + 
  sourceName + "|" + 
  publishedAt + "|" + 
  title.substring(0, 100)
)
```

- 采集前查询数据库是否已存在相同哈希
- 存在则跳过，不存在则入库
- 支持强制刷新（forceRefresh 参数跳过去重）
