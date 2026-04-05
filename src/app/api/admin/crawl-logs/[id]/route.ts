import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const crawlLog = await db.crawlLog.findUnique({
      where: { id },
    });

    if (!crawlLog) {
      return NextResponse.json(
        { success: false, error: 'Crawl log not found' },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, crawlLog });
  } catch (error) {
    console.error('[GET /api/admin/crawl-logs/:id]', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch crawl log' },
      { status: 500 },
    );
  }
}
