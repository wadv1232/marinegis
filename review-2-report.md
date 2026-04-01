---
## Task ID: review-2 - Frontend Code Review Agent
### Work Task
审查所有前端组件，确保能正常渲染且无运行时错误。检查19个文件的import路径、props匹配、TypeScript类型、导出完整性、运行时崩溃风险、样式类名有效性。

### Review Results

#### 📄 src/app/layout.tsx: ✅ OK
  ✅ import检查: 通过 — `@/components/ui/sonner` 存在，`next/font/google` 标准导入
  ✅ props匹配: 通过 — 根布局无自定义props
  ✅ 导出: `export const metadata` + `export default function RootLayout`

#### 📄 src/app/page.tsx: ✅ OK (2个低优先级问题)
  ✅ import检查: 通过 — 所有组件路径正确
  ✅ props匹配: 通过 — 所有8个子组件props均正确传递
  ✅ API响应: `data.notices || []` 匹配API返回格式
  ✅ 运行时安全: 正确处理null/undefined，所有state正确初始化
  ⚠️ 问题1 [低优先级-UX]: `searchQuery` state (行44) 传递给 `AppHeader.onSearch`，但此state从未用于过滤notices。用户在Header搜索框中输入不会产生任何效果。NoticeListPanel有自己独立的内部搜索state。
  ⚠️ 问题2 [低优先级-代码质量]: `visibleLayers` 初始为空Set (行45-49)，LayerPanel中的checkbox初始全部unchecked，需要用户手动勾选才能看到地图标注。可能更合理的默认是全部勾选。

#### 📄 src/components/maritime/types.ts: ✅ OK (1个低优先级问题)
  ✅ 导出完整: 所有接口+函数+常量均已正确导出
  ⚠️ 问题 [低优先级-死代码]: `MapNotice` 接口 (行68-79) 和 `NoticeFilters` 接口 (行81-88) 已导出但从未被任何文件导入。`MaritimeMap.tsx` 定义了自己的 `MapNotice`。

#### 📄 src/components/maritime/MaritimeMap.tsx: ✅ OK
  ✅ import检查: 通过 — `@/lib/utils`, `leaflet`, `./MapLegend`
  ✅ 导出: 命名导出 `MaritimeMap` + 默认导出 `MaritimeMap`
  ✅ props匹配: 所有props与page.tsx传递一致
  ✅ 运行时安全: notices过滤已null-check, map控件ref安全访问

#### 📄 src/components/maritime/MapLegend.tsx: ✅ OK
  ✅ import检查: 通过
  ✅ props匹配: 与MaritimeMap传递一致
  ✅ 运行时安全: 无风险

#### 📄 src/components/maritime/MapToolbar.tsx: ✅ OK
  ✅ import检查: 通过 — button, tooltip
  ✅ props匹配: 9个props全部与page.tsx传递一致

#### 📄 src/components/maritime/AppHeader.tsx: ✅ OK
  ✅ import检查: 通过 — Button, Input, Badge, Tooltip
  ✅ props匹配: `onOpenAdmin?: () => void` 可选 — React onClick不会因undefined崩溃

#### 📄 src/components/maritime/LayerPanel.tsx: ✅ OK
  ✅ import检查: 通过 — 7个UI组件全部存在
  ✅ props匹配: 所有props与page.tsx传递一致
  ✅ 运行时安全: countBy/count函数安全处理空数组

#### 📄 src/components/maritime/AgentPanel.tsx: ✅ OK
  ✅ import检查: 通过 — sonner, UI组件, AgentStatusBadge, AddAgentDialog
  ✅ props匹配: 与page.tsx一致
  ✅ API响应: `data.agents || []` 匹配agents API
  ✅ 运行时安全: sources API响应兼容数组和对象两种格式

#### 📄 src/components/maritime/AddAgentDialog.tsx: ✅ OK
  ✅ import检查: 通过
  ✅ props匹配: 与AgentPanel传递一致
  ✅ API: POST `/api/maritime/agents` 匹配agents route

#### 📄 src/components/maritime/NoticeListPanel.tsx: ✅ OK
  ✅ import检查: 通过
  ✅ props匹配: 所有props与page.tsx一致

