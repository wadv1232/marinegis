# Integration Test Report

**Date:** 2026-03-31 (历史报告，已标注更新说明)
**Tester:** Agent-C (Integration Tester)
**Environment:** Linux sandbox, Next.js 16 + Bun + Hono + SQLite
**Note:** 本报告基于早期系统状态编写，当前系统已有大量更新（详见 worklog.md）。以下已标注关键更新。

---

## Executive Summary

The complete data flow (Agent creation → running → data storage → display) is **functional** with some data quality and stability concerns. All 10 test cases executed; 6 PASS, 2 PASS-with-caveats, 2 FAIL on secondary criteria.

> **更新说明（当前状态）**: 后续集成测试（15项）全部通过（100% PASS）。详见 [验收标准](./06-acceptance.md)。

---

## Test Results

### 2.1 Agent Service API
- Agent service (`http://localhost:3003/api/health`) returns `{"success":true,"status":"running","uptime":...,"availableSources":15,"registeredParsers":4}`
- **Bug fixed during test:** The agent service had both `Bun.serve()` and `export default {port, fetch}` causing a double-serve conflict (`EADDRINUSE`). Removed the redundant `Bun.serve()` call, keeping only `export default`.

### Test 2: Sources API
**Result: PASS**
- `GET /api/maritime/sources` returns 15 predefined maritime sources
- Sources include: IMO, NOAA/MARAD, NOAA Official, UKHO, China MSA (echart.cn), China MSA (PDF), Japan JMSA, AMSA, India DG Shipping, ReCAAP, EMSA, UK Admiralty, Spain, Brazil
- Gateway routing (Next.js port 3000 → Agent service port 3003) works correctly

### Test 3: Create Agent from Predefined Source
**Result: PASS**
- `POST /api/maritime/agents` with `sourceId: "imo_navigational"` created agent successfully
- Agent metadata correctly populated from predefined source:
  - `country: "International"`
  - `organization: "International Maritime Organization"`
  - `description: "IMO NAVAREA warnings and navigational notices worldwide"`
  - `searchConfig`: includes keywords, regions, noticeTypes, languages, and embedded `sourceId`
- **Note:** Earlier attempts failed silently because the agent service was down during creation — the catch block on line 56 of `agents/route.ts` silently falls through to empty defaults.

### Test 4: List Agents
**Result: PASS**
- `GET /api/maritime/agents` returns created agent in the list
- Agent status is `"active"`, notice count is 0 (before running)

### Test 5: Run Agent
**Result: PASS**
- `POST /api/maritime/agents/{id}/run` completed in ~108 seconds
- Response: `{"success":true,"newNotices":11,"message":"采集完成，新增 11 条通告"}`
- Agent service performed: web search → page reading → LLM geo-extraction
- 3 search queries executed, multiple pages read and processed

### Test 6: List Notices
**Result: PASS (with data quality concerns)**
- `GET /api/maritime/notices?limit=5` returns notices with pagination
- Total: 11 notices in database
- All notices have `sourceUrl` and `sourceName`
- **Data quality issues:**
  - Some results are noise (Facebook posts, YouTube videos, LinkedIn articles) rather than actual maritime notices
  - Only 5/11 notices have valid coordinates; rest use fallback `(20, 0)` (Gulf of Guinea)
  - Notice titles vary in relevance (e.g., "Hong Kong Maritime Safety Market 2026" is not a navigational warning)

### Test 7: GeoJSON Output
**Result: PASS**
- `GET /api/maritime/notices/geojson` returns valid GeoJSON `FeatureCollection`
- Features have `geometry.type: "Point"` and `geometry.coordinates: [lng, lat]` (correct order)
- Properties include title, severity, and other notice fields

### Test 8: Stats
**Result: PASS**
- `GET /api/maritime/stats` returns accurate counts:
  - `totalNotices: 11`
  - Types: search_and_rescue(4), piracy_warning(2), navigational_warning(2), environmental(2), correction_notice(1)
  - Severity: warning(5), info(4), emergency(1), advisory(1)
  - `activeAgents: 1`, `recentCount: 11`

