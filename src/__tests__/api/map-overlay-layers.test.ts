/**
 * Test suite for /api/admin/map-overlay-layers CRUD API and
 * GET /api/map/overlay/:id (US-21 related)
 *
 * Validates overlay layer management:
 * - GET /api/admin/map-overlay-layers returns array
 * - POST creates new overlay (name required)
 * - PUT /:id updates overlay
 * - DELETE /:id deletes overlay
 * - GET /api/map/overlay/:id returns overlay data items
 */

const BASE_URL = 'http://localhost:3000'

describe('Overlay Layers CRUD API', () => {
  let createdOverlayId: string

  describe('GET /api/admin/map-overlay-layers', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`)
      expect(res.status).toBe(200)
    })

    it('returns success: true with data array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(Array.isArray(body.data)).toBe(true)
    })

    it('each overlay has required fields', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`)
      const body = await res.json()
      const layers = body.data as Array<Record<string, unknown>>

      const requiredFields = ['id', 'name', 'providerType', 'config', 'iconColor', 'icon', 'isActive', 'clusteringEnabled', 'clusterRadius', 'visibleByDefault']

      for (const layer of layers) {
        for (const field of requiredFields) {
          expect(layer).toHaveProperty(field)
        }
      }
    })
  })

  describe('POST /api/admin/map-overlay-layers', () => {
    it('creates a new overlay layer with name', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Test Overlay ${Date.now()}`,
          providerType: 'rest_api',
          config: { baseUrl: '/api/maritime/notices/geojson' },
          category: 'test',
          iconColor: '#ff0000',
          icon: 'circle',
          clusteringEnabled: true,
          clusterRadius: 50,
          visibleByDefault: true,
        }),
      })
      expect(res.status).toBe(201)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data).toBeDefined()
      expect(body.data.name).toContain('Test Overlay')
      expect(body.data.providerType).toBe('rest_api')
      expect(body.data.id).toBeDefined()

      createdOverlayId = body.data.id
    })

    it('creates overlay with static provider type', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Static Overlay ${Date.now()}`,
          providerType: 'static',
          category: 'notices',
        }),
      })
      expect(res.status).toBe(201)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.providerType).toBe('static')
    })

    it('fails with 400 when name is missing', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerType: 'rest_api',
        }),
      })
      expect(res.status).toBe(400)

      const body = await res.json()
      expect(body.success).toBe(false)
      expect(body.error).toContain('name')
    })
  })

  describe('GET /api/admin/map-overlay-layers/:id', () => {
    it('returns 404 for non-existent overlay', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/nonexistent-id-12345`)
      expect(res.status).toBe(404)
    })

    it('returns the created overlay by id', async () => {
      if (!createdOverlayId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/${createdOverlayId}`)
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.id).toBe(createdOverlayId)
      expect(body.data.name).toContain('Test Overlay')
    })
  })

  describe('PUT /api/admin/map-overlay-layers/:id', () => {
    it('updates an existing overlay', async () => {
      if (!createdOverlayId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/${createdOverlayId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Updated Overlay ${Date.now()}`,
          iconColor: '#00ff00',
          clusterRadius: 60,
        }),
      })
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.name).toContain('Updated Overlay')
      expect(body.data.iconColor).toBe('#00ff00')
      expect(body.data.clusterRadius).toBe(60)
    })

    it('returns 404 for non-existent overlay update', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/nonexistent-id-12345`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Updated' }),
      })
      expect(res.status).toBe(404)
    })
  })

  describe('DELETE /api/admin/map-overlay-layers/:id', () => {
    it('deletes an existing overlay', async () => {
      if (!createdOverlayId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/${createdOverlayId}`, {
        method: 'DELETE',
      })
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
    })

    it('returns 404 for deleting non-existent overlay', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-overlay-layers/nonexistent-id-12345`, {
        method: 'DELETE',
      })
      expect(res.status).toBe(404)
    })
  })

  describe('GET /api/map/overlay/:id', () => {
    it('returns 404 for non-existent overlay', async () => {
      const res = await fetch(`${BASE_URL}/api/map/overlay/nonexistent-id-12345`)
      expect(res.status).toBe(404)
    })

    it('returns overlay data items for a rest_api provider', async () => {
      // First create a rest_api overlay to test against
      const createRes = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `GeoJSON Overlay ${Date.now()}`,
          providerType: 'rest_api',
          config: { baseUrl: '/api/maritime/notices/geojson' },
        }),
      })
      const createBody = await createRes.json()
      const overlayId = createBody.data.id

      // Fetch overlay data
      const res = await fetch(`${BASE_URL}/api/map/overlay/${overlayId}`)
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data).toBeDefined()
      expect(body.data).toHaveProperty('items')
      expect(body.data).toHaveProperty('total')
      expect(body.data).toHaveProperty('page')
      expect(body.data).toHaveProperty('pageSize')
      expect(Array.isArray(body.data.items)).toBe(true)

      // Clean up
      await fetch(`${BASE_URL}/api/admin/map-overlay-layers/${overlayId}`, {
        method: 'DELETE',
      })
    })

    it('returns empty items for memory provider type', async () => {
      const createRes = await fetch(`${BASE_URL}/api/admin/map-overlay-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Memory Overlay ${Date.now()}`,
          providerType: 'memory',
        }),
      })
      const createBody = await createRes.json()
      const overlayId = createBody.data.id

      const res = await fetch(`${BASE_URL}/api/map/overlay/${overlayId}`)
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.items).toEqual([])

      // Clean up
      await fetch(`${BASE_URL}/api/admin/map-overlay-layers/${overlayId}`, {
        method: 'DELETE',
      })
    })
  })
})
