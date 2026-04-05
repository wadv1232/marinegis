import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const country = searchParams.get('country') || '';
    const region = searchParams.get('region') || '';
    const enabled = searchParams.get('enabled');
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const where: Record<string, unknown> = {};

    if (country) where.country = country;
    if (region) where.region = region;
    if (enabled !== null && enabled !== '' && enabled !== undefined) {
      where.enabled = enabled === 'true';
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { organization: { contains: search } },
        { baseUrl: { contains: search } },
      ];
    }

    const [sources, total] = await Promise.all([
      db.dataSource.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.dataSource.count({ where }),
    ]);

    return NextResponse.json({ success: true, sources, total, page, limit });
  } catch (error) {
    console.error('[GET /api/admin/sources]', error);
    return NextResponse.json(
      { success: false, error: '获取数据源列表失败' },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      name, country, region, organization, sourceType, baseUrl, crawlConfig, enabled,
      crawlInterval, schedule, timeoutMs, maxItems, retryCount, retryDelayMs,
    } = body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return NextResponse.json(
        { success: false, error: '名称不能为空' },
        { status: 400 },
      );
    }

    // Validate crawlConfig is valid JSON if provided
    let parsedConfig = {};
    if (crawlConfig) {
      try {
        parsedConfig = typeof crawlConfig === 'string' ? JSON.parse(crawlConfig) : crawlConfig;
      } catch {
        return NextResponse.json(
          { success: false, error: '抓取配置必须是有效的JSON' },
          { status: 400 },
        );
      }
    }

    const source = await db.dataSource.create({
      data: {
        name: name.trim(),
        country: country || '',
        region: region || '',
        organization: organization || '',
        sourceType: sourceType || 'web_search',
        baseUrl: baseUrl || '',
        crawlConfig: JSON.stringify(parsedConfig),
        enabled: enabled !== false,
        crawlInterval: crawlInterval || '',
        schedule: schedule || '',
        timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : 120000,
        maxItems: typeof maxItems === 'number' ? maxItems : 50,
        retryCount: typeof retryCount === 'number' ? retryCount : 2,
        retryDelayMs: typeof retryDelayMs === 'number' ? retryDelayMs : 30000,
      },
    });

    return NextResponse.json({ success: true, source }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/sources]', error);
    return NextResponse.json(
      { success: false, error: '创建数据源失败' },
      { status: 500 },
    );
  }
}
