// ============================================
// Maritime GIS - NGA Chart Corrections Parser API
// ============================================
// POST /api/maritime/parse-chart-cor
//   Accepts: { pdfUrl?: string, sourceName?: string, autoSave?: boolean, useSampleData?: boolean }
//   Returns: Parsed chart corrections as MaritimeNotice objects
//
// GET /api/maritime/parse-chart-cor
//   Returns: Parser info and sample data metadata

import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import {
  parseNgaChartCorrections,
  getNgaSampleData,
  getNgaSampleNotices,
  NGA_SAMPLE_CORRECTIONS,
} from '@/lib/parsers/nga-chart-cor-parser';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      pdfUrl,
      sourceName = 'NGA UNTM',
      autoSave = false,
      useSampleData = false,
    } = body as {
      pdfUrl?: string;
      sourceName?: string;
      autoSave?: boolean;
      useSampleData?: boolean;
    };

    // Parse the chart corrections
    const result = await parseNgaChartCorrections({
      pdfUrl,
      sourceName,
      sourceUrl: pdfUrl || '',
      autoSave,
      useSampleData,
    });

    // Auto-save to database if requested
    let savedCount = 0;
    let skippedCount = 0;
    const saveErrors: string[] = [];

    if (autoSave && result.notices.length > 0) {
      // Find or create an agent for this source
      let agent = await db.maritimeAgent.findFirst({
        where: {
          OR: [
            { name: sourceName },
            { sourceType: 'nga_chart_cor' },
          ],
        },
      });

      if (!agent) {
        agent = await db.maritimeAgent.create({
          data: {
            name: sourceName,
            country: 'International',
            organization: 'National Geospatial-Intelligence Agency',
            description: 'NGA Weekly Chart Corrections Parser',
            sourceType: 'nga_chart_cor',
            searchConfig: JSON.stringify({ pdfUrl, parserType: 'nga_chart_cor' }),
            status: 'active',
            noticeCount: 0,
          },
        });
      }

      for (const notice of result.notices) {
        try {
          if (!notice.title) {
            saveErrors.push('Skipped: missing title');
            skippedCount++;
            continue;
          }

          // Duplicate detection
          let existing = false;
          if (notice.referenceId) {
            const found = await db.maritimeNotice.findFirst({
              where: { referenceId: notice.referenceId },
            });
            if (found) existing = true;
          }

          if (!existing && notice.sourceUrl) {
            const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
            const found = await db.maritimeNotice.findFirst({
              where: {
                title: { contains: notice.title.substring(0, 80) },
                sourceUrl: notice.sourceUrl,
                createdAt: { gte: thirtyDaysAgo },
              },
            });
            if (found) existing = true;
          }

          if (existing) {
            skippedCount++;
            continue;
          }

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
              noticeType: notice.noticeType || 'correction_notice',
              severity: notice.severity || 'advisory',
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

          savedCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          saveErrors.push(`Failed to save "${notice.title?.substring(0, 50)}": ${msg}`);
          skippedCount++;
        }
      }

      // Update agent notice count
      await db.maritimeAgent.update({
        where: { id: agent.id },
        data: {
          noticeCount: { increment: savedCount },
          lastRunAt: new Date(),
          lastRunStatus: 'success',
          lastRunError: '',
        },
      });
    }

    return NextResponse.json({
      success: true,
      parser: {
        type: 'nga_chart_cor',
        name: 'NGA/NOAA Chart Corrections Parser',
      },
      input: {
        pdfUrl: pdfUrl || null,
        sourceName,
        useSampleData,
        autoSave,
      },
      result: {
        totalNotices: result.notices.length,
        notices: result.notices.map((n) => ({
          title: n.title,
          noticeType: n.noticeType,
          severity: n.severity,
          latitude: n.latitude,
          longitude: n.longitude,
          referenceId: n.referenceId,
          confidence: n.confidence,
          sourceUrl: n.sourceUrl,
        })),
        errors: result.errors,
        metadata: result.metadata,
      },
      autoSave: autoSave
        ? { saved: savedCount, skipped: skippedCount, errors: saveErrors }
        : null,
    });
  } catch (error) {
    console.error('[POST /api/maritime/parse-chart-cor]', error);
    const message = error instanceof Error ? error.message : 'Parse failed';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    const sampleData = getNgaSampleData();
    const sampleNotices = getNgaSampleNotices();

    return NextResponse.json({
      success: true,
      parser: {
        type: 'nga_chart_cor',
        name: 'NGA/NOAA Chart Corrections Parser',
        version: '1.0.0',
        description:
          'Parses NGA (National Geospatial-Intelligence Agency) weekly Chart Corrections PDFs. Downloads PDF → extracts text via pdftotext → parses corrections via regex + LLM fallback.',
        supportedInputs: {
          pdfUrl: 'Direct URL to an NGA Chart Corrections PDF',
          useSampleData: 'Built-in sample data for demo purposes',
        },
        capabilities: [
          'PDF download from any URL',
          'Text extraction via pdftotext (/usr/bin/pdftotext)',
          'Regex-based correction parsing (chart numbers, editions, NM refs, DMS coordinates)',
          'DMS/DMM to Decimal Degrees conversion',
          'LLM fallback for coordinate extraction',
          'Built-in sample data fallback',
          'Auto-save to database with deduplication',
        ],
        coordinateFormats: [
          '26°12.6\'N 127°43.3\'E (DDM)',
          '26°12\'36"N 127°43\'18"E (DMS)',
          '26 12.6N 127 43.3E (simplified)',
        ],
        correctionTypes: ['delete', 'add', 'change', 'insert'],
        severityMapping: {
          delete: 'warning',
          change: 'advisory',
          add: 'info',
          insert: 'info',
        },
      },
      sampleData: {
        available: true,
        totalCharts: sampleData.length,
        totalCorrections: sampleData.reduce((sum, c) => sum + c.corrections.length, 0),
        charts: sampleData.map((c) => ({
          chartNumber: c.chartNumber,
          edition: c.edition,
          lastNM: c.lastNM,
          correctionCount: c.corrections.length,
        })),
        previewNotices: sampleNotices.slice(0, 5).map((n) => ({
          title: n.title,
          severity: n.severity,
          latitude: n.latitude,
          longitude: n.longitude,
          confidence: n.confidence,
        })),
      },
    });
  } catch (error) {
    console.error('[GET /api/maritime/parse-chart-cor]', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get parser info' },
      { status: 500 },
    );
  }
}
