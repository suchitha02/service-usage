import type { Insight } from '../../../shared/types';

interface Props {
  insights: Insight[];
  /** Shown only when not already filtered to a single service. */
  canJump: boolean;
  onShow: (service: string) => void;
}

export function Insights({ insights, canJump, onShow }: Props) {
  if (!insights.length) return <p className="empty">Nothing stands out in this selection.</p>;
  return (
    <ul className="insights">
      {insights.map((i) => (
        <li key={`${i.type}-${i.service ?? 'all'}`} className={`insight ${i.severity}`}>
          <span className="dot" aria-hidden="true" />
          <div>
            <strong>{i.title}</strong>
            <span>{i.detail}</span>
          </div>
          {i.service && canJump && (
            <button type="button" onClick={() => onShow(i.service!)}>Show</button>
          )}
        </li>
      ))}
    </ul>
  );
}
