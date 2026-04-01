import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Total notices
    const totalNotices = await db.maritimeNotice.count();

    // Notices by type
    const byType = await db.maritimeNotice.groupBy({
      by: ['noticeType'],
      _count: { id: true },
    });

    // Notices by country
    const byCountry = await db.maritimeNotice.groupBy({
      by: ['country'],
      where: { country: { not: '' } },
      _count: { id: true },
    });

    // Notices by severity
    const bySeverity = await db.maritimeNotice.groupBy({
      by: ['severity'],
      _count: { id: true },
    });

    // Total data sources
    const totalSources = await db.dataSource.count();
    const enabledSources = await db.dataSource.count({ where: { enabled: true } });

    // Total agents
    const totalAgents = await db.maritimeAgent.count();
    const activeAgents = await db.maritimeAgent.count({ where: { status: 'active' } });

    // Recent notices (last 24h)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const recentNotices = await db.maritimeNotice.count({
      where: { fetchedAt: { gte: yesterday } },
    });

    // Last crawl times for data sources
    const recentSources = await db.dataSource.findMany({
      select: { name: true, lastCrawlAt: true, sourceType: true, enabled: true },
      orderBy: { lastCrawlAt: 'desc' },
      take: 10,
    });

    // Agent health summary
    const agentHealth = await db.maritimeAgent.findMany({
      select: {
        id: true,
        name: true,
        status: true,
        lastRunAt: true,
        lastRunStatus: true,
        lastRunError: true,
        noticeCount: true,
      },
      orderBy: { lastRunAt: 'desc' },
      take: 10,
    });

    // Recent audit logs
    const recentLogs = await db.auditLog.findMany({
      select: {
        id: true,
        action: true,
        level: true,
        details: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    // Format groupBy results
    const byTypeMap: Record<string, number> = {};
    for (const item of byType) byTypeMap[item.noticeType] = (item._count as { id: number }).id;

    const byCountryMap: Record<string, number> = {};
    for (const item of byCountry) byCountryMap[item.country] = (item._count as { id: number }).id;

    const bySeverityMap: Record<string, number> = {};
    for (const item of bySeverity) bySeverityMap[item.severity] = (item._count as { id: number }).id;

    return NextResponse.json({
      success: true,
      stats: {
        totalNotices,
        byType: byTypeMap,
        byCountry: byCountryMap,
        bySeverity: bySeverityMap,
        recentNotices,
        sources: {
          total: totalSources,
          enabled: enabledSources,
          recentCrawls: recentSources,
        },
        agents: {
          total: totalAgents,
          active: activeAgents,
          health: agentHealth,
        },
        recentLogs,
      },
    });
  } catch (error) {
    console.error('[GET /api/admin/stats]', error);
    return NextResponse.json(
      { success: false, error: '获取系统状态失败' },
      { status: 500 },
    );
  }
}
