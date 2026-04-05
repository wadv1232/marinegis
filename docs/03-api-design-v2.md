# WebGIS 海事地图系统 V2 - API 设计文档

> **版本**: v2.1  
> **更新日期**: 2025-07-13  
> **状态**: Draft  
> **Base URL**: `http://localhost:3000`  

---

## 实现状态说明

本文档中每个 API 端点均标注了实际实现状态：

| 标记 | 含义 |
|------|------|
| ✅ 已实现 | 与实际代码匹配，可正常使用 |
| ❌ 未实现 | 尚未开发，属于 V2 规划功能 |
| ⚠️ 路径变更 | 功能存在但实际路径与文档不同 |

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

**状态**: ✅ 已实现  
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

**状态**: ✅ 已实现（通过 NextAuth 标准路由 `/api/auth/[...nextauth]`）  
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

**状态**: ✅ 已实现（通过 NextAuth 标准路由 `/api/auth/signout`）  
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

**状态**: ✅ 已实现（通过 NextAuth 标准路由 `/api/auth/session`）  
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

### 1.5 GET `/api/auth/me` — 获取当前用户信息

**状态**: ✅ 已实现（自定义路由，补充 NextAuth session 信息）  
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
    "avatar": "",
    "isActive": true,
    "lastLoginAt": "2025-07-12T09:00:00Z",
    "createdAt": "2025-07-01T10:00:00Z"
  }
}
```

---

### 1.6 POST `/api/auth/change-password` — 修改密码

**状态**: ❌ 未实现  
**权限**: 🔒 需要登录

**请求体:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewSecurePass456!"
}
```

---

## 2. 用户管理 API

### 2.1 GET `/api/user/profile` — 获取当前用户信息

**状态**: ⚠️ 路径变更 — 实际路径为 `GET /api/auth/me`  
**权限**: 🔒 需要登录

---

### 2.2 PUT `/api/user/profile` — 更新用户信息

**状态**: ⚠️ 路径变更 — 实际路径为 `PUT /api/admin/users/[id]`  
**权限**: 🔒 需要登录

**请求体:**
```json
{
  "name": "张三丰",
  "avatar": "https://example.com/avatar.jpg"
}
```

---

### 2.3 GET `/api/user/watch-areas` — 获取关注区域

**状态**: ❌ 未实现（📋 规划中）  
**权限**: 🔒 需要登录（fleet_manager, data_admin, sysadmin）

---

### 2.4 POST `/api/user/watch-areas` — 创建关注区域

**状态**: ❌ 未实现（📋 规划中）  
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

---

### 2.5 PUT `/api/user/watch-areas/[id]` — 更新关注区域

**状态**: ❌ 未实现（📋 规划中）  
**权限**: 🔒 需要登录（仅所有者）

---

### 2.6 DELETE `/api/user/watch-areas/[id]` — 删除关注区域

**状态**: ❌ 未实现（📋 规划中）  
**权限**: 🔒 需要登录（仅所有者）

---

### 2.7 GET `/api/user/subscriptions` — 获取订阅配置

**状态**: ❌ 未实现（📋 规划中）  
**权限**: 🔒 需要登录

---

### 2.8 POST `/api/user/subscriptions` — 创建订阅

**状态**: ❌ 未实现（📋 规划中）  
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

## 3. 数据源管理 API

### 3.1 GET `/api/sources` — 获取数据源列表

