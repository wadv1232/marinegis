---
Task ID: plan-2
Agent: Project Manager
Task: Phase 2 - UI重构 + 管理后台 + PDF抓取 + 模块化

Reference Design Analysis:
- Canadian e-Nav: Left sidebar (layers, 300px), Right toolbar (40px), Top header, Bottom legend
- Clean maritime aesthetic with high-contrast map/UI separation
- Professional government interface style

MSA PDF Page:
- URL: https://pnp.chart.msa.gov.cn/CorrectionPdf/index/2025
- Structure: Kendo Grid with AJAX data loading
- PDF links: /CorrectionPdf/Download/{guid}?y=2025
- Content: 改正通告(Correction Notices) with year filter

Parallel Tasks: 3 agents (UI, Admin, PDF)

---
## Task ID: ui-1 - UI Redesign Specialist
### Work Task
Redesign the maritime map UI to match the Canadian e-Navigation reference design with header, left sidebar layer panel, right toolbar, and bottom legend.

### Work Summary
Complete UI redesign implemented with the following changes:

**New Components Created:**
1. **`src/components/maritime/AppHeader.tsx`** - Deep teal/blue gradient header bar (~50px) with brand title "Maritime GIS 海事地图", centered search input, stats badges (total notices, emergency count), refresh button, and settings icon.

