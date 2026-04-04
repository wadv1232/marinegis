import { db } from '@/lib/db'

export interface SeedTileLayer {
  name: string
  layerType: string
  url: string
  attribution: string
  maxZoom: number
  minZoom: number
  opacity: number
  isActive: boolean
  isDefault: boolean
  sortOrder: number
  subdomains: string
  previewUrl: string
  group: string
}

export interface SeedOverlayLayer {
  name: string
  providerType: string
  config: string
  category: string
  iconColor: string
  icon: string
  isActive: boolean
  isDefault: boolean
  sortOrder: number
  clusteringEnabled: boolean
  clusterRadius: number
  visibleByDefault: boolean
}

const DEFAULT_TILE_LAYERS: SeedTileLayer[] = [
  {
    name: 'ESRI Ocean Basemap',
    layerType: 'base',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, NAVTEQ, TomTom',
    maxZoom: 18,
    minZoom: 0,
    opacity: 1,
    isActive: true,
    isDefault: true,
    sortOrder: 0,
    subdomains: '',
    previewUrl: '',
    group: 'nautical',
  },
  {
    name: 'OpenStreetMap',
    layerType: 'base',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    minZoom: 0,
    opacity: 1,
    isActive: true,
    isDefault: false,
    sortOrder: 1,
    subdomains: 'abc',
    previewUrl: '',
    group: 'standard',
  },
  {
    name: 'Satellite (ESRI)',
    layerType: 'base',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, Earthstar Geographics',
    maxZoom: 18,
    minZoom: 0,
    opacity: 1,
    isActive: true,
    isDefault: false,
    sortOrder: 2,
    subdomains: '',
    previewUrl: '',
    group: 'imagery',
  },
  {
    name: 'OpenSeaMap Overlay',
    layerType: 'overlay',
    url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openseamap.org">OpenSeaMap</a> contributors',
    maxZoom: 18,
    minZoom: 0,
    opacity: 0.9,
    isActive: true,
    isDefault: true,
    sortOrder: 10,
    subdomains: '',
    previewUrl: '',
    group: 'nautical',
  },
  {
    name: 'Topographic (ESRI)',
    layerType: 'base',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, HERE, Garmin, USGS',
    maxZoom: 18,
    minZoom: 0,
    opacity: 1,
    isActive: true,
    isDefault: false,
    sortOrder: 3,
    subdomains: '',
    previewUrl: '',
    group: 'standard',
  },
]

const DEFAULT_OVERLAY_LAYERS: SeedOverlayLayer[] = [
  {
    name: 'Maritime Notices',
    providerType: 'rest_api',
    config: JSON.stringify({
      baseUrl: '/api/maritime/notices/geojson',
      method: 'GET',
    }),
    category: 'notices',
    iconColor: '#ef4444',
    icon: 'circle',
    isActive: true,
    isDefault: true,
    sortOrder: 0,
    clusteringEnabled: true,
    clusterRadius: 40,
    visibleByDefault: true,
  },
]

export async function seedMapLayers(): Promise<{ tileLayers: number; overlayLayers: number }> {
  // Check if any tile layers exist already
  const existingTileCount = await db.mapTileLayer.count()
  let tileLayersSeeded = 0

  if (existingTileCount === 0) {
    for (const layer of DEFAULT_TILE_LAYERS) {
      await db.mapTileLayer.create({ data: layer })
    }
    tileLayersSeeded = DEFAULT_TILE_LAYERS.length
  }

  // Check if any overlay layers exist already
  const existingOverlayCount = await db.mapOverlayLayer.count()
  let overlayLayersSeeded = 0

  if (existingOverlayCount === 0) {
    for (const layer of DEFAULT_OVERLAY_LAYERS) {
      await db.mapOverlayLayer.create({ data: layer })
    }
    overlayLayersSeeded = DEFAULT_OVERLAY_LAYERS.length
  }

  return { tileLayers: tileLayersSeeded, overlayLayers: overlayLayersSeeded }
}

export { DEFAULT_TILE_LAYERS, DEFAULT_OVERLAY_LAYERS }
