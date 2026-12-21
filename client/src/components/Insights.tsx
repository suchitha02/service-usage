import type { Insight } from '../../../shared/types';

interface Props {
  insights: Insight[];
  /** Shown only when not already filtered to a single service. */
  canJump: boolean;
  onShow: (service: string) => void;
}

const SEVERITY: Record<Insight['severity'], string> = { critical: 'Action needed', warning: 'Watch', info: 'FYI' };
const ICON: Record<Insight['severity'], string> = { critical: '!', warning: '!', info: 'i' };

export function Insights({ insights, canJump, onShow }: Props) {
  if (!insights.length) return <p className="empty all-clear">Nothing stands out in this selection.</p>;
  return (
    <ul className="insights">
      {insights.map((i) => (
        <li key={`${i.type}-${i.service ?? 'all'}`} className={`insight ${i.severity}`}>
          <span className="icon" aria-hidden="true">{ICON[i.severity]}</span>
          <div className="insight-body">
            <span className="sev">{SEVERITY[i.severity]}</span>
            <strong>{i.title}</strong>
            <span className="detail">{i.detail}</span>
          </div>
          {i.service && canJump && (
            <button type="button" onClick={() => onShow(i.service!)}>Show</button>
          )}
        </li>
      ))}
    </ul>
  );
}
