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

export function Header({ meta, filters, subtitle, copied, canExport, onChange, onPreset, onCopy, onExport }: Props) {
  return (
    <header className="top">
      <div>
        <h1>Service usage</h1>
        <p className="sub">{subtitle}</p>
      </div>
      <form className="filters" aria-label="Filters" onSubmit={(e) => e.preventDefault()}>
        <label>Service
          <select value={filters.service} onChange={(e) => onChange({ service: e.target.value })}>
            <option value="all">All services</option>
            {meta.services.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>From
          <input type="date" value={filters.from || meta.from || ''} min={meta.from ?? undefined} max={meta.to ?? undefined}
            onChange={(e) => onChange({ from: e.target.value })} />
        </label>
        <label>To
          <input type="date" value={filters.to || meta.to || ''} min={meta.from ?? undefined} max={meta.to ?? undefined}
            onChange={(e) => onChange({ to: e.target.value })} />
        </label>
        <div className="presets" role="group" aria-label="Date presets">
          <button type="button" onClick={() => onPreset(7)}>7d</button>
          <button type="button" onClick={() => onPreset(14)}>14d</button>
          <button type="button" onClick={() => onPreset(0)}>All</button>
        </div>
        <div className="actions">
          <button type="button" className="ghost" onClick={onCopy}>{copied ? 'Link copied ✓' : 'Copy link'}</button>
          <button type="button" className="ghost" onClick={onExport} disabled={!canExport}>Export CSV</button>
        </div>
      </form>
    </header>
  );
}
