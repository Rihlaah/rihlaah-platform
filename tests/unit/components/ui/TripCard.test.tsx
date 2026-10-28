import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TripCard from '@/components/ui/TripCard';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const TRIP = {
  id: 'trip-1',
  trip_name: 'Umrah Juni',
  start_date: '2026-06-01',
  end_date: '2026-06-10',
  pilgrim_count: 12,
};

describe('TripCard responsive layout (card #316)', () => {
  it('stacks the metric row on small screens and spreads it from sm up', () => {
    render(<TripCard trip={TRIP} />);

    const metricRow = screen.getByAltText('Pelgrims').closest('div.grid');
    expect(metricRow).toHaveClass('grid-cols-1', 'sm:grid-cols-3');
    expect(metricRow).not.toHaveClass('grid-cols-3');
    expect(metricRow).not.toHaveClass('mr-8');
  });

  it('only enforces the 150px metric width from sm up', () => {
    render(<TripCard trip={TRIP} />);

    const metric = screen.getByAltText('Pelgrims').closest('div.flex.flex-col');
    expect(metric).toHaveClass('sm:min-w-[150px]');
    expect(metric).not.toHaveClass('min-w-[150px]');
  });
});
