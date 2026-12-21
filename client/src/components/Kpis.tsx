import type { Dashboard } from '../../../shared/types';
import { fmt } from '../format';
import { Spark } from './Spark';

export type Tone = 'lowerIsBetter' | 'neutral';

/** A coloured ▲/▼ with the 7-day change. Green = better, red = worse, grey = flat or neutral. */
export function Delta({ change, tone }: { change: number | null; tone: Tone }) {
  if (change === null) return <span className="delta">No prior week to compare</span>;
  const flat = Math.abs(change) < 0.02 || tone === 'neutral';
  const cls = flat ? 'flat' : change > 0 ? 'bad' : 'good';
  const arrow = change > 0 ? '▲' : change < 0 ? '▼' : '■';
  const meaning = flat ? 'little change' : change > 0 ? 'worse' : 'better';
  return (
    <span className="delta">
      <span className={`chip ${cls}`} aria-label={`${fmt.pct(change)}, ${meaning}`}>{arrow} {fmt.pct(change)}</span>{' '}
      last 7d vs prior 7d
    </span>
  );
}

export function KpiCard(props: {
  label: string; value: string; change: number | null; tone: Tone; primary?: boolean; hint?: string;
  spark?: (number | null)[]; color?: string;
}) {
  return (
    <div className={`kpi${props.primary ? ' primary' : ''}`} title={props.hint}>
      <div className="label">{props.label}</div>
      <div className="value">{props.value}</div>
      <Delta change={props.change} tone={props.tone} />
      {props.spark && <Spark values={props.spark} color={props.color ?? '#2563eb'} w={200} h={34} area className="kpi-spark" />}
    </div>
  );
}

export function Kpis({ kpis, series }: { kpis: Dashboard['kpis']; series?: Dashboard['series']['total'] }) {
  const c = kpis.trend?.change;
  const costPer1k = series?.cost.map((cost, i) => {
    const req = series.requests[i];
    return cost === null || !req ? null : (cost / req) * 1000;
  });
  return (
    <div className="kpis">
      <KpiCard primary label="Error rate" value={fmt.rate(kpis.errorRate)} change={c?.errorRate ?? null} tone="lowerIsBetter"
        hint="Errors divided by requests" spark={series?.errorRate} color="#dc2626" />
      <KpiCard primary label="p95 latency" value={fmt.ms(kpis.p95)} change={c?.p95 ?? null} tone="lowerIsBetter"
        hint="Request-weighted average of the daily p95 values" spark={series?.p95} color="#7c3aed" />
      <KpiCard primary label="Cost per 1k requests" value={fmt.usd(kpis.costPer1k)} change={c?.costPer1k ?? null} tone="lowerIsBetter"
        hint="Only rows with a valid cost are counted" spark={costPer1k} color="#0891b2" />
      <KpiCard label="Requests" value={fmt.int(kpis.requests)} change={c?.requests ?? null} tone="neutral"
        spark={series?.requests} color="#64748b" />
      <KpiCard
        label="Total cost"
        value={fmt.usd(kpis.cost) + (kpis.rowsWithoutCost ? ' *' : '')}
        change={c?.cost ?? null}
        tone="neutral"
        hint={kpis.rowsWithoutCost ? `${kpis.rowsWithoutCost} row(s) with a missing or invalid cost are not included` : undefined}
        spark={series?.cost} color="#64748b"
      />
    </div>
  );
}
