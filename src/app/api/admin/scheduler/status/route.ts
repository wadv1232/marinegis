import { NextResponse } from 'next/server';
import { AGENT_SERVICE_URL } from '@/lib/maritime/constants';

export async function GET() {
  try {
    const response = await fetch(`${AGENT_SERVICE_URL}/api/scheduler/status`, {
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        status: 'error',
        error: `Mini-service returned HTTP ${response.status}`,
      });
    }

    const data = await response.json();
    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[GET /api/admin/scheduler/status]', msg);

    // Mini-service unreachable
    return NextResponse.json({
      success: false,
      status: 'offline',
      error: `Scheduler mini-service unreachable: ${msg}`,
    });
  }
}
