import type { MetricKey, Status } from '../../shared/types';

type N = number | null;

export const fmt = {
  int: (n: N) => (n === null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : Math.round(n).toLocaleString('en-US')),
  rate: (n: N) => (n === null ? '–' : `${(n * 100).toFixed(2)}%`),
  ms: (n: N) => (n === null ? '–' : `${Math.round(n)} ms`),
  usd: (n: N) => (n === null ? '–' : `$${n >= 1000 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}`),
  pct: (n: N) => (n === null ? '–' : `${n >= 0 ? '+' : ''}${(n * 100).toFixed(Math.abs(n) < 0.1 ? 1 : 0)}%`),
  date: (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
};

export const METRICS: Record<MetricKey, { label: string; format: (n: N) => string }> = {
  errorRate: { label: 'Error rate', format: fmt.rate },
  p95: { label: 'p95 latency', format: fmt.ms },
  requests: { label: 'Requests', format: fmt.int },
  cost: { label: 'Cost', format: fmt.usd },
};

export const STATUS_LABEL: Record<Status, string> = { ok: 'Healthy', warning: 'Watch', critical: 'Degrading', unknown: 'n/a' };

export const isWeekend = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};
