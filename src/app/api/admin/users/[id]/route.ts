import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

const VALID_ROLES = ['navigator', 'fleet_manager', 'data_admin', 'sysadmin'];

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { role, isActive } = body;

    const existing = await db.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: '用户不存在' },
        { status: 404 },
      );
    }

    // Build update data with only allowed fields
    const data: Record<string, unknown> = {};

    if (role !== undefined) {
      if (!VALID_ROLES.includes(role)) {
        return NextResponse.json(
          { success: false, error: `无效角色，有效值: ${VALID_ROLES.join(', ')}` },
          { status: 400 },
        );
      }
      data.role = role;
    }

    if (isActive !== undefined) {
      data.isActive = typeof isActive === 'boolean' ? isActive : false;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, error: '没有需要更新的字段' },
        { status: 400 },
      );
    }

    const user = await db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error('[PUT /api/admin/users/:id]', error);
    return NextResponse.json(
      { success: false, error: '更新用户失败' },
      { status: 500 },
    );
  }
}
