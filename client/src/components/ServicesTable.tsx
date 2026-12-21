import type { ServiceRow } from '../../../shared/types';
import { fmt, STATUS_LABEL } from '../format';
import { COLUMNS, type Sort, type SortKey } from '../table';
import { Spark } from './Spark';

interface Props {
  rows: ServiceRow[];
  selected: string;
  sort: Sort;
  onSort: (key: SortKey) => void;
  onSelect: (service: string) => void;
  /** Same colour as the service's line in the chart, so the two are easy to match up. */
  colorFor?: (service: string) => string;
}

function Trend({ change }: { change: number | null | undefined }) {
  if (change === null || change === undefined) return <>–</>;
  const cls = Math.abs(change) < 0.1 ? 'flat' : change > 0 ? 'bad' : 'good';
  return <span className={cls}>{fmt.pct(change)}</span>;
}

export function ServicesTable({ rows, selected, sort, onSort, onSelect, colorFor }: Props) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                <button type="button" onClick={() => onSort(c.key)}>
                  {c.label}{sort.key === c.key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={COLUMNS.length} className="empty">No services match.</td></tr>
          )}
          {rows.map((s) => (
            <tr key={s.service} className={[selected === s.service ? 'selected' : '', `st-${s.status}`].join(' ').trim()} onClick={() => onSelect(s.service)}>
              <td>
                {colorFor && <span className="swatch" style={{ background: colorFor(s.service) }} aria-hidden="true" />}
                <button type="button" className="row-link" aria-pressed={selected === s.service}>{s.service}</button>{' '}
                <span className="region">{s.region}</span>
              </td>
              <td><span className={`badge ${s.status}`}>{STATUS_LABEL[s.status]}</span></td>
              <td>{fmt.int(s.requests)}</td>
              <td>{fmt.rate(s.errorRate)} <Spark values={s.series.errorRate} color="#dc2626" /></td>
              <td><Trend change={s.trend?.change.errorRate} /></td>
              <td>{fmt.ms(s.p95)} <Spark values={s.series.p95} color="#7c3aed" /></td>
              <td><Trend change={s.trend?.change.p95} /></td>
              <td>{fmt.usd(s.cost)}</td>
              <td>{fmt.usd(s.costPer1k)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
