import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Get distinct countries from DataSource
    const sourceCountries = await db.dataSource.findMany({
      select: { country: true },
      distinct: ['country'],
      where: { country: { not: '' } },
    });

    // Get distinct countries from MaritimeNotice
    const noticeCountries = await db.maritimeNotice.findMany({
      select: { country: true },
      distinct: ['country'],
      where: { country: { not: '' } },
    });

    // Also get MaritimeAgent countries
    const agentCountries = await db.maritimeAgent.findMany({
      select: { country: true },
      distinct: ['country'],
      where: { country: { not: '' } },
    });

    // Count notices per country
    const noticeCounts = await db.maritimeNotice.groupBy({
      by: ['country'],
      where: { country: { not: '' } },
      _count: true,
    });

    const countMap: Record<string, number> = {};
    for (const item of noticeCounts) {
      countMap[item.country] = item._count;
    }

    // Merge all unique countries
    const countrySet = new Set<string>();
    for (const item of sourceCountries) countrySet.add(item.country);
    for (const item of noticeCountries) countrySet.add(item.country);
    for (const item of agentCountries) countrySet.add(item.country);

    const countries = Array.from(countrySet)
      .sort()
      .map((name) => ({
        name,
        noticeCount: countMap[name] || 0,
      }));

    return NextResponse.json({ success: true, countries });
  } catch (error) {
    console.error('[GET /api/admin/countries]', error);
    return NextResponse.json(
      { success: false, error: '获取国家列表失败' },
      { status: 500 },
    );
  }
}
