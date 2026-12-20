import type { ServiceRow } from '../../shared/types';

export type SortKey = 'service' | 'status' | 'requests' | 'errorRate' | 'errTrend' | 'p95' | 'p95Trend' | 'cost' | 'costPer1k';
export interface Sort { key: SortKey; dir: 1 | -1 }

const STATUS_ORDER = { critical: 0, warning: 1, ok: 2, unknown: 3 } as const;

export const COLUMNS: { key: SortKey; label: string; get: (s: ServiceRow) => number | string }[] = [
  { key: 'service', label: 'Service', get: (s) => s.service },
  { key: 'status', label: 'Status', get: (s) => STATUS_ORDER[s.status] },
  { key: 'requests', label: 'Requests', get: (s) => s.requests },
  { key: 'errorRate', label: 'Error rate', get: (s) => s.errorRate ?? -1 },
  { key: 'errTrend', label: 'Errors 7d', get: (s) => s.trend?.change.errorRate ?? -9 },
  { key: 'p95', label: 'p95', get: (s) => s.p95 ?? -1 },
  { key: 'p95Trend', label: 'p95 7d', get: (s) => s.trend?.change.p95 ?? -9 },
  { key: 'cost', label: 'Cost', get: (s) => s.cost ?? -1 },
  { key: 'costPer1k', label: '$ / 1k req', get: (s) => s.costPer1k ?? -1 },
];

/** The rows the table shows (search + sort). The CSV export uses exactly the same rows. */
export function visibleServices(services: ServiceRow[], search: string, sort: Sort): ServiceRow[] {
  const q = search.trim().toLowerCase();
  const col = COLUMNS.find((c) => c.key === sort.key)!;
  return services
    .filter((s) => !q || s.service.includes(q) || s.region.includes(q))
    .sort((a, b) => {
      const va = col.get(a), vb = col.get(b);
      const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : va - (vb as number);
      return cmp * sort.dir;
    });
}
