import type { Meta } from '../../../shared/types';
import type { Filters } from '../url';

interface Props {
  meta: Meta;
  filters: Filters;
  subtitle: string;
  copied: boolean;
  canExport: boolean;
  onChange: (patch: Partial<Filters>) => void;
  onPreset: (days: number) => void; // 0 = all
  onCopy: () => void;
  onExport: () => void;
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Which preset (7, 14, 0 = all) the current range matches, if any. */
function activePreset(meta: Meta, f: Filters): number | null {
  if (!meta.to) return null;
  const from = f.from || meta.from;
  const to = f.to || meta.to;
  if (from === meta.from && to === meta.to) return 0;
  if (to !== meta.to) return null;
  if (from === addDays(meta.to, -6)) return 7;
  if (from === addDays(meta.to, -13)) return 14;
  return null;
}

export function Header({ meta, filters, subtitle, copied, canExport, onChange, onPreset, onCopy, onExport }: Props) {
  const active = activePreset(meta, filters);
  return (
    <header className="top">
      <div className="top-bar">
        <div className="top-inner">
          <div className="brand">
            <span className="logo" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="18" height="18"><path d="M2 12l3.5-4.5 3 2.5L14 3" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <div>
              <h1>Service usage <span className="tag-pill">Morning view</span></h1>
              <p className="sub">{subtitle}</p>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="ghost" onClick={onCopy}>{copied ? 'Link copied ✓' : 'Copy link'}</button>
            <button type="button" className="ghost primary-btn" onClick={onExport} disabled={!canExport}>Export CSV</button>
          </div>
        </div>
      </div>
      <div className="toolbar">
        <form className="filters top-inner" aria-label="Filters" onSubmit={(e) => e.preventDefault()}>
          <label>Service
            <select value={filters.service} onChange={(e) => onChange({ service: e.target.value })}>
              <option value="all">All services</option>
              {meta.services.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>From
            <input type="date" value={filters.from || meta.from || ''} min={meta.from ?? undefined} max={filters.to || meta.to || undefined}
              onChange={(e) => onChange({ from: e.target.value })} />
          </label>
          <label>To
            <input type="date" value={filters.to || meta.to || ''} min={filters.from || meta.from || undefined} max={meta.to ?? undefined}
              onChange={(e) => onChange({ to: e.target.value })} />
          </label>
          <div className="presets" role="group" aria-label="Date presets">
            {[[7, '7d'], [14, '14d'], [0, 'All']].map(([d, label]) => (
              <button key={label} type="button" className={active === d ? 'on' : ''} aria-pressed={active === d}
                onClick={() => onPreset(d as number)}>{label}</button>
            ))}
          </div>
        </form>
      </div>
    </header>
  );
}
