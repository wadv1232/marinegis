import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const noticeType = searchParams.get('noticeType') || '';
    const severity = searchParams.get('severity') || '';
    const country = searchParams.get('country') || '';
    const search = searchParams.get('search') || '';

    const where: Prisma.MaritimeNoticeWhereInput = {};

    if (noticeType) where.noticeType = noticeType;
    if (severity) where.severity = severity;
    if (country) where.country = { contains: country };
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { summary: { contains: search } },
        { seaArea: { contains: search } },
        { referenceId: { contains: search } },
      ];
    }

    const notices = await db.maritimeNotice.findMany({
      where,
      orderBy: { fetchedAt: 'desc' },
    });

    // CSV headers
    const headers = [
      'id',
      'title',
      'noticeType',
      'severity',
      'status',
      'country',
      'seaArea',
      'region',
      'latitude',
      'longitude',
      'sourceName',
      'sourceUrl',
      'referenceId',
      'confidence',
      'isVerified',
      'publishedAt',
      'createdAt',
    ];

    // Escape CSV field
    const esc = (val: unknown): string => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = notices.map((n) =>
      headers
        .map((h) => {
          const val = (n as Record<string, unknown>)[h];
          return esc(val);
        })
        .join(','),
    );

    const csvContent = [headers.join(','), ...rows].join('\n');

    // Filename with date
    const date = new Date().toISOString().split('T')[0];
    const filename = `maritime-notices-${date}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
