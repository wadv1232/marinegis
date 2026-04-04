import { NextResponse } from 'next/server';
import { AGENT_SERVICE_URL } from '@/lib/maritime/constants';

export async function POST() {
  try {
    const response = await fetch(`${AGENT_SERVICE_URL}/api/scheduler/reload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        error: `Mini-service returned HTTP ${response.status}`,
      });
    }

    const data = await response.json();
    return NextResponse.json({
      success: true,
      message: 'Scheduler reloaded',
      ...data,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[POST /api/admin/scheduler/reload]', msg);

    return NextResponse.json({
      success: false,
      error: `Failed to reload scheduler: ${msg}`,
    });
  }
}
