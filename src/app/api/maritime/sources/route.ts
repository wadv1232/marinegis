import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const res = await fetch('http://localhost:3003/api/sources');
    if (!res.ok) throw new Error('Agent service unavailable');
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch sources';
    return NextResponse.json({ success: false, error: message }, { status: 502 });
  }
}
