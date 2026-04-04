import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { seedMapLayers } from '@/lib/seed-map-layers'

interface MapLayerConfig {
  id: string
  name: string
  layerType: string
  url: string
  attribution: string
  maxZoom: number
  minZoom: number
  opacity: number
  isDefault: boolean
  subdomains: string
  previewUrl: string
  group: string
}

interface OverlayProviderConfig {
  id: string
  name: string
  providerType: string
  category: string
  iconColor: string
  icon: string
  clusteringEnabled: boolean
  clusterRadius: number
  visibleByDefault: boolean
}

// GET /api/map/config — Public endpoint: returns active tile layers + overlay configs
export async function GET() {
  try {
    // Seed default layers if none exist
    await seedMapLayers()

    // Fetch active tile layers
    const tileLayers = await db.mapTileLayer.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    })

    // Fetch active overlay layers
    const overlayLayers = await db.mapOverlayLayer.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    })

    // Split tile layers into base and overlay
    const baseLayers: MapLayerConfig[] = tileLayers
      .filter((l) => l.layerType === 'base')
      .map((l) => ({
        id: l.id,
        name: l.name,
        layerType: l.layerType,
        url: l.url,
        attribution: l.attribution,
        maxZoom: l.maxZoom,
        minZoom: l.minZoom,
        opacity: l.opacity,
        isDefault: l.isDefault,
        subdomains: l.subdomains,
        previewUrl: l.previewUrl,
        group: l.group,
      }))

    const tileOverlayLayers: MapLayerConfig[] = tileLayers
      .filter((l) => l.layerType === 'overlay')
      .map((l) => ({
        id: l.id,
        name: l.name,
        layerType: l.layerType,
        url: l.url,
        attribution: l.attribution,
        maxZoom: l.maxZoom,
        minZoom: l.minZoom,
        opacity: l.opacity,
        isDefault: l.isDefault,
        subdomains: l.subdomains,
        previewUrl: l.previewUrl,
        group: l.group,
      }))

    // Build overlay provider configs for client
    const overlayProviders: OverlayProviderConfig[] = overlayLayers.map((l) => ({
      id: l.id,
      name: l.name,
      providerType: l.providerType,
      category: l.category,
      iconColor: l.iconColor,
      icon: l.icon,
      clusteringEnabled: l.clusteringEnabled,
      clusterRadius: l.clusterRadius,
      visibleByDefault: l.visibleByDefault,
    }))

    return NextResponse.json({
      success: true,
      data: {
        baseLayers,
        overlayLayers: tileOverlayLayers,
        overlayProviders,
      },
    })
  } catch (error) {
    console.error('Failed to get map config:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get map config' },
      { status: 500 }
    )
  }
}
