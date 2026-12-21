// Pure functions: cleaned records in, numbers and insights out. No I/O, easy to test.

import type { Aggregate, Dashboard, Insight, QualityReport, Series, ServiceRow, Trend, UsageRecord } from '../../shared/types';
import type { CleanResult } from './clean.js';
import { addDays, dateRange } from './dates.js';

export const TREND_DAYS = 7;

// "Degrading" needs BOTH a relative and an absolute jump. The absolute floor stops a tiny
// service going from 0.1% to 0.2% errors from raising an alarm.
export const THRESHOLDS = {
  errorRate: { rel: 0.5, abs: 0.003 }, // +50% and at least +0.3 percentage points
  p95: { rel: 0.3, abs: 50 },          // +30% and at least +50 ms
};

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export interface Filters { services?: string[]; from?: string; to?: string }

export function filterRows(records: UsageRecord[], { services, from, to }: Filters = {}): UsageRecord[] {
  return records.filter((r) =>
    (!services || services.includes(r.service)) && (!from || r.date >= from) && (!to || r.date <= to));
}

// A true p95 can't be rebuilt from daily summaries. The honest approximation is a
// request-weighted average of the daily p95s, which the UI labels as such.
// Cost per 1k requests only counts the requests of rows that have a valid cost.
export function aggregate(rows: UsageRecord[]): Aggregate {
  let requests = 0, errors = 0, p95Sum = 0, p95Req = 0, cost = 0, costReq = 0, costRows = 0;
  let p95Max: number | null = null;
  for (const r of rows) {
    requests += r.requests;
    errors += r.errors;
    if (r.p95_ms !== null) {
      p95Sum += r.p95_ms * r.requests;
      p95Req += r.requests;
      p95Max = p95Max === null ? r.p95_ms : Math.max(p95Max, r.p95_ms);
    }
    if (r.cost_usd !== null) {
      cost += r.cost_usd;
      costReq += r.requests;
      costRows++;
    }
  }
  return {
    rows: rows.length,
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    p95: p95Req ? p95Sum / p95Req : null,
    p95Max,
    cost: costRows ? cost : null,
    costPer1k: costReq ? (cost / costReq) * 1000 : null,
    rowsWithoutCost: rows.length - costRows,
  };
}

const pctChange = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : (now - before) / before;

// Last 7 calendar days vs the 7 before. Seven on purpose: traffic has a strong weekday/weekend
// rhythm, so any other window would make a normal weekend look like an outage.
export function trend(rows: UsageRecord[], endDate: string): Trend | null {
  const recentFrom = addDays(endDate, -(TREND_DAYS - 1));
  const priorTo = addDays(recentFrom, -1);
  const priorFrom = addDays(priorTo, -(TREND_DAYS - 1));
  const recentRows = rows.filter((r) => r.date >= recentFrom && r.date <= endDate);
  const priorRows = rows.filter((r) => r.date >= priorFrom && r.date <= priorTo);
  if (!recentRows.length || !priorRows.length) return null;
  const recent = aggregate(recentRows);
  const prior = aggregate(priorRows);
  return {
    recentFrom, recentTo: endDate, priorFrom, priorTo, recent, prior,
    change: {
      requests: pctChange(recent.requests, prior.requests),
      errorRate: pctChange(recent.errorRate, prior.errorRate),
      p95: pctChange(recent.p95, prior.p95),
      costPer1k: pctChange(recent.costPer1k, prior.costPer1k),
      cost: pctChange(recent.cost, prior.cost),
    },
  };
}

export function degradation(t: Trend | null): { errors: boolean; latency: boolean } {
  if (!t) return { errors: false, latency: false };
  const { errorRate: e, p95: l } = THRESHOLDS;
  const errors = t.recent.errorRate !== null && t.prior.errorRate !== null
    && t.recent.errorRate - t.prior.errorRate >= e.abs && (t.change.errorRate ?? 0) >= e.rel;
  const latency = t.recent.p95 !== null && t.prior.p95 !== null
    && t.recent.p95 - t.prior.p95 >= l.abs && (t.change.p95 ?? 0) >= l.rel;
  return { errors, latency };
}

