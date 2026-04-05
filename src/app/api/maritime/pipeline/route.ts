// ============================================
// Maritime GIS - Unified Pipeline API
// ============================================
// POST /api/maritime/pipeline  — Execute full data pipeline
// GET  /api/maritime/pipeline  — List pipeline run history
// GET  /api/maritime/pipeline/[id] — Get pipeline run detail

import { NextRequest, NextResponse } from 'next/server';
import { executePipeline, getPipelineRuns, getPipelineRun } from '@/lib/pipeline/engine';
import type { PipelineConfig } from '@/lib/pipeline/engine';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      sourceType = 'pdf',
      sourceUrl,
      sourceName = 'Data Pipeline',
      parserType,
      rawContent,
      useSampleData = false,
      autoSave = true,
    } = body as Partial<PipelineConfig>;

    if (!sourceUrl && !rawContent && !useSampleData) {
      return NextResponse.json(
        { success: false, error: 'Must provide sourceUrl, rawContent, or set useSampleData=true' },
        { status: 400 },
      );
    }

    const config: PipelineConfig = {
      sourceType,
      sourceUrl,
      sourceName,
      parserType,
      rawContent,
      useSampleData,
      autoSave,
    };

    const result = await executePipeline(config);

    return NextResponse.json({
      success: result.success,
      pipelineRun: {
        id: result.runId,
        elapsedMs: result.elapsedMs,
      },
      stages: result.stages.map((s) => ({
        id: s.id,
        label: s.label,
        status: s.status,
        duration: s.duration,
        itemCount: s.itemCount,
        error: s.error,
      })),
      summary: {
        rawCount: result.rawCount,
        parsedCount: result.parsedCount,
        normalizedCount: result.normalizedCount,
        savedCount: result.savedCount,
        skippedCount: result.skippedCount,
        errorCount: result.errorCount,
      },
      errors: result.errors,
    });
  } catch (error) {
    console.error('[POST /api/maritime/pipeline]', error);
    const message = error instanceof Error ? error.message : 'Pipeline execution failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '10', 10), 50);

    const runs = await getPipelineRuns(limit);
    return NextResponse.json({ success: true, runs });
  } catch (error) {
    console.error('[GET /api/maritime/pipeline]', error);
    return NextResponse.json({ success: false, error: 'Failed to get pipeline history' }, { status: 500 });
  }
}
