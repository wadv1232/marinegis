import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const source = await db.dataSource.findUnique({ where: { id } });

    if (!source) {
      return NextResponse.json(
        { success: false, error: '数据源不存在' },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, source });
  } catch (error) {
    console.error('[GET /api/admin/sources/:id]', error);
    return NextResponse.json(
      { success: false, error: '获取数据源失败' },
      { status: 500 },
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const {
      name, country, region, organization, sourceType, baseUrl, crawlConfig, enabled,
      crawlInterval, schedule, timeoutMs, maxItems, retryCount, retryDelayMs,
    } = body;

    const existing = await db.dataSource.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: '数据源不存在' },
        { status: 404 },
      );
    }

    // Validate crawlConfig if provided
    let parsedConfig: string | undefined = undefined;
    if (crawlConfig !== undefined) {
      try {
        parsedConfig = typeof crawlConfig === 'string' ? JSON.parse(crawlConfig) : crawlConfig;
        parsedConfig = JSON.stringify(parsedConfig);
      } catch {
        return NextResponse.json(
          { success: false, error: '抓取配置必须是有效的JSON' },
          { status: 400 },
        );
      }
    }

    const source = await db.dataSource.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(country !== undefined ? { country } : {}),
        ...(region !== undefined ? { region } : {}),
        ...(organization !== undefined ? { organization } : {}),
        ...(sourceType !== undefined ? { sourceType } : {}),
        ...(baseUrl !== undefined ? { baseUrl } : {}),
        ...(parsedConfig !== undefined ? { crawlConfig: parsedConfig } : {}),
        ...(enabled !== undefined ? { enabled } : {}),
        ...(crawlInterval !== undefined ? { crawlInterval } : {}),
        ...(schedule !== undefined ? { schedule } : {}),
        ...(timeoutMs !== undefined ? { timeoutMs } : {}),
        ...(maxItems !== undefined ? { maxItems } : {}),
        ...(retryCount !== undefined ? { retryCount } : {}),
        ...(retryDelayMs !== undefined ? { retryDelayMs } : {}),
      },
    });

    return NextResponse.json({ success: true, source });
  } catch (error) {
    console.error('[PUT /api/admin/sources/:id]', error);
    return NextResponse.json(
      { success: false, error: '更新数据源失败' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const existing = await db.dataSource.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: '数据源不存在' },
        { status: 404 },
      );
    }

    await db.dataSource.delete({ where: { id } });

    return NextResponse.json({ success: true, message: '数据源已删除' });
  } catch (error) {
    console.error('[DELETE /api/admin/sources/:id]', error);
    return NextResponse.json(
      { success: false, error: '删除数据源失败' },
      { status: 500 },
    );
  }
}
