/**
 * Test suite for /api/admin/map-tile-layers CRUD API (US-20 related)
 *
 * Validates tile layer management:
 * - GET returns array of tile layers
 * - POST creates a new layer with required fields (name, url)
 * - POST fails without name or url (400)
 * - PUT /:id updates a layer
 * - DELETE /:id deletes a layer
 * - GET /:id returns 404 for non-existent layer
 */

const BASE_URL = 'http://localhost:3000'

describe('Tile Layers CRUD API', () => {
  let createdLayerId: string

  describe('GET /api/admin/map-tile-layers', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`)
      expect(res.status).toBe(200)
    })

    it('returns success: true with data array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(Array.isArray(body.data)).toBe(true)
    })

    it('returns layers sorted by sortOrder', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`)
      const body = await res.json()
      const layers = body.data as Array<{ sortOrder: number }>

      // Verify layers are sorted by sortOrder ascending
      for (let i = 1; i < layers.length; i++) {
        expect(layers[i].sortOrder).toBeGreaterThanOrEqual(layers[i - 1].sortOrder)
      }
    })
  })

  describe('POST /api/admin/map-tile-layers', () => {
    it('creates a new tile layer with name and url', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Test Layer ${Date.now()}`,
          url: 'https://test.example.com/{z}/{x}/{y}.png',
          layerType: 'base',
          maxZoom: 18,
          minZoom: 0,
          opacity: 0.8,
          group: 'test',
        }),
      })
      expect(res.status).toBe(201)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data).toBeDefined()
      expect(body.data.name).toContain('Test Layer')
      expect(body.data.url).toContain('test.example.com')
      expect(body.data.id).toBeDefined()

      createdLayerId = body.data.id
    })

    it('fails with 400 when name is missing', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://test.example.com/{z}/{x}/{y}.png',
        }),
      })
      expect(res.status).toBe(400)

      const body = await res.json()
      expect(body.success).toBe(false)
      expect(body.error).toContain('name')
    })

    it('fails with 400 when url is missing', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test Layer No URL',
        }),
      })
      expect(res.status).toBe(400)

      const body = await res.json()
      expect(body.success).toBe(false)
      expect(body.error).toContain('url')
    })
  })

  describe('GET /api/admin/map-tile-layers/:id', () => {
    it('returns 404 for non-existent layer', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/nonexistent-id-12345`)
      expect(res.status).toBe(404)

      const body = await res.json()
      expect(body.success).toBe(false)
    })

    it('returns the created layer by id', async () => {
      if (!createdLayerId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/${createdLayerId}`)
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.id).toBe(createdLayerId)
      expect(body.data.name).toContain('Test Layer')
    })
  })

  describe('PUT /api/admin/map-tile-layers/:id', () => {
    it('updates an existing layer', async () => {
      if (!createdLayerId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/${createdLayerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Updated Test Layer ${Date.now()}`,
          opacity: 0.5,
        }),
      })
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.data.name).toContain('Updated Test Layer')
      expect(body.data.opacity).toBe(0.5)
    })

    it('returns 404 for non-existent layer update', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/nonexistent-id-12345`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Updated' }),
      })
      expect(res.status).toBe(404)
    })
  })

  describe('DELETE /api/admin/map-tile-layers/:id', () => {
    it('deletes an existing layer', async () => {
      if (!createdLayerId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/${createdLayerId}`, {
        method: 'DELETE',
      })
      expect(res.status).toBe(200)

      const body = await res.json()
      expect(body.success).toBe(true)
    })

    it('returns 404 for deleting non-existent layer', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/nonexistent-id-12345`, {
        method: 'DELETE',
      })
      expect(res.status).toBe(404)
    })

    it('layer no longer exists after deletion', async () => {
      if (!createdLayerId) return
      const res = await fetch(`${BASE_URL}/api/admin/map-tile-layers/${createdLayerId}`)
      expect(res.status).toBe(404)
    })
  })
})