2. **`src/components/maritime/LayerPanel.tsx`** - Left sidebar (~300px, collapsible) with dark slate background (#0f172a). Contains collapsible tree-structure layer controls for:
   - 海事通告 (Notice Types) - checkboxes for each NOTICE_TYPES with live counts
   - 严重程度 (Severity Levels) - emergency/warning/advisory/info with color-coded badges
   - 数据来源 (Data Sources) - top 6 sources dynamically sorted by count
   - Bottom action button "代理管理" to open AgentPanel overlay

3. **`src/components/maritime/MapToolbar.tsx`** - Right-side vertical toolbar with icon buttons using Tooltip for labels:
   - Layers toggle (activates/deactivates left sidebar)
   - Notice list toggle (opens/closes right notice panel)
   - Zoom in/out
   - Reset view (home)
   - Fullscreen toggle
   - Visual separators between button groups

**Updated Components:**
4. **`src/components/maritime/MapLegend.tsx`** - Floating bottom-right legend updated to:
   - Chinese labels for severity levels (e.g., "紧急 Emergency")
   - Coordinates display with Crosshair icon
   - Zoom level indicator (e.g., "Z4")
   - Semi-transparent dark background with backdrop blur
   - Repositioned to `right-14` to avoid overlap with MapToolbar

5. **`src/components/maritime/MaritimeMap.tsx`** - Modified to:
   - Expose `MapControls` interface with zoomIn, zoomOut, resetView, toggleFullscreen methods
   - Accept `onMapControls` callback prop to expose controls to parent
   - Remove built-in Leaflet zoom controls (replaced by MapToolbar)
   - Remove standalone coordinates bar and fullscreen button (consolidated into MapLegend and MapToolbar)
   - Pass coords and zoomLevel to MapLegend component

**Rewritten Layout (`src/app/page.tsx`):**
- Complete rewrite with new Canadian e-Nav inspired layout structure:
  - Header (h-12, teal gradient)
  - Main content area with flex layout:
    - Left: LayerPanel (300px, collapsible with smooth transition)
    - Center: MaritimeMap (flex-1) with floating MapToolbar and layer toggle
    - Right: NoticeListPanel (380px, slide-out triggered by toolbar)
  - Footer (h-8, teal gradient) with branding and version info
- AgentPanel accessible via LayerPanel's "代理管理" button
- NoticeDetailPanel remains as overlay within notice list area
- StatsBar replaced by compact stats in header
- Layer filtering logic: visibleLayers state with toggle mechanism for type/sev/source filters

**Color Scheme Applied:**
- Header/Footer: Linear gradient #0c4a6e → #0e7490
- Sidebar: #0f172a background with #1e293b panels
- Active states: Cyan (#06b6d4) with 15% opacity backgrounds
- Text hierarchy: White/slate-100/slate-300/slate-400/slate-500
- Severity colors: Red (#ef4444), Orange (#f97316), Yellow (#eab308), Cyan (#06b6d4)

**Lint:** ✅ Passes with zero errors

---
## Task ID: pdf-1 - PDF Scraping Specialist
### Work Task
Extend the maritime agent service to support PDF page scraping and content extraction. Add new PDF source types, VLM-based PDF content extraction, and corresponding API endpoints.

### Work Summary

**File Modified:** `mini-services/maritime-agent/index.ts`

**1. Updated AgentConfig Interface:**
- Added `sourceType` support for `'web_search' | 'pdf_list' | 'api' | 'rss'`
- Added optional `baseUrl` field for PDF/API sources
- Added `_baseUrl` and `_pdfPattern` internal fields for predefined sources
- Added `PdfExtractionResult` interface for structured PDF extraction output

**2. New Predefined PDF Sources (2 added, total now 12):**
- `msa_china_pdf`: China MSA PDF Corrections - targets `https://pnp.chart.msa.gov.cn/CorrectionPdf/index/2025`, Chinese language, chart correction notices for 南海/东海/黄海/渤海 regions
- `ukho_weekly_pdf`: UKHO Weekly Notices to Mariners PDF - English language, worldwide coverage

**3. New Chinese Sea Region Coordinates Added to REGION_COORDS:**
- 南海 (South China Sea): lat 12.5, lng 114.0
- 东海 (East China Sea): lat 30.0, lng 125.0
- 黄海 (Yellow Sea): lat 35.0, lng 122.0
- 渤海 (Bohai Sea): lat 38.5, lng 119.5

**4. New Core Functions:**

- `scrapePdfListPage(url)`: Fetches listing page HTML via `page_reader`, extracts PDF download URLs using 5 regex pattern strategies:
  1. Direct `.pdf` href links
  2. Kendo Grid download URLs with GUID patterns (`/Download/{guid}`)
  3. JSON-embedded download URLs with GUID-like IDs
  4. dataSource/script-embedded JSON URLs
  5. Chinese text-associated correction links
  - Resolves relative URLs to absolute, deduplicates, extracts page metadata

- `extractPdfContent(pdfUrl, language)`: Uses VLM `createVision` API with `file_url` content type to read PDFs directly. Sends language-appropriate prompts (Chinese/English) requesting structured JSON extraction of: title, content, referenceId, publishedAt, chartNumbers, description, coordinates. Handles JSON parsing with fallback to raw text.

- `runPdfAgent(config)`: Two-phase PDF agent:
  - Phase 1: Scrape PDF list page for URLs (falls back to web_search if no direct PDF URLs found)
  - Phase 2: Extract content from up to 5 PDFs via VLM, classify notice type, extract coordinates via LLM, build MaritimeNoticeResult with high confidence (0.9) when coordinates extracted directly from PDF
  - 3-second rate limiting delay between PDFs

**5. New API Endpoints:**

- `POST /api/run-pdf`: Custom PDF source runner with validation (requires `baseUrl` and `name`). Accepts full config: baseUrl, country, organization, name, keywords, regions, languages, noticeTypes.

**6. Updated Existing Endpoints:**

- `POST /api/run/:sourceId`: Now auto-detects `pdf_list` sourceType and routes to `runPdfAgent()` when source has `_baseUrl` or `baseUrl`
- `POST /api/run-custom`: Similarly updated to handle `pdf_list` sourceType
- `GET /api/health`: Now includes `pdfSources` count

**7. Verification Results:**
- ✅ Service starts cleanly on port 3003
- ✅ Health endpoint: 12 total sources, 2 PDF sources
- ✅ `/api/sources` returns both PDF sources with correct metadata
- ✅ `msa_china_pdf` has correct _baseUrl, _pdfPattern, Chinese keywords/regions
- ✅ `ukho_weekly_pdf` has correct English keywords, worldwide region
- ✅ `/api/run-pdf` validation works (rejects missing baseUrl/name with 400 errors)

---
## Task ID: admin-1 - Admin Backend Developer
### Work Task
Create a management/admin page for configuring data sources (websites), countries, and regions. Accessible via a full-screen overlay dialog opened from the header "管理" button.

### Work Summary

**Database Changes:**
- Added `DataSource` model to `prisma/schema.prisma` with fields: id, name, country, region, organization, sourceType, baseUrl, crawlConfig (JSON), enabled, lastCrawlAt, noticeCount, createdAt, updatedAt
- Ran `db:push` to sync the schema

**API Routes Created (6 total):**

1. **`src/app/api/admin/sources/route.ts`** - GET, POST
   - GET: List data sources with filters (country, region, enabled, search), pagination
   - POST: Create new data source with validation (name required, crawlConfig must be valid JSON)

2. **`src/app/api/admin/sources/[id]/route.ts`** - GET, PUT, DELETE
   - Full CRUD for individual sources with proper error handling

3. **`src/app/api/admin/countries/route.ts`** - GET
   - Returns distinct countries from DataSource, MaritimeNotice, and MaritimeAgent tables with notice counts

4. **`src/app/api/admin/regions/route.ts`** - GET
   - Returns distinct regions/sea areas from DataSource and MaritimeNotice tables with notice counts

5. **`src/app/api/admin/run/[id]/route.ts`** - POST
   - Triggers crawl of a specific data source, proxies to agent service (port 3003), updates lastCrawlAt
   - Gracefully handles when agent service is unavailable

6. **`src/app/api/admin/stats/route.ts`** - GET
   - System status: total notices, by type/country/severity breakdowns, source/agent counts, recent crawl info, audit logs

**Frontend Component Created:**

- **`src/components/maritime/AdminPanel.tsx`** (~700 lines) - Full-screen overlay dialog with 3 tabs:
  1. **数据源管理**: Table with columns (name, country, org, type, status, notice count, last crawl), search, add/edit/delete/toggle/run actions
  2. **国家/地区配置**: Two-column layout with filterable country and region/sea area lists with notice counts
  3. **系统状态**: Overview cards (total notices, sources, agents, recent), type/country distribution grids, agent health list, audit log

- Add/Edit Source Form: Name, Country (select), Region (select), Organization, Source Type (select), Base URL, Crawl Config (JSON textarea), Enabled switch
- Props: `open`, `onOpenChange`, `onNoticesUpdate`

**Integration Changes:**
- `src/components/maritime/AppHeader.tsx`: Added `onOpenAdmin` prop, wired Settings button to open admin panel, tooltip updated to "管理后台"
- `src/components/maritime/StatsBar.tsx`: Added `onOpenAdmin` prop with admin Settings button (with separator)
- `src/app/page.tsx`: Added `adminPanelOpen` state, `AdminPanel` component with proper callbacks

**Design:**
- Dark theme consistent with existing UI (gray-900/800 backgrounds, gray-700 borders)
- Violet accent color for admin actions
- Chinese labels throughout
- shadcn/ui components: Dialog, Tabs, Table, Input, Select, Switch, Button, Badge, ScrollArea, AlertDialog
- Lucide icons for all actions

**Lint:** ✅ Passes with zero errors
