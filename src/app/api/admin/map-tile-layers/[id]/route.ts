import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/admin/map-tile-layers/:id — Get one tile layer
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const layer = await db.mapTileLayer.findUnique({ where: { id } })

    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Tile layer not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true, data: layer })
  } catch (error) {
    console.error('Failed to get tile layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get tile layer' },
      { status: 500 }
    )
  }
}

// PUT /api/admin/map-tile-layers/:id — Update tile layer
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()

    const layer = await db.mapTileLayer.findUnique({ where: { id } })
    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Tile layer not found' },
        { status: 404 }
      )
    }

    const updated = await db.mapTileLayer.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.layerType !== undefined && { layerType: body.layerType }),
        ...(body.url !== undefined && { url: body.url }),
        ...(body.attribution !== undefined && { attribution: body.attribution }),
        ...(body.maxZoom !== undefined && { maxZoom: body.maxZoom }),
        ...(body.minZoom !== undefined && { minZoom: body.minZoom }),
        ...(body.opacity !== undefined && { opacity: body.opacity }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.isDefault !== undefined && { isDefault: body.isDefault }),
        ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
        ...(body.subdomains !== undefined && { subdomains: body.subdomains }),
        ...(body.previewUrl !== undefined && { previewUrl: body.previewUrl }),
        ...(body.group !== undefined && { group: body.group }),
      },
    })

    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Failed to update tile layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update tile layer' },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/map-tile-layers/:id — Delete tile layer
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const layer = await db.mapTileLayer.findUnique({ where: { id } })

    if (!layer) {
      return NextResponse.json(
        { success: false, error: 'Tile layer not found' },
        { status: 404 }
      )
    }

    await db.mapTileLayer.delete({ where: { id } })

    return NextResponse.json({ success: true, message: 'Tile layer deleted' })
  } catch (error) {
    console.error('Failed to delete tile layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to delete tile layer' },
      { status: 500 }
    )
  }
}
