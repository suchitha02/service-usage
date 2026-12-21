import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp, loadClean } from '../server/src/app';
import { DATA_FILE } from './helpers';

const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-static-'));
fs.writeFileSync(path.join(staticDir, 'index.html'), '<title>Service usage</title>');
afterAll(() => fs.rmSync(staticDir, { recursive: true, force: true }));

const app = createApp(loadClean(DATA_FILE), { staticDir });

describe('API', () => {
  it('GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('GET /api/meta lists 8 services and the date bounds', async () => {
    const res = await request(app).get('/api/meta');
    expect(res.body.services).toHaveLength(8);
    expect(res.body.from).toBe('2026-10-01');
    expect(res.body.to).toBe('2026-10-30');
  });

  it('GET /api/dashboard returns kpis, services and the search alert', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.services).toHaveLength(8);
    expect(res.body.kpis.errorRate).toBeGreaterThan(0);
    expect(res.body.insights.some((i: { service: string }) => i.service === 'search')).toBe(true);
  });

  it('the service filter is case-insensitive, and accepts a comma list', async () => {
    const one = await request(app).get('/api/dashboard?service=Search');
    expect(one.body.services.map((s: { service: string }) => s.service)).toEqual(['search']);
    const two = await request(app).get('/api/dashboard?service=search,ledger');
    expect(two.body.services).toHaveLength(2);
    const all = await request(app).get('/api/dashboard?service=all');
    expect(all.body.services).toHaveLength(8);
  });

  it('a range that only partly overlaps the data is allowed, with the extra days left empty', async () => {
    const res = await request(app).get('/api/dashboard?from=2026-10-28&to=2026-11-02');
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(6);
    expect(res.body.series.total.requests.slice(3)).toEqual([null, null, null]);
  });

  it.each([
    ['unknown service', 'service=nope'],
    ['impossible date', 'from=2026-02-30'],
    ['from after to', 'from=2026-10-20&to=2026-10-10'],
    ['from after the data ends', 'from=2026-10-31'],
    ['to before the data starts', 'to=2026-09-30'],
    ['range entirely after the data', 'from=2026-11-01&to=2026-11-05'],
    ['range entirely before the data', 'from=2026-09-01&to=2026-09-05'],
    ['repeated param', 'service=a&service=b'],
  ])('returns 400 with a reason for %s', async (_name, query) => {
    const res = await request(app).get(`/api/dashboard?${query}`);
    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
  });

  it('GET /api/quality reports what was cleaned', async () => {
    const res = await request(app).get('/api/quality');
    expect(res.body.rawCount).toBe(241);
    expect(res.body.cleanCount).toBe(239);
  });

  it('unknown API routes are JSON 404s', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('serves the page and refuses path traversal', async () => {
    const page = await request(app).get('/');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Service usage');
    const bad = await request(app).get('/..%2f..%2fpackage.json');
    expect(bad.status).not.toBe(200);
  });
});
