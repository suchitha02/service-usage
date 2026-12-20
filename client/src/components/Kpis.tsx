import type { Dashboard } from '../../../shared/types';
import { fmt } from '../format';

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

export function KpiCard(props: { label: string; value: string; change: number | null; tone: Tone; primary?: boolean; hint?: string }) {
  return (
    <div className={`kpi${props.primary ? ' primary' : ''}`} title={props.hint}>
      <div className="label">{props.label}</div>
      <div className="value">{props.value}</div>
      <Delta change={props.change} tone={props.tone} />
    </div>
  );
}

export function Kpis({ kpis }: { kpis: Dashboard['kpis'] }) {
  const c = kpis.trend?.change;
  return (
    <div className="kpis">
      <KpiCard primary label="Error rate" value={fmt.rate(kpis.errorRate)} change={c?.errorRate ?? null} tone="lowerIsBetter" hint="Errors divided by requests" />
      <KpiCard primary label="p95 latency" value={fmt.ms(kpis.p95)} change={c?.p95 ?? null} tone="lowerIsBetter" hint="Request-weighted average of the daily p95 values" />
      <KpiCard primary label="Cost per 1k requests" value={fmt.usd(kpis.costPer1k)} change={c?.costPer1k ?? null} tone="lowerIsBetter" hint="Only rows with a valid cost are counted" />
      <KpiCard label="Requests" value={fmt.int(kpis.requests)} change={c?.requests ?? null} tone="neutral" />
      <KpiCard
        label="Total cost"
        value={fmt.usd(kpis.cost) + (kpis.rowsWithoutCost ? ' *' : '')}
        change={c?.cost ?? null}
        tone="neutral"
        hint={kpis.rowsWithoutCost ? `${kpis.rowsWithoutCost} row(s) with a missing or invalid cost are not included` : undefined}
      />
    </div>
  );
}
