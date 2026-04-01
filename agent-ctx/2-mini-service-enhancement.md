---
Task ID: 2
Agent: Mini-Service Enhancement Agent
Task: Add POST /api/crawl endpoint for DB-based source crawling

Work Log:
- Read worklog.md to understand project context (18+ previous tasks)
- Read mini-services/maritime-agent/index.ts (~2547 lines) — full codebase analysis
- Read prisma/schema.prisma — verified CrawlLog, DataSource models
- Found existing POST /api/crawl endpoint (lines 2176-2345) with critical issues
- Enhanced the endpoint with 3 major improvements

### Changes Made

**File 1: mini-services/maritime-agent/index.ts** (POST /api/crawl endpoint rewrite)

1. **PARSER_REGISTRY priority for DB-based sources**: The old endpoint only checked PARSER_REGISTRY when sourceId matched a predefined MARITIME_SOURCES key. DB-based sources (with CUIDs) never matched, so PARSER_REGISTRY was never used. Fixed by checking PARSER_REGISTRY by sourceType FIRST, then falling back to predefined source lookup, then generic fallback.

2. **Timeout handling**: Added configurable timeout via timeoutMs parameter (default 180s, max 600s). Uses Promise.race() with setTimeout to enforce timeout. CrawlLog status set to timeout on timeout, HTTP 504 returned.

3. **Improved error handling**: Fixed crawlLogId scoping issue (moved declaration outside try-catch). Error path now updates CrawlLog by crawlLogId (more precise). Timeout errors distinguished from other errors.

4. **Support for all sourceTypes**: Added explicit handling for api and rss types (fall back to web search). Validation for pdf_list and web_page requiring baseUrl.

5. **Three-tier parser strategy**: PARSER_REGISTRY[sourceType] -> MARITIME_SOURCES[sourceId] -> Fallback handlers

**File 2: src/app/api/admin/run/[id]/route.ts** (Next.js admin proxy)

- Added timeoutMs parameter to request body (from source.timeoutMs or AGENT_RUN_TIMEOUT_MS)
- Aligned AbortSignal.timeout with same value

### Verification
- npm run lint: 0 errors, 0 warnings
- npx tsc --noEmit: Only pre-existing errors (Bun type), no new errors
- Dev server running normally on port 3000

Stage Summary:
- Mini-service POST /api/crawl now properly uses PARSER_REGISTRY for DB-based sources
- Full pipeline: Admin panel click -> Next.js /api/admin/run/:id -> mini-service /api/crawl -> PARSER_REGISTRY -> parser -> CrawlLog + DataSource update
- Timeout handling prevents hung crawls (configurable per source)
- All 7 source types supported: web_search, echart_cn, noaa, pdf_list, web_page, api, rss
