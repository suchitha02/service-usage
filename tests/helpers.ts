import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { UsageRecord } from '../shared/types';

export const DATA_FILE = fileURLToPath(new URL('../data/service-usage.json', import.meta.url));
export const loadRaw = (): unknown => JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

/** A valid raw row with sensible defaults. Override only what a test cares about. */
export const row = (o: Record<string, unknown> = {}) => ({
  date: '2026-10-01', service: 'auth-api', region: 'ap-south-1', requests: 1000, errors: 10, p95_ms: 100, cost_usd: 5, ...o,
});

/** A clean record, for metrics tests. */
export const rec = (o: Partial<UsageRecord> = {}): UsageRecord => ({
  date: '2026-10-01', service: 'a', region: 'x', requests: 1000, errors: 10, p95_ms: 100, cost_usd: 10, ...o,
});

/** n consecutive daily records starting 2026-10-01. */
export const days = (n: number, make: (i: number) => Partial<UsageRecord>): UsageRecord[] =>
  Array.from({ length: n }, (_, i) => rec({ date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), ...make(i) }));