#### 📄 src/components/maritime/NoticeDetailPanel.tsx: ✅ OK
  ✅ import检查: 通过
  ✅ props匹配: 与page.tsx一致
  ✅ API: `data.notice || null` 匹配notice API返回格式

#### 📄 src/components/maritime/AdminPanel.tsx: ✅ OK
  ✅ import检查: 通过 — 12个UI组件, sonner, types
  ✅ props匹配: 与page.tsx一致
  ✅ DialogContent: `showCloseButton={false}` prop被自定义dialog组件支持
  ✅ 运行时安全: form验证和loading guard完整

#### 📄 src/components/maritime/AgentStatusBadge.tsx: ✅ OK
  ✅ import检查: 通过
  ✅ 运行时安全: fallback到 statusConfig.active 处理未知status

#### 📄 src/components/maritime/StatsBar.tsx: ⚠️ DEAD CODE
  ✅ 组件本身无错误
  ❌ 问题: 此组件从未被任何文件导入或使用！page.tsx中统计功能由AppHeader直接展示。StatsBar是完全死代码。

#### 📄 src/lib/maritime/index.ts: ✅ OK
  ✅ barrel export: 正确re-export constants, utils, api-client

#### 📄 src/lib/maritime/constants.ts: ✅ OK
  ✅ 所有常量正确导出

#### 📄 src/lib/maritime/api-client.ts: ⚠️ DEAD CODE
  ❌ 问题: 此模块从未被任何前端组件导入！所有组件仍使用raw `fetch()` 调用。

#### 📄 src/lib/maritime/utils.ts: ⚠️ DEAD CODE
  ❌ 问题: 此模块从未被任何前端组件导入！且与types.ts存在重复函数定义。

---

### UI组件依赖验证
✅ 所有引用的shadcn/ui组件均在 `src/components/ui/` 下存在:
alert-dialog, badge, button, checkbox, collapsible, dialog, input, label,
scroll-area, select, separator, switch, table, tabs, textarea, tooltip, sonner

### API响应格式匹配验证
| 组件 | API端点 | 期望格式 | 实际格式 | 匹配 |
|------|---------|----------|----------|------|
| page.tsx | GET /api/maritime/notices | data.notices | { notices: [...] } | ✅ |
| NoticeDetailPanel | GET /api/maritime/notices/:id | data.notice | { notice: {...} } | ✅ |
| AgentPanel | GET /api/maritime/agents | data.agents | { agents: [...] } | ✅ |
| AdminPanel | GET /api/admin/sources | data.sources | { sources: [...] } | ✅ |
| AdminPanel | GET /api/admin/countries | data.countries | { countries: [...] } | ✅ |
| AdminPanel | GET /api/admin/regions | data.regions | { regions: [...] } | ✅ |
| AdminPanel | GET /api/admin/stats | data.stats | { stats: {...} } | ✅ |

---

### 汇总统计
- **总文件数**: 19
- **完全通过**: 15
- **有问题的**: 4 (均为低优先级/代码质量问题，无运行时崩溃)
- **运行时崩溃风险**: 0
- **TypeScript编译错误**: 0 (与lint结果一致)

### 问题清单
| # | 文件 | 严重度 | 描述 |
|---|------|--------|------|
| 1 | page.tsx | 低 | `searchQuery` state未连接到notice过滤逻辑，Header搜索框无实际效果 |
| 2 | page.tsx | 低 | `visibleLayers`默认空Set，LayerPanel初始全部unchecked |
| 3 | types.ts | 低 | `MapNotice`和`NoticeFilters`接口已导出但从未被导入(死代码) |
| 4 | StatsBar.tsx | 中 | 组件未被任何文件使用，完全死代码 |
| 5 | api-client.ts | 中 | 模块未被任何组件使用，模块化重构未完成集成 |
| 6 | utils.ts | 中 | 模块未被使用，且与types.ts存在重复函数定义 |

### 建议修复方案
1. **searchQuery**: 在page.tsx的mapNotices计算中加入search过滤，或将AppHeader的onSearch连接到NoticeListPanel
2. **visibleLayers**: 初始化为包含所有layer key的Set
3. **死代码**: 删除StatsBar.tsx或将统计功能迁移到StatsBar
4. **模块集成**: 将组件中的raw fetch()调用迁移到api-client.ts，删除types.ts中的重复工具函数
