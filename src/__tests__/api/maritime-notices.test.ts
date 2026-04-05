/**
 * API Tests: Maritime Notices
 * User Stories: US-01 (Map Display), US-02 (Filtering), US-04 (Search)
 *
 * Covers:
 *  - GET /api/maritime/notices  (list + filter + search + pagination)
 *  - GET /api/maritime/notices/geojson  (GeoJSON FeatureCollection)
 *  - GET /api/maritime/stats  (aggregate statistics)
 *  - GET /api/maritime/agents  (agent list)
 *  - GET /api/maritime/notices/:id  (single notice)
 *  - POST /api/auth/register  (user registration)
 */
import { describe, it, expect, beforeAll } from 'vitest';

const BASE = 'http://localhost:3000';

// ---------------------------------------------------------------------------
// GET /api/maritime/notices
// ---------------------------------------------------------------------------
describe('GET /api/maritime/notices', () => {
  it('should return 200 and array of notices', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?limit=10`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.notices)).toBe(true);
    expect(typeof data.total).toBe('number');
    expect(typeof data.limit).toBe('number');
  });

  it('should respect limit parameter', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?limit=5`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.notices.length).toBeLessThanOrEqual(5);
    expect(data.limit).toBe(5);
  });

  it('should respect offset parameter', async () => {
    const first = await fetch(`${BASE}/api/maritime/notices?limit=2`);
    const firstData = await first.json();
    const second = await fetch(`${BASE}/api/maritime/notices?limit=2&offset=1`);
    const secondData = await second.json();
    // If there are >= 2 notices, the sets should differ (second skips the first item)
    if (firstData.notices.length >= 2) {
      expect(secondData.notices[0]?.id).toBe(firstData.notices[1]?.id);
    }
  });

  it('should filter by noticeType', async () => {
    const res = await fetch(
      `${BASE}/api/maritime/notices?limit=100&noticeType=piracy_warning`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    for (const n of data.notices) {
      expect(n.noticeType).toBe('piracy_warning');
    }
  });

  it('should filter by severity', async () => {
    const res = await fetch(
      `${BASE}/api/maritime/notices?limit=100&severity=emergency`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    for (const n of data.notices) {
      expect(n.severity).toBe('emergency');
    }
  });

  it('should filter by country (contains)', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?limit=100&country=International`);
    expect(res.status).toBe(200);
    const data = await res.json();
    for (const n of data.notices) {
      expect(n.country).toContain('International');
    }
  });

  it('should search by keyword across title/summary/seaArea/referenceId', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?search=piracy`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.notices)).toBe(true);
    // Every returned notice should match the search term in at least one field
    for (const n of data.notices) {
      const matches =
        (n.title && n.title.toLowerCase().includes('piracy')) ||
        (n.summary && n.summary.toLowerCase().includes('piracy')) ||
        (n.seaArea && n.seaArea.toLowerCase().includes('piracy')) ||
        (n.referenceId && n.referenceId.toLowerCase().includes('piracy'));
      expect(matches).toBe(true);
    }
  });

  it('should return empty array for non-matching search', async () => {
    const res = await fetch(
      `${BASE}/api/maritime/notices?search=zzz_nonexistent_xyz_999`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.notices).toHaveLength(0);
    expect(data.total).toBe(0);
  });

  it('should return notices with required fields', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?limit=1`);
    expect(res.status).toBe(200);
    const data = await res.json();
    if (data.notices.length > 0) {
      const notice = data.notices[0];
      expect(notice).toHaveProperty('id');
      expect(notice).toHaveProperty('title');
      expect(notice).toHaveProperty('noticeType');
      expect(notice).toHaveProperty('severity');
      expect(notice).toHaveProperty('status');
    }
  });

  it('should include embedded stats (emergencyCount, totalWithCoords)', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices?limit=1`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.stats).toBeDefined();
    expect(typeof data.stats.emergencyCount).toBe('number');
    expect(typeof data.stats.totalWithCoords).toBe('number');
  });
});

