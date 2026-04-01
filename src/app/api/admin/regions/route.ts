import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Get distinct regions from DataSource
    const sourceRegions = await db.dataSource.findMany({
      select: { region: true },
      distinct: ['region'],
      where: { region: { not: '' } },
    });

    // Get distinct sea areas from MaritimeNotice
    const noticeSeaAreas = await db.maritimeNotice.findMany({
      select: { seaArea: true },
      distinct: ['seaArea'],
      where: { seaArea: { not: '' } },
    });

    // Get distinct regions from MaritimeNotice
    const noticeRegions = await db.maritimeNotice.findMany({
      select: { region: true },
      distinct: ['region'],
      where: { region: { not: '' } },
    });

    // Count notices per region/sea area
    const seaAreaCounts = await db.maritimeNotice.groupBy({
      by: ['seaArea'],
      where: { seaArea: { not: '' } },
      _count: true,
    });

    const regionCounts = await db.maritimeNotice.groupBy({
      by: ['region'],
      where: { region: { not: '' } },
      _count: true,
    });

    const countMap: Record<string, number> = {};
    for (const item of seaAreaCounts) {
      countMap[item.seaArea] = item._count;
    }
    for (const item of regionCounts) {
      if (countMap[item.region]) {
        countMap[item.region] += item._count;
      } else {
        countMap[item.region] = item._count;
      }
    }

    // Merge all unique regions
    const regionSet = new Set<string>();
    for (const item of sourceRegions) regionSet.add(item.region);
    for (const item of noticeSeaAreas) regionSet.add(item.seaArea);
    for (const item of noticeRegions) regionSet.add(item.region);

    const regions = Array.from(regionSet)
      .sort()
      .map((name) => ({
        name,
        noticeCount: countMap[name] || 0,
      }));

    return NextResponse.json({ success: true, regions });
  } catch (error) {
    console.error('[GET /api/admin/regions]', error);
    return NextResponse.json(
      { success: false, error: '获取区域列表失败' },
      { status: 500 },
    );
  }
}
