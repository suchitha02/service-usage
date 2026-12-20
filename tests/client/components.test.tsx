// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Insights } from '../../client/src/components/Insights';
import { Delta, KpiCard } from '../../client/src/components/Kpis';
import { ServicesTable } from '../../client/src/components/ServicesTable';

afterEach(cleanup);

describe('Delta colours', () => {
  const cls = () => document.querySelector('.chip')!.className;

  it('is red when a lower-is-better number goes up', () => {
    render(<Delta change={0.72} tone="lowerIsBetter" />);
    expect(cls()).toContain('bad');
    expect(screen.getByLabelText('+72%, worse')).toBeTruthy();
  });

  it('is green when a lower-is-better number goes down', () => {
    render(<Delta change={-0.2} tone="lowerIsBetter" />);
    expect(cls()).toContain('good');
  });

  it('is grey for a tiny change', () => {
    render(<Delta change={0.01} tone="lowerIsBetter" />);
    expect(cls()).toContain('flat');
  });

  it('is always grey for neutral numbers such as request volume', () => {
    render(<Delta change={0.5} tone="neutral" />);
    expect(cls()).toContain('flat');
  });

  it('says so when there is no prior week', () => {
    render(<KpiCard label="Error rate" value="1%" change={null} tone="lowerIsBetter" />);
    expect(screen.getByText('No prior week to compare')).toBeTruthy();
  });
});

describe('empty states', () => {
  it('Needs attention says nothing stands out', () => {
    render(<Insights insights={[]} canJump onShow={() => {}} />);
    expect(screen.getByText('Nothing stands out in this selection.')).toBeTruthy();
  });

  it('the services table says when nothing matches', () => {
    render(<ServicesTable rows={[]} selected="all" sort={{ key: 'requests', dir: -1 }} onSort={() => {}} onSelect={() => {}} />);
    expect(screen.getByText('No services match.')).toBeTruthy();
  });

  it('an alert offers a Show button only when not already filtered', () => {
    const alert = [{ severity: 'critical', type: 'degrading', service: 'search', title: 'search is getting worse', detail: 'x' }] as const;
    const { rerender } = render(<Insights insights={[...alert]} canJump onShow={() => {}} />);
    expect(screen.queryByText('Show')).not.toBeNull();
    rerender(<Insights insights={[...alert]} canJump={false} onShow={() => {}} />);
    expect(screen.queryByText('Show')).toBeNull();
  });
});
