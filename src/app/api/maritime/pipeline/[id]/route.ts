// ============================================
// Maritime GIS - Pipeline Run Detail API
// ============================================
// GET /api/maritime/pipeline/[id] — Get pipeline run detail with raw sources

import { NextRequest, NextResponse } from 'next/server';
import { getPipelineRun } from '@/lib/pipeline/engine';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const run = await getPipelineRun(id);
    if (!run) {
      return NextResponse.json({ success: false, error: 'Pipeline run not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, run });
  } catch (error) {
    console.error('[GET /api/maritime/pipeline/[id]]', error);
    return NextResponse.json({ success: false, error: 'Failed to get pipeline run' }, { status: 500 });
  }
}
