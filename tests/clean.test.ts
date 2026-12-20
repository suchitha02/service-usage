import { describe, expect, it } from 'vitest';
import { cleanRecords } from '../server/src/clean';
import { loadRaw, row } from './helpers';

const issue = (c: ReturnType<typeof cleanRecords>, code: string) => c.quality.issues.find((i) => i.code === code);

describe('cleanRecords', () => {
  it('drops an exact duplicate once', () => {
    const c = cleanRecords([row(), row()]);
    expect(c.records).toHaveLength(1);
    expect(issue(c, 'exact_duplicate')?.count).toBe(1);
  });

  it('lower-cases service names, and the already-canonical row wins a conflict', () => {
    const c = cleanRecords([
      row({ service: 'Auth-API', requests: 5000, errors: 1 }), // mislabelled, first in the file
      row({ service: 'auth-api' }),
    ]);
    expect(c.records).toHaveLength(1);
    expect(c.records[0].requests).toBe(1000);
    expect(issue(c, 'conflicting_duplicate')?.count).toBe(1);
    expect(issue(c, 'service_name_normalized')?.count).toBe(1);
  });

  it('keeps a differently-cased name that has no conflict, under the normalised name', () => {
    const c = cleanRecords([row({ service: 'Search' })]);
    expect(c.records.map((r) => r.service)).toEqual(['search']);
  });

  it('keeps a row with null p95 but ignores the latency', () => {
    const c = cleanRecords([row({ p95_ms: null })]);
    expect(c.records).toHaveLength(1);
    expect(c.records[0].p95_ms).toBeNull();
    expect(c.records[0].requests).toBe(1000);
    expect(issue(c, 'missing_p95')?.action).toBe('kept_as_null');
  });

  it('ignores a negative cost instead of treating it as a refund', () => {
    const c = cleanRecords([row({ cost_usd: -130.28 })]);
    expect(c.records[0].cost_usd).toBeNull();
    expect(issue(c, 'negative_cost')?.count).toBe(1);
  });

  it('drops rows it cannot trust, each with a reason', () => {
    const c = cleanRecords([
      row({ date: '2026-13-45' }), row({ date: 'yesterday' }), row({ service: '  ' }),
      row({ requests: -1 }), row({ errors: 5000, requests: 10 }), null,
    ]);
    expect(c.records).toHaveLength(0);
    expect(c.quality.droppedCount).toBe(6);
    for (const code of ['invalid_date', 'missing_service', 'invalid_requests', 'errors_exceed_requests', 'malformed_row']) {
      expect(issue(c, code), code).toBeDefined();
    }
  });

  it('accepts numeric strings but rejects junk strings', () => {
    const c = cleanRecords([row({ requests: '2500' }), row({ date: '2026-10-02', requests: 'lots' })]);
    expect(c.records).toHaveLength(1);
    expect(c.records[0].requests).toBe(2500);
  });

  it('sorts out-of-order rows and reports it', () => {
    const c = cleanRecords([row({ date: '2026-10-02' }), row({ date: '2026-10-01' })]);
    expect(c.records.map((r) => r.date)).toEqual(['2026-10-01', '2026-10-02']);
    expect(issue(c, 'out_of_order')?.count).toBe(1);
  });

  it('reports missing service-days and never fills them in', () => {
    const c = cleanRecords([row(), row({ service: 'search' }), row({ date: '2026-10-02' })]);
    expect(c.quality.missing).toEqual([{ date: '2026-10-02', service: 'search' }]);
    expect(c.records).toHaveLength(3);
  });

  it('fails loudly on a non-array input', () => {
    expect(() => cleanRecords({ rows: [] })).toThrow(/JSON array/);
  });

  it('real dataset: 241 rows in, 239 out, with every known problem reported', () => {
    const c = cleanRecords(loadRaw());
    expect(c.quality.rawCount).toBe(241);
    expect(c.quality.cleanCount).toBe(239);
    expect(issue(c, 'exact_duplicate')?.count).toBe(1);
    expect(issue(c, 'conflicting_duplicate')?.count).toBe(1);
    expect(issue(c, 'service_name_normalized')?.count).toBe(1);
    expect(issue(c, 'missing_p95')?.count).toBe(2);
    expect(issue(c, 'negative_cost')?.count).toBe(1);
    expect(issue(c, 'out_of_order')?.count).toBe(1);
    expect(c.quality.missing).toEqual([{ date: '2026-10-19', service: 'web-gateway' }]);
    expect(c.services).toHaveLength(8);
  });
});
