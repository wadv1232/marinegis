# 数据源调研资料

本目录包含各数据源的原始调研数据，通过 z-ai-web-dev-sdk 的 web_search 和 page_reader 工具自动采集。

---

## 文件列表

### NGA - National Geospatial-Intelligence Agency

| 文件 | 类型 | 说明 |
|------|------|------|
| `research_nga.json` | 搜索结果 | NGA MSI 相关搜索结果（10条），包含 Swagger UI、PDF出版物、KMZ地图数据等链接 |
| `research_nga_swagger.json` | 页面抓取 | NGA MSI REST API Swagger UI 完整页面HTML，含所有API端点定义（电子出版物/MODU/灯塔/航行警告/NTM/产品目录等） |

### NOAA - National Oceanic and Atmospheric Administration

| 文件 | 类型 | 说明 |
|------|------|------|
| `research_noaa.json` | 搜索结果 | NOAA 海事数据API搜索结果（10条），含NDFD XML、ENC数据、SeaLagom API、IHO导航警告等 |
| `research_noaa2.json` | 搜索结果 | NOAA航行警告补充搜索（10条），含Marine Navigation Warnings、IHO NAVAREA、USCG Light List等 |
| `research_noaa_page.json` | 页面抓取 | NOAA Marine Navigation Warnings 页面HTML，含Bootstrap/jQuery框架 |

### MSA - 中国海事局 (Maritime Safety Administration)

| 文件 | 类型 | 说明 |
|------|------|------|
| `research_msa.json` | 搜索结果 | 中国海事局相关搜索（10条），含54seaman.com备份下载、chart.msa.gov.cn、cnho.mil.cn等 |
| `research_msa_page.json` | 页面抓取 | MSA改正通告下载页HTML（pnp.chart.msa.gov.cn），含Kendo Grid框架、52期改正通告PDF下载链接（2025年）、透明纸模板 |

### Echart - 中国电子海图 (notice.echart.cn)

| 文件 | 类型 | 说明 |
|------|------|------|
| `research_echart.json` | 搜索结果 | 中国电子海图改正通告相关搜索（10条），含各海事网站、航海术语等 |
| `research_echart_page.json` | 页面抓取 | notice.echart.cn 改正通告在线查询页面HTML，含Layui框架、公告列表（25533条/2554页）、三种通告类型（正式/临时/航行通告） |

---

## 数据源实现状态

### 已实现（15个预定义数据源）

| 数据源 | 国家 | sourceType | Parser | 采集验证 |
|--------|------|-----------|--------|---------|
| notice.echart.cn | 中国 | echart_cn | EchartCnParser（VLM图片识别） | ✅ 5条真实通告 |
| noaa_official | 美国 | noaa | NoaaParser（site:限定搜索） | ✅ 已实现 |
| noaa_navcenter | 美国 | web_search | SearchParser（回退） | ✅ 已注册 |
| msa_china_pdf | 中国 | pdf_list | PdfListParser（VLM PDF提取） | ✅ 已实现 |
| ukho_weekly_pdf | 英国 | pdf_list | PdfListParser | ✅ 已注册 |
| imo_navigational | 国际 | web_search | SearchParser | ✅ 已注册 |
| noaa_marad | 美国 | web_search | SearchParser | ✅ 已注册 |
| recaap_piracy | 国际 | web_search | SearchParser | ✅ 已注册 |
| amsa_notices | 澳大利亚 | web_search | SearchParser | ✅ 已注册 |
| jcg_japan | 日本 | web_search | SearchParser | ✅ 已注册 |
| emsa_europe | 欧盟 | web_search | SearchParser | ✅ 已注册 |
| india_dg_shipping | 印度 | web_search | SearchParser | ✅ 已注册 |
| uk_admiralty | 英国 | web_search | SearchParser | ✅ 已注册 |
| spain_notices | 西班牙 | web_search | SearchParser | ✅ 已注册 |
| brazil_notices | 巴西 | web_search | SearchParser | ✅ 已注册 |

### 调研中（后续接入）

| 数据源 | 国家 | 优先级 | 推荐 Parser 类型 | 状态 |
|--------|------|--------|----------------|------|
| msi.nga.mil | 美国 | P1 | api_rss | 调研中（有 REST API） |
| admiralty.co.uk | 英国 | P1 | api_rss | 调研中（需 API Key） |
| gisis.imo.org | 国际 | P1 | web_page | 调研中（部分需认证） |
| recaap.org | 国际 | P1 | api_rss | 调研中（有 RSS Feed） |
| kaiho.mlit.go.jp | 日本 | P1 | web_page | 调研中 |

---

## 注意事项

- 调研数据通过自动化工具采集，可能存在内容过期或格式变化
- JSON 文件中的搜索结果和页面 HTML 为原始抓取数据，未经人工校对
- 实际采集实现请参考 `mini-services/maritime-agent/index.ts`（2025行）
- 数据源详细分析请参考 [../04-data-sources.md](../04-data-sources.md)
