# API 接口规范

## 1. 预定义数据源
### GET /api/maritime/sources
代理获取预定义海事数据源列表。
- 请求: 无
- 响应: `{ success: true, sources: Record<string, AgentConfig> }`
- AgentConfig: `{ id, name, country, organization, description, sourceType, searchConfig }`

## 2. 代理管理
### GET /api/maritime/agents
- 响应: `{ agents: MaritimeAgent[] }`

### POST /api/maritime/agents
- Body: `{ name, country?, organization?, description?, sourceType?, sourceId?, searchConfig? }`
- sourceId 为预定义来源 ID 时，自动复制其配置
- 响应: `{ agent: MaritimeAgent }`

### GET /api/maritime/agents/[id]
### PUT /api/maritime/agents/[id]
### DELETE /api/maritime/agents/[id]

## 3. 代理运行
### POST /api/maritime/agents/[id]/run
运行采集代理，调用 agent-service 抓取数据，写入数据库。
- 响应: `{ success, newNotices, message }`
- 超时: 120s
- 流程: Agent → Agent Service (port 3003) → Web Search → Page Read → LLM Geo → Insert DB → Audit Log

## 4. 通告查询
### GET /api/maritime/notices
- Query: `limit, offset, noticeType, severity, country, search, hasCoords`
- 响应: `{ notices, total, limit, offset, stats: { emergencyCount, totalWithCoords } }`

### GET /api/maritime/notices/[id]
### PUT /api/maritime/notices/[id]
### DELETE /api/maritime/notices/[id]

### POST /api/maritime/notices/[id]/verify
切换验证状态。

### GET /api/maritime/notices/geojson
标准 GeoJSON FeatureCollection 输出。

## 5. 统计
### GET /api/maritime/stats
- 响应: `{ success, totalNotices, byType, bySeverity, byCountry, recentCount, activeAgents, topSources }`

## 6. 网关规则
所有对 port 3003 的请求必须使用: `fetch('/path?XTransformPort=3003')`
