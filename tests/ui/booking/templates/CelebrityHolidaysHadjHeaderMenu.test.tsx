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

const HADJ_URL = 'https://celebrityhajj.nl/hadj/hadj-2027';

function linkLabels(container: HTMLElement) {
  return within(container)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

describe('CelebrityHolidaysHadjHeader Hadj link', () => {
  it('lists Hadj after Umrah and before Informatie in the desktop nav', () => {
    render(<CelebrityHolidaysHadjHeader org={org} />);

    const nav = screen.getByRole('navigation', { name: 'Hoofdmenu' });
    const labels = Array.from(nav.children).map(
      (child) => child.querySelector('button')?.textContent ?? child.textContent,
    );
    expect(labels.slice(0, 4)).toEqual(['Home', 'Umrah', 'Hadj', 'Informatie']);
    expect(within(nav).getByRole('link', { name: 'Hadj' })).toHaveAttribute('href', HADJ_URL);
  });

  it('lists Hadj after Umrah and before Informatie in the mobile menu', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjHeader org={org} />);

    await user.click(screen.getByRole('button', { name: 'Menu openen' }));
    const menu = screen.getByRole('navigation', { name: 'Mobiel menu' });
    const rows = Array.from(menu.querySelectorAll(':scope > ul > li')).map((row) =>
      row.textContent?.trim(),
    );
    expect(rows.slice(0, 4)).toEqual(['Home', 'Umrah', 'Hadj', 'Informatie']);
    expect(within(menu).getByRole('link', { name: 'Hadj' })).toHaveAttribute('href', HADJ_URL);
  });
});

describe('CelebrityHolidaysHadjHeader announcement bar', () => {
  it('shows INSCHRIJVEN VOOR as plain text and HADJ 2027 as the only new link', () => {
    render(<CelebrityHolidaysHadjHeader org={org} />);

    const bar = screen.getByText(/GA OOK MEE OP/).closest('p') as HTMLElement;
    expect(bar).toHaveTextContent('| INSCHRIJVEN VOOR HADJ 2027');
    expect(linkLabels(bar)).toEqual(['BEKIJK DE PAKKETTEN!', 'HADJ 2027']);
    expect(screen.queryByRole('link', { name: /INSCHRIJVEN VOOR/ })).toBeNull();
    expect(within(bar).getByRole('link', { name: 'HADJ 2027' })).toHaveAttribute('href', HADJ_URL);
  });
});
