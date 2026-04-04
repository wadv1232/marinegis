/**
 * Test suite for core maritime APIs (US-01, US-04 related)
 *
 * Validates:
 * - GET /api/maritime/notices returns notices with pagination
 * - GET /api/maritime/notices?limit=5 respects limit
 * - GET /api/maritime/stats returns statistics
 * - GET /api/maritime/notices/geojson returns GeoJSON FeatureCollection
 */

const BASE_URL = 'http://localhost:3000'

describe('Maritime API', () => {
  describe('GET /api/maritime/notices', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices`)
      expect(res.status).toBe(200)
    })

    it('returns notices array with pagination fields', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices`)
      const body = await res.json()

      expect(Array.isArray(body.notices)).toBe(true)
      expect(typeof body.total).toBe('number')
      expect(typeof body.limit).toBe('number')
      expect(typeof body.offset).toBe('number')
    })

    it('respects limit query parameter', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?limit=5`)
      const body = await res.json()

      expect(body.limit).toBe(5)
      expect(body.notices.length).toBeLessThanOrEqual(5)
    })

    it('returns notices with essential fields', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?limit=3`)
      const body = await res.json()

      for (const notice of body.notices) {
        expect(notice).toHaveProperty('id')
        expect(notice).toHaveProperty('title')
        expect(notice).toHaveProperty('noticeType')
        expect(notice).toHaveProperty('severity')
        expect(notice).toHaveProperty('publishedAt')
      }
    })

    it('supports search query parameter', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?search=warning`)
      const body = await res.json()
      // Should not error and should return an array (may be empty)
      expect(Array.isArray(body.notices)).toBe(true)
      expect(typeof body.total).toBe('number')
    })

    it('supports filtering by noticeType', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?noticeType=navigational_warning`)
      const body = await res.json()
      expect(Array.isArray(body.notices)).toBe(true)
    })

    it('supports filtering by severity', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?severity=warning`)
      const body = await res.json()
      expect(Array.isArray(body.notices)).toBe(true)
    })

    it('returns stats within response', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices?limit=5`)
      const body = await res.json()

      expect(body.stats).toBeDefined()
      expect(typeof body.stats.emergencyCount).toBe('number')
      expect(typeof body.stats.totalWithCoords).toBe('number')
    })

    it('supports offset for pagination', async () => {
      const resPage1 = await fetch(`${BASE_URL}/api/maritime/notices?limit=3&offset=0`)
      const resPage2 = await fetch(`${BASE_URL}/api/maritime/notices?limit=3&offset=3`)
      const body1 = await resPage1.json()
      const body2 = await resPage2.json()

      expect(body1.offset).toBe(0)
      expect(body2.offset).toBe(3)
    })
  })

  describe('GET /api/maritime/stats', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      expect(res.status).toBe(200)
    })

    it('returns success: true', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()
      expect(body.success).toBe(true)
    })

    it('returns totalNotices as a number', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()
      expect(typeof body.totalNotices).toBe('number')
      expect(body.totalNotices).toBeGreaterThanOrEqual(0)
    })

    it('returns byType as an object with notice type counts', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()

      expect(typeof body.byType).toBe('object')
      expect(body.byType).not.toBeNull()

      // Each key should map to a number
      for (const [key, value] of Object.entries(body.byType)) {
        expect(typeof key).toBe('string')
        expect(typeof value).toBe('number')
      }
    })

    it('returns bySeverity as an object with severity counts', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()

      expect(typeof body.bySeverity).toBe('object')
      expect(body.bySeverity).not.toBeNull()

      for (const [key, value] of Object.entries(body.bySeverity)) {
        expect(typeof key).toBe('string')
        expect(typeof value).toBe('number')
      }
    })

    it('returns byCountry as an object with country counts', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()

      expect(typeof body.byCountry).toBe('object')
      expect(body.byCountry).not.toBeNull()
    })

    it('returns recentCount and activeAgents', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()

      expect(typeof body.recentCount).toBe('number')
      expect(typeof body.activeAgents).toBe('number')
    })

    it('returns topSources as an array', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/stats`)
      const body = await res.json()

      expect(Array.isArray(body.topSources)).toBe(true)
    })
  })

  describe('GET /api/maritime/notices/geojson', () => {
    it('returns HTTP 200', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson`)
      expect(res.status).toBe(200)
    })

    it('returns a valid GeoJSON FeatureCollection', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson`)
      const body = await res.json()

      expect(body.type).toBe('FeatureCollection')
      expect(Array.isArray(body.features)).toBe(true)
    })

    it('each feature has Point geometry', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson`)
      const body = await res.json()

      for (const feature of body.features) {
        expect(feature.type).toBe('Feature')
        expect(feature.geometry).toBeDefined()
        expect(feature.geometry.type).toBe('Point')
        expect(Array.isArray(feature.geometry.coordinates)).toBe(true)
        expect(feature.geometry.coordinates.length).toBe(2) // [lng, lat]
      }
    })

    it('each feature has properties with required fields', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson`)
      const body = await res.json()

      const requiredProps = ['id', 'title', 'noticeType', 'severity']

      for (const feature of body.features) {
        expect(feature.properties).toBeDefined()
        for (const prop of requiredProps) {
          expect(feature.properties).toHaveProperty(prop)
        }
      }
    })

    it('supports filtering by bbox', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson?bbox=0,0,180,90`)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.type).toBe('FeatureCollection')
    })

    it('supports filtering by severity', async () => {
      const res = await fetch(`${BASE_URL}/api/maritime/notices/geojson?severity=warning`)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.type).toBe('FeatureCollection')
    })
  })
})