**状态**: ⚠️ 路径变更 — 实际路径为 `GET /api/admin/sources`  
**权限**: 🛡️ 管理员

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
      "noticeCount": 45
    }
  ],
  "pagination": { "total": 10, "page": 1, "pageSize": 20, "totalPages": 1 }
}
```

---

### 3.2 POST `/api/sources` — 创建数据源

**状态**: ⚠️ 路径变更 — 实际路径为 `POST /api/admin/sources`  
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

**状态**: ⚠️ 路径变更 — 实际路径为 `GET /api/admin/sources/[id]`  
**权限**: 🔒 需要登录

---

### 3.4 PUT `/api/sources/[id]` — 更新数据源

**状态**: ⚠️ 路径变更 — 实际路径为 `PUT /api/admin/sources/[id]`  
**权限**: 🛡️ 管理员

---

### 3.5 DELETE `/api/sources/[id]` — 删除数据源

**状态**: ⚠️ 路径变更 — 实际路径为 `DELETE /api/admin/sources/[id]`  
**权限**: 🛡️ 管理员

---

### 3.6 POST `/api/sources/crawl` — 通用采集触发

**状态**: ⚠️ 路径变更 — 实际路径为 `POST /api/admin/run/[id]`  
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

**状态**: ⚠️ 路径变更 — 实际路径为 `POST /api/admin/parse`  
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

**状态**: ❌ 未实现  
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

## 4. 海事通告 API `/api/maritime/notices/*`

### 4.1 GET `/api/maritime/notices` — 获取通告列表

**状态**: ✅ 已实现  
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

---

### 4.2 GET `/api/maritime/notices/[id]` — 获取通告详情

**状态**: ✅ 已实现  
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
    "agent": {
      "id": "cmagent...",
      "name": "中国Echart采集Agent"
    },
    "createdAt": "2025-07-10T12:00:00Z"
  }
}
```

---

### 4.3 PUT `/api/maritime/notices/[id]` — 更新通告

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 4.4 DELETE `/api/maritime/notices/[id]` — 删除通告

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 4.5 POST `/api/maritime/notices/[id]/verify` — 审核通告

**状态**: ✅ 已实现  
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

### 4.6 POST `/api/maritime/notices/batch` — 批量操作

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "action": "delete",
  "noticeIds": ["cmxxx1...", "cmxxx2...", "cmxxx3..."]
}
```

---

### 4.7 POST `/api/maritime/notices/[id]/trace` — 溯源验证

**状态**: ❌ 未实现（📋 规划中）  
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

### 4.8 GET `/api/maritime/notices/geojson` — GeoJSON 数据

**状态**: ✅ 已实现  
**权限**: 🔓 公开

**说明:** 返回所有具有坐标的通告的 GeoJSON FeatureCollection。支持 limit 参数（默认500，最大2000）。

**响应 (200):** 标准 GeoJSON FeatureCollection

---

### 4.9 GET `/api/maritime/notices/export/geojson` — 导出 GeoJSON

**状态**: ✅ 已实现  
**权限**: 🔒 需要登录

**Query 参数:** 同 GET `/api/maritime/notices` 的筛选参数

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

### 4.10 GET `/api/maritime/notices/export/csv` — 导出 CSV

**状态**: ✅ 已实现  
**权限**: 🔒 需要登录

**Query 参数:** 同 GET `/api/maritime/notices` 的筛选参数

**响应 (200):** `Content-Type: text/csv; charset=utf-8`

**CSV 列:** id, title, noticeType, severity, country, seaArea, latitude, longitude, publishedAt, sourceName, sourceUrl, referenceId, isVerified, confidence

---

## 5. 管理后台 API `/api/admin/*`

### 5.1 GET `/api/admin/stats` — 管理统计

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.2 GET/POST `/api/admin/sources` — 数据源 CRUD

**状态**: ✅ 已实现（GET 列表 + POST 创建）  
**权限**: 🛡️ 管理员

---

### 5.3 GET/PUT/DELETE `/api/admin/sources/[id]` — 单个数据源 CRUD

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.4 GET/PUT `/api/admin/config` — 系统配置 ✅ 已实现

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**GET 响应 (200):**
```json
{
  "success": true,
  "data": {
    "systemName": "WebGIS 海事地图系统",
    "defaultMapCenter": [22.5, 114.0],
    "defaultZoom": 5,
    "crawlDefaults": {
      "timeoutMs": 120000,
      "maxItems": 50,
      "retryCount": 2,
      "retryDelayMs": 30000
    },
    "schedulerEnabled": true
  }
}
```

**PUT 请求体:**
```json
{
  "systemName": "WebGIS 海事地图系统",
  "defaultMapCenter": [22.5, 114.0],
  "defaultZoom": 5
}
```

---

### 5.5 POST `/api/admin/parse` — 数据解析 ✅ 已实现

**状态**: ✅ 已实现（GET 预览 + POST 解析）  
**权限**: 🛡️ 管理员

---

### 5.6 POST `/api/admin/run/[id]` — 触发采集

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.7 GET `/api/admin/users` — 获取用户列表

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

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
      "lastLoginAt": "2025-07-12T09:00:00Z",
      "createdAt": "2025-07-01T10:00:00Z"
    }
  ],
  "pagination": { "total": 25, "page": 1, "pageSize": 20, "totalPages": 2 }
}
```

---

### 5.8 PUT `/api/admin/users/[id]` — 更新用户

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "name": "张三丰",
  "role": "data_admin",
  "isActive": true
}
```

**role 可选值:** `navigator`, `fleet_manager`, `data_admin`, `sysadmin`

---

### 5.9 PUT `/api/admin/users/[id]/role` — 设置用户角色

**状态**: ⚠️ 路径变更 — 功能已合并到 `PUT /api/admin/users/[id]`  
**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "role": "data_admin"
}
```

---

### 5.10 PUT `/api/admin/users/[id]/status` — 设置用户状态

**状态**: ⚠️ 路径变更 — 功能已合并到 `PUT /api/admin/users/[id]`  
**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "isActive": false
}
```

---

### 5.11 POST `/api/admin/users/[id]/reset-password` — 重置用户密码

**状态**: ❌ 未实现  
**权限**: 🔐 系统管理员

**请求体:**
```json
{
  "newPassword": "TempPass123!"
}
```

---

### 5.12 GET `/api/admin/crawl-logs` — 获取采集日志

**状态**: ✅ 已实现（GET 列表 + DELETE 清空）  
**权限**: 🛡️ 管理员

**Query 参数:**
| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| sourceId | string | - | 数据源ID筛选 |
| status | string | - | 状态筛选 |
| startDate | string | - | 起始日期 |
| endDate | string | - | 截止日期 |
| page | number | 1 | 页码 |
| pageSize | number | 50 | 每页数量 |

---

### 5.13 GET `/api/admin/crawl-logs/[id]` — 获取日志详情

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.14 GET `/api/admin/notices/review` — 审核列表

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.15 POST `/api/admin/notices/[id]/verify` — 单个审核

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.16 POST `/api/admin/notices/review/batch` — 批量审核

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**请求体:**
```json
{
  "noticeIds": ["cmxxx1...", "cmxxx2...", "cmxxx3..."],
  "action": "approve"
}
```

---

### 5.17 GET `/api/admin/countries` — 获取国家列表

**状态**: ✅ 已实现  
**权限**: 🔓 公开

---

### 5.18 GET `/api/admin/regions` — 获取区域列表

**状态**: ✅ 已实现  
**权限**: 🔓 公开

---

### 5.19 GET `/api/admin/scheduler/status` — 调度器状态

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.20 POST `/api/admin/scheduler/reload` — 重新加载调度器

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 5.21 GET `/api/admin/audit-logs` — 获取审计日志

**状态**: ❌ 未实现（📋 规划中）  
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

### 5.22 GET `/api/admin/system/status` — 系统状态

**状态**: ❌ 未实现（📋 规划中）  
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

## 6. 海事数据扩展 API `/api/maritime/*`

### 6.1 GET `/api/maritime/stats` — 统计数据

**状态**: ✅ 已实现  
**权限**: 🔓 公开

---

### 6.2 GET/POST `/api/maritime/agents` — Agent 管理

**状态**: ✅ 已实现（GET 列表 + POST 创建）  
**权限**: 🛡️ 管理员 (POST) / 🔓 公开 (GET)

---

### 6.3 GET/DELETE `/api/maritime/agents/[id]` — 单个 Agent

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 6.4 POST `/api/maritime/agents/[id]/run` — 运行 Agent

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

### 6.5 GET `/api/maritime/sources` — 海事数据源列表

**状态**: ✅ 已实现（只读视图）  
**权限**: 🔓 公开

---

### 6.6 POST/GET `/api/maritime/parse-chart-cor` — NGA 海图改正解析 ✅ 新增

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**POST 请求体:**
```json
{
  "data": "NGA 海图改正通告原始文本...",
  "sourceName": "NGA Chart Corrections",
  "format": "text"
}
```

**GET 响应 (200):** 返回 NGA 海图改正解析示例数据
```json
{
  "success": true,
  "data": {
    "parserType": "nga_chart_cor",
    "sampleCount": 5,
    "notices": [ ... ]
  }
}
```

---

### 6.7 POST/GET `/api/maritime/pipeline` — 数据管道 ✅ 新增

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**POST 请求体:**
```json
{
  "sourceName": "NGA Chart Corrections",
  "parserType": "nga_chart_cor",
  "config": {
    "limit": 50,
    "preview": false
  }
}
```

**GET 响应 (200):** 管道运行列表
```json
{
  "success": true,
  "data": [
    {
      "id": "cmxxx...",
      "sourceName": "NGA Chart Corrections",
      "parserType": "nga_chart_cor",
      "status": "done",
      "progress": 100,
      "rawCount": 10,
      "parsedCount": 8,
      "savedCount": 7,
      "skippedCount": 1,
      "elapsedMs": 25000,
      "createdAt": "2025-07-12T10:00:00Z"
    }
  ]
}
```

---

### 6.8 GET `/api/maritime/pipeline/[id]` — 管道详情 ✅ 新增

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

**响应 (200):**
```json
{
  "success": true,
  "data": {
    "id": "cmxxx...",
    "sourceName": "NGA Chart Corrections",
    "parserType": "nga_chart_cor",
    "status": "done",
    "stage": "saving",
    "progress": 100,
    "rawCount": 10,
    "parsedCount": 8,
    "savedCount": 7,
    "skippedCount": 1,
    "errorCount": 0,
    "errors": [],
    "config": {},
    "elapsedMs": 25000,
    "triggeredBy": "manual",
    "createdAt": "2025-07-12T10:00:00Z",
    "finishedAt": "2025-07-12T10:00:25Z",
    "rawSources": [ ... ]
  }
}
```

---

### 6.9 POST `/api/maritime/run-predefined` — 预定义采集任务

**状态**: ✅ 已实现  
**权限**: 🛡️ 管理员

---

## 7. WebSocket API（V2+ 预留）

### 7.1 连接 `ws://localhost:3000/ws`

**状态**: 📋 规划中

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

## 8. Agent Service API (Port 3003) — V2 增强

### 8.1 POST `/api/run/:sourceId` — 增强采集接口

**状态**: ⚠️ 路径变更 — 实际通过主服务 `POST /api/admin/run/[id]` 代理调用  
**权限**: 🛡️ 管理员

**新增请求体参数:**
```json
{
  "preview": false,
  "limit": 20,
  "forceRefresh": false
}
```

### 8.2 GET `/api/parsers` — 列出可用 Parser

**状态**: ❌ 未实现（Parser 注册信息通过管理面板直接获取）  
**权限**: 🛡️ 管理员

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
    { "type": "web_search", "description": "网络搜索", "supportedTypes": ["web_search"] },
    { "type": "nga_chart_cor", "description": "NGA海图改正", "supportedTypes": ["nga_chart_cor"] }
  ]
}
```

---

## 9. API 路由总览

| 方法 | 路径 | 权限 | 实现状态 | 说明 |
|------|------|------|----------|------|
| POST | /api/auth/register | 🔓 | ✅ 已实现 | 用户注册 |
| GET | /api/auth/session | 🔓 | ✅ 已实现 | 当前会话 (NextAuth) |
| POST | /api/auth/login | 🔓 | ✅ 已实现 | 用户登录 (NextAuth) |
| POST | /api/auth/logout | 🔒 | ✅ 已实现 | 用户登出 (NextAuth) |
| GET | /api/auth/me | 🔒 | ✅ 已实现 | 当前用户详情 |
| POST | /api/auth/change-password | 🔒 | ❌ 未实现 | 修改密码 |
| GET | /api/user/profile | 🔒 | ⚠️ → /api/auth/me | 用户信息 |
| PUT | /api/user/profile | 🔒 | ⚠️ → /api/admin/users/[id] | 更新信息 |
| GET | /api/user/watch-areas | 🔒 | ❌ 未实现 | 关注区域 (📋规划) |
| POST | /api/user/watch-areas | 🔒 | ❌ 未实现 | 创建关注区域 (📋规划) |
| PUT | /api/user/watch-areas/[id] | 🔒 | ❌ 未实现 | 更新关注区域 (📋规划) |
| DELETE | /api/user/watch-areas/[id] | 🔒 | ❌ 未实现 | 删除关注区域 (📋规划) |
| GET | /api/user/subscriptions | 🔒 | ❌ 未实现 | 订阅列表 (📋规划) |
| POST | /api/user/subscriptions | 🔒 | ❌ 未实现 | 创建订阅 (📋规划) |
| GET | /api/maritime/notices | 🔓 | ✅ 已实现 | 通告列表 |
| GET | /api/maritime/notices/[id] | 🔓 | ✅ 已实现 | 通告详情 |
| PUT | /api/maritime/notices/[id] | 🛡️ | ✅ 已实现 | 更新通告 |
| DELETE | /api/maritime/notices/[id] | 🛡️ | ✅ 已实现 | 删除通告 |
| POST | /api/maritime/notices/[id]/verify | 🛡️ | ✅ 已实现 | 审核通告 |
| POST | /api/maritime/notices/batch | 🛡️ | ✅ 已实现 | 批量操作 |
| GET | /api/maritime/notices/geojson | 🔓 | ✅ 已实现 | GeoJSON 数据 |
| GET | /api/maritime/notices/export/geojson | 🔒 | ✅ 已实现 | GeoJSON 导出 |
| GET | /api/maritime/notices/export/csv | 🔒 | ✅ 已实现 | CSV 导出 |
| POST | /api/maritime/notices/[id]/trace | 🛡️ | ❌ 未实现 | 溯源验证 (📋规划) |
| GET | /api/maritime/stats | 🔓 | ✅ 已实现 | 统计数据 |
| GET | /api/maritime/agents | 🔓/🛡️ | ✅ 已实现 | Agent 列表/创建 |
| POST | /api/maritime/agents | 🛡️ | ✅ 已实现 | 创建 Agent |
| GET | /api/maritime/agents/[id] | 🛡️ | ✅ 已实现 | Agent 详情 |
| DELETE | /api/maritime/agents/[id] | 🛡️ | ✅ 已实现 | 删除 Agent |
| POST | /api/maritime/agents/[id]/run | 🛡️ | ✅ 已实现 | 运行 Agent |
| GET | /api/maritime/sources | 🔓 | ✅ 已实现 | 数据源列表 |
| POST | /api/maritime/parse-chart-cor | 🛡️ | ✅ 已实现 | NGA 海图改正解析 |
| GET | /api/maritime/parse-chart-cor | 🛡️ | ✅ 已实现 | NGA 示例数据 |
| POST | /api/maritime/pipeline | 🛡️ | ✅ 已实现 | 创建管道 |
| GET | /api/maritime/pipeline | 🛡️ | ✅ 已实现 | 管道列表 |
| GET | /api/maritime/pipeline/[id] | 🛡️ | ✅ 已实现 | 管道详情 |
| POST | /api/maritime/run-predefined | 🛡️ | ✅ 已实现 | 预定义采集 |
| GET | /api/admin/stats | 🛡️ | ✅ 已实现 | 管理统计 |
| GET | /api/admin/config | 🛡️ | ✅ 已实现 | 系统配置 |
| PUT | /api/admin/config | 🛡️ | ✅ 已实现 | 更新配置 |
| GET | /api/admin/sources | 🛡️ | ✅ 已实现 | 数据源列表 |
| POST | /api/admin/sources | 🛡️ | ✅ 已实现 | 创建数据源 |
| GET | /api/admin/sources/[id] | 🛡️ | ✅ 已实现 | 数据源详情 |
| PUT | /api/admin/sources/[id] | 🛡️ | ✅ 已实现 | 更新数据源 |
| DELETE | /api/admin/sources/[id] | 🛡️ | ✅ 已实现 | 删除数据源 |
| GET | /api/admin/parse | 🛡️ | ✅ 已实现 | 解析预览 |
| POST | /api/admin/parse | 🛡️ | ✅ 已实现 | 数据解析 |
| POST | /api/admin/run/[id] | 🛡️ | ✅ 已实现 | 触发采集 |
| GET | /api/admin/users | 🛡️ | ✅ 已实现 | 用户列表 |
| PUT | /api/admin/users/[id] | 🛡️ | ✅ 已实现 | 更新用户 |
| GET | /api/admin/crawl-logs | 🛡️ | ✅ 已实现 | 采集日志 |
| DELETE | /api/admin/crawl-logs | 🛡️ | ✅ 已实现 | 清空日志 |
| GET | /api/admin/crawl-logs/[id] | 🛡️ | ✅ 已实现 | 日志详情 |
| GET | /api/admin/notices/review | 🛡️ | ✅ 已实现 | 审核列表 |
| POST | /api/admin/notices/[id]/verify | 🛡️ | ✅ 已实现 | 单个审核 |
| POST | /api/admin/notices/review/batch | 🛡️ | ✅ 已实现 | 批量审核 |
| GET | /api/admin/countries | 🔓 | ✅ 已实现 | 国家列表 |
| GET | /api/admin/regions | 🔓 | ✅ 已实现 | 区域列表 |
| GET | /api/admin/scheduler/status | 🛡️ | ✅ 已实现 | 调度器状态 |
| POST | /api/admin/scheduler/reload | 🛡️ | ✅ 已实现 | 重新加载调度 |
| GET | /api/admin/audit-logs | 🛡️ | ❌ 未实现 | 审计日志 (📋规划) |
| GET | /api/admin/system/status | 🛡️ | ❌ 未实现 | 系统状态 (📋规划) |

---

## 10. 实现统计

| 分类 | ✅ 已实现 | ❌ 未实现 | ⚠️ 路径变更 | 总计 |
|------|-----------|-----------|-------------|------|
| 认证 API (/api/auth) | 5 | 1 | 0 | 6 |
| 用户 API (/api/user) | 0 | 6 | 2 | 8 |
| 通告 API (/api/maritime/notices) | 7 | 1 | 0 | 8 |
| 管理 API (/api/admin) | 16 | 2 | 2 | 20 |
| 扩展 API (/api/maritime) | 9 | 0 | 0 | 9 |
| WebSocket | 0 | 1 | 0 | 1 |
| Agent Service (3003) | 0 | 1 | 1 | 2 |
| **总计** | **37** | **12** | **5** | **54** |
