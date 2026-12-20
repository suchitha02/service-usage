import { describe, expect, it } from 'vitest';
import { cleanRecords } from '../server/src/clean';
import { aggregate, buildDashboard, degradation, onsetDate, trend } from '../server/src/metrics';
import { days, loadRaw, rec } from './helpers';

describe('aggregate', () => {
  it('error rate is total errors over total requests, not an average of daily rates', () => {
    expect(aggregate([rec({ requests: 1000, errors: 100 }), rec({ requests: 9000, errors: 0 })]).errorRate).toBe(0.01);
  });

  it('p95 is request-weighted and skips nulls', () => {
    const a = aggregate([rec({ requests: 100, p95_ms: 100 }), rec({ requests: 300, p95_ms: 200 }), rec({ requests: 99999, p95_ms: null })]);
    expect(a.p95).toBe(175);
    expect(a.p95Max).toBe(200);
  });

  it('cost per 1k ignores the traffic of rows with no valid cost', () => {
    const a = aggregate([rec({ requests: 1000, cost_usd: 10 }), rec({ requests: 1_000_000, cost_usd: null })]);
    expect(a.costPer1k).toBe(10);
    expect(a.cost).toBe(10);
    expect(a.rowsWithoutCost).toBe(1);
  });

  it('gives nulls, not NaN, for empty input', () => {
    const a = aggregate([]);
    expect([a.errorRate, a.p95, a.costPer1k, a.cost]).toEqual([null, null, null, null]);
  });
});

describe('trend and degradation', () => {
  it('compares the last 7 calendar days with the 7 before', () => {
    const t = trend(days(14, (i) => ({ errors: i < 7 ? 10 : 30 })), '2026-10-14')!;
    expect(t.recentFrom).toBe('2026-10-08');
    expect(t.priorFrom).toBe('2026-10-01');
    expect(Math.round(t.change.errorRate! * 100)).toBe(200);
  });

  it('is null when there is no prior week', () => {
    expect(trend(days(7, () => ({})), '2026-10-07')).toBeNull();
  });

  it('does not flag a tiny service whose error rate triples from a very low base', () => {
    const tiny = trend(days(14, (i) => ({ requests: 100_000, errors: i < 7 ? 10 : 30 })), '2026-10-14');
    expect(degradation(tiny)).toEqual({ errors: false, latency: false });
  });

  it('flags a real regression in both errors and latency', () => {
    const bad = trend(days(14, (i) => ({ requests: 10_000, errors: i < 7 ? 100 : 300, p95_ms: i < 7 ? 100 : 300 })), '2026-10-14');
    expect(degradation(bad)).toEqual({ errors: true, latency: true });
  });

  it('does not flag a weekday-to-weekend dip: traffic falls, rates stay flat', () => {
    const weekendy = trend(days(14, (i) => {
      const weekend = [2, 3, 9, 10].includes(i); // 2026-10-03/04 and 10/10-11 are Sat/Sun
      return { requests: weekend ? 50_000 : 100_000, errors: weekend ? 100 : 200 };
    }), '2026-10-14');
    expect(degradation(weekendy)).toEqual({ errors: false, latency: false });
  });
});

describe('onsetDate', () => {
  const dates = Array.from({ length: 25 }, (_, i) => `d${i}`);

  it('needs two consecutive days above baseline, so a one-day blip is ignored', () => {
    const values = dates.map((_, i) => (i === 16 || i >= 20 ? 500 : 100 + (i % 3)));
    expect(onsetDate(dates, values)).toBe('d20');
  });

  it('gives no onset for short windows', () => {
    expect(onsetDate(dates.slice(0, 10), dates.slice(0, 10).map(() => 100))).toBeNull();
  });
});

describe('buildDashboard on the real dataset', () => {
  const clean = cleanRecords(loadRaw());

  it('flags only search, as critical, started around 2026-10-21', () => {
    const d = buildDashboard(clean);
    expect(d.services.filter((s) => s.status !== 'ok').map((s) => s.service)).toEqual(['search']);
    const alert = d.insights.find((i) => i.type === 'degrading')!;
    expect(alert.service).toBe('search');
    expect(alert.severity).toBe('critical');
    expect(alert.since).toBe('2026-10-21');
  });

  it('narrows by service and date, and still compares with the week before the range', () => {
    const d = buildDashboard(clean, { services: ['ledger'], from: '2026-10-10', to: '2026-10-16' });
    expect(d.services).toHaveLength(1);
    expect(d.days).toBe(7);
    expect(d.series.dates[0]).toBe('2026-10-10');
    expect(d.kpis.trend?.recentFrom).toBe('2026-10-10');
    expect(d.kpis.trend?.priorFrom).toBe('2026-10-03');
  });

  it('leaves the missing web-gateway day as a gap, not a zero', () => {
    const d = buildDashboard(clean, { services: ['web-gateway'] });
    const i = d.series.dates.indexOf('2026-10-19');
    expect(d.services[0].series.requests[i]).toBeNull();
    expect(d.services[0].series.errorRate[i]).toBeNull();
  });
});
