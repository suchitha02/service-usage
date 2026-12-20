import type { ServiceRow } from '../../shared/types';

// Cells starting with = + - @ can be run as formulas by spreadsheet apps, so text cells get a
// leading apostrophe. Numbers are written plainly.
const cell = (v: string | number | null): string => {
  if (v === null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const round = (n: number | null, d: number) => (n === null ? null : Number(n.toFixed(d)));

export function toCsv(rows: ServiceRow[]): string {
  const header = ['service', 'region', 'status', 'requests', 'errors', 'error_rate_pct', 'p95_ms_weighted_avg',
    'cost_usd', 'cost_per_1k_requests_usd', 'error_rate_change_7d_pct', 'p95_change_7d_pct'];
  const lines = rows.map((s) => [
    s.service, s.region, s.status, s.requests, s.errors,
    round(s.errorRate === null ? null : s.errorRate * 100, 3), round(s.p95, 1),
    round(s.cost, 2), round(s.costPer1k, 3),
    round(s.trend?.change.errorRate == null ? null : s.trend.change.errorRate * 100, 1),
    round(s.trend?.change.p95 == null ? null : s.trend.change.p95 * 100, 1),
  ].map(cell).join(','));
  return [header.join(','), ...lines].join('\n');
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
