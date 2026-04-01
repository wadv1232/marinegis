import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { AGENT_SERVICE_URL, AGENT_RUN_TIMEOUT_MS } from '@/lib/maritime/constants';

// Types for the mini-service response
interface MiniServiceNotice {
  title: string;
  summary?: string;
  content?: string;
  noticeType?: string;
  severity?: string;
  seaArea?: string;
  country?: string;
  region?: string;
  subRegion?: string;
  latitude?: number | null;
  longitude?: number | null;
  sourceUrl?: string;
  sourceName?: string;
  referenceId?: string;
  publishedAt?: string | null;
  keywords?: string[];
  confidence?: number;
  geojson?: unknown;
}

interface MiniServiceRunResult {
  success: boolean;
  notices?: MiniServiceNotice[];
  parserUsed?: string;
  elapsedMs?: number;
  errors?: string[];
  error?: string;
  sourceId?: string;
  sourceName?: string;
}

interface RunPredefinedRequestBody {
  sourceId: string;
  /** If true, run the parser but don't save to database (preview mode) */
  preview?: boolean;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as RunPredefinedRequestBody;

    if (!body.sourceId || typeof body.sourceId !== 'string') {
      return NextResponse.json(
        { error: 'Missing required field: sourceId' },
        { status: 400 },
      );
    }

    const { sourceId, preview = false } = body;

    // Step 1: Validate the source exists in mini-service
    let sourceInfo;
    try {
      const sourceRes = await fetch(
        `${AGENT_SERVICE_URL}/api/sources/${encodeURIComponent(sourceId)}`,
        { signal: AbortSignal.timeout(10000) },
      );
      if (!sourceRes.ok) {
        return NextResponse.json(
          { error: `Source "${sourceId}" not found in mini-service (HTTP ${sourceRes.status})` },
          { status: 404 },
        );
      }
      const sourceData = await sourceRes.json();
      sourceInfo = sourceData.success ? sourceData.source : sourceData;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        { error: `Failed to reach mini-service: ${msg}` },
        { status: 502 },
      );
    }

    const sourceName =
      sourceInfo?.name || sourceInfo?._name || sourceId;

    // Step 2: Run the predefined source via mini-service
    let runResult: MiniServiceRunResult;
    try {
      const runUrl = `${AGENT_SERVICE_URL}/api/run/${encodeURIComponent(sourceId)}`;
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        AGENT_RUN_TIMEOUT_MS,
      );

      const runRes = await fetch(runUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
      });
      clearTimeout(timeout);

      if (!runRes.ok) {
        throw new Error(`Mini-service returned HTTP ${runRes.status}`);
      }

      runResult = (await runRes.json()) as MiniServiceRunResult;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return NextResponse.json({
        success: false,
        error: `Agent run failed: ${msg}`,
        sourceId,
        sourceName,
      });
    }

    // If run failed or no notices, return early
    if (!runResult.success || !Array.isArray(runResult.notices) || runResult.notices.length === 0) {
      // Record crawl log for failed/empty runs
      try {
        await db.crawlLog.create({
          data: {
            sourceId,
            sourceName,
            sourceType: sourceInfo?.sourceType || '',
            status: !runResult.success ? 'failed' : 'success',
            noticeCount: 0,
            skippedCount: 0,
            errorCount: Array.isArray(runResult.errors) ? runResult.errors.length : (runResult.error ? 1 : 0),
            errors: JSON.stringify(runResult.errors || (runResult.error ? [runResult.error] : [])),
            parserUsed: runResult.parserUsed || '',
            elapsedMs: runResult.elapsedMs || 0,
            triggeredBy: 'manual',
            finishedAt: new Date(),
          },
        });
      } catch {
        // CrawlLog failure should not block the response
      }

      return NextResponse.json({
        success: true,
        sourceId,
        sourceName,
        parserUsed: runResult.parserUsed || null,
        rawResult: runResult,
        saveResult: { saved: 0, skipped: 0, errors: [] },
        message: runResult.error
          ? `Parser error: ${runResult.error}`
          : 'Run completed but no notices were extracted',
      });
    }

    // Preview mode: return without saving
    if (preview) {
      return NextResponse.json({
        success: true,
        sourceId,
        sourceName,
        parserUsed: runResult.parserUsed || null,
        elapsedMs: runResult.elapsedMs,
        rawResult: {
          success: true,
          noticesCount: runResult.notices.length,
          sampleNotices: runResult.notices.slice(0, 5).map((n) => ({
            title: n.title,
            noticeType: n.noticeType,
            severity: n.severity,
            country: n.country,
            seaArea: n.seaArea,
            latitude: n.latitude,
            longitude: n.longitude,
          })),
          errors: runResult.errors || [],
        },
        saveResult: { saved: 0, skipped: 0, errors: [], preview: true },
        message: `Preview: ${runResult.notices.length} notices found. Set preview=false to save.`,
      });
    }

    // Step 3: Save notices to database (inline batch logic)
    const saveResult = await saveNoticesToDb(
      runResult.notices,
      sourceId,
      sourceName,
    );

    // Step 4: Record crawl log
    try {
      await db.crawlLog.create({
        data: {
          sourceId,
          sourceName,
          sourceType: sourceInfo?.sourceType || '',
          status: 'success',
          noticeCount: saveResult.saved,
          skippedCount: saveResult.skipped,
          errorCount: saveResult.errors.length,
          errors: JSON.stringify(saveResult.errors),
          parserUsed: runResult.parserUsed || '',
          elapsedMs: runResult.elapsedMs || 0,
          triggeredBy: 'manual',
          finishedAt: new Date(),
        },
      });
    } catch {
      // CrawlLog failure should not block the response
    }

    // Step 5: Create audit log
    try {
      // Find the agent that was used
      const agent = await db.maritimeAgent.findFirst({
        where: {
          searchConfig: { contains: sourceId },
        },
      });
      if (agent) {
        await db.auditLog.create({
          data: {
            agentId: agent.id,
            action: 'fetched',
            level: 'info',
            details: JSON.stringify({
              source: sourceName,
              sourceId,
              parserUsed: runResult.parserUsed,
              totalFetched: runResult.notices.length,
              saved: saveResult.saved,
              skipped: saveResult.skipped,
              elapsedMs: runResult.elapsedMs,
            }),
          },
        });
      }
    } catch {
      // Audit log failure should not block the response
    }

    return NextResponse.json({
      success: true,
      sourceId,
      sourceName,
      parserUsed: runResult.parserUsed || null,
      elapsedMs: runResult.elapsedMs,
      rawResult: {
        success: true,
        noticesCount: runResult.notices.length,
        errors: runResult.errors || [],
      },
      saveResult: {
        saved: saveResult.saved,
        skipped: saveResult.skipped,
        agentId: saveResult.agentId,
        agentName: saveResult.agentName,
        errors: saveResult.errors,
      },
    });
  } catch (error) {
    console.error('Run predefined source error:', error);
    return NextResponse.json(
      { error: 'Failed to run predefined source' },
      { status: 500 },
    );
  }
}

