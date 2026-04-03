import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '200', 10), 500);
    const offset = parseInt(searchParams.get('offset') || '0', 10);
    const noticeType = searchParams.get('noticeType') || '';
    const severity = searchParams.get('severity') || '';
    const country = searchParams.get('country') || '';
    const sourceName = searchParams.get('sourceName') || '';
    const search = searchParams.get('search') || '';
    const hasCoords = searchParams.get('hasCoords') === 'true';

    const where: Record<string, unknown> = {};

    if (noticeType) where.noticeType = noticeType;
    if (severity) where.severity = severity;
    if (country) where.country = { contains: country };
    if (sourceName) where.sourceName = { contains: sourceName };

    if (hasCoords) {
      where.latitude = { not: null };
      where.longitude = { not: null };
    }

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { summary: { contains: search } },
        { seaArea: { contains: search } },
        { referenceId: { contains: search } },
      ];
    }

    const [notices, total] = await Promise.all([
      db.maritimeNotice.findMany({
        where,
        include: {
          agent: {
            select: { id: true, name: true, organization: true },
          },
        },
        orderBy: [
          { severity: 'asc' }, // emergency first (alphabetical works: advisory, emergency, info, warning)
          { publishedAt: 'desc' },
          { createdAt: 'desc' },
        ],
        take: limit,
        skip: offset,
      }),
      db.maritimeNotice.count({ where }),
    ]);

    // Get counts for stats
    const [emergencyCount, totalWithCoords] = await Promise.all([
      db.maritimeNotice.count({ where: { severity: 'emergency', status: 'active' } }),
      db.maritimeNotice.count({
        where: { latitude: { not: null }, longitude: { not: null } },
      }),
    ]);

    return NextResponse.json({
      notices,
      total,
      limit,
      offset,
      stats: {
        emergencyCount,
        totalWithCoords,
      },
    });
  } catch (error) {
    console.error('Error fetching notices:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notices' },
      { status: 500 },
    );
  }
}
