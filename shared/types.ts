// Types shared by the server and the client, so the API contract is checked at compile time.

export interface UsageRecord {
  date: string;            // YYYY-MM-DD
  service: string;         // always lower-case after cleaning
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;   // null = missing, ignored in latency maths
  cost_usd: number | null; // null = missing or invalid, ignored in cost maths
}

export type IssueAction = 'dropped' | 'kept_as_null' | 'normalized' | 'sorted' | 'reported';

export interface QualityIssue {
  code: string;
  severity: 'warning' | 'info';
  action: IssueAction;
  message: string;
  count: number;
  examples: Record<string, string | number | null>[];
}

export interface QualityReport {
  rawCount: number;
  cleanCount: number;
  droppedCount: number;
  from: string | null;
  to: string | null;
  missing: { date: string; service: string }[];
  issues: QualityIssue[];
}

export interface Aggregate {
  rows: number;
  requests: number;
  errors: number;
  errorRate: number | null;
  p95: number | null;        // request-weighted average of daily p95 (an approximation)
  p95Max: number | null;
  cost: number | null;
  costPer1k: number | null;
  rowsWithoutCost: number;
}

export interface Trend {
  recentFrom: string; recentTo: string; priorFrom: string; priorTo: string;
  recent: Aggregate;
  prior: Aggregate;
  change: {
    requests: number | null; errorRate: number | null; p95: number | null;
    costPer1k: number | null; cost: number | null;
  };
}

export type Status = 'ok' | 'warning' | 'critical' | 'unknown';
export type MetricKey = 'errorRate' | 'p95' | 'requests' | 'cost';
export type Series = Record<MetricKey, (number | null)[]>;

export interface ServiceRow extends Aggregate {
  service: string;
  region: string;
  trend: Trend | null;
  degradation: { errors: boolean; latency: boolean };
  status: Status;
  series: Series;
}

export interface Insight {
  severity: 'critical' | 'warning' | 'info';
  type: 'degrading' | 'cost' | 'data_quality';
  service: string | null;
  title: string;
  detail: string;
  since?: string | null;
}

export interface Dashboard {
  filters: { services: string[] | null; from: string | null; to: string | null };
  days: number;
  kpis: Aggregate & { trend: Trend | null };
  series: { dates: string[]; total: Series };
  services: ServiceRow[];
  insights: Insight[];
}

export interface Meta {
  services: string[];
  from: string | null;
  to: string | null;
}
