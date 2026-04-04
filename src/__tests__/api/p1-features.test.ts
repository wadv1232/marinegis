/**
 * P1 Feature Tests: TDD Red Phase
 * User Stories: US-15 (Export), US-11 (Batch Review), US-14 (System Config), US-13 (Traceability)
 *
 * Run: bun run test -- --reporter=verbose src/__tests__/api/p1-features.test.ts
 */
import { describe, it, expect } from 'vitest';

const BASE = 'http://localhost:3000';

// ── US-15: Data Export (CSV) ─────────────────────────────
describe('US-15: GET /api/maritime/notices/export/csv', () => {
  it('should return CSV content with correct headers', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/export/csv`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    const text = await res.text();
    // CSV should have headers
    expect(text).toContain('id');
    expect(text).toContain('title');
    expect(text).toContain('noticeType');
    expect(text).toContain('severity');
    expect(text).toContain('latitude');
    expect(text).toContain('longitude');
  });

  it('should include Content-Disposition header with filename', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/export/csv`);
    expect(res.status).toBe(200);
    const disposition = res.headers.get('content-disposition');
    expect(disposition).toBeTruthy();
    expect(disposition).toContain('attachment');
    expect(disposition).toContain('.csv');
  });

  it('should support filtering in CSV export', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/export/csv?severity=emergency`);
    expect(res.status).toBe(200);
    const text = await res.text();
    const lines = text.trim().split('\n');
    // At least header + possibly data rows
    expect(lines.length).toBeGreaterThanOrEqual(1);
  });
});

// ── US-15: Data Export (GeoJSON) ─────────────────────────
describe('US-15: GET /api/maritime/notices/export/geojson', () => {
  it('should return downloadable GeoJSON', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/export/geojson`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    const data = await res.json();
    expect(data.type).toBe('FeatureCollection');
    expect(Array.isArray(data.features)).toBe(true);
  });

  it('should include Content-Disposition header', async () => {
    const res = await fetch(`${BASE}/api/maritime/notices/export/geojson`);
    expect(res.status).toBe(200);
    const disposition = res.headers.get('content-disposition');
    expect(disposition).toContain('attachment');
    expect(disposition).toContain('.geojson');
  });
});

// ── US-11: Batch Notice Review ───────────────────────────
describe('US-11: POST /api/admin/notices/review/batch', () => {
  it('should batch verify notices', async () => {
    // First get some notice IDs
    const listRes = await fetch(`${BASE}/api/admin/notices/review?limit=5`);
    const listData = await listRes.json();

    if (listData.notices.length === 0) {
      // No unverified notices, test with empty array
      const res = await fetch(`${BASE}/api/admin/notices/review/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noticeIds: [], action: 'verify' }),
      });
      expect(res.status).toBe(200);
      return;
    }

    const ids = listData.notices.slice(0, 2).map((n: any) => n.id);
    const res = await fetch(`${BASE}/api/admin/notices/review/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noticeIds: ids, action: 'verify' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('processed');
    expect(typeof data.processed).toBe('number');
  });

  it('should reject invalid action', async () => {
    const res = await fetch(`${BASE}/api/admin/notices/review/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noticeIds: ['fake-id'], action: 'invalid_action' }),
    });
    expect(res.status).toBe(400);
  });
});

// ── US-13: Notice Traceability ───────────────────────────
describe('US-13: GET /api/maritime/notices/:id (traceability fields)', () => {
  it('should include traceability fields in notice detail', async () => {
    // Get any notice
    const listRes = await fetch(`${BASE}/api/maritime/notices?limit=1`);
    const listData = await listRes.json();
    if (listData.notices.length === 0) return;

    const noticeId = listData.notices[0].id;
    const res = await fetch(`${BASE}/api/maritime/notices/${noticeId}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    const notice = data.notice;
    // Traceability fields
    expect(notice).toHaveProperty('sourceUrl');
    expect(notice).toHaveProperty('sourceName');
    expect(notice).toHaveProperty('referenceId');
    expect(notice).toHaveProperty('confidence');
    expect(notice).toHaveProperty('isVerified');
  });
});

// ── US-14: System Config ─────────────────────────────────
describe('US-14: GET /api/admin/config', () => {
  it('should return system configuration', async () => {
    const res = await fetch(`${BASE}/api/admin/config`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('config');
    expect(data.config).toHaveProperty('defaultNoticeLimit');
    expect(data.config).toHaveProperty('mapDefaultCenter');
    expect(data.config).toHaveProperty('mapDefaultZoom');
  });
});

describe('US-14: PUT /api/admin/config', () => {
  it('should update system configuration', async () => {
    const res = await fetch(`${BASE}/api/admin/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultNoticeLimit: 200 }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.config.defaultNoticeLimit).toBe(200);
  });
});