function dailyValues(rows: UsageRecord[], dates: string[], pick: (a: Aggregate) => number | null): (number | null)[] {
  const byDate = new Map<string, UsageRecord[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  return dates.map((d) => {
    const day = byDate.get(d);
    return day ? pick(aggregate(day)) : null; // no rows that day = a gap, not a zero
  });
}

// Estimates when a metric first left its normal range: the first of two consecutive days more than
// 3 standard deviations above the first-14-days baseline. Needs a window of 21+ days.
export function onsetDate(dates: string[], values: (number | null)[]): string | null {
  if (dates.length < 21) return null;
  const base = values.slice(0, 14).filter((v): v is number => v !== null);
  if (base.length < 7) return null;
  const mean = base.reduce((a, b) => a + b, 0) / base.length;
  const sd = Math.sqrt(base.reduce((a, b) => a + (b - mean) ** 2, 0) / base.length);
  const limit = mean + 3 * Math.max(sd, mean * 0.05);
  for (let i = 14; i < values.length - 1; i++) {
    const a = values[i], b = values[i + 1];
    if (a !== null && b !== null && a > limit && b > limit) return dates[i];
  }
  return null;
}

const pct = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(0)}%`;
const rate = (x: number) => `${(x * 100).toFixed(2)}%`;

function buildInsights(serviceRows: ServiceRow[], quality: QualityReport, dates: string[]): Insight[] {
  const insights: Insight[] = [];
  for (const s of serviceRows) {
    const d = s.degradation;
    const t = s.trend;
    if (!t || (!d.errors && !d.latency)) continue;
    const parts: string[] = [];
    if (d.errors) parts.push(`error rate ${rate(t.prior.errorRate!)} → ${rate(t.recent.errorRate!)} (${pct(t.change.errorRate!)})`);
    if (d.latency) parts.push(`p95 ${Math.round(t.prior.p95!)} ms → ${Math.round(t.recent.p95!)} ms (${pct(t.change.p95!)})`);
    const onsets = [d.errors ? onsetDate(dates, s.series.errorRate) : null, d.latency ? onsetDate(dates, s.series.p95) : null]
      .filter((x): x is string => x !== null).sort();
    const since = onsets[0] ?? null;
    insights.push({
      severity: d.errors && d.latency ? 'critical' : 'warning',
      type: 'degrading',
      service: s.service,
      title: `${s.service} is getting worse`,
      detail: `Last 7 days vs the 7 before: ${parts.join('; ')}.${since ? ` Started around ${since}.` : ''}`,
      since,
    });
  }

  const withCost = serviceRows.filter((s) => s.costPer1k !== null);
  if (withCost.length >= 3) {
    const sorted = [...withCost].sort((a, b) => b.costPer1k! - a.costPer1k!);
    const top = sorted[0];
    const median = withCost.map((s) => s.costPer1k!).sort((a, b) => a - b)[Math.floor(withCost.length / 2)];
    if (top.costPer1k! > median * 2) {
      insights.push({
        severity: 'info', type: 'cost', service: top.service,
        title: `${top.service} is the most expensive per request`,
        detail: `$${top.costPer1k!.toFixed(2)} per 1k requests, about ${(top.costPer1k! / median).toFixed(1)}x the median service.`,
      });
    }
  }

  const nulls = quality.issues.filter((i) => i.action === 'kept_as_null').reduce((n, i) => n + i.count, 0);
  if (quality.droppedCount || nulls) {
    const rowsWord = quality.droppedCount === 1 ? 'row' : 'rows';
    insights.push({
      severity: 'info', type: 'data_quality', service: null,
      title: 'Some data was cleaned before you saw it',
      detail: `${quality.droppedCount} ${rowsWord} dropped and ${nulls} value${nulls === 1 ? '' : 's'} ignored. See Data quality at the bottom of the page.`,
    });
  }

  const order = { critical: 0, warning: 1, info: 2 } as const;
  return insights.sort((a, b) => order[a.severity] - order[b.severity]);
}

function seriesFor(rows: UsageRecord[], dates: string[]): Series {
  return {
    requests: dailyValues(rows, dates, (a) => a.requests),
    errorRate: dailyValues(rows, dates, (a) => a.errorRate),
    p95: dailyValues(rows, dates, (a) => (a.p95 === null ? null : round(a.p95, 1))),
    cost: dailyValues(rows, dates, (a) => (a.cost === null ? null : round(a.cost, 2))),
  };
}

export function buildDashboard(clean: CleanResult, filters: Filters = {}): Dashboard {
  const { records, quality } = clean;
  const { services, from, to } = filters;
  const rows = filterRows(records, filters);
  const effFrom = from ?? quality.from;
  const effTo = to ?? quality.to;
  const dates = effFrom && effTo && effFrom <= effTo ? dateRange(effFrom, effTo) : [];
  const lastDataDate = rows.length ? rows[rows.length - 1].date : effTo;
  // Trends look back from the end of the selected range, even before its start, so a
  // "last 7 days" selection can still be compared with the week before it.
  const trendRows = filterRows(records, { services, to });

  const serviceRows: ServiceRow[] = [...new Set(rows.map((r) => r.service))].sort().map((service) => {
    const own = rows.filter((r) => r.service === service);
    const t = lastDataDate ? trend(trendRows.filter((r) => r.service === service), lastDataDate) : null;
    const deg = degradation(t);
    return {
      service,
      region: [...new Set(own.map((r) => r.region))].join(', '),
      ...aggregate(own),
      trend: t,
      degradation: deg,
      status: !t ? 'unknown' : deg.errors && deg.latency ? 'critical' : deg.errors || deg.latency ? 'warning' : 'ok',
      series: seriesFor(own, dates),
    };
  });

  return {
    filters: { services: services ?? null, from: effFrom, to: effTo },
    days: dates.length,
    kpis: { ...aggregate(rows), trend: lastDataDate ? trend(trendRows, lastDataDate) : null },
    series: { dates, total: seriesFor(rows, dates) },
    services: serviceRows,
    insights: buildInsights(serviceRows, quality, dates),
  };
}
