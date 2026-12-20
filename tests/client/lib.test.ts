import { describe, expect, it } from 'vitest';
import { cleanRecords } from '../../server/src/clean';
import { buildDashboard } from '../../server/src/metrics';
import { weekendBands } from '../../client/src/components/TrendChart';
import { toCsv } from '../../client/src/csv';
import { visibleServices } from '../../client/src/table';
import { parseFilters, toQuery } from '../../client/src/url';
import { loadRaw } from '../helpers';

const dash = buildDashboard(cleanRecords(loadRaw()));

describe('weekend shading', () => {
  it('merges Saturday and Sunday into one band', () => {
    // 2026-10-02 is a Friday, so 03 and 04 are the weekend
    expect(weekendBands(['2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05'])).toEqual([[1, 2]]);
  });

  it('keeps a lone Sunday at the start of the window as its own band', () => {
    expect(weekendBands(['2026-10-04', '2026-10-05', '2026-10-10', '2026-10-11'])).toEqual([[0, 0], [2, 3]]);
  });
});

describe('URL state', () => {
  it('round-trips filters and leaves defaults out', () => {
    expect(toQuery({ service: 'all', from: '', to: '' })).toBe('');
    const f = { service: 'search', from: '2026-10-10', to: '2026-10-30' };
    expect(toQuery(f)).toBe('?service=search&from=2026-10-10&to=2026-10-30');
    expect(parseFilters(toQuery(f))).toEqual(f);
  });
});

describe('table search and sort', () => {
  it('searches service and region, case-insensitively', () => {
    expect(visibleServices(dash.services, 'PAY', { key: 'service', dir: 1 }).map((s) => s.service)).toEqual(['payments-api']);
    expect(visibleServices(dash.services, 'eu-west', { key: 'service', dir: 1 }).map((s) => s.service)).toEqual(['reports']);
    expect(visibleServices(dash.services, 'zzz', { key: 'service', dir: 1 })).toEqual([]);
  });

  it('sorts by error rate, highest first', () => {
    expect(visibleServices(dash.services, '', { key: 'errorRate', dir: -1 })[0].service).toBe('search');
  });
});

describe('CSV export', () => {
  it('exports exactly the rows given, with a header', () => {
    const rows = visibleServices(dash.services, 'search', { key: 'service', dir: 1 });
    const lines = toCsv(rows).split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith('service,region,status')).toBe(true);
    expect(lines[1].startsWith('search,ap-southeast-1,critical')).toBe(true);
  });

  it('defuses spreadsheet formulas and escapes commas and quotes', () => {
    const base = dash.services[0];
    const csv = toCsv([{ ...base, service: '=SUM(A1)', region: 'a,"b"' }]);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"a,""b"""');
  });
});
