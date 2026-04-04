/**
 * Test suite for GET /api/map/config (US-20 related)
 *
 * Validates that the public map configuration endpoint returns:
 * - baseLayers with required fields (id, name, layerType, url, maxZoom, minZoom, opacity)
 * - overlayLayers (tile overlay layers)
 * - overlayProviders with required fields
 * - At least one base layer has isDefault=true
 * - Response structure: { success: true, data: { baseLayers, overlayLayers, overlayProviders } }
 */

const BASE_URL = 'http://localhost:3000'

describe('GET /api/map/config', () => {
  let configData: {
    success: boolean
    data: {
      baseLayers: Array<{
        id: string
        name: string
        layerType: string
        url: string
        maxZoom: number
        minZoom: number
        opacity: number
        isDefault: boolean
        group: string
      }>
      overlayLayers: Array<Record<string, unknown>>
      overlayProviders: Array<{
        id: string
        name: string
        providerType: string
        category: string
        iconColor: string
        icon: string
        clusteringEnabled: boolean
        clusterRadius: number
        visibleByDefault: boolean
      }>
    }
  }

  beforeAll(async () => {
    const res = await fetch(`${BASE_URL}/api/map/config`)
    if (!res.ok) {
      throw new Error(`Failed to fetch map config: ${res.status} ${await res.text()}`)
    }
    configData = await res.json()
  })

  it('returns HTTP 200', async () => {
    const res = await fetch(`${BASE_URL}/api/map/config`)
    expect(res.status).toBe(200)
  })

  it('returns success: true', () => {
    expect(configData.success).toBe(true)
  })

  it('returns data object with baseLayers, overlayLayers, overlayProviders', () => {
    expect(configData.data).toBeDefined()
    expect(Array.isArray(configData.data.baseLayers)).toBe(true)
    expect(Array.isArray(configData.data.overlayLayers)).toBe(true)
    expect(Array.isArray(configData.data.overlayProviders)).toBe(true)
  })

  describe('baseLayers', () => {
    it('has at least one base layer', () => {
      expect(configData.data.baseLayers.length).toBeGreaterThanOrEqual(1)
    })

    it('each base layer has required fields', () => {
      const requiredFields = ['id', 'name', 'layerType', 'url', 'maxZoom', 'minZoom', 'opacity'] as const

      for (const layer of configData.data.baseLayers) {
        for (const field of requiredFields) {
          expect(layer).toHaveProperty(field)
          expect(layer[field]).toBeDefined()
        }
      }
    })

    it('each base layer has valid layerType "base"', () => {
      for (const layer of configData.data.baseLayers) {
        expect(layer.layerType).toBe('base')
      }
    })

    it('each base layer has valid maxZoom and minZoom (numbers)', () => {
      for (const layer of configData.data.baseLayers) {
        expect(typeof layer.maxZoom).toBe('number')
        expect(typeof layer.minZoom).toBe('number')
        expect(layer.maxZoom).toBeGreaterThan(layer.minZoom)
      }
    })

    it('each base layer has opacity between 0 and 1', () => {
      for (const layer of configData.data.baseLayers) {
        expect(layer.opacity).toBeGreaterThanOrEqual(0)
        expect(layer.opacity).toBeLessThanOrEqual(1)
      }
    })

    it('has at least one layer with isDefault=true', () => {
      const defaultLayers = configData.data.baseLayers.filter((l) => l.isDefault === true)
      expect(defaultLayers.length).toBeGreaterThanOrEqual(1)
    })

    it('layers have a group field for categorization', () => {
      for (const layer of configData.data.baseLayers) {
        expect(typeof layer.group).toBe('string')
      }
    })

    it('layers have a valid URL string', () => {
      for (const layer of configData.data.baseLayers) {
        expect(typeof layer.url).toBe('string')
        expect(layer.url.length).toBeGreaterThan(0)
      }
    })
  })

  describe('overlayProviders', () => {
    it('returns an array (may be empty)', () => {
      expect(Array.isArray(configData.data.overlayProviders)).toBe(true)
    })

    it('each overlay provider has required fields when present', () => {
      const requiredFields = ['id', 'name', 'providerType', 'category', 'iconColor', 'icon', 'clusteringEnabled', 'clusterRadius', 'visibleByDefault'] as const

      for (const provider of configData.data.overlayProviders) {
        for (const field of requiredFields) {
          expect(provider).toHaveProperty(field)
        }
      }
    })

    it('each overlay provider has a valid providerType', () => {
      const validTypes = ['rest_api', 'static', 'websocket', 'memory']
      for (const provider of configData.data.overlayProviders) {
        expect(validTypes).toContain(provider.providerType)
      }
    })
  })
})
