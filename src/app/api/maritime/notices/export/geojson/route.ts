import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const noticeType = searchParams.get('noticeType') || '';
    const severity = searchParams.get('severity') || '';
    const country = searchParams.get('country') || '';
    const region = searchParams.get('region') || '';
    const search = searchParams.get('search') || '';
    const bbox = searchParams.get('bbox') || '';

    const where: Prisma.MaritimeNoticeWhereInput = {
      latitude: { not: null },
      longitude: { not: null },
    };

    if (noticeType) where.noticeType = noticeType;
    if (severity) where.severity = severity;
    if (country) where.country = { contains: country };
    if (region) where.region = { contains: region };
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { summary: { contains: search } },
        { sourceName: { contains: search } },
      ];
    }

    if (bbox) {
      const parts = bbox.split(',').map(Number);
      if (parts.length === 4 && parts.every((p) => !isNaN(p))) {
        const [lng1, lat1, lng2, lat2] = parts;
        where.latitude = { gte: Math.min(lat1, lat2), lte: Math.max(lat1, lat2) };
        where.longitude = { gte: Math.min(lng1, lng2), lte: Math.max(lng1, lng2) };
      }
    }

    const notices = await db.maritimeNotice.findMany({
      where,
      select: {
        id: true,
        title: true,
        noticeType: true,
        severity: true,
        sourceName: true,
        publishedAt: true,
        country: true,
        seaArea: true,
        latitude: true,
        longitude: true,
      },
      orderBy: { fetchedAt: 'desc' },
    });

    const geojson = {
      type: 'FeatureCollection' as const,
      features: notices.map((notice) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [notice.longitude!, notice.latitude!],
        },
        properties: {
          id: notice.id,
          title: notice.title,
          noticeType: notice.noticeType,
          severity: notice.severity,
          sourceName: notice.sourceName,
          publishedAt: notice.publishedAt?.toISOString() ?? null,
          country: notice.country,
          seaArea: notice.seaArea,
        },
      })),
    };

    // Filename with date
    const date = new Date().toISOString().split('T')[0];
    const filename = `maritime-notices-${date}.geojson`;

    return NextResponse.json(geojson, {
      headers: {
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
