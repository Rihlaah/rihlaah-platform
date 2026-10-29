import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ScrollRegion from '@/components/dashboard/ScrollRegion';

// UC-PLAT-575: the wide settings tables at 390 px must be reachable by keyboard.
describe('ScrollRegion', () => {
  it('renders a focusable, named, horizontally scrollable region', () => {
    render(
      <ScrollRegion label="Personen">
        <table />
      </ScrollRegion>,
    );

    const region = screen.getByRole('region', { name: 'Personen' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('overflow-x-auto');
    expect(region.querySelector('table')).not.toBeNull();
  });
});
