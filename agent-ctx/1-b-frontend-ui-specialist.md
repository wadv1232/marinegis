---
## Task ID: 1-b - Frontend UI Specialist
### Work Task
Enhance AdminPanel with 2 new tabs (Crawl Tasks, Notice Review) and schedule config in data source form.

### Work Summary
- MODIFIED: src/components/maritime/types.ts — Added CrawlLog and ReviewNotice interfaces
- MODIFIED: src/components/maritime/AdminPanel.tsx — Added Tab 5 (采集任务), Tab 6 (通告审核), enhanced source form with schedule config (crawlInterval, custom cron, timeout, maxItems, retryCount, retryDelay)
- CREATED: src/app/api/admin/crawl-logs/route.ts — Crawl log list endpoint (returns empty array, placeholder for future CrawlLog table)
- CREATED: src/app/api/admin/notices/review/route.ts — Notice review endpoint querying isVerified=false with type/severity/source filters
- CREATED: src/app/api/admin/notices/[id]/verify/route.ts — Verify (set isVerified=true) or reject (delete) notices
- bun run lint: 0 errors, 0 warnings ✅
- All existing 4 tabs functionality preserved
- New SOURCE_TYPE_OPTIONS includes: web_search, echart_cn, noaa, pdf_list, api, rss
- New form section "调度配置" with 8 interval options including custom cron expression
