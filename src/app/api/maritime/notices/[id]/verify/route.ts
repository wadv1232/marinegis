import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.maritimeNotice.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Notice not found' },
        { status: 404 }
      );
    }

    const newVerifiedState = !existing.isVerified;
    const action = newVerifiedState ? 'verified' : 'unverified';

    const updated = await db.maritimeNotice.update({
      where: { id },
      data: { isVerified: newVerifiedState },
      include: {
        agent: { select: { id: true, name: true, organization: true } },
      },
    });

    await db.auditLog.create({
      data: {
        noticeId: id,
        agentId: existing.agentId,
        action,
        level: 'info',
        details: JSON.stringify({
          title: existing.title,
          previousState: existing.isVerified,
          newState: newVerifiedState,
        }),
        metadata: JSON.stringify({ toggledBy: 'api' }),
      },
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Notice ${action} successfully`,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
