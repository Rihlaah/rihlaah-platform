import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DashboardTable from '@/components/dashboard/DashboardTable';

const rows = [{ id: 'p-1', name: 'Betaling 1' }];
const columns = [{ header: 'Naam', accessor: 'name' as const }];

// UC-PLAT-246: scrollable tables on the booking detail page must be reachable by keyboard.
describe('DashboardTable scroll region', () => {
  it('makes the scroll container a focusable, named region when labelled', () => {
    render(
      <DashboardTable
        data={rows}
        columns={columns}
        showActionColumn={false}
        scrollRegionLabel="Betalingen"
      />,
    );

    const region = screen.getByRole('region', { name: 'Betalingen' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('overflow-x-auto');
  });

  it('adds no region without a label', () => {
    render(<DashboardTable data={rows} columns={columns} showActionColumn={false} />);

    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('DashboardTable replay masking', () => {
  it('does not mask the rows by default', () => {
    const { container } = render(<DashboardTable data={rows} columns={columns} />);

    expect(container.querySelector('[data-ph-mask]')).toBeNull();
  });

  it('masks only the body rows when maskRows is set', () => {
    const { container } = render(<DashboardTable data={rows} columns={columns} maskRows />);

    const masked = container.querySelectorAll('[data-ph-mask]');
    expect(masked).toHaveLength(1);
    expect(masked[0].tagName).toBe('TBODY');
    expect(masked[0]).toHaveTextContent('Betaling 1');
  });
});
