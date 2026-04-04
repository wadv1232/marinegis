import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { seedMapLayers } from '@/lib/seed-map-layers'

// GET /api/admin/map-overlay-layers — List all overlay layers
export async function GET() {
  try {
    const layers = await db.mapOverlayLayer.findMany({
      orderBy: { sortOrder: 'asc' },
    })
    return NextResponse.json({ success: true, data: layers })
  } catch (error) {
    console.error('Failed to list overlay layers:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to list overlay layers' },
      { status: 500 }
    )
  }
}

// POST /api/admin/map-overlay-layers — Create new overlay layer
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      providerType = 'rest_api',
      config = '{}',
      category = '',
      iconColor = '#3b82f6',
      icon = 'circle',
      isActive = true,
      isDefault = false,
      sortOrder = 0,
      clusteringEnabled = true,
      clusterRadius = 40,
      visibleByDefault = true,
    } = body

    if (!name) {
      return NextResponse.json(
        { success: false, error: 'name is required' },
        { status: 400 }
      )
    }

    const layer = await db.mapOverlayLayer.create({
      data: {
        name,
        providerType,
        config: typeof config === 'object' ? JSON.stringify(config) : config,
        category,
        iconColor,
        icon,
        isActive,
        isDefault,
        sortOrder,
        clusteringEnabled,
        clusterRadius,
        visibleByDefault,
      },
    })

    return NextResponse.json({ success: true, data: layer }, { status: 201 })
  } catch (error) {
    console.error('Failed to create overlay layer:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create overlay layer' },
      { status: 500 }
    )
  }
}
