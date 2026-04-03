import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

interface BatchVerifyRequestBody {
  noticeIds: string[];
  action: 'verify' | 'reject';
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as BatchVerifyRequestBody;
    const { noticeIds, action } = body;

    if (!Array.isArray(noticeIds)) {
      return NextResponse.json(
        { success: false, error: 'noticeIds must be an array' },
        { status: 400 },
      );
    }

    if (action !== 'verify' && action !== 'reject') {
      return NextResponse.json(
        { success: false, error: 'Invalid action. Must be "verify" or "reject".' },
        { status: 400 },
      );
    }

    // Allow empty arrays (no-op)
    if (noticeIds.length === 0) {
      return NextResponse.json({
        success: true,
        processed: 0,
        verified: 0,
        rejected: 0,
      });
    }

    // Limit batch size to prevent abuse
    const ids = noticeIds.slice(0, 100);

    if (action === 'verify') {
      const result = await db.maritimeNotice.updateMany({
        where: { id: { in: ids } },
        data: { isVerified: true, updatedAt: new Date() },
      });

      // Create audit logs (best-effort)
      try {
        await db.auditLog.createMany({
          data: ids.map((id) => ({
            noticeId: id,
            action: 'verified',
            level: 'info' as const,
            details: JSON.stringify({ action: 'batch_verify', noticeId: id }),
          })),
        });
      } catch {
        // Audit log failure should not block
      }

      return NextResponse.json({
        success: true,
        processed: result.count,
        verified: result.count,
        rejected: 0,
      });
    } else {
      // reject: set status='cancelled'
      const result = await db.maritimeNotice.updateMany({
        where: { id: { in: ids } },
        data: { status: 'cancelled', updatedAt: new Date() },
      });

      // Create audit logs (best-effort)
      try {
        await db.auditLog.createMany({
          data: ids.map((id) => ({
            noticeId: id,
            action: 'updated',
            level: 'info' as const,
            details: JSON.stringify({ action: 'batch_reject', noticeId: id }),
          })),
        });
      } catch {
        // Audit log failure should not block
      }

      return NextResponse.json({
        success: true,
        processed: result.count,
        verified: 0,
        rejected: result.count,
      });
    }
  } catch (error) {
    console.error('[POST /api/admin/notices/review/batch]', error);
    return NextResponse.json(
      { success: false, error: 'Failed to process batch verification' },
      { status: 500 },
    );
  }
}
