import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjHeader from '@/components/booking/templates/CelebrityHolidaysHadjHeader';

/**
 * Trello #231: the mobile menu mirrors the reference site's dropdown -- a flat
 * list of links where "Umrah" keeps its two sub-links collapsed until tapped.
 */
const org = {
  companyName: 'Demo Travel',
  phone: null,
  email: null,
  website: null,
  logoUrl: null,
};

describe('CelebrityHolidaysHadjHeader mobile menu', () => {
  it('keeps the Umrah sub-links collapsed until the Umrah row is tapped', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjHeader org={org} />);

    await user.click(screen.getByRole('button', { name: 'Menu openen' }));
    const menu = within(screen.getByRole('navigation', { name: 'Mobiel menu' }));
    expect(menu.getByText('Home')).toBeInTheDocument();
    expect(menu.queryByText('Over de umrah')).toBeNull();

    await user.click(menu.getByRole('button', { name: 'Umrah' }));
    expect(menu.getByText('Over de umrah')).toBeInTheDocument();
    expect(menu.getByText('Umrah reizen')).toBeInTheDocument();
    expect(menu.getByRole('button', { name: 'Umrah' })).toHaveAttribute('aria-expanded', 'true');
  });
});
