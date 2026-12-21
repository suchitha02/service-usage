import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Dashboard, MetricKey } from '../../../shared/types';
import { fmt, isWeekend, METRICS } from '../format';

interface Props {
  data: Dashboard;
  metric: MetricKey;
  split: boolean;
  focus: string | null;
  colorFor: (service: string) => string;
  onFocus: (service: string | null) => void;
}

interface Line { name: string; color: string; values: (number | null)[]; alert: boolean }

/** Runs of consecutive weekend days as [firstIndex, lastIndex], so Sat+Sun is one band. */
export function weekendBands(dates: string[]): [number, number][] {
  const bands: [number, number][] = [];
  dates.forEach((d, i) => {
    if (!isWeekend(d)) return;
    const last = bands[bands.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else bands.push([i, i]);
  });
  return bands;
}

export function TrendChart({ data, metric, split, focus, colorFor, onFocus }: Props) {
  const dates = data.series.dates;
  const format = METRICS[metric].format;
  const lines: Line[] = split && data.services.length > 1
    ? data.services.map((s) => ({ name: s.service, color: colorFor(s.service), values: s.series[metric], alert: s.status === 'warning' || s.status === 'critical' }))
    : [{ name: data.services.length === 1 ? data.services[0].service : 'All services', color: '#2563eb', values: data.series.total[metric], alert: false }];

  // x is the day index so weekend bands can be drawn exactly around each day.
  // When something is flagged and nothing is focused, fade the healthy lines so the problem stands out.
  const anyAlert = !focus && lines.some((l) => l.alert);
  const opacity = (l: Line) => (focus ? (focus === l.name ? 1 : 0.2) : anyAlert && !l.alert ? 0.35 : 1);

  const rows = dates.map((date, i) => ({ i, ...Object.fromEntries(lines.map((l) => [l.name, l.values[i]])) }));
  const every = Math.max(1, Math.ceil(dates.length / 8));
  const ticks = dates.map((_, i) => i).filter((i) => i % every === 0);

  return (
    <>
      <div className="chart" role="img" aria-label={`${METRICS[metric].label} per day, ${dates.length} days. Shaded columns are weekends.`}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#eef1f5" vertical={false} />
            {weekendBands(dates).map(([a, b]) => (
              <ReferenceArea key={a} x1={a - 0.5} x2={b + 0.5} fill="#f3f5f9" fillOpacity={1} ifOverflow="hidden" />
            ))}
            <XAxis type="number" dataKey="i" domain={[0, Math.max(dates.length - 1, 1)]} ticks={ticks}
              tickFormatter={(i: number) => (dates[i] ? fmt.date(dates[i]) : '')} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
            <YAxis domain={[0, 'auto']} tickFormatter={(v: number) => format(v)} width={64} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
            <Tooltip
              labelFormatter={(i) => fmt.date(dates[Number(i)] ?? '')}
              formatter={(v) => (v === null || v === undefined ? 'no data' : format(Number(v)))}
              itemSorter={(item) => -(Number(item.value) || 0)}
              contentStyle={{ borderRadius: 10, fontSize: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.12)' }}
            />
            {lines.map((l) => (
              <Line key={l.name} type="linear" dataKey={l.name} stroke={l.color}
                strokeWidth={l.alert || focus === l.name ? 3 : 1.75}
                strokeOpacity={opacity(l)}
                dot={false} activeDot={{ r: 4 }}
                connectNulls={false /* a missing day stays a gap, never an invented value */}
                isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {lines.length > 1 && (
        <div className="legend">
          {lines.map((l) => (
            <button key={l.name} type="button" className={focus === l.name ? 'on' : ''} aria-pressed={focus === l.name}
              onClick={() => onFocus(focus === l.name ? null : l.name)}>
              <span className="swatch" style={{ background: l.color }} />{l.name}{l.alert && <span className="legend-flag">flagged</span>}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
