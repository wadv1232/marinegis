# WebGIS 海事地图系统 V2 - API 设计文档

> **版本**: v2.0  
> **更新日期**: 2025-07-12  
> **状态**: Draft  
> **Base URL**: `http://localhost:3000`  

---

## 通用约定

### 请求格式
- Content-Type: `application/json`
- 认证: Bearer Token（JWT），放在 `Authorization: Bearer <token>` header 中
- 所有API支持 CORS

### 响应格式

**成功响应:**
```json
{
  "success": true,
  "data": { ... },
  "message": "操作成功"
}
```

**错误响应:**
```json
{
  "success": false,
  "error": "错误描述",
  "code": "ERROR_CODE"
}
```

**分页响应:**
```json
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "total": 100,
    "page": 1,
    "pageSize": 20,
    "totalPages": 5
  }
}
```

### HTTP 状态码

| 状态码 | 含义 |
|--------|------|
| 200 | 成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 401 | 未认证 |
| 403 | 权限不足 |
| 404 | 资源不存在 |
| 409 | 资源冲突 |
| 429 | 请求频率超限 |
| 500 | 服务器内部错误 |
| 502 | Agent 服务不可达 |

### 认证要求标注
- 🔓 公开：无需认证
- 🔒 需要登录：需要有效的 JWT Token
- 🛡️ 管理员：需要 data_admin 或 sysadmin 角色
- 🔐 系统管理员：需要 sysadmin 角色

---

## 1. 认证 API `/api/auth/*`

### 1.1 POST `/api/auth/register` — 用户注册

**权限**: 🔓 公开

**请求体:**
```json
{
  "name": "张三",
  "email": "zhangsan@example.com",
  "password": "SecurePass123!"
}
```

**验证规则:**
- `name`: 2-50 字符
- `email`: 合法邮箱格式，唯一
- `password`: 最少8字符，包含大小写字母和数字

**响应 (201):**
```json
{
  "success": true,
  "data": {
    "id": "cmxxx...",
    "name": "张三",
    "email": "zhangsan@example.com",
    "role": "navigator",
    "createdAt": "2025-07-12T10:00:00Z"
  }
}
```

---

### 1.2 POST `/api/auth/login` — 用户登录

**权限**: 🔓 公开

**请求体:**
```json
{
  "email": "zhangsan@example.com",
  "password": "SecurePass123!"
}
```

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "cmxxx...",
      "name": "张三",
      "email": "zhangsan@example.com",
      "role": "navigator",
      "image": null
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "expiresAt": "2025-08-11T10:00:00Z"
  }
}
```

---

### 1.3 POST `/api/auth/logout` — 用户登出

**权限**: 🔒 需要登录

**响应 (200):**
```json
{
  "success": true,
  "message": "登出成功"
}
```

---

### 1.4 GET `/api/auth/session` — 获取当前会话

**权限**: 🔓 公开（返回 null 表示未登录）

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "cmxxx...",
      "name": "张三",
      "email": "zhangsan@example.com",
      "role": "navigator"
    },
    "expires": "2025-08-11T10:00:00Z"
  }
}
```

---

### 1.5 POST `/api/auth/change-password` — 修改密码

**权限**: 🔒 需要登录

