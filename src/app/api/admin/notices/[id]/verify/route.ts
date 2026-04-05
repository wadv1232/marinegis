import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { action } = body;

    if (action !== 'verify' && action !== 'reject') {
      return NextResponse.json(
        { success: false, error: '无效的操作类型，仅支持 verify 或 reject' },
        { status: 400 },
      );
    }

    const notice = await db.maritimeNotice.findUnique({
      where: { id },
    });

    if (!notice) {
      return NextResponse.json(
        { success: false, error: '通告不存在' },
        { status: 404 },
      );
    }

    if (action === 'verify') {
      await db.maritimeNotice.update({
        where: { id },
        data: { isVerified: true },
      });
    } else {
      // Reject: delete the notice
      await db.maritimeNotice.delete({
        where: { id },
      });
    }

    return NextResponse.json({
      success: true,
      message: action === 'verify' ? '通告已审核通过' : '通告已驳回删除',
    });
  } catch (error) {
    console.error('[POST /api/admin/notices/[id]/verify]', error);
    return NextResponse.json(
      { success: false, error: '审核操作失败' },
      { status: 500 },
    );
  }
}