// ---------------------------------------------------------------------------
// GET /api/maritime/notices/geojson
// ---------------------------------------------------------------------------
describe('GET /api/maritime/notices/geojson', () => {
  it('should return valid GeoJSON FeatureCollection', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/geojson`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.type).toBe('FeatureCollection');
    expect(Array.isArray(data.features)).toBe(true);
  });

  it('should have features with geometry and properties', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/geojson`);
    const data = await res.json();
    if (data.features.length > 0) {
      const feature = data.features[0];
      expect(feature.type).toBe('Feature');
      expect(feature).toHaveProperty('geometry');
      expect(feature).toHaveProperty('properties');

      // geometry should be a Point with [lng, lat] coordinates
      expect(feature.geometry.type).toBe('Point');
      expect(Array.isArray(feature.geometry.coordinates)).toBe(true);
      expect(feature.geometry.coordinates.length).toBe(2);

      // properties should have required fields
      expect(feature.properties).toHaveProperty('id');
      expect(feature.properties).toHaveProperty('title');
      expect(feature.properties).toHaveProperty('noticeType');
      expect(feature.properties).toHaveProperty('severity');
    }
  });

  it('should only include notices that have coordinates', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/geojson`);
    const data = await res.json();
    for (const feature of data.features) {
      expect(feature.geometry.coordinates[0]).not.toBeNull();
      expect(feature.geometry.coordinates[1]).not.toBeNull();
    }
  });

  it('should support bbox filter', async () => {
    // bbox format: lng1,lat1,lng2,lat2  — use a very large bbox to get all
    const res = await fetch(
      `${BASE}/api/maritime/notices/geojson?bbox=-180,-90,180,90`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.type).toBe('FeatureCollection');
  });
});

// ---------------------------------------------------------------------------
// GET /api/maritime/stats
// ---------------------------------------------------------------------------
describe('GET /api/maritime/stats', () => {
  it('should return statistics with expected shape', async () => {
    const res = await fetch(`${BASE}/api/maritime/stats`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(typeof data.totalNotices).toBe('number');
    expect(data).toHaveProperty('byType');
    expect(data).toHaveProperty('bySeverity');
    expect(data).toHaveProperty('byCountry');
    expect(typeof data.recentCount).toBe('number');
    expect(typeof data.activeAgents).toBe('number');
    expect(Array.isArray(data.topSources)).toBe(true);
  });

  it('should have correct totals', async () => {
    const res = await fetch(`${BASE}/api/maritime/stats`);
    const data = await res.json();
    // Sum of byType counts should equal totalNotices
    const typeSum = Object.values(data.byType as Record<string, number>).reduce(
      (a, b) => a + b,
      0,
    );
    expect(typeSum).toBe(data.totalNotices);
  });
});

// ---------------------------------------------------------------------------
// GET /api/maritime/agents
// ---------------------------------------------------------------------------
describe('GET /api/maritime/agents', () => {
  it('should return agents list', async () => {
    const res = await fetch(`${BASE}/api/maritime/agents`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.agents)).toBe(true);
  });

  it('should have agents with required fields', async () => {
    const res = await fetch(`${BASE}/api/maritime/agents`);
    const data = await res.json();
    if (data.agents.length > 0) {
      const agent = data.agents[0];
      expect(agent).toHaveProperty('id');
      expect(agent).toHaveProperty('name');
      expect(agent).toHaveProperty('status');
      expect(agent).toHaveProperty('createdAt');
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/maritime/notices/:id  (single notice)
// ---------------------------------------------------------------------------
describe('GET /api/maritime/notices/:id', () => {
  let existingId: string | undefined;

  beforeAll(async () => {
    // Grab the first notice id from the list endpoint
    const res = await fetch(`${BASE}/api/maritime/notices?limit=1`);
    const data = await res.json();
    if (data.notices.length > 0) {
      existingId = data.notices[0].id;
    }
  });

  it('should return 404 for non-existent notice', async () => {
    const res = await fetch(
      `${BASE}/api/maritime/notices/nonexistent-id-12345`,
    );
    expect(res.status).toBe(404);
  });

  it('should return notice details for existing id', async () => {
    if (!existingId) return;
    const res = await fetch(`${BASE}/api/maritime/notices/${existingId}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.notice).toHaveProperty('id', existingId);
    expect(data.notice).toHaveProperty('title');
  });
});

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------
describe('POST /api/auth/register', () => {
  const timestamp = Date.now();
  const testEmail = `test-${timestamp}@example.com`;

  it('should register a new user with valid data', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        name: 'Test User',
        password: 'testpass123',
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data).toHaveProperty('user');
    expect(data.user.email).toBe(testEmail);
    expect(data.user.role).toBe('navigator'); // default role
  });

  it('should reject duplicate email with 409', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        name: 'Another User',
        password: 'testpass123',
      }),
    });
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('should reject invalid email format with 400', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'not-an-email',
        name: 'Bad Email',
        password: 'testpass123',
      }),
    });
    expect(res.status).toBe(400);
  });

  it('should reject short password with 400', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `shortpw-${timestamp}@example.com`,
        name: 'Short Pw',
        password: '123',
      }),
    });
    expect(res.status).toBe(400);
  });

  it('should reject missing required fields with 400', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `empty-${timestamp}@example.com` }),
    });
    expect(res.status).toBe(400);
  });

  it('should reject invalid role with 400', async () => {
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `badrole-${timestamp}@example.com`,
        name: 'Bad Role',
        password: 'testpass123',
        role: 'super_admin',
      }),
    });
    expect(res.status).toBe(400);
  });
});
