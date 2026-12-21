// Turns the raw JSON into trustworthy records plus a report of everything we changed.
// Rule of thumb: never fix silently. Every change becomes an entry in `quality.issues`.

import type { IssueAction, QualityIssue, QualityReport, UsageRecord } from '../../shared/types';
import { dateRange, isValidDate } from './dates.js';

const MAX_EXAMPLES = 5;
type Example = Record<string, string | number | null>;

export interface CleanResult {
  records: UsageRecord[];
  services: string[];
  quality: QualityReport;
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

interface Candidate { row: number; canonical: boolean; rec: UsageRecord }

export function cleanRecords(raw: unknown): CleanResult {
  if (!Array.isArray(raw)) throw new Error('Expected the dataset to be a JSON array of records');

  const issues = new Map<string, QualityIssue>();
  const note = (code: string, severity: 'warning' | 'info', action: IssueAction, message: string, example?: Example) => {
    let issue = issues.get(code);
    if (!issue) {
      issue = { code, severity, action, message, count: 0, examples: [] };
      issues.set(code, issue);
    }
    issue.count++;
    if (example && issue.examples.length < MAX_EXAMPLES) issue.examples.push(example);
  };

  // 1. Validate and normalise each row on its own.
  const candidates: Candidate[] = [];
  raw.forEach((r: unknown, idx) => {
    const row = idx + 1;
    if (r === null || typeof r !== 'object' || Array.isArray(r)) {
      return note('malformed_row', 'warning', 'dropped', 'Row is not an object', { row });
    }
    const o = r as Record<string, unknown>;
    if (!isValidDate(o.date)) {
      return note('invalid_date', 'warning', 'dropped', 'Row has a missing or invalid date', { row, date: String(o.date ?? '') });
    }
    if (typeof o.service !== 'string' || o.service.trim() === '') {
      return note('missing_service', 'warning', 'dropped', 'Row has no service name', { row, date: o.date });
    }

    const rawService = o.service.trim();
    const service = rawService.toLowerCase();
    const requests = toNum(o.requests);
    const errors = toNum(o.errors);
    const ex: Example = { row, date: o.date, service: rawService };

    if (requests === null || requests < 0) return note('invalid_requests', 'warning', 'dropped', 'Requests is missing or negative', ex);
    if (errors === null || errors < 0) return note('invalid_errors', 'warning', 'dropped', 'Errors is missing or negative', ex);
    if (errors > requests) return note('errors_exceed_requests', 'warning', 'dropped', 'Errors is greater than requests', { ...ex, requests, errors });

    if (rawService !== service) {
      note('service_name_normalized', 'info', 'normalized', 'Service name had inconsistent casing and was lower-cased', { ...ex, normalizedTo: service });
    }

    let p95 = toNum(o.p95_ms);
    if (p95 === null || p95 <= 0) {
      note('missing_p95', 'warning', 'kept_as_null', 'p95 latency is missing; row kept for traffic and error totals, left out of latency averages', ex);
      p95 = null;
    }

    let cost = toNum(o.cost_usd);
    if (cost === null) {
      note('missing_cost', 'warning', 'kept_as_null', 'Cost is missing; row left out of cost totals', ex);
    } else if (cost < 0) {
      note('negative_cost', 'warning', 'kept_as_null', 'Cost is negative, which is not possible for usage; row kept but its cost is ignored', { ...ex, cost_usd: cost });
      cost = null;
    }

    const region = typeof o.region === 'string' && o.region.trim() ? o.region.trim().toLowerCase() : 'unknown';
    candidates.push({ row, canonical: rawService === service, rec: { date: o.date, service, region, requests, errors, p95_ms: p95, cost_usd: cost } });
  });

  // 2. Duplicates: same date + service + region. A row that already had the canonical service
  //    spelling wins, then file order. The rest are dropped and reported.
  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) {
    const key = `${c.rec.date}|${c.rec.service}|${c.rec.region}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const kept: Candidate[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => Number(b.canonical) - Number(a.canonical) || a.row - b.row);
    const [winner, ...rest] = group;
    kept.push(winner);
    for (const d of rest) {
      const same = (['requests', 'errors', 'p95_ms', 'cost_usd'] as const).every((k) => d.rec[k] === winner.rec[k]);
      const ex: Example = { row: d.row, date: d.rec.date, service: d.rec.service, keptRow: winner.row };
      if (same) {
        note('exact_duplicate', 'info', 'dropped', 'Row is an exact copy of another row', ex);
      } else {
        note('conflicting_duplicate', 'warning', 'dropped',
          'Two different rows claim the same service, day and region. Kept one and dropped the other; the dropped row looks like a mislabelled record (for example a different service with a typo in the name)',
          { ...ex, droppedRequests: d.rec.requests, keptRequests: winner.rec.requests });
      }
    }
  }

  // 3. Order. One row in the file is out of place; sorting means no consumer has to care.
  kept.sort((a, b) => a.row - b.row);
  for (let i = 1; i < kept.length; i++) {
    if (kept[i].rec.date < kept[i - 1].rec.date) {
      note('out_of_order', 'info', 'sorted', 'Row appears after a later date in the file; records were sorted by date',
        { row: kept[i].row, date: kept[i].rec.date, service: kept[i].rec.service });
    }
  }
  const records = kept.map((c) => c.rec).sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));

  // 4. Coverage: which service/day pairs have no usable data? Reported, never filled in.
  const services = [...new Set(records.map((r) => r.service))].sort();
  const from = records[0]?.date ?? null;
  const to = records.length ? records[records.length - 1].date : null;
  const present = new Set(records.map((r) => `${r.date}|${r.service}`));
  const missing: { date: string; service: string }[] = [];
  if (from && to) {
    for (const date of dateRange(from, to)) {
      for (const service of services) if (!present.has(`${date}|${service}`)) missing.push({ date, service });
    }
  }
  if (missing.length) {
    issues.set('missing_service_day', {
      code: 'missing_service_day', severity: 'warning', action: 'reported',
      message: 'No usable data for this service on this day (gaps are left empty, not filled in)',
      count: missing.length, examples: missing.slice(0, MAX_EXAMPLES),
    });
  }

  const sortedIssues = [...issues.values()].sort((a, b) =>
    a.severity === b.severity ? b.count - a.count : a.severity === 'warning' ? -1 : 1);

  return {
    records,
    services,
    quality: { rawCount: raw.length, cleanCount: records.length, droppedCount: raw.length - records.length, from, to, missing, issues: sortedIssues },
  };
}
