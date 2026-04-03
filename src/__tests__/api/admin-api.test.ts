/**
 * API Tests: Admin Panel
 * User Stories: US-07 (Data Source Management), US-11 (Notice Review), US-14 (System Admin)
 *
 * Covers:
 *  - GET /api/admin/stats
 *  - GET /api/admin/sources
 *  - POST /api/admin/sources   (create)
 *  - GET  /api/admin/sources/:id
 *  - PUT  /api/admin/sources/:id
 *  - DELETE /api/admin/sources/:id
 *  - GET /api/admin/countries
 *  - GET /api/admin/regions
 *  - GET /api/admin/users
 *  - GET /api/admin/notices/review
 *  - GET /api/admin/crawl-logs
 *  - GET /api/admin/scheduler/status
 *  - 404 handling
 *  - Method-not-allowed handling
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const BASE = 'http://localhost:3000';

// ---------------------------------------------------------------------------
// GET /api/admin/stats
// ---------------------------------------------------------------------------
describe('GET /api/admin/stats', () => {
  it('should return system statistics', async () => {
    const res = await fetch(`${BASE}/api/admin/stats`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data).toHaveProperty('stats');
    expect(data.stats).toHaveProperty('totalNotices');
    expect(typeof data.stats.totalNotices).toBe('number');

    expect(data.stats).toHaveProperty('sources');
    expect(data.stats.sources).toHaveProperty('total');
    expect(data.stats.sources).toHaveProperty('enabled');

    expect(data.stats).toHaveProperty('agents');
    expect(data.stats.agents).toHaveProperty('total');
    expect(data.stats.agents).toHaveProperty('active');
  });

  it('should include breakdown arrays', async () => {
    const res = await fetch(`${BASE}/api/admin/stats`);
    const data = await res.json();
    expect(data.stats).toHaveProperty('byType');
    expect(data.stats).toHaveProperty('bySeverity');
    expect(data.stats).toHaveProperty('byCountry');
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/countries
// ---------------------------------------------------------------------------
describe('GET /api/admin/countries', () => {
  it('should return countries list', async () => {
    const res = await fetch(`${BASE}/api/admin/countries`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.countries)).toBe(true);
  });

  it('should have country objects with name and noticeCount', async () => {
    const res = await fetch(`${BASE}/api/admin/countries`);
    const data = await res.json();
    if (data.countries.length > 0) {
      const country = data.countries[0];
      expect(country).toHaveProperty('name');
      expect(country).toHaveProperty('noticeCount');
      expect(typeof country.noticeCount).toBe('number');
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/regions
// ---------------------------------------------------------------------------
describe('GET /api/admin/regions', () => {
  it('should return regions list', async () => {
    const res = await fetch(`${BASE}/api/admin/regions`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.regions)).toBe(true);
  });

  it('should have region objects with name and noticeCount', async () => {
    const res = await fetch(`${BASE}/api/admin/regions`);
    const data = await res.json();
    if (data.regions.length > 0) {
      const region = data.regions[0];
      expect(region).toHaveProperty('name');
      expect(region).toHaveProperty('noticeCount');
      expect(typeof region.noticeCount).toBe('number');
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/users
// ---------------------------------------------------------------------------
describe('GET /api/admin/users', () => {
  it('should return users list', async () => {
    const res = await fetch(`${BASE}/api/admin/users`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.users)).toBe(true);
  });

  it('should have user objects with required fields', async () => {
    const res = await fetch(`${BASE}/api/admin/users`);
    const data = await res.json();
    if (data.users.length > 0) {
      const user = data.users[0];
      expect(user).toHaveProperty('id');
      expect(user).toHaveProperty('email');
      expect(user).toHaveProperty('name');
      expect(user).toHaveProperty('role');
      expect(user).toHaveProperty('isActive');
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/notices/review
// ---------------------------------------------------------------------------
describe('GET /api/admin/notices/review', () => {
  it('should return review queue', async () => {
    const res = await fetch(`${BASE}/api/admin/notices/review?limit=10`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.notices)).toBe(true);
    expect(typeof data.total).toBe('number');
    expect(typeof data.verifiedTotal).toBe('number');
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/crawl-logs
// ---------------------------------------------------------------------------
describe('GET /api/admin/crawl-logs', () => {
  it('should return crawl logs (or empty when mini-service unavailable)', async () => {
    const res = await fetch(`${BASE}/api/admin/crawl-logs?limit=10`);
    // May return 200 (success or graceful fallback) or 502 if mini-service errors
    expect([200, 502].includes(res.status)).toBe(true);
    if (res.status === 200) {
      const data = await res.json();
      expect(data).toHaveProperty('logs');
      expect(Array.isArray(data.logs)).toBe(true);
      expect(typeof data.total).toBe('number');
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/scheduler/status
// ---------------------------------------------------------------------------
describe('GET /api/admin/scheduler/status', () => {
  it('should return scheduler status', async () => {
    const res = await fetch(`${BASE}/api/admin/scheduler/status`);
    // May return 200 whether or not mini-service is available
    expect(res.status).toBe(200);
    const data = await res.json();
    // success can be true (mini-service reachable) or false (unreachable)
    expect(data).toHaveProperty('success');
  });
});

// ---------------------------------------------------------------------------
// CRUD: /api/admin/sources
// ---------------------------------------------------------------------------
describe('POST /api/admin/sources (CRUD)', () => {
  let createdId: string;

  it('should create a new data source', async () => {
    const res = await fetch(`${BASE}/api/admin/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `Test Source Agent ${Date.now()}`,
        country: '\u4e2d\u56fd',
        region: '\u5357\u6d77',
        organization: 'Test Org',
        sourceType: 'web_search',
        baseUrl: 'https://example.com',
        crawlConfig: '{"keywords": ["test"]}',
        enabled: true,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data).toHaveProperty('source');
    expect(data.source).toHaveProperty('id');
    expect(data.source.name).toContain('Test Source Agent');
    createdId = data.source.id;
  });

  it('should get the created source by id', async () => {
    if (!createdId) return;
    const res = await fetch(`${BASE}/api/admin/sources/${createdId}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.source.id).toBe(createdId);
  });

  it('should update the created source', async () => {
    if (!createdId) return;
    const res = await fetch(`${BASE}/api/admin/sources/${createdId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Updated Test Source' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.source.name).toBe('Updated Test Source');
  });

  it('should delete the created source', async () => {
    if (!createdId) return;
    const res = await fetch(`${BASE}/api/admin/sources/${createdId}`, {
      method: 'DELETE',
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
  });

  it('should return 404 for deleted source', async () => {
    if (!createdId) return;
    const res = await fetch(`${BASE}/api/admin/sources/${createdId}`);
    expect(res.status).toBe(404);
  });

  it('should return 404 for non-existent source', async () => {
    const res = await fetch(
      `${BASE}/api/admin/sources/nonexistent-id-12345`,
    );
    expect(res.status).toBe(404);
  });

  it('should return 400 for empty POST body', async () => {
    const res = await fetch(`${BASE}/api/admin/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('should return 400 for invalid crawlConfig JSON', async () => {
    const res = await fetch(`${BASE}/api/admin/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Config Source',
        crawlConfig: 'not-valid-json',
      }),
    });
    expect(res.status).toBe(400);
  });

  it('should return 404 for PUT to non-existent source', async () => {
    const res = await fetch(`${BASE}/api/admin/sources/nonexistent-id-12345`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(res.status).toBe(404);
  });

  it('should return 404 for DELETE non-existent source', async () => {
    const res = await fetch(`${BASE}/api/admin/sources/nonexistent-id-12345`, {
      method: 'DELETE',
    });
    expect(res.status).toBe(404);
  });

  it('should list sources with pagination', async () => {
    const res = await fetch(`${BASE}/api/admin/sources?limit=5&page=1`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.sources)).toBe(true);
    expect(typeof data.total).toBe('number');
    expect(data.page).toBe(1);
    expect(data.limit).toBe(5);
  });

  it('should filter sources by country', async () => {
    const res = await fetch(
      `${BASE}/api/admin/sources?country=International`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    for (const s of data.sources) {
      expect(s.country).toBe('International');
    }
  });
});

// ---------------------------------------------------------------------------
// 404 handling
// ---------------------------------------------------------------------------
describe('404 handling', () => {
  it('should return 404 for non-existent notice', async () => {
    const res = await fetch(
      `${BASE}/api/maritime/notices/nonexistent-id-12345`,
    );
    expect(res.status).toBe(404);
  });

  it('should return 404 for non-existent API route', async () => {
    const res = await fetch(`${BASE}/api/nonexistent-endpoint`);
    // Next.js returns 404 for unknown routes
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Method not allowed
// ---------------------------------------------------------------------------
describe('Method not allowed', () => {
  it('should not allow DELETE on /api/maritime/stats', async () => {
    const res = await fetch(`${BASE}/api/maritime/stats`, {
      method: 'DELETE',
    });
    // Next.js may return 405 or 404 depending on route configuration
    expect([404, 405]).toContain(res.status);
  });

  it('should not allow POST on /api/admin/countries', async () => {
    const res = await fetch(`${BASE}/api/admin/countries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'test' }),
    });
    expect([404, 405]).toContain(res.status);
  });
});