/**
 * Save a batch of parsed notices from mini-service to the database.
 * Handles duplicate detection, agent linking, and GeoJSON construction.
 */
async function saveNoticesToDb(
  notices: MiniServiceNotice[],
  sourceId: string,
  sourceName: string,
): Promise<{
  saved: number;
  skipped: number;
  errors: string[];
  agentId: string;
  agentName: string;
}> {
  // Find or create agent
  let agent = await db.maritimeAgent.findFirst({
    where: {
      OR: [
        { name: sourceName },
        { searchConfig: { contains: sourceId } },
      ],
    },
  });

  if (!agent) {
    agent = await db.maritimeAgent.create({
      data: {
        name: sourceName,
        country: '',
        organization: sourceName,
        description: `Auto-created for source: ${sourceId}`,
        sourceType: sourceId,
        searchConfig: JSON.stringify({ sourceId }),
        status: 'active',
        noticeCount: 0,
      },
    });
  }

  let saved = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const notice of notices) {
    try {
      if (!notice.title || typeof notice.title !== 'string') {
        errors.push('Skipped notice: missing title');
        skipped++;
        continue;
      }

      // Duplicate detection: by referenceId
      let existing = false;
      if (notice.referenceId) {
        const found = await db.maritimeNotice.findFirst({
          where: { referenceId: notice.referenceId },
        });
        if (found) existing = true;
      }

      // Duplicate detection: by title + sourceUrl within 30 days
      if (!existing && notice.sourceUrl) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
        const found = await db.maritimeNotice.findFirst({
          where: {
            title: { contains: notice.title.substring(0, 100) },
            sourceUrl: notice.sourceUrl,
            createdAt: { gte: thirtyDaysAgo },
          },
        });
        if (found) existing = true;
      }

      if (existing) {
        skipped++;
        continue;
      }

      // Validate coordinates
      const hasCoords =
        notice.latitude != null &&
        notice.longitude != null &&
        !isNaN(notice.latitude) &&
        !isNaN(notice.longitude);

      // Build GeoJSON
      let geojson = '{}';
      if (notice.geojson && typeof notice.geojson === 'object') {
        geojson = JSON.stringify(notice.geojson);
      } else if (hasCoords) {
        geojson = JSON.stringify({
          type: 'Point',
          coordinates: [notice.longitude, notice.latitude],
        });
      }

      await db.maritimeNotice.create({
        data: {
          agentId: agent.id,
          title: notice.title.substring(0, 500),
          summary: (notice.summary || '').substring(0, 1000),
          content: (notice.content || '').substring(0, 5000),
          noticeType: notice.noticeType || 'navigational_warning',
          severity: notice.severity || 'info',
          seaArea: notice.seaArea || '',
          country: notice.country || '',
          region: notice.region || '',
          subRegion: notice.subRegion || '',
          latitude: hasCoords ? notice.latitude : null,
          longitude: hasCoords ? notice.longitude : null,
          geoType: hasCoords ? 'point' : '',
          geojson,
          sourceUrl: notice.sourceUrl || '',
          sourceName: notice.sourceName || sourceName,
          referenceId: notice.referenceId || '',
          publishedAt: notice.publishedAt
            ? new Date(notice.publishedAt)
            : null,
          keywords: Array.isArray(notice.keywords)
            ? JSON.stringify(notice.keywords)
            : '[]',
          confidence:
            typeof notice.confidence === 'number'
              ? Math.min(Math.max(notice.confidence, 0), 1)
              : 0.5,
          status: 'active',
          userId: null,
          isVerified: false,
        },
      });

      saved++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(
        `Failed to save "${notice.title?.substring(0, 50)}": ${msg}`,
      );
      skipped++;
    }
  }

  // Update agent stats
  await db.maritimeAgent.update({
    where: { id: agent.id },
    data: {
      noticeCount: { increment: saved },
      lastRunAt: new Date(),
      lastRunStatus: saved > 0 ? 'success' : 'success',
      lastRunError: '',
    },
  });

  return { saved, skipped, errors, agentId: agent.id, agentName: agent.name };
}
