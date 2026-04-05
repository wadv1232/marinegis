import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const notice = await db.maritimeNotice.findUnique({
      where: { id },
      include: {
        agent: { select: { id: true, name: true, organization: true } },
      },
    });
    if (!notice) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, notice });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status, isVerified, validFrom, validTo } = body;

    // Check exists
    const existing = await db.maritimeNotice.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (status !== undefined) updateData.status = status;
    if (isVerified !== undefined) updateData.isVerified = isVerified;
    if (validFrom !== undefined) updateData.validFrom = validFrom ? new Date(validFrom) : null;
    if (validTo !== undefined) updateData.validTo = validTo ? new Date(validTo) : null;

    const notice = await db.maritimeNotice.update({
      where: { id },
      data: updateData,
      include: { agent: { select: { id: true, name: true } } },
    });

    // Audit log
    await db.auditLog.create({
      data: {
        agentId: notice.agentId,
        noticeId: id,
        action: 'updated',
        level: 'info',
        details: JSON.stringify({ changes: Object.keys(updateData), oldValues: { status: existing.status, isVerified: existing.isVerified } }),
      },
    });

    return NextResponse.json({ success: true, notice });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const existing = await db.maritimeNotice.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }

    await db.maritimeNotice.delete({ where: { id } });

    await db.auditLog.create({
      data: {
        agentId: existing.agentId,
        noticeId: id,
        action: 'deleted',
        level: 'warn',
        details: JSON.stringify({ title: existing.title, sourceUrl: existing.sourceUrl }),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
