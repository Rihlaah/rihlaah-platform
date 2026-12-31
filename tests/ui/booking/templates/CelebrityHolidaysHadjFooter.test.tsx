import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Footer from '@/components/booking/templates/CelebrityHolidaysHadjFooter';

// The footer of celebrityhajj.nl: two link columns and a copyright row of three separate items
// with a gold rule between them.
const org = {
  companyName: 'Celebrity Hajj',
  phone: '0206167899',
  email: null,
  website: null,
  logoUrl: null,
};

describe('Celebrity Hajj footer', () => {
  it('lists the copyright, privacy and terms as three items of one list', () => {
    render(<Footer org={org} />);
    const row = screen.getByRole('list', { name: 'Juridisch' });
    const items = within(row).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      `Copyright ${new Date().getFullYear()}`,
      'Privacy beleid',
      'Algemene voorwaarden',
    ]);
  });

  it('keeps the social profiles', () => {
    render(<Footer org={org} />);
    ['TikTok', 'Instagram', 'Facebook'].forEach((name) =>
      expect(screen.getByRole('link', { name })).toBeInTheDocument(),
    );
  });
});
