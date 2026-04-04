/**
 * Test suite for admin APIs (US-14 related)
 *
 * Validates:
 * - GET /api/admin/stats returns admin statistics
 * - GET /api/admin/sources returns sources list
 * - POST /api/admin/sources creates a new source
 * - DELETE /api/admin/sources/:id deletes a source
 * - GET /api/admin/countries returns countries list
 * - GET /api/admin/regions returns regions list
 */

const BASE_URL = 'http://localhost:3000'

describe('Admin API', () => {
  describe('GET /api/admin/stats', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      expect(res.status).toBe(200)
    })

    it('returns success: true', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()
      expect(body.success).toBe(true)
    })

    it('returns stats object with totalNotices', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()

      expect(body.stats).toBeDefined()
      expect(typeof body.stats.totalNotices).toBe('number')
      expect(body.stats.totalNotices).toBeGreaterThanOrEqual(0)
    })

    it('returns sources stats (total, enabled)', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()

      expect(body.stats.sources).toBeDefined()
      expect(typeof body.stats.sources.total).toBe('number')
      expect(typeof body.stats.sources.enabled).toBe('number')
    })

    it('returns agents stats (total, active)', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()

      expect(body.stats.agents).toBeDefined()
      expect(typeof body.stats.agents.total).toBe('number')
      expect(typeof body.stats.agents.active).toBe('number')
    })

    it('returns byType, bySeverity, byCountry groupings', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()

      expect(typeof body.stats.byType).toBe('object')
      expect(typeof body.stats.bySeverity).toBe('object')
      expect(typeof body.stats.byCountry).toBe('object')
    })

    it('returns recentLogs array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/stats`)
      const body = await res.json()

      expect(Array.isArray(body.stats.recentLogs)).toBe(true)
    })
  })

  describe('GET /api/admin/sources', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`)
      expect(res.status).toBe(200)
    })

    it('returns success: true with sources array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`)
      const body = await res.json()

      expect(body.success).toBe(true)
      expect(Array.isArray(body.sources)).toBe(true)
      expect(typeof body.total).toBe('number')
    })

    it('supports pagination (page, limit)', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources?page=1&limit=5`)
      const body = await res.json()

      expect(body.page).toBe(1)
      expect(body.limit).toBe(5)
      expect(body.sources.length).toBeLessThanOrEqual(5)
    })

    it('supports search filter', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources?search=test`)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
    })
  })

  describe('POST /api/admin/sources', () => {
    let createdSourceId: string

    it('creates a new data source', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Test Source ${Date.now()}`,
          country: 'Test Country',
          region: 'Test Region',
          sourceType: 'web_search',
          baseUrl: 'https://example.com',
        }),
      })
      expect(res.status).toBe(201)

      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.source).toBeDefined()
      expect(body.source.name).toContain('Test Source')
      expect(body.source.country).toBe('Test Country')
      expect(body.source.enabled).toBe(true)
      createdSourceId = body.source.id
    })

    it('fails with 400 when name is empty', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '',
        }),
      })
      expect(res.status).toBe(400)

      const body = await res.json()
      expect(body.success).toBe(false)
    })

    it('fails with 400 when name is missing', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      expect(res.status).toBe(400)
    })

    it('fails with 400 for invalid crawlConfig JSON', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Invalid Config Source',
          crawlConfig: 'not valid json{{{',
        }),
      })
      expect(res.status).toBe(400)

      const body = await res.json()
      expect(body.success).toBe(false)
      expect(body.error).toContain('JSON')
    })

    describe('DELETE /api/admin/sources/:id', () => {
      it('deletes the created source', async () => {
        if (!createdSourceId) return
        const res = await fetch(`${BASE_URL}/api/admin/sources/${createdSourceId}`, {
          method: 'DELETE',
        })
        expect(res.status).toBe(200)

        const body = await res.json()
        expect(body.success).toBe(true)
      })

      it('returns 404 for non-existent source', async () => {
        const res = await fetch(`${BASE_URL}/api/admin/sources/nonexistent-id-12345`, {
          method: 'DELETE',
        })
        expect(res.status).toBe(404)
      })
    })
  })

  describe('GET /api/admin/countries', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/countries`)
      expect(res.status).toBe(200)
    })

    it('returns success: true with countries array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/countries`)
      const body = await res.json()

      expect(body.success).toBe(true)
      expect(Array.isArray(body.countries)).toBe(true)
    })

    it('each country has name and noticeCount', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/countries`)
      const body = await res.json()

      for (const country of body.countries) {
        expect(country).toHaveProperty('name')
        expect(country).toHaveProperty('noticeCount')
        expect(typeof country.noticeCount).toBe('number')
        expect(country.noticeCount).toBeGreaterThanOrEqual(0)
      }
    })

    it('countries are sorted alphabetically', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/countries`)
      const body = await res.json()

      const names = body.countries.map((c: { name: string }) => c.name)
      const sorted = [...names].sort()
      expect(names).toEqual(sorted)
    })
  })

  describe('GET /api/admin/regions', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/regions`)
      expect(res.status).toBe(200)
    })

    it('returns success: true with regions array', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/regions`)
      const body = await res.json()

      expect(body.success).toBe(true)
      expect(Array.isArray(body.regions)).toBe(true)
    })

    it('each region has name and noticeCount', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/regions`)
      const body = await res.json()

      for (const region of body.regions) {
        expect(region).toHaveProperty('name')
        expect(region).toHaveProperty('noticeCount')
        expect(typeof region.noticeCount).toBe('number')
        expect(region.noticeCount).toBeGreaterThanOrEqual(0)
      }
    })

    it('regions are sorted alphabetically', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/regions`)
      const body = await res.json()

      const names = body.regions.map((r: { name: string }) => r.name)
      const sorted = [...names].sort()
      expect(names).toEqual(sorted)
    })
  })
})
