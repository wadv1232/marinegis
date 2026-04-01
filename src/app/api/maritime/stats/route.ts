import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

export async function GET() {
  try {
    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    const [
      totalNotices,
      byType,
      bySeverity,
      byCountry,
      recentCount,
      activeAgents,
      topSources,
    ] = await Promise.all([
      // Total notices
      db.maritimeNotice.count(),

      // Grouped by type
      db.maritimeNotice.groupBy({
        by: ['noticeType'],
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
      }),

      // Grouped by severity
      db.maritimeNotice.groupBy({
        by: ['severity'],
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
      }),

      // Grouped by country
      db.maritimeNotice.groupBy({
        by: ['country'],
        _count: { id: true },
        where: { country: { not: '' } },
        orderBy: { _count: { id: 'desc' } },
        take: 20,
      }),

      // Recent count (last 24h)
      db.maritimeNotice.count({
        where: { createdAt: { gte: twentyFourHoursAgo } },
      }),

      // Active agents
      db.maritimeAgent.count({
        where: { status: 'active' },
      }),

      // Top sources
      db.maritimeNotice.groupBy({
        by: ['sourceName'],
        _count: { id: true },
        where: { sourceName: { not: '' } },
        orderBy: { _count: { id: 'desc' } },
        take: 10,
      }),
    ]);

    const byTypeMap: Record<string, number> = {};
    for (const item of byType) {
      byTypeMap[item.noticeType] = item._count.id;
    }

    const bySeverityMap: Record<string, number> = {};
    for (const item of bySeverity) {
      bySeverityMap[item.severity] = item._count.id;
    }

    const byCountryMap: Record<string, number> = {};
    for (const item of byCountry) {
      byCountryMap[item.country] = item._count.id;
    }

    const topSourcesList = topSources.map((item) => ({
      sourceName: item.sourceName,
      count: item._count.id,
    }));

    return NextResponse.json({
      success: true,
      totalNotices,
      byType: byTypeMap,
      bySeverity: bySeverityMap,
      byCountry: byCountryMap,
      recentCount,
      activeAgents,
      topSources: topSourcesList,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
