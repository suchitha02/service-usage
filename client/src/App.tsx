import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dashboard, MetricKey, Meta, QualityReport } from '../../shared/types';
import { getDashboard, getMeta, getQuality } from './api';
import { addDays, Header } from './components/Header';
import { Insights } from './components/Insights';
import { Kpis } from './components/Kpis';
import { QualityPanel } from './components/QualityPanel';
import { ServicesTable } from './components/ServicesTable';
import { TrendChart } from './components/TrendChart';
import { downloadCsv, toCsv } from './csv';
import { fmt, METRICS } from './format';
import { visibleServices, type Sort, type SortKey } from './table';
import { parseFilters, toQuery, type Filters } from './url';

const PALETTE = ['#2563eb', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#64748b'];

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [quality, setQuality] = useState<QualityReport | null>(null);
  const [filters, setFilters] = useState<Filters>(() => parseFilters(window.location.search));
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [metric, setMetric] = useState<MetricKey>('errorRate');
  const [split, setSplit] = useState(true);
  const [focus, setFocus] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>({ key: 'requests', dir: -1 });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([getMeta(), getQuality()])
      .then(([m, q]) => { setMeta(m); setQuality(q); })
      .catch((e: Error) => { setError(`Could not load the dashboard: ${e.message}`); setLoading(false); });
  }, []);

  // Keep the address bar in step with the filters, so the link is always shareable.
  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${toQuery(filters)}`);
  }, [filters]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    getDashboard(toQuery(filters), ctrl.signal)
      .then((d) => { setData(d); setError(null); setLoading(false); })
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setError(e.message); // keep showing the last good data underneath
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [filters]);

  const colorFor = useCallback((service: string) => {
    const i = meta ? Math.max(0, meta.services.indexOf(service)) : 0;
    return PALETTE[i % PALETTE.length];
  }, [meta]);

  const rows = useMemo(() => (data ? visibleServices(data.services, search, sort) : []), [data, search, sort]);

  const change = (patch: Partial<Filters>) => { setFocus(null); setFilters((f) => ({ ...f, ...patch })); };
  const selectService = (service: string) => change({ service: filters.service === service ? 'all' : service });
  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: -1 }));

  const preset = (days: number) => {
    if (!meta?.to) return;
    change(days === 0 ? { from: '', to: '' } : { from: addDays(meta.to, -(days - 1)), to: meta.to });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };

  const exportCsv = () => downloadCsv(`services-${data?.filters.from}-to-${data?.filters.to}.csv`, toCsv(rows));

  if (!meta) {
    return (
      <main>
        {error ? <div className="error" role="alert">{error}</div> : <p className="empty">Loading…</p>}
      </main>
    );
  }

  const subtitle = data
    ? `${fmt.date(data.filters.from!)} – ${fmt.date(data.filters.to!)} · ${data.days} days · ${data.services.length} service${data.services.length === 1 ? '' : 's'}`
    : 'Loading…';

  return (
    <>
      <Header meta={meta} filters={filters} subtitle={subtitle} copied={copied} canExport={rows.length > 0}
        onChange={change} onPreset={preset} onCopy={copyLink} onExport={exportCsv} />

      <main aria-busy={loading}>
        {error && <div className="error" role="alert">{error}</div>}

        {data && (
          <>
            <section aria-label="Key numbers" className="kpi-band"><Kpis kpis={data.kpis} series={data.series.total} /></section>

            <section aria-labelledby="h-attn">
              <h2 id="h-attn" className="section-title">Needs attention <span className="count">{data.insights.length}</span></h2>
              <Insights insights={data.insights} canJump={filters.service === 'all'} onShow={(s) => change({ service: s })} />
            </section>

            <section className="card" aria-labelledby="h-trend">
              <div className="card-head">
                <h2 id="h-trend">Daily trend</h2>
                <div className="chart-controls">
                  <div className="seg" role="group" aria-label="Metric">
                    {(Object.keys(METRICS) as MetricKey[]).map((m) => (
                      <button key={m} type="button" className={metric === m ? 'on' : ''} aria-pressed={metric === m} onClick={() => setMetric(m)}>
                        {METRICS[m].label}
                      </button>
                    ))}
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Split by service
                  </label>
                </div>
              </div>
              <TrendChart data={data} metric={metric} split={split} focus={focus} colorFor={colorFor} onFocus={setFocus} />
              <p className="note">Shaded columns are weekends: traffic and cost normally dip then, so compare like with like.</p>
            </section>

            <section className="card" aria-labelledby="h-svc">
              <div className="card-head">
                <h2 id="h-svc">Services <span className="count">{rows.length}</span></h2>
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search service or region" aria-label="Search services" />
              </div>
              <ServicesTable rows={rows} selected={filters.service} sort={sort} onSort={toggleSort} onSelect={selectService} colorFor={colorFor} />
              <p className="note">
                p95 is a request-weighted average of the daily p95 values (a true p95 can't be rebuilt from daily summaries).
                Trend compares the last 7 days with the 7 before.
              </p>
            </section>
          </>
        )}

        <section className="card" aria-labelledby="h-dq">
          <div className="card-head"><h2 id="h-dq">Data quality</h2>{quality && <span className="dq-score">{quality.cleanCount} / {quality.rawCount} rows used</span>}</div>
          <QualityPanel quality={quality} />
        </section>
      </main>
    </>
  );
}
