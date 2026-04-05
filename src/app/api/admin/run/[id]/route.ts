import { AGENT_SERVICE_URL, AGENT_RUN_TIMEOUT_MS } from '@/lib/maritime/constants';
import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  req: NextRequest,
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

    // Proxy to agent service /api/crawl endpoint
    // The mini-service handles: CrawlLog creation, agent dispatch, result persistence
    try {
      const agentUrl = `${AGENT_SERVICE_URL}/api/crawl`;
      const crawlConfig = JSON.parse(source.crawlConfig || '{}');

      const response = await fetch(agentUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceId: source.id,
          sourceName: source.name,
          sourceType: source.sourceType,
          baseUrl: source.baseUrl,
          country: source.country,
          region: source.region,
          organization: source.organization,
          config: crawlConfig,
          timeoutMs: source.timeoutMs || AGENT_RUN_TIMEOUT_MS,
        }),
        signal: AbortSignal.timeout(source.timeoutMs || AGENT_RUN_TIMEOUT_MS),
      });

      if (response.ok) {
        const result = await response.json();
        return NextResponse.json({
          success: true,
          message: '抓取任务已完成',
          result,
        });
      } else {
        const errorData = await response.json().catch(() => null);
        console.error(
          '[POST /api/admin/run/:id] Agent service error:',
          response.status,
          errorData,
        );
        return NextResponse.json({
          success: false,
          message: `Agent service error: ${response.status}`,
          error: errorData?.error || 'Unknown error',
        });
      }
    } catch (fetchError) {
      // Agent service may not be running
      console.warn(
        '[POST /api/admin/run/:id] Agent service unreachable:',
        fetchError,
      );
      return NextResponse.json(
        {
          success: false,
          error:
            '代理服务未启动，请确认 agent 服务在运行中',
        },
        { status: 502 },
      );
    }
  } catch (error) {
    console.error('[POST /api/admin/run/:id]', error);
    return NextResponse.json(
      { success: false, error: '触发抓取失败' },
      { status: 500 },
    );
  }
}
