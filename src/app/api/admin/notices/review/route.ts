import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const noticeType = searchParams.get('noticeType') || '';
    const severity = searchParams.get('severity') || '';
    const source = searchParams.get('source') || '';

    const where: Record<string, unknown> = { isVerified: false };

    if (noticeType) where.noticeType = noticeType;
    if (severity) where.severity = severity;
    if (source) where.sourceName = { contains: source };

    const notices = await db.maritimeNotice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        noticeType: true,
        severity: true,
        title: true,
        summary: true,
        sourceName: true,
        country: true,
        confidence: true,
        latitude: true,
        longitude: true,
        isVerified: true,
        createdAt: true,
      },
    });

    const total = await db.maritimeNotice.count({ where });

    // Count total verified for summary
    const verifiedTotal = await db.maritimeNotice.count({
      where: { isVerified: true },
    });

    return NextResponse.json({
      success: true,
      notices,
      total,
      verifiedTotal,
    });
  } catch (error) {
    console.error('[GET /api/admin/notices/review]', error);
    return NextResponse.json(
      { success: false, error: '获取待审通告失败' },
      { status: 500 },
    );
  }
}
