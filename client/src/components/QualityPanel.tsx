import type { IssueAction, QualityReport } from '../../../shared/types';

const ACTION: Record<IssueAction, string> = {
  dropped: 'Dropped', kept_as_null: 'Kept, value ignored', normalized: 'Fixed', sorted: 'Re-ordered', reported: 'Reported',
};

const exampleText = (e: Record<string, string | number | null>) =>
  [e.date, e.service, e.row ? `file row ${e.row}` : null].filter(Boolean).join(' · ');

export function QualityPanel({ quality }: { quality: QualityReport | null }) {
  if (!quality) return <p className="empty">Loading…</p>;
  return (
    <>
      <p className="dq-summary">
        {quality.rawCount} rows in the file, {quality.cleanCount} used. Nothing is fixed silently; every change is listed here.
      </p>
      <ul className="dq-list">
        {quality.issues.map((i) => (
          <li key={i.code}>
            <span className={`tag ${i.severity}`}>{ACTION[i.action]}</span>
            <code>{i.code}</code> × {i.count}
            <div>{i.message}</div>
            <div className="ex">{i.examples.map(exampleText).join('  |  ')}</div>
          </li>
        ))}
      </ul>
    </>
  );
}