**请求体:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewSecurePass456!"
}
```

---

## 2. 用户管理 API `/api/user/*`

### 2.1 GET `/api/user/profile` — 获取当前用户信息

**权限**: 🔒 需要登录

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "id": "cmxxx...",
    "name": "张三",
    "email": "zhangsan@example.com",
    "role": "navigator",
    "image": null,
    "status": "active",
    "createdAt": "2025-07-12T10:00:00Z"
  }
}
```

---

### 2.2 PUT `/api/user/profile` — 更新用户信息

**权限**: 🔒 需要登录

**请求体:**
```json
{
  "name": "张三丰",
  "image": "https://example.com/avatar.jpg"
}
```

---

### 2.3 GET `/api/user/watch-areas` — 获取关注区域

**权限**: 🔒 需要登录（fleet_manager, data_admin, sysadmin）

**响应 (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmxxx...",
      "name": "南海航线关注区",
      "description": "广州至新加坡航线",
      "geojson": { "type": "Polygon", "coordinates": [...] },
      "noticeTypes": ["navigational_warning", "piracy_warning"],
      "severityMin": "warning",
      "notifyMethod": "email",
      "enabled": true,
      "noticeCount": 15,
      "createdAt": "2025-07-01T10:00:00Z"
    }
  ]
}
```

---

### 2.4 POST `/api/user/watch-areas` — 创建关注区域

**权限**: 🔒 需要登录

**请求体:**
```json
{
  "name": "马六甲海峡关注区",
  "description": "经马六甲海峡的航线",
  "geojson": {
    "type": "Polygon",
    "coordinates": [[
      [103.5, 1.0], [104.0, 1.0], [104.0, 1.5], [103.5, 1.5], [103.5, 1.0]
    ]]
  },
  "noticeTypes": ["navigational_warning", "piracy_warning", "weather_warning"],
  "severityMin": "advisory",
  "notifyMethod": "none"
}
```

**响应 (201):** 返回创建的 WatchArea 对象

---

### 2.5 PUT `/api/user/watch-areas/[id]` — 更新关注区域

**权限**: 🔒 需要登录（仅所有者）

---

### 2.6 DELETE `/api/user/watch-areas/[id]` — 删除关注区域

**权限**: 🔒 需要登录（仅所有者）

---

### 2.7 GET `/api/user/subscriptions` — 获取订阅配置

**权限**: 🔒 需要登录

---

### 2.8 POST `/api/user/subscriptions` — 创建订阅

**权限**: 🔒 需要登录

**请求体:**
```json
{
  "name": "中国海域通告订阅",
  "countries": ["中国"],
  "regions": ["南海", "东海", "黄海"],
  "noticeTypes": ["navigational_warning", "correction_notice"],
  "severities": ["emergency", "warning"],
  "keywords": "",
  "notifyMethod": "email",
  "frequency": "daily"
}
```

---

## 3. 数据源管理 API `/api/sources/*`

### 3.1 GET `/api/sources` — 获取数据源列表

**权限**: 🔓 公开（列表） / 🛡️ 管理员（完整配置）

**Query 参数:**
| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| type | string | - | 按类型筛选: web_page, pdf_list, api_rss, echart_cn, noaa, web_search |
| country | string | - | 按国家筛选 |
| enabled | boolean | - | 按启用状态筛选 |
| search | string | - | 搜索名称/组织 |
| page | number | 1 | 页码 |
| pageSize | number | 20 | 每页数量 |

**响应 (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmxxx...",
      "name": "中国电子海图改正通告",
      "country": "中国",
      "organization": "交通运输部海事局",
      "sourceType": "echart_cn",
      "baseUrl": "https://notice.echart.cn/web/",
      "enabled": true,
      "lastCrawlAt": "2025-07-12T08:00:00Z",
      "lastCrawlStatus": "success",
      "noticeCount": 45
    }
  ],
  "pagination": { "total": 10, "page": 1, "pageSize": 20, "totalPages": 1 }
}
```

---

### 3.2 POST `/api/sources` — 创建数据源

**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "name": "日本海上保安厅航行警告",
  "country": "日本",
  "organization": "Japan Coast Guard",
  "description": "日本海域航行警告和海事安全信息",
  "sourceType": "web_page",
  "baseUrl": "https://www1.kaiho.mlit.go.jp/JANHP/",
  "crawlConfig": {
    "listUrl": "https://www1.kaiho.mlit.go.jp/JANHP/notice.html",
    "listSelector": ".notice-item",
    "detailSelector": ".notice-detail",
    "maxPages": 3,
    "language": "ja"
  },
  "enabled": true
}
```

---

### 3.3 GET `/api/sources/[id]` — 获取数据源详情

**权限**: 🔒 需要登录

---

### 3.4 PUT `/api/sources/[id]` — 更新数据源

**权限**: 🛡️ 管理员

---

### 3.5 DELETE `/api/sources/[id]` — 删除数据源

**权限**: 🛡️ 管理员

---

### 3.6 POST `/api/sources/crawl` — 通用采集触发

**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "sourceId": "cmxxx...",
  "options": {
    "preview": false,
    "limit": 10,
    "forceRefresh": false
  }
}
```

**说明:**
- 根据 `sourceId` 对应的 `sourceType` 自动选择 Parser
- `preview: true` 时仅预览不写入数据库
- `limit` 限制采集条数
- `forceRefresh: true` 时跳过去重

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "sourceId": "cmxxx...",
    "sourceName": "中国电子海图改正通告",
    "sourceType": "echart_cn",
    "noticeCount": 12,
    "newCount": 8,
    "duplicateCount": 3,
    "errorCount": 1,
    "elapsedMs": 45000,
    "notices": [
      {
        "title": "2025年第15号航海通告",
        "noticeType": "correction_notice",
        "severity": "advisory",
        "latitude": 22.5,
        "longitude": 114.0,
        "confidence": 0.85,
        "isNew": true
      }
    ]
  }
}
```

**错误响应 (502):**
```json
{
  "success": false,
  "error": "Agent 服务不可达",
  "code": "AGENT_SERVICE_UNAVAILABLE"
}
```

---

### 3.7 POST `/api/sources/[id]/parse` — 数据解析预览

**权限**: 🛡️ 管理员

**说明:** 预览数据源解析结果，不写入数据库。用于验证数据源配置是否正确。

**请求体:**
```json
{
  "limit": 3
}
```

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "sourceId": "cmxxx...",
    "sourceType": "echart_cn",
    "previewCount": 3,
    "elapsedMs": 12000,
    "notices": [
      {
        "title": "2025年第15号航海通告",
        "summary": "关于南海某海域的航海通告",
        "noticeType": "correction_notice",
        "severity": "advisory",
        "latitude": 22.5,
        "longitude": 114.0,
        "seaArea": "南海",
        "confidence": 0.85,
        "rawContent": "原始提取内容...",
        "imageAnalysis": {
          "imagesFound": 2,
          "coordinatesExtracted": true,
          "chartNumbers": ["CN12345", "CN12346"]
        }
      }
    ],
    "errors": []
  }
}
```

---

### 3.8 POST `/api/sources/[id]/test` — 测试数据源连通性

**权限**: 🛡️ 管理员

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "sourceId": "cmxxx...",
    "reachable": true,
    "responseTimeMs": 1200,
    "message": "数据源可正常访问",
    "details": {
      "statusCode": 200,
      "contentType": "text/html; charset=utf-8",
      "contentLength": 45678
    }
  }
}
```

---

## 4. 通告管理 API `/api/notices/*`（增强版）

### 4.1 GET `/api/notices` — 获取通告列表

**权限**: 🔓 公开

**Query 参数:**
| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| limit | number | 50 | 每页数量 (max 500) |
| offset | number | 0 | 偏移量 |
| noticeType | string | - | 通告类型筛选 |
| severity | string | - | 严重级别筛选 |
| country | string | - | 国家筛选 |
| region | string | - | 海域筛选 |
| search | string | - | 关键字搜索 |
| hasCoords | boolean | - | 是否有坐标 |
| isVerified | boolean | - | 是否已审核 |
| sourceId | string | - | 数据源筛选 |
| publishedAfter | string | - | 发布时间起始 (ISO 8601) |
| publishedBefore | string | - | 发布时间截止 |
| sortBy | string | "publishedAt" | 排序字段 |
| sortOrder | string | "desc" | 排序方向 |
| bbox | string | - | 地理边界框: "lng1,lat1,lng2,lat2" |

**V2 新增**: bbox（地理边界框筛选）、publishedAfter/Before、sourceId、isVerified

---

### 4.2 GET `/api/notices/[id]` — 获取通告详情

**权限**: 🔓 公开

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "id": "cmxxx...",
    "noticeType": "correction_notice",
    "title": "2025年第15号航海通告",
    "summary": "...",
    "content": "...",
    "sourceUrl": "https://notice.echart.cn/web/detail/2025-015",
    "sourceName": "中国海事局",
    "referenceId": "2025-015",
    "publishedAt": "2025-07-10T08:00:00Z",
    "latitude": 22.5,
    "longitude": 114.0,
    "geoType": "point",
    "geojson": { "type": "Point", "coordinates": [114.0, 22.5] },
    "region": "南海",
    "seaArea": "南海",
    "country": "中国",
    "severity": "advisory",
    "status": "active",
    "keywords": ["改正", "海图", "灯浮"],
    "confidence": 0.85,
    "isVerified": true,
    "verifiedById": "cmadmin...",
    "verifiedAt": "2025-07-11T09:00:00Z",
    "imageUrls": ["https://notice.echart.cn/images/2025-015-1.jpg"],
    "agent": {
      "id": "cmagent...",
      "name": "中国Echart采集Agent"
    },
    "createdAt": "2025-07-10T12:00:00Z"
  }
}
```

---

### 4.3 POST `/api/notices/[id]/verify` — 审核通告

**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "action": "approve",
  "note": "已核对原始来源，数据准确"
}
```

**action 可选值:**
- `approve` — 通过审核（设置 isVerified=true）
- `reject` — 驳回（设置 status=cancelled）
- `flag` — 标记有问题（保持 isVerified=false，添加审核备注）

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "id": "cmxxx...",
    "isVerified": true,
    "verifiedAt": "2025-07-12T10:00:00Z",
    "verifiedById": "cmadmin..."
  }
}
```

---

### 4.4 POST `/api/notices/[id]/trace` — 溯源验证

**权限**: 🛡️ 管理员

**说明:** 重新访问原始来源（sourceUrl），对比当前数据库记录与来源信息的一致性。

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "noticeId": "cmxxx...",
    "sourceUrl": "https://notice.echart.cn/web/detail/2025-015",
    "reachable": true,
    "responseTimeMs": 800,
    "verification": "consistent",
    "comparison": {
      "title": { "stored": "...", "source": "...", "match": true },
      "content": { "stored": "...", "source": "...", "match": true, "similarity": 0.95 },
      "publishedAt": { "stored": "2025-07-10", "source": "2025-07-10", "match": true }
    },
    "checkedAt": "2025-07-12T10:00:00Z"
  }
}
```

---

### 4.5 POST `/api/notices/batch-verify` — 批量审核

**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "noticeIds": ["cmxxx1...", "cmxxx2...", "cmxxx3..."],
  "action": "approve"
}
```

---

### 4.6 GET `/api/notices/export/geojson` — 导出 GeoJSON

**权限**: 🔒 需要登录

**Query 参数:** 同 GET `/api/notices` 的筛选参数

**响应 (200):** 标准 GeoJSON FeatureCollection
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [114.0, 22.5] },
      "properties": {
        "id": "cmxxx...",
        "title": "2025年第15号航海通告",
        "noticeType": "correction_notice",
        "severity": "advisory",
        "country": "中国",
        "seaArea": "南海",
        "publishedAt": "2025-07-10T08:00:00Z",
        "sourceName": "中国海事局",
        "sourceUrl": "https://notice.echart.cn/web/detail/2025-015"
      }
    }
  ]
}
```

---

### 4.7 GET `/api/notices/export/csv` — 导出 CSV

**权限**: 🔒 需要登录

**Query 参数:** 同 GET `/api/notices` 的筛选参数

**响应 (200):** `Content-Type: text/csv; charset=utf-8`

**CSV 列:** id, title, noticeType, severity, country, seaArea, latitude, longitude, publishedAt, sourceName, sourceUrl, referenceId, isVerified, confidence

---

## 5. 系统管理 API `/api/admin/*`（增强版）

### 5.1 GET `/api/admin/users` — 获取用户列表

**权限**: 🔐 系统管理员

**Query 参数:**
| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| role | string | - | 角色筛选 |
| status | string | - | 状态筛选 |
| search | string | - | 搜索名称/邮箱 |
| page | number | 1 | 页码 |
| pageSize | number | 20 | 每页数量 |

**响应 (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmxxx...",
      "name": "张三",
      "email": "zhangsan@example.com",
      "role": "navigator",
      "status": "active",
      "noticeCount": 0,
      "watchAreaCount": 2,
      "lastLoginAt": "2025-07-12T09:00:00Z",
      "createdAt": "2025-07-01T10:00:00Z"
    }
  ],
  "pagination": { "total": 25, "page": 1, "pageSize": 20, "totalPages": 2 }
}
```

---

### 5.2 PUT `/api/admin/users/[id]/role` — 设置用户角色

**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "role": "data_admin"
}
```

**role 可选值:** `navigator`, `fleet_manager`, `data_admin`, `sysadmin`

---

### 5.3 PUT `/api/admin/users/[id]/status` — 设置用户状态

**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "status": "disabled"
}
```

**status 可选值:** `active`, `disabled`

---

### 5.4 POST `/api/admin/users/[id]/reset-password` — 重置用户密码

**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "newPassword": "TempPass123!"
}
```

---

### 5.5 GET `/api/admin/audit-logs` — 获取审计日志

**权限**: 🛡️ 管理员

**Query 参数:**
| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| userId | string | - | 用户ID筛选 |
| action | string | - | 操作类型筛选 |
| level | string | - | 级别筛选 (info/warn/error) |
| startDate | string | - | 起始日期 |
| endDate | string | - | 截止日期 |
| page | number | 1 | 页码 |
| pageSize | number | 50 | 每页数量 |

---

### 5.6 GET `/api/admin/system/status` — 系统状态

**权限**: 🛡️ 管理员

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "version": "2.0.0",
    "uptime": "3d 14h 22m",
    "services": {
      "nextjs": { "status": "healthy", "port": 3000, "responseTimeMs": 15 },
      "agentService": { "status": "healthy", "port": 3003, "responseTimeMs": 8 },
      "database": { "status": "healthy", "size": "12.5 MB", "tableCount": 8 }
    },
    "statistics": {
      "totalUsers": 25,
      "totalNotices": 1250,
      "totalSources": 10,
      "activeAgents": 5,
      "pendingReview": 45
    },
    "lastCronRun": "2025-07-12T08:00:00Z"
  }
}
```

---

## 6. 现有 API 变更（V1 → V2）

### 6.1 GET `/api/maritime/notices` — 增加用户隔离

**变更:** 新增 `bbox` 参数和用户关注区域自动过滤

| 参数 | 类型 | 新增 | 说明 |
|------|------|------|------|
| bbox | string | ✅ | 地理边界框筛选 |
| publishedAfter | string | ✅ | 发布时间起始 |
| publishedBefore | string | ✅ | 发布时间截止 |
| sourceId | string | ✅ | 数据源筛选 |
| isVerified | string | ✅ | 审核状态筛选 |
| watchArea | string | ✅ | 关注区域ID（仅返回区域内的通告） |

---

### 6.2 GET `/api/maritime/stats` — 增加用户维度

**变更:** 登录用户返回个性化统计

**响应 (200) - 登录用户:**
```json
{
  "success": true,
  "data": {
    "totalNotices": 1250,
    "byType": { ... },
    "bySeverity": { ... },
    "byCountry": { ... },
    "recentCount": 25,
    "activeAgents": 5,
    "topSources": [ ... ],
    "myStats": {
      "watchAreaNotices": 15,
      "unreadEmergency": 3,
      "subscribedNew": 8
    }
  }
}
```

---

### 6.3 Agent Service API (Port 3003) — V2 增强

### POST `/api/run/:sourceId` — 增强采集接口

**新增请求体参数:**
```json
{
  "preview": false,
  "limit": 20,
  "forceRefresh": false
}
```

### GET `/api/parsers` — 列出可用 Parser

**响应 (200):**
```json
{
  "success": true,
  "parsers": [
    { "type": "web_page", "description": "通用网页抓取", "supportedTypes": ["web_page"] },
    { "type": "pdf_list", "description": "PDF文件解析", "supportedTypes": ["pdf_list"] },
    { "type": "api_rss", "description": "API/RSS接口", "supportedTypes": ["api_rss", "api", "rss"] },
    { "type": "echart_cn", "description": "中国电子海图改正", "supportedTypes": ["echart_cn"] },
    { "type": "noaa", "description": "NOAA航行警告", "supportedTypes": ["noaa"] },
    { "type": "web_search", "description": "网络搜索", "supportedTypes": ["web_search"] }
  ]
}
```

### POST `/api/sources/[id]/preview` — 预览解析结果

**请求体:**
```json
{
  "config": { ... },
  "limit": 3
}
```

---

## 7. WebSocket API（V2+ 预留）

### 7.1 连接 `ws://localhost:3000/ws`

**用途:** 实时推送新增通告和采集状态

**消息类型:**

**客户端订阅:**
```json
{
  "type": "subscribe",
  "channels": ["notices:new", "notices:emergency", "agent:status"]
}
```

**服务端推送 - 新增通告:**
```json
{
  "type": "notices:new",
  "data": {
    "id": "cmxxx...",
    "title": "紧急航行警告：南海某海域军事演习",
    "severity": "emergency",
    "noticeType": "military_exercise",
    "latitude": 16.5,
    "longitude": 112.0
  },
  "timestamp": "2025-07-12T10:00:00Z"
}
```

**服务端推送 - Agent 状态:**
```json
{
  "type": "agent:status",
  "data": {
    "agentId": "cmxxx...",
    "status": "running",
    "progress": { "total": 10, "completed": 5 },
    "sourceName": "中国Echart采集Agent"
  },
  "timestamp": "2025-07-12T10:00:00Z"
}
```

---

## 8. API 路由总览

| 方法 | 路径 | 权限 | V2状态 | 说明 |
|------|------|------|--------|------|
| POST | /api/auth/register | 🔓 | **新增** | 用户注册 |
| POST | /api/auth/login | 🔓 | **新增** | 用户登录 |
| POST | /api/auth/logout | 🔒 | **新增** | 用户登出 |
| GET | /api/auth/session | 🔓 | **新增** | 当前会话 |
| POST | /api/auth/change-password | 🔒 | **新增** | 修改密码 |
| GET | /api/user/profile | 🔒 | **新增** | 用户信息 |
| PUT | /api/user/profile | 🔒 | **新增** | 更新信息 |
| GET | /api/user/watch-areas | 🔒 | **新增** | 关注区域 |
| POST | /api/user/watch-areas | 🔒 | **新增** | 创建关注区域 |
| PUT | /api/user/watch-areas/[id] | 🔒 | **新增** | 更新关注区域 |
| DELETE | /api/user/watch-areas/[id] | 🔒 | **新增** | 删除关注区域 |
| GET | /api/user/subscriptions | 🔒 | **新增** | 订阅列表 |
| POST | /api/user/subscriptions | 🔒 | **新增** | 创建订阅 |
| GET | /api/sources | 🔓 | **增强** | 数据源列表 |
| POST | /api/sources | 🛡️ | **增强** | 创建数据源 |
| GET | /api/sources/[id] | 🔒 | **新增** | 数据源详情 |
| PUT | /api/sources/[id] | 🛡️ | **新增** | 更新数据源 |
| DELETE | /api/sources/[id] | 🛡️ | **新增** | 删除数据源 |
| POST | /api/sources/crawl | 🛡️ | **新增** | 通用采集 |
| POST | /api/sources/[id]/parse | 🛡️ | **新增** | 解析预览 |
| POST | /api/sources/[id]/test | 🛡️ | **新增** | 连通性测试 |
| GET | /api/notices | 🔓 | **增强** | 通告列表 |
| GET | /api/notices/[id] | 🔓 | 已有 | 通告详情 |
| POST | /api/notices/[id]/verify | 🛡️ | **增强** | 审核通告 |
| POST | /api/notices/[id]/trace | 🛡️ | **新增** | 溯源验证 |
| POST | /api/notices/batch-verify | 🛡️ | **新增** | 批量审核 |
| GET | /api/notices/export/geojson | 🔒 | **新增** | GeoJSON导出 |
| GET | /api/notices/export/csv | 🔒 | **新增** | CSV导出 |
| GET | /api/maritime/stats | 🔓 | **增强** | 统计 |
| GET | /api/maritime/agents | 🔓 | 已有 | Agent列表 |
| POST | /api/maritime/agents | 🛡️ | 已有 | 创建Agent |
| POST | /api/maritime/agents/[id]/run | 🛡️ | 已有 | 运行Agent |
| GET | /api/admin/stats | 🛡️ | 已有 | 管理统计 |
| GET | /api/admin/sources | 🛡️ | 已有 | 管理数据源 |
| GET | /api/admin/users | 🔐 | **新增** | 用户列表 |
| PUT | /api/admin/users/[id]/role | 🔐 | **新增** | 设置角色 |
| PUT | /api/admin/users/[id]/status | 🔐 | **新增** | 设置状态 |
| POST | /api/admin/users/[id]/reset-password | 🔐 | **新增** | 重置密码 |
| GET | /api/admin/audit-logs | 🛡️ | **新增** | 审计日志 |
| GET | /api/admin/system/status | 🛡️ | **新增** | 系统状态 |
