import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CelebrityHolidaysHadjNotFound from '@/components/booking/templates/CelebrityHolidaysHadjNotFound';
import { HOME_LINK } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';

// MetropolisFont calls next/font/local at import time; it has no jsdom equivalent.
vi.mock('@/components/booking/templates/MetropolisFont', () => ({
  metropolis: { className: 'metropolis', style: {} },
}));

/**
 * Production bug: the 404 is a server component, so HOME_LINK must live in a
 * non-'use client' module. Imported from the client Header it arrived as a
 * client reference and both home links rendered without an href.
 * (vitest does not enforce the client boundary, so this guards the constant's
 * source and the fallback wiring, not the RSC serialisation itself.)
 */
const HOME_URL = 'https://celebrityhajj.nl/';
const org = {
  companyName: 'Demo Travel',
  phone: null,
  email: null,
  website: null,
  logoUrl: null,
};

describe('CelebrityHolidaysHadjNotFound home links', () => {
  it('exposes the Celebrity home URL from the theme module', () => {
    expect(HOME_LINK.href).toBe(HOME_URL);
  });

  it('points the "Terug naar home" button and the logo at the home page when org.website is null', () => {
    render(<CelebrityHolidaysHadjNotFound org={org} />);

    const backButton = screen.getByRole('link', { name: /terug naar home/i });
    expect(backButton).toHaveAttribute('href', HOME_URL);

    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs.filter((href) => href === HOME_URL).length).toBeGreaterThanOrEqual(2);
  });
});
