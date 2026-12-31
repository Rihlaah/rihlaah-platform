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

const HADJ_ITEMS = [
  { label: 'Inschrijven', hash: '#stap-1-aanmelden' },
  { label: 'Pakketten', hash: '#pakketten' },
  { label: 'FAQ', hash: '#faq' },
];

async function openMobileMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Menu openen' }));
  return screen.getByRole('navigation', { name: 'Mobiel menu' });
}

async function openMobileHadj(user: ReturnType<typeof userEvent.setup>) {
  const menu = within(await openMobileMenu(user));
  await user.click(menu.getByRole('button', { name: 'Hadj' }));
  return menu;
}

function desktopNav() {
  return within(screen.getByRole('navigation', { name: 'Hoofdmenu' }));
}

describe('CelebrityHolidaysHadjHeader Hadj menu', () => {
  it('lists Hadj after Umrah and before Informatie in the desktop nav', () => {
    render(<CelebrityHolidaysHadjHeader org={org} />);

    const nav = screen.getByRole('navigation', { name: 'Hoofdmenu' });
    const labels = Array.from(nav.children).map(
      (child) => child.querySelector('button')?.textContent ?? child.textContent,
    );
    expect(labels.slice(0, 4)).toEqual(['Home', 'Umrah', 'Hadj', 'Informatie']);
  });

  it('lists Hadj after Umrah and before Informatie in the mobile menu', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjHeader org={org} />);

    const menu = await openMobileMenu(user);
    const rows = Array.from(menu.querySelectorAll(':scope > ul > li')).map((row) =>
      row.textContent?.trim(),
    );
    expect(rows.slice(0, 4)).toEqual(['Home', 'Umrah', 'Hadj', 'Informatie']);
  });

  it('keeps the mobile Hadj items collapsed until the Hadj row is tapped', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjHeader org={org} />);

    const menu = within(await openMobileMenu(user));
    expect(menu.queryByText('Inschrijven')).toBeNull();
    await user.click(menu.getByRole('button', { name: 'Hadj' }));
    expect(menu.getByRole('button', { name: 'Hadj' })).toHaveAttribute('aria-expanded', 'true');
    expect(menu.getByText('Inschrijven')).toBeInTheDocument();
  });

  it('reaches the desktop items with the keyboard', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjHeader org={org} />);

    desktopNav().getByRole('button', { name: 'Hadj' }).focus();
    await user.tab();
    expect(desktopNav().getByRole('link', { name: 'Inschrijven' })).toHaveFocus();
  });

  describe.each(HADJ_ITEMS)('$label away from the Hajj season page', ({ label, hash }) => {
    function expectExternal(link: HTMLElement) {
      expect(link).toHaveAttribute('href', `${HADJ_URL}${hash}`);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    it('opens the Hajj page in a new tab from the desktop menu', () => {
      render(<CelebrityHolidaysHadjHeader org={org} />);

      expectExternal(desktopNav().getByRole('link', { name: label }));
    });

    it('opens the Hajj page in a new tab from the mobile menu', async () => {
      const user = userEvent.setup();
      render(<CelebrityHolidaysHadjHeader org={org} />);

      const menu = await openMobileHadj(user);
      expectExternal(menu.getByRole('link', { name: label }));
    });
  });

  describe.each(HADJ_ITEMS)('$label on the Hajj season page', ({ label, hash }) => {
    function expectInPage(link: HTMLElement) {
      expect(link).toHaveAttribute('href', hash);
      expect(link).not.toHaveAttribute('target');
    }

    it('is an in-page link in the desktop menu', () => {
      render(<CelebrityHolidaysHadjHeader org={org} isHajjSeasonPage />);

      expectInPage(desktopNav().getByRole('link', { name: label }));
    });

    it('is an in-page link that closes the mobile menu', async () => {
      const user = userEvent.setup();
      render(<CelebrityHolidaysHadjHeader org={org} isHajjSeasonPage />);

      const menu = await openMobileHadj(user);
      const link = menu.getByRole('link', { name: label });
      expectInPage(link);
      await user.click(link);
      expect(screen.queryByRole('navigation', { name: 'Mobiel menu' })).toBeNull();
    });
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
