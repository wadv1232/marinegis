import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/admin/map-tile-layers — List all tile layers sorted by sortOrder
export async function GET() {
  try {
    const layers = await db.mapTileLayer.findMany({
      orderBy: { sortOrder: 'asc' },
    })
    return NextResponse.json({ success: true, data: layers })
  } catch (error) {
    console.error('Failed to list tile layers:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to list tile layers' },
      { status: 500 }
    )
  }
}

// POST /api/admin/map-tile-layers — Create a new tile layer
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      layerType = 'base',
      url,
      attribution = '',
      maxZoom = 18,
      minZoom = 0,
      opacity = 1,
      isActive = true,
      isDefault = false,
      sortOrder = 0,
      subdomains = 'abc',
      previewUrl = '',
      group = 'default',
    } = body

    if (!name || !url) {
      return NextResponse.json(
        { success: false, error: 'name and url are required' },
        { status: 400 }
      )
    }

    const layer = await db.mapTileLayer.create({
      data: {
        name,
        layerType,
        url,
        attribution,
        maxZoom,
        minZoom,
        opacity,
        isActive,
        isDefault,
        sortOrder,
        subdomains,
        previewUrl,
        group,
      },
    })

    return NextResponse.json({ success: true, data: layer }, { status: 201 })
  } catch (error) {
    console.error('Failed to create tile layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create tile layer' },
      { status: 500 }
    )
  }
}

// PUT /api/admin/map-tile-layers — Bulk update sort order
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { items } = body as { items: { id: string; sortOrder: number }[] }

    if (!Array.isArray(items)) {
      return NextResponse.json(
        { success: false, error: 'items array is required' },
        { status: 400 }
      )
    }

    // Update sort order for each item
    await Promise.all(
      items.map((item) =>
        db.mapTileLayer.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    )

    return NextResponse.json({ success: true, message: 'Sort order updated' })
  } catch (error) {
    console.error('Failed to update tile layer sort order:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update sort order' },
      { status: 500 }
    )
  }
}
