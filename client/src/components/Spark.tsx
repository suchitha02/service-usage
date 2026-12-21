/** Tiny line chart for a table cell or KPI card. Anchored at zero so normal day-to-day noise on a
 *  healthy service doesn't look like a spike. Missing days are breaks in the line. */
export function Spark({ values, color, w = 70, h = 20, area = false, className = 'spark' }: {
  values: (number | null)[]; color: string; w?: number; h?: number; area?: boolean; className?: string;
}) {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const max = Math.max(...present) || 1;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => h - 2 - (v / max) * (h - 4);

  let d = '';
  let pen = false;
  const segments: { from: number; to: number }[] = [];
  values.forEach((v, i) => {
    if (v === null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    if (pen) segments[segments.length - 1].to = i;
    else segments.push({ from: i, to: i });
    pen = true;
  });

  // Shade under each unbroken run of days (never across a gap).
  const fill = area
    ? segments.filter((s) => s.to > s.from).map((s) => {
        let p = `M${x(s.from).toFixed(1)},${h}`;
        for (let i = s.from; i <= s.to; i++) p += `L${x(i).toFixed(1)},${y(values[i] as number).toFixed(1)}`;
        return `${p}L${x(s.to).toFixed(1)},${h}Z`;
      }).join('')
    : '';

  return (
    <svg className={className} width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {fill && <path d={fill} fill={color} fillOpacity={0.12} stroke="none" />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
