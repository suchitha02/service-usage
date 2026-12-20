// Filters live in the URL (?service=search&from=2026-10-10&to=2026-10-30) so a view can be
// shared, bookmarked and survives a refresh. Defaults are left out to keep links short.

export interface Filters {
  service: string; // 'all' or a service name
  from: string;    // '' = start of the data
  to: string;      // '' = end of the data
}

export const DEFAULT_FILTERS: Filters = { service: 'all', from: '', to: '' };

export function parseFilters(search: string): Filters {
  const p = new URLSearchParams(search);
  return {
    service: p.get('service') || 'all',
    from: p.get('from') || '',
    to: p.get('to') || '',
  };
}

/** Returns '' or a string starting with '?'. */
export function toQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.service !== 'all') p.set('service', f.service);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  const s = p.toString();
  return s ? `?${s}` : '';
}