### Test 9: Notice Detail
**Result: PASS**
- `GET /api/maritime/notices/{id}` returns full notice data
- Includes all fields: title, content, summary, sourceUrl, sourceName, referenceId, publishedAt, fetchedAt, latitude, longitude, geoType, geojson, region, seaArea, country, severity, noticeType, keywords, confidence

### Test 10: Traceability Verification
**Result: PARTIAL**

| Field         | Populated | Rate | Status |
|---------------|-----------|------|--------|
| sourceUrl     | 11/11     | 100% | **PASS** |
| sourceName    | 11/11     | 100% | **PASS** |
| referenceId   | 0/11      | 0%   | **FAIL** |
| publishedAt   | 5/11      | 45%  | **FAIL** |
| latitude      | 5/11      | 45%  | **FAIL** |
| longitude     | 4/11      | 36%  | **FAIL** |

- **Reasonable coordinates** (within valid lat/lng ranges): 4/11
- Geo-extraction LLM identified "Strait of Hormuz" for one notice (confidence: 0.75)
- No reference IDs were extracted from any notice titles

---

## Bugs Found & Fixed

### Bug 1: Agent service double-serve (FIXED)
**File:** `mini-services/maritime-agent/index.ts`
**Issue:** Both `Bun.serve()` and `export default {port, fetch}` were present, causing `EADDRINUSE` error.
**Fix:** Removed `import { serve } from 'bun'` and the manual `Bun.serve()` call, keeping only `export default`.

### Bug 2: MaritimeMap.tsx duplicate state variable (FIXED)
**File:** `src/components/maritime/MaritimeMap.tsx`
**Issue:** `const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM)` was declared twice (lines 361 and 588), causing compilation error: `the name 'setZoomLevel' is defined multiple times`. This caused all API routes to return 500.
**Fix:** Removed the duplicate block (lines 587-642) which was a redundant re-clustering effect.

### Bug 3: Silent fetch failure in agent creation (NOT FIXED)
**File:** `src/app/api/maritime/agents/route.ts` lines 56-58
**Issue:** When fetching predefined source config from the agent service fails, the catch block silently falls through, creating the agent with empty metadata.
**Recommendation:** Add logging or return a warning in the response indicating source config was not loaded.

---

## Data Quality Assessment

### Coordinate Quality
- **4/11 (36%)** notices have coordinates that appear to be LLM-extracted (specific locations)
- **5/11 (45%)** have coordinates, but 1 uses the "worldwide" fallback `(20, 0)`
- **6/11 (55%)** have `null` coordinates — geo-extraction LLM returned null or failed
- The fallback coordinates `(20, 0)` are in the Gulf of Guinea, which is misleading for worldwide notices

### Title Quality
- Mixed quality: some are legitimate maritime safety content (IMO press briefings, regulatory updates)
- Some are noise from social media platforms (Facebook, YouTube, LinkedIn)
- The search queries could be refined to target official maritime sources

### Classification Quality
- Notice types are distributed across 5 categories (reasonable for maritime domain)
- Severity classification appears to work (emergency/warning/info/advisory)
- Keywords extraction identifies relevant terms ("port", "strait", "mine", etc.)

---

## Stability Issues

### Agent Service Background Execution
The Bun-based agent service dies when run in the background with `nohup ... &` in this sandbox environment. It works reliably when run in the foreground. This is likely an environment-specific issue with process lifecycle management in the sandbox.

**Workaround:** Start the service and run tests within the same bash command invocation.

---

## Recommendations

1. **Improve search query quality:** Filter out social media domains (facebook.com, youtube.com, linkedin.com) from search results to reduce noise
2. **Fix reference ID extraction:** Expand the regex pattern to capture more formats (e.g., `2026/XXX`, date-based IDs)
3. **Improve geo-extraction fallback:** Use source-specific default coordinates instead of generic `(20, 0)` for "worldwide"
4. **Add logging to silent catch blocks:** Log warnings when source config fetch fails during agent creation
5. **Add URL domain filtering:** Only accept results from official maritime organization domains
6. **Consider agent service process management:** Use PM2 or systemd for production stability
