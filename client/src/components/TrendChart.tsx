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
    : [{ name: data.services.length === 1 ? data.services[0].service : 'All services', color: '#2456d6', values: data.series.total[metric], alert: false }];

  // x is the day index so weekend bands can be drawn exactly around each day.
  const rows = dates.map((date, i) => ({ i, ...Object.fromEntries(lines.map((l) => [l.name, l.values[i]])) }));
  const every = Math.max(1, Math.ceil(dates.length / 8));
  const ticks = dates.map((_, i) => i).filter((i) => i % every === 0);

  return (
    <>
      <div className="chart" role="img" aria-label={`${METRICS[metric].label} per day, ${dates.length} days. Shaded columns are weekends.`}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#e3e6eb" vertical={false} />
            {weekendBands(dates).map(([a, b]) => (
              <ReferenceArea key={a} x1={a - 0.5} x2={b + 0.5} fill="#eef0f4" fillOpacity={1} ifOverflow="hidden" />
            ))}
            <XAxis type="number" dataKey="i" domain={[0, Math.max(dates.length - 1, 1)]} ticks={ticks}
              tickFormatter={(i: number) => (dates[i] ? fmt.date(dates[i]) : '')} tick={{ fontSize: 11, fill: '#5d6675' }} tickLine={false} />
            <YAxis domain={[0, 'auto']} tickFormatter={(v: number) => format(v)} width={64} tick={{ fontSize: 11, fill: '#5d6675' }} tickLine={false} axisLine={false} />
            <Tooltip
              labelFormatter={(i) => fmt.date(dates[Number(i)] ?? '')}
              formatter={(v) => (v === null || v === undefined ? 'no data' : format(Number(v)))}
              itemSorter={(item) => -(Number(item.value) || 0)}
              contentStyle={{ borderRadius: 8, fontSize: 12 }}
            />
            {lines.map((l) => (
              <Line key={l.name} type="linear" dataKey={l.name} stroke={l.color}
                strokeWidth={l.alert || focus === l.name ? 3 : 2}
                strokeOpacity={focus && focus !== l.name ? 0.25 : 1}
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
              <span className="swatch" style={{ background: l.color }} />{l.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
