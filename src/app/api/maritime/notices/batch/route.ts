import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Types for the incoming batch request
interface BatchNoticeInput {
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
}

interface BatchRequestBody {
  sourceId: string;
  sourceName: string;
  notices: BatchNoticeInput[];
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as BatchRequestBody;

    if (!body.sourceId || !body.notices || !Array.isArray(body.notices)) {
      return NextResponse.json(
        { error: 'Missing required fields: sourceId and notices array' },
        { status: 400 },
      );
    }

    const { sourceId, sourceName, notices } = body;

    if (notices.length === 0) {
      return NextResponse.json({
        saved: 0,
        skipped: 0,
        errors: [],
        message: 'No notices provided',
      });
    }

    if (notices.length > 100) {
      return NextResponse.json(
        { error: 'Too many notices in single request (max 100)' },
        { status: 400 },
      );
    }

    // Find or create an agent for this source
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
          errors.push(`Skipped notice: missing title`);
          skipped++;
          continue;
        }

        // Duplicate detection: check by referenceId first
        let existing = false;
        if (notice.referenceId) {
          const found = await db.maritimeNotice.findFirst({
            where: { referenceId: notice.referenceId },
          });
          if (found) {
            existing = true;
          }
        }

        // Then by title + sourceUrl (within last 30 days)
        if (!existing && notice.sourceUrl) {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
          const found = await db.maritimeNotice.findFirst({
            where: {
              title: { contains: notice.title.substring(0, 100) },
              sourceUrl: notice.sourceUrl,
              createdAt: { gte: thirtyDaysAgo },
            },
          });
          if (found) {
            existing = true;
          }
        }

        if (existing) {
          skipped++;
          continue;
        }

        // Build GeoJSON if coordinates exist
        const hasCoords =
          notice.latitude != null &&
          notice.longitude != null &&
          !isNaN(notice.latitude) &&
          !isNaN(notice.longitude);

        const geojson = hasCoords
          ? JSON.stringify({
              type: 'Point',
              coordinates: [notice.longitude, notice.latitude],
            })
          : '{}';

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
        errors.push(`Failed to save "${notice.title?.substring(0, 50)}": ${msg}`);
        skipped++;
      }
    }

    // Update agent notice count
    await db.maritimeAgent.update({
      where: { id: agent.id },
      data: {
        noticeCount: { increment: saved },
        lastRunAt: new Date(),
        lastRunStatus: 'success',
        lastRunError: '',
      },
    });

    return NextResponse.json({
      saved,
      skipped,
      errors,
      agentId: agent.id,
      agentName: agent.name,
    });
  } catch (error) {
    console.error('Batch save notices error:', error);
    return NextResponse.json(
      { error: 'Failed to save notices' },
      { status: 500 },
    );
  }
}
