import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/admin/map-overlay-layers/:id — Get one overlay layer
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const layer = await db.mapOverlayLayer.findUnique({ where: { id } })

    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Overlay layer not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true, data: layer })
  } catch (error) {
    console.error('Failed to get overlay layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get overlay layer' },
      { status: 500 }
    )
  }
}

// PUT /api/admin/map-overlay-layers/:id — Update overlay layer
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()

    const layer = await db.mapOverlayLayer.findUnique({ where: { id } })
    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Overlay layer not found' },
        { status: 404 }
      )
    }

    const updated = await db.mapOverlayLayer.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.providerType !== undefined && { providerType: body.providerType }),
        ...(body.config !== undefined && {
          config: typeof body.config === 'object' ? JSON.stringify(body.config) : body.config,
        }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.iconColor !== undefined && { iconColor: body.iconColor }),
        ...(body.icon !== undefined && { icon: body.icon }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.isDefault !== undefined && { isDefault: body.isDefault }),
        ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
        ...(body.clusteringEnabled !== undefined && { clusteringEnabled: body.clusteringEnabled }),
        ...(body.clusterRadius !== undefined && { clusterRadius: body.clusterRadius }),
        ...(body.visibleByDefault !== undefined && { visibleByDefault: body.visibleByDefault }),
      },
    })

    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Failed to update overlay layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update overlay layer' },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/map-overlay-layers/:id — Delete overlay layer
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const layer = await db.mapOverlayLayer.findUnique({ where: { id } })

    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Overlay layer not found' },
        { status: 404 }
      )
    }

    await db.mapOverlayLayer.delete({ where: { id } })

    return NextResponse.json({ success: true, message: 'Overlay layer deleted' })
  } catch (error) {
    console.error('Failed to delete overlay layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to delete overlay layer' },
      { status: 500 }
    )
  }
}
