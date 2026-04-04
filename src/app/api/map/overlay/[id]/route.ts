import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

interface MapItem {
  id: string
  type: string
  title: string
  summary: string
  latitude: number | null
  longitude: number | null
  properties: Record<string, unknown>
}

// GET /api/map/overlay/:id — Fetch items for an overlay layer (delegates to provider)
// Query params: ?bounds=sw_lat,sw_lng,ne_lat,ne_lng&search=&page=&pageSize=
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // Get overlay layer config
    const overlayLayer = await db.mapOverlayLayer.findUnique({
      where: { id },
    })

    if (!overlayLayer || !overlayLayer.isActive) {
      return NextResponse.json(
        { success: false, error: 'Overlay layer not found or inactive' },
        { status: 404 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const bounds = searchParams.get('bounds') // "sw_lat,sw_lng,ne_lat,ne_lng"
    const search = searchParams.get('search') || ''
    const page = parseInt(searchParams.get('page') || '1', 10)
    const pageSize = parseInt(searchParams.get('pageSize') || '50', 10)

    // Parse config
    let config: Record<string, unknown> = {}
    try {
      config = JSON.parse(overlayLayer.config)
    } catch {
      // use default empty config
    }

    // Delegate to provider type
    let items: MapItem[] = []
    let total = 0

    switch (overlayLayer.providerType) {
      case 'rest_api': {
        const result = await fetchRestApiItems(config, bounds, search, page, pageSize)
        items = result.items
        total = result.total
        break
      }
      case 'static': {
        const result = await fetchStaticItems(config, bounds, search)
        items = result.items
        total = result.total
        break
      }
      case 'memory': {
        // In-memory provider — return empty for now
        items = []
        total = 0
        break
      }
      case 'websocket': {
        // WebSocket provider — return connection info, not items
        items = []
        total = 0
        break
      }
      default: {
        return NextResponse.json(
          { success: false, error: `Unknown provider type: ${overlayLayer.providerType}` },
          { status: 400 }
        )
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        items,
        total,
        page,
        pageSize,
      },
    })
  } catch (error) {
    console.error('Failed to fetch overlay data:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to fetch overlay data' },
      { status: 500 }
    )
  }
}

// REST API provider: fetch from internal API endpoints
async function fetchRestApiItems(
  config: Record<string, unknown>,
  bounds: string | null,
  search: string,
  page: number,
  pageSize: number
): Promise<{ items: MapItem[]; total: number }> {
  const baseUrl = (config.baseUrl as string) || '/api/maritime/notices/geojson'
  const method = (config.method as string) || 'GET'
  const headers = (config.headers as Record<string, string>) || {}

  try {
    const url = new URL(baseUrl, 'http://localhost:3000')

    // Add query params
    if (bounds) {
      url.searchParams.set('bounds', bounds)
    }
    if (search) {
      url.searchParams.set('search', search)
    }
    if (page > 1) {
      url.searchParams.set('page', String(page))
    }
    url.searchParams.set('pageSize', String(pageSize))

    const fetchOptions: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    }

    const response = await fetch(url.toString(), fetchOptions)
    if (!response.ok) {
      return { items: [], total: 0 }
    }

    const data = await response.json()

    // Handle GeoJSON response
    if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {
      const items: MapItem[] = data.features.map((feature: Record<string, unknown>, index: number) => {
        const geometry = feature.geometry as Record<string, unknown> | undefined
        const properties = (feature.properties as Record<string, unknown>) || {}
        const coords = (geometry?.coordinates as number[]) || []

        return {
          id: (properties.id as string) || `feature-${index}`,
          type: (properties.noticeType as string) || 'marker',
          title: (properties.title as string) || '',
          summary: (properties.summary as string) || '',
          latitude: coords[1] ?? properties.latitude ?? null,
          longitude: coords[0] ?? properties.longitude ?? null,
          properties,
        }
      })

      return { items, total: items.length }
    }

    // Handle standard array response
    if (Array.isArray(data.data)) {
      const items: MapItem[] = data.data.map((item: Record<string, unknown>) => ({
        id: (item.id as string) || '',
        type: (item.noticeType as string) || 'marker',
        title: (item.title as string) || '',
        summary: (item.summary as string) || '',
        latitude: (item.latitude as number) ?? null,
        longitude: (item.longitude as number) ?? null,
        properties: item,
      }))

      return { items, total: data.total ?? items.length }
    }

    return { items: [], total: 0 }
  } catch (error) {
    console.error('REST API provider error:', error)
    return { items: [], total: 0 }
  }
}

// Static provider: return items from MaritimeNotice based on filters
async function fetchStaticItems(
  config: Record<string, unknown>,
  bounds: string | null,
  search: string
): Promise<{ items: MapItem[]; total: number }> {
  const where: Record<string, unknown> = { status: 'active' }

  // Search filter
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { summary: { contains: search } },
      { seaArea: { contains: search } },
      { country: { contains: search } },
    ]
  }

  // Category filter
  if (config.category) {
    where.noticeType = config.category
  }

  // Bounds filter
  if (bounds) {
    const [swLat, swLng, neLat, neLng] = bounds.split(',').map(Number)
    if (!isNaN(swLat) && !isNaN(swLng) && !isNaN(neLat) && !isNaN(neLng)) {
      where.latitude = { gte: swLat, lte: neLat }
      where.longitude = { gte: swLng, lte: neLng }
    }
  }

  const notices = await db.maritimeNotice.findMany({
    where,
    orderBy: { publishedAt: 'desc' },
    take: 200,
  })

  const items: MapItem[] = notices.map((notice) => ({
    id: notice.id,
    type: notice.noticeType,
    title: notice.title,
    summary: notice.summary,
    latitude: notice.latitude,
    longitude: notice.longitude,
    properties: {
      severity: notice.severity,
      seaArea: notice.seaArea,
      country: notice.country,
      publishedAt: notice.publishedAt,
      sourceName: notice.sourceName,
      confidence: notice.confidence,
    },
  }))

  return { items, total: items.length }
}
