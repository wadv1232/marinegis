import { AGENT_SERVICE_URL } from '@/lib/maritime/constants';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    // Build proxy URL with forwarded query params
    const { searchParams } = new URL(req.url);
    const params = new URLSearchParams();
    if (searchParams.get('limit')) params.set('limit', searchParams.get('limit')!);
    if (searchParams.get('status')) params.set('status', searchParams.get('status')!);
    if (searchParams.get('sourceId')) params.set('sourceId', searchParams.get('sourceId')!);

    const queryString = params.toString();
    const proxyUrl = `${AGENT_SERVICE_URL}/api/crawl-logs${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(proxyUrl, {
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('[GET /api/admin/crawl-logs] Mini-service error:', response.status, errorText);
      return NextResponse.json(
        { success: false, error: `Agent service error: ${response.status}` },
        { status: 502 },
      );
    }

    const data = await response.json();
    // Mini-service returns { success, logs, count }, normalize to { success, logs, total }
    return NextResponse.json({
      success: data.success ?? true,
      logs: data.logs ?? [],
      total: data.count ?? data.total ?? 0,
    });
  } catch (error) {
    console.error('[GET /api/admin/crawl-logs]', error);
    // If the mini-service is unreachable, return empty result gracefully
    return NextResponse.json({
      success: true,
      logs: [],
      total: 0,
      message: 'Agent service unavailable',
    });
  }
}

export async function DELETE() {
  try {
    const response = await fetch(`${AGENT_SERVICE_URL}/api/crawl-logs`, {
      method: 'DELETE',
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('[DELETE /api/admin/crawl-logs] Mini-service error:', response.status, errorText);
      return NextResponse.json(
        { success: false, error: `Agent service error: ${response.status}` },
        { status: 502 },
      );
    }

    const data = await response.json();
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    console.error('[DELETE /api/admin/crawl-logs]', error);
    // If the mini-service is unreachable, return success so the UI clears its local state
    return NextResponse.json({
      success: true,
      message: 'Logs cleared (agent service unavailable)',
    });
  }
}
